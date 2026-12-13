"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const Card = React.forwardRef(({ className, variant = "glass", ...props }, ref) => {
  const variantStyles = {
    glass: "bg-white/10 backdrop-blur-md border border-white/15 shadow-xl shadow-purple-950/20",
    darkGlass: "bg-[#180838]/85 backdrop-blur-lg border border-purple-500/20 shadow-2xl",
    gold: "bg-gradient-to-b from-[#2e1c05]/90 to-[#180838]/90 border border-amber-400/40 shadow-gold",
    emerald: "bg-gradient-to-b from-[#062916]/90 to-[#180838]/90 border border-emerald-400/40 shadow-emerald",
    cyan: "bg-gradient-to-b from-[#061e38]/90 to-[#180838]/90 border border-cyan-400/40 shadow-cyan",
    solid: "bg-[#1f0b42] border border-white/10 shadow-lg",
    clay: "clay-card-white text-slate-900",
    clayWhite: "clay-card-white text-slate-900",
    clayDark: "clay-card-dark text-white",
    clayGold: "clay-card-gold text-amber-950",
    clayPurple: "clay-card-purple text-white",
    light: "bg-white border border-slate-200/80 shadow-xs text-slate-900",
  };

  return (
    <div
      ref={ref}
      className={cn(
        "rounded-2xl text-white transition-all duration-200",
        variantStyles[variant] || variantStyles.glass,
        className
      )}
      {...props}
    />
  );
});
Card.displayName = "Card";

const CardHeader = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex flex-col space-y-1.5 p-5 pb-3", className)}
    {...props}
  />
));
CardHeader.displayName = "CardHeader";

const CardTitle = React.forwardRef(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn(
      "text-lg font-bold leading-tight tracking-tight text-white",
      className
    )}
    {...props}
  />
));
CardTitle.displayName = "CardTitle";

const CardDescription = React.forwardRef(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("text-xs text-white/70", className)}
    {...props}
  />
));
CardDescription.displayName = "CardDescription";

const CardContent = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("p-5 pt-0", className)} {...props} />
));
CardContent.displayName = "CardContent";

const CardFooter = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex items-center p-5 pt-0", className)}
    {...props}
  />
));
CardFooter.displayName = "CardFooter";

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent };
