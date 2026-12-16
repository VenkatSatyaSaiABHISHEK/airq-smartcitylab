"use client";

import { motion } from "framer-motion";
import { Leaf, MapPin, Radio } from "lucide-react";

const PILL_CHIPS = ["PM2.5", "PM10", "Temp", "Humidity", "Noise"];

export function DashboardPreloader() {
  return (
    <motion.div
      key="dashboard-preloader"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.985, filter: "blur(6px)" }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,_#ffffff_0%,_#f4f8fd_55%,_#e8f0fa_100%)] px-6"
    >
      {/* Ambient soft background glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          animate={{ scale: [1, 1.12, 1], opacity: [0.35, 0.55, 0.35] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute left-1/2 top-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-tr from-emerald-200/40 via-sky-200/35 to-blue-100/30 blur-3xl"
        />
      </div>

      {/* Concentric breathing radar rings + center emblem */}
      <div className="relative flex h-36 w-36 items-center justify-center">
        {[0, 1, 2].map((ring) => (
          <motion.span
            key={ring}
            initial={{ scale: 0.72, opacity: 0.55 }}
            animate={{ scale: [0.75, 1.55], opacity: [0.5, 0] }}
            transition={{
              duration: 2.4,
              repeat: Infinity,
              delay: ring * 0.75,
              ease: "easeOut",
            }}
            className="absolute inset-0 rounded-full border border-emerald-400/50 bg-emerald-400/5"
          />
        ))}

        <motion.div
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          className="relative flex h-20 w-20 items-center justify-center rounded-3xl border border-white/80 bg-white/90 shadow-[0_14px_40px_rgba(15,23,42,0.08)] backdrop-blur-md"
        >
          <Leaf size={34} className="text-[#22c55e]" strokeWidth={2.2} />
          <motion.span
            animate={{ scale: [1, 1.25, 1], opacity: [0.8, 1, 0.8] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-white shadow-sm"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-[#22c55e]" />
          </motion.span>
        </motion.div>
      </div>

      {/* Campus badge & title */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.4 }}
        className="relative mt-6 flex flex-col items-center text-center"
      >
        <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/85 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-2xs backdrop-blur-sm">
          <MapPin size={12} className="text-[#2563eb]" />
          KIET Campus · SmartCity Lab
        </div>

        <h2 className="mt-3 text-[24px] font-bold tracking-[-0.03em] text-[#0f172a] sm:text-[28px]">
          Campus Air Quality
        </h2>

        <div className="mt-1.5 flex items-center gap-2 text-[13px] font-medium text-[#64748b]">
          <Radio size={14} className="animate-pulse text-[#2563eb]" />
          <span>Syncing live KTOP telemetry…</span>
        </div>

        {/* Smooth indeterminate shimmer bar */}
        <div className="mt-5 h-1.5 w-56 overflow-hidden rounded-full bg-slate-200/80">
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: "200%" }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
            className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#22c55e] via-[#3b82f6] to-[#22c55e]"
          />
        </div>

        {/* Breathing sensor parameter chips */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {PILL_CHIPS.map((label, idx) => (
            <motion.span
              key={label}
              animate={{ opacity: [0.45, 1, 0.45] }}
              transition={{
                duration: 1.8,
                repeat: Infinity,
                delay: idx * 0.22,
                ease: "easeInOut",
              }}
              className="rounded-full border border-slate-200/70 bg-white/75 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500 backdrop-blur-sm"
            >
              {label}
            </motion.span>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
