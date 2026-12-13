"use client";

import * as React from "react";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const spinnerVariants = cva(
  "inline-block animate-spin rounded-full border-solid border-current border-r-transparent align-[-0.125em] motion-reduce:animate-[spin_1.5s_linear_infinite]",
  {
    variants: {
      variant: {
        default: "text-purple-400 border-purple-400/30 border-t-purple-400",
        gold: "text-amber-400 border-amber-400/30 border-t-amber-400",
        emerald: "text-emerald-400 border-emerald-400/30 border-t-emerald-400",
        cyan: "text-cyan-400 border-cyan-400/30 border-t-cyan-400",
        white: "text-white border-white/30 border-t-white",
        danger: "text-rose-500 border-rose-500/30 border-t-rose-500",
      },
      size: {
        sm: "h-4 w-4 border-2",
        default: "h-6 w-6 border-2",
        md: "h-8 w-8 border-[3px]",
        lg: "h-10 w-10 border-4",
        xl: "h-12 w-12 border-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Spinner = ({
  animation = "border",
  variant = "default",
  size = "default",
  className,
  as: Component = "span",
  role = "status",
  children,
  ...props
}) => {
  // Normalize react-bootstrap size props like size="sm"
  const normalizedSize = size === "sm" ? "sm" : size === "lg" ? "lg" : size || "default";
  const normalizedVariant = variant === "primary" ? "default" : variant === "light" ? "white" : variant;

  return (
    <Component
      role={role}
      className={cn(spinnerVariants({ variant: normalizedVariant, size: normalizedSize }), className)}
      {...props}
    >
      <span className="sr-only">{children || "Loading..."}</span>
    </Component>
  );
};

export { Spinner, spinnerVariants };
