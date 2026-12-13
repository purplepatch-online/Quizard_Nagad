"use client";

import * as React from "react";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-sm",
        secondary:
          "border-white/10 bg-white/10 text-white backdrop-blur-sm",
        destructive:
          "border-transparent bg-rose-600 text-white shadow-sm",
        outline: "border border-white/25 text-white/90",
        gold: "bg-gradient-to-r from-amber-400 to-yellow-500 text-purple-950 shadow-md shadow-yellow-500/20 font-extrabold",
        emerald: "bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold",
        cyan: "bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 font-bold",
        rose: "bg-rose-500/20 border border-rose-400/40 text-rose-300 font-bold",
        purple: "bg-purple-500/20 border border-purple-400/40 text-purple-300 font-bold",
        clayGold: "clay-badge-gold px-3 py-0.5 text-xs font-black",
        clayEmerald: "clay-badge-emerald px-3 py-0.5 text-xs font-black",
        clayRose: "clay-badge-rose px-3 py-0.5 text-xs font-black",
        clayPurple: "clay-badge-purple px-3 py-0.5 text-xs font-black",
        lightIndigo: "bg-indigo-50 text-indigo-700 border border-indigo-200",
        lightSlate: "bg-slate-100 text-slate-700 border border-slate-200",
        lightEmerald: "bg-emerald-50 text-emerald-700 border border-emerald-200",
        lightBlue: "bg-blue-50 text-blue-700 border border-blue-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function Badge({ className, variant, ...props }) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
