import { motion } from 'framer-motion';
import { ShoppingBag, Flame, Sparkles, Truck, ShieldCheck, Headphones } from 'lucide-react';

export default function LoginHeroSection() {
  return (
    <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-brand-600 via-brand-700 to-indigo-800 relative overflow-hidden items-center justify-center select-none py-12 px-8 min-h-screen">
      {/* 1. Tech Grid Background Overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff08_1px,transparent_1px),linear-gradient(to_bottom,#ffffff08_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]" />

      {/* 2. Abstract Ambient Light Globs */}
      <div className="absolute top-1/4 left-1/4 w-72 h-72 rounded-full bg-brand-400/10 blur-[100px] animate-pulse" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full bg-indigo-400/15 blur-[120px]" />

      <div className="relative w-full max-w-lg flex flex-col items-center text-center z-10">
        
        {/* ESHOP Pills header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/10 text-xs font-semibold text-brand-100 mb-6 shadow-sm"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>ESHOP — YOUR SMART STORE</span>
        </motion.div>

        {/* Dynamic Headings */}
        <div className="space-y-2 mb-6">
          <motion.h2
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl xl:text-5xl font-black tracking-tight text-white leading-tight"
          >
            Welcome Back <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-300 drop-shadow-[0_2px_10px_rgba(245,158,11,0.25)]">
              Shopper!
            </span>
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-brand-100/90 text-sm xl:text-base leading-relaxed max-w-sm mx-auto"
          >
            Discover millions of products. Shop smarter with personalized deals & lightning-fast delivery.
          </motion.p>
        </div>

        {/* Floating Card: Hot Running Shoes (Top-Left) */}
        <motion.div
          animate={{ y: [0, -12, 0], rotate: [0, -1, 0] }}
          transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
          className="absolute -left-10 top-16 bg-white/10 dark:bg-surface-900/40 backdrop-blur-md border border-white/15 p-3 rounded-2xl shadow-card w-40 text-left cursor-default hidden xl:block hover:bg-white/15 hover:border-white/20 transition-all duration-300"
        >
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 bg-amber-400/10 px-2 py-0.5 rounded-full mb-1.5 border border-amber-300/20">
            <Flame className="w-2.5 h-2.5" /> Hot
          </span>
          <p className="text-white font-bold text-xs truncate">Running Shoes</p>
          <p className="text-brand-200 text-xs font-black mt-0.5">₹2,499</p>
        </motion.div>

        {/* Floating Card: Earbuds (Top-Right) */}
        <motion.div
          animate={{ y: [0, -8, 0], rotate: [0, 1, 0] }}
          transition={{ repeat: Infinity, duration: 4.5, ease: "easeInOut", delay: 0.5 }}
          className="absolute -right-8 top-28 bg-white/10 dark:bg-surface-900/40 backdrop-blur-md border border-white/15 p-3 rounded-2xl shadow-card w-36 text-left cursor-default hidden xl:block hover:bg-white/15 hover:border-white/20 transition-all duration-300"
        >
          <p className="text-white font-bold text-xs truncate">Wireless Earbuds</p>
          <p className="text-brand-200 text-xs font-black mt-0.5">₹1,299</p>
        </motion.div>

        {/* Floating Card: Smart Watch (Bottom-Left) */}
        <motion.div
          animate={{ y: [0, -15, 0], rotate: [0, 1, 0] }}
          transition={{ repeat: Infinity, duration: 5, ease: "easeInOut", delay: 1 }}
          className="absolute -left-12 bottom-20 bg-white/10 dark:bg-surface-900/40 backdrop-blur-md border border-white/15 p-3 rounded-2xl shadow-card w-36 text-left cursor-default hidden xl:block hover:bg-white/15 hover:border-white/20 transition-all duration-300"
        >
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-300 bg-indigo-400/20 px-2 py-0.5 rounded-full mb-1.5 border border-indigo-300/25">
            <Sparkles className="w-2.5 h-2.5" /> Deal
          </span>
          <p className="text-white font-bold text-xs truncate">Smart Watch</p>
          <p className="text-brand-200 text-xs font-black mt-0.5">₹5,999</p>
        </motion.div>

        {/* Floating Card: Laptop Bag (Bottom-Right) */}
        <motion.div
          animate={{ y: [0, -10, 0], rotate: [0, -1, 0] }}
          transition={{ repeat: Infinity, duration: 3.8, ease: "easeInOut", delay: 1.5 }}
          className="absolute -right-10 bottom-24 bg-white/10 dark:bg-surface-900/40 backdrop-blur-md border border-white/15 p-3 rounded-2xl shadow-card w-36 text-left cursor-default hidden xl:block hover:bg-white/15 hover:border-white/20 transition-all duration-300"
        >
          <p className="text-white font-bold text-xs truncate">Laptop Bag</p>
          <p className="text-brand-200 text-xs font-black mt-0.5">₹899</p>
        </motion.div>

        {/* 3. Central Glowing Illustration */}
        <div className="relative my-8 flex items-center justify-center w-full h-48">
          {/* Concentric glowing outline circles */}
          <div className="absolute w-52 h-52 rounded-full bg-brand-500/10 border border-brand-500/20 animate-pulse" />
          <div className="absolute w-40 h-40 rounded-full bg-indigo-500/10 border border-indigo-400/20" />
          <div className="absolute w-28 h-28 rounded-full bg-white/5" />

          {/* Glowing Center Shopping Bag */}
          <motion.div
            animate={{ y: [0, -8, 0] }}
            transition={{ repeat: Infinity, duration: 3.5, ease: "easeInOut" }}
            className="relative z-10 w-28 h-28 bg-gradient-to-tr from-brand-500 to-indigo-600 rounded-[28px] p-[1.5px] shadow-2xl flex items-center justify-center border border-white/20"
          >
            <div className="absolute inset-[1.5px] bg-indigo-950/90 rounded-[26px] flex flex-col items-center justify-center">
              <ShoppingBag className="w-10 h-10 text-brand-400 mb-1 animate-bounce" />
              <span className="text-[10px] font-black tracking-widest text-white bg-brand-600 px-2 py-0.5 rounded-full shadow-inner">
                eSHOP
              </span>
            </div>
          </motion.div>
        </div>

        {/* 4. Highlight rounded pills */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="w-full max-w-sm space-y-2.5 mb-8"
        >
          <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors duration-200">
            <div className="p-1.5 rounded-lg bg-brand-500/20 text-brand-300">
              <Truck className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-white/95 text-left">Lightning Fast Delivery</span>
          </div>

          <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors duration-200">
            <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-300">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-white/95 text-left">100% Secure Payments</span>
          </div>

          <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors duration-200">
            <div className="p-1.5 rounded-lg bg-purple-500/20 text-purple-300">
              <Headphones className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-white/95 text-left">24/7 Customer Support</span>
          </div>
        </motion.div>

        {/* Trust Stamp */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          transition={{ duration: 0.8, delay: 0.5 }}
          className="text-[10px] font-black uppercase tracking-[0.2em] text-white/80"
        >
          Trusted by 2M+ Shoppers
        </motion.p>

      </div>
    </div>
  );
}
