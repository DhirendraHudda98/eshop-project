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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUUID(id: string): boolean {
  return UUID_RE.test(id);
}

function sanitizeText(input: string, maxLength: number): string {
  return input
    .replace(/<[^>]*>/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "")
    .trim()
    .slice(0, maxLength);
}

const VALID_STATUSES = ["pending", "confirmed", "processing", "shipped", "out_for_delivery", "delivered", "cancelled", "refunded"];

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const path = url.pathname.replace("/admin-service", "") || "/";
    const authHeader = req.headers.get("Authorization");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Verify admin
    let userId: string | null = null;
    if (authHeader) {
      const token = authHeader.replace("Bearer ", "");
      const { data: { user } } = await supabase.auth.getUser(token);
      userId = user?.id || null;
    }

    if (!userId) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    if (profile?.role !== "admin") {
      return new Response(JSON.stringify({ error: "Admin access required" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Rate limit admin actions
    const rateLimitKey = `admin:${userId}`;
    if (!checkRateLimit(rateLimitKey, 100, 60000)) {
      return new Response(JSON.stringify({ error: "Too many requests" }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET /stats - dashboard analytics
    if (req.method === "GET" && path === "/stats") {
      const [users, products, orders, revenue, pendingOrders] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase.from("orders").select("id", { count: "exact", head: true }),
        supabase.from("orders").select("total_amount").eq("payment_status", "paid"),
        supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending"),
      ]);

      const totalRevenue = (revenue.data || []).reduce((sum, o) => sum + Number(o.total_amount), 0);

      const stats = {
        totalUsers: users.count || 0,
        totalProducts: products.count || 0,
        totalOrders: orders.count || 0,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        pendingOrders: pendingOrders.count || 0,
      };

      return new Response(JSON.stringify(stats), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET /recent-orders
    if (req.method === "GET" && path === "/recent-orders") {
      const { data } = await supabase
        .from("orders")
        .select("id, order_number, status, payment_status, total_amount, created_at, profiles(name, email)")
        .order("created_at", { ascending: false })
        .limit(20);

      return new Response(JSON.stringify(data || []), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GET /users
    if (req.method === "GET" && path === "/users") {
      const page = Math.max(1, parseInt(url.searchParams.get("page") || "1") || 1);
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "20") || 20));
      const from = (page - 1) * limit;

      const { data, count } = await supabase
        .from("profiles")
        .select("id, name, email, role, is_active, created_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, from + limit - 1);

      return new Response(JSON.stringify({ users: data || [], total: count || 0, page, limit }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // PUT /users/:id/role - update user role
    if (req.method === "PUT" && path.startsWith("/users/") && path.endsWith("/role")) {
      const targetId = path.split("/")[2];
      if (!isValidUUID(targetId)) {
        return new Response(JSON.stringify({ error: "Invalid user ID" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { role } = await req.json();
      if (!["user", "admin"].includes(role)) {
        return new Response(JSON.stringify({ error: "Invalid role" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Prevent self-demotion
      if (targetId === userId && role !== "admin") {
        return new Response(JSON.stringify({ error: "Cannot remove your own admin role" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error } = await supabase.from("profiles").update({ role }).eq("id", targetId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST /coupons - create coupon
    if (req.method === "POST" && path === "/coupons") {
      const body = await req.json();

      const code = sanitizeText(String(body.code || ""), 30).toUpperCase();
      const description = sanitizeText(String(body.description || ""), 200);

      if (!code || code.length < 3) {
        return new Response(JSON.stringify({ error: "Coupon code must be at least 3 characters" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!description) {
        return new Response(JSON.stringify({ error: "Description required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!["percentage", "fixed"].includes(body.discount_type)) {
        return new Response(JSON.stringify({ error: "Invalid discount type" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const discountValue = Number(body.discount_value);
      if (isNaN(discountValue) || discountValue <= 0) {
        return new Response(JSON.stringify({ error: "Discount value must be positive" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (body.discount_type === "percentage" && discountValue > 100) {
        return new Response(JSON.stringify({ error: "Percentage discount cannot exceed 100" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data, error } = await supabase.from("coupons").insert({
        code,
        description,
        discount_type: body.discount_type,
        discount_value: discountValue,
        min_order_amount: Number(body.min_order_amount) || 0,
        max_discount: body.max_discount ? Number(body.max_discount) : null,
        usage_limit: body.usage_limit ? Number(body.usage_limit) : null,
        valid_from: body.valid_from || null,
        valid_until: body.valid_until || null,
        created_by: userId,
      }).select().single();

      if (error) {
        if (error.code === "23505") {
          return new Response(JSON.stringify({ error: "Coupon code already exists" }), {
            status: 409,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        throw error;
      }

      return new Response(JSON.stringify(data), {
        status: 201,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // PUT /orders/:id/status - update order status
    if (req.method === "PUT" && path.startsWith("/orders/") && path.endsWith("/status")) {
      const orderId = path.split("/")[2];
      if (!isValidUUID(orderId)) {
        return new Response(JSON.stringify({ error: "Invalid order ID" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { status, note } = await req.json();
      if (!VALID_STATUSES.includes(status)) {
        return new Response(JSON.stringify({ error: "Invalid status" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error } = await supabase.from("orders").update({ status }).eq("id", orderId);
      if (error) throw error;

      const sanitizedNote = note ? sanitizeText(String(note), 500) : `Status updated to ${status}`;
      await supabase.from("order_status_history").insert({
        order_id: orderId,
        status,
        note: sanitizedNote,
      });

      return new Response(JSON.stringify({ success: true }), {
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
