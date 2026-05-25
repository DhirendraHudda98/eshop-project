import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const RATE_LIMIT_MAP = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = RATE_LIMIT_MAP.get(key);
  if (!entry || now > entry.resetAt) {
    RATE_LIMIT_MAP.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count++;
  return true;
}

function sanitizeCode(code: string): string {
  return code.replace(/[^A-Z0-9_-]/gi, "").toUpperCase().trim().slice(0, 30);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const path = url.pathname.replace("/coupon-service", "") || "/";
    const authHeader = req.headers.get("Authorization");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let userId: string | null = null;
    if (authHeader) {
      const token = authHeader.replace("Bearer ", "");
      const { data: { user } } = await supabase.auth.getUser(token);
      userId = user?.id || null;
    }

    // GET /validate?code=COUPON&amount=500
    if (req.method === "GET" && path === "/validate") {
      const rawCode = url.searchParams.get("code")?.toUpperCase();
      const amount = parseFloat(url.searchParams.get("amount") || "0");

      if (!rawCode) {
        return new Response(JSON.stringify({ error: "Coupon code required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const code = sanitizeCode(rawCode);
      if (!code) {
        return new Response(JSON.stringify({ valid: false, message: "Invalid coupon code format" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (isNaN(amount) || amount < 0) {
        return new Response(JSON.stringify({ error: "Invalid amount" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: coupon, error } = await supabase
        .from("coupons")
        .select("*")
        .eq("code", code)
        .eq("is_active", true)
        .maybeSingle();

      if (error || !coupon) {
        return new Response(JSON.stringify({ valid: false, message: "Invalid coupon code" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const now = new Date();
      if (coupon.valid_from && new Date(coupon.valid_from) > now) {
        return new Response(JSON.stringify({ valid: false, message: "Coupon not yet active" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (coupon.valid_until && new Date(coupon.valid_until) < now) {
        return new Response(JSON.stringify({ valid: false, message: "Coupon expired" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (coupon.usage_limit && coupon.usage_count >= coupon.usage_limit) {
        return new Response(JSON.stringify({ valid: false, message: "Coupon usage limit reached" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (amount < coupon.min_order_amount) {
        return new Response(JSON.stringify({
          valid: false,
          message: `Minimum order amount is ₹${coupon.min_order_amount}`,
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let discount = 0;
      if (coupon.discount_type === "percentage") {
        discount = (amount * coupon.discount_value) / 100;
        if (coupon.max_discount && discount > coupon.max_discount) {
          discount = coupon.max_discount;
        }
      } else {
        discount = coupon.discount_value;
      }

      return new Response(JSON.stringify({
        valid: true,
        code: coupon.code,
        description: coupon.description,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        discount: Math.round(discount * 100) / 100,
        max_discount: coupon.max_discount,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST /apply - increment usage count (requires auth)
    if (req.method === "POST" && path === "/apply") {
      if (!userId) {
        return new Response(JSON.stringify({ error: "Authentication required to apply coupons" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const rateLimitKey = `coupon_apply:${userId}`;
      if (!checkRateLimit(rateLimitKey, 10, 60000)) {
        return new Response(JSON.stringify({ error: "Too many requests" }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const body = await req.json();
      const rawCode = body.code;
      if (!rawCode) {
        return new Response(JSON.stringify({ error: "Code required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const code = sanitizeCode(rawCode);
      if (!code) {
        return new Response(JSON.stringify({ error: "Invalid coupon code format" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Verify coupon exists and is active
      const { data: coupon } = await supabase
        .from("coupons")
        .select("id, code, is_active, usage_limit, usage_count")
        .eq("code", code)
        .eq("is_active", true)
        .maybeSingle();

      if (!coupon) {
        return new Response(JSON.stringify({ error: "Invalid or inactive coupon" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (coupon.usage_limit && coupon.usage_count >= coupon.usage_limit) {
        return new Response(JSON.stringify({ error: "Coupon usage limit reached" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Try RPC first, then manual increment
      const { error: rpcError } = await supabase.rpc("increment_coupon_usage", { coupon_code: code });
      if (rpcError) {
        // Manual increment with proper count
        const newCount = (coupon.usage_count || 0) + 1;
        const { error: updateError } = await supabase
          .from("coupons")
          .update({ usage_count: newCount })
          .eq("code", code);

        if (updateError) throw updateError;
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET /list - list active coupons
    if (req.method === "GET" && path === "/list") {
      const { data } = await supabase
        .from("coupons")
        .select("code, description, discount_type, discount_value, min_order_amount, max_discount, valid_until")
        .eq("is_active", true)
        .or("valid_until.is.null,valid_until.gt." + new Date().toISOString());

      return new Response(JSON.stringify(data || []), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
