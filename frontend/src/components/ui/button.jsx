"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-xl text-sm font-semibold ring-offset-background transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-900/40 hover:from-purple-500 hover:to-indigo-500 hover:shadow-purple-700/50",
        destructive:
          "bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-md shadow-rose-900/40 hover:from-rose-500 hover:to-red-500",
        outline:
          "border border-white/20 bg-white/5 backdrop-blur-md text-white hover:bg-white/15 hover:border-white/40",
        secondary:
          "bg-white/10 text-white hover:bg-white/20 backdrop-blur-sm border border-white/10",
        ghost: "text-white/80 hover:bg-white/10 hover:text-white",
        link: "text-purple-400 underline-offset-4 hover:underline",
        gold: "bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-purple-950 font-bold shadow-lg shadow-yellow-500/30 hover:from-amber-300 hover:to-yellow-400 hover:shadow-yellow-500/50",
        emerald: "bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold shadow-lg shadow-emerald-900/40 hover:from-emerald-400 hover:to-teal-500",
        cyan: "bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold shadow-lg shadow-cyan-900/40 hover:from-cyan-400 hover:to-blue-500",
        rose: "bg-gradient-to-r from-[#D80050] to-rose-600 text-white font-bold shadow-lg shadow-rose-900/40 hover:opacity-95",
        clayPurple: "clay-btn clay-btn-purple text-white",
        clayGold: "clay-btn clay-btn-gold text-amber-950 font-black",
        clayEmerald: "clay-btn clay-btn-emerald text-white font-black",
        clayWhite: "clay-btn clay-btn-white text-purple-950 font-black",
        clayGhost: "clay-btn clay-btn-ghost text-white font-bold",
        light: "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 shadow-xs",
        indigo: "bg-indigo-600 text-white hover:bg-indigo-500 shadow-xs",
      },
      size: {
        default: "h-11 px-5 py-2.5",
        sm: "h-9 rounded-lg px-3.5 text-xs",
        lg: "h-12 rounded-2xl px-8 text-base",
        icon: "h-10 w-10 rounded-xl",
        pill: "h-11 px-6 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Button = React.forwardRef(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
