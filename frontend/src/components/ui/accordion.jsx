"use client";

import * as React from "react";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const AccordionRoot = AccordionPrimitive.Root;

const AccordionItem = React.forwardRef(({ className, ...props }, ref) => (
  <AccordionPrimitive.Item
    ref={ref}
    className={cn(
      "border-b border-white/10 overflow-hidden first:rounded-t-2xl last:rounded-b-2xl last:border-b-0",
      className
    )}
    {...props}
  />
));
AccordionItem.displayName = "AccordionItem";

const AccordionTrigger = React.forwardRef(
  ({ className, children, ...props }, ref) => (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        ref={ref}
        className={cn(
          "flex flex-1 items-center justify-between py-4 px-4 font-semibold text-white transition-all hover:bg-white/5 [&[data-state=open]>svg]:rotate-180",
          className
        )}
        {...props}
      >
        {children}
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200 text-white/70" />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  )
);
AccordionTrigger.displayName = AccordionPrimitive.Trigger.displayName;

const AccordionContent = React.forwardRef(
  ({ className, children, ...props }, ref) => (
    <AccordionPrimitive.Content
      ref={ref}
      className="overflow-hidden text-sm text-white/80 transition-all data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down"
      {...props}
    >
      <div className={cn("pb-4 pt-0 px-4", className)}>{children}</div>
    </AccordionPrimitive.Content>
  )
);
AccordionContent.displayName = AccordionPrimitive.Content.displayName;

/**
 * Bootstrap Accordion Drop-in Compatibility Component
 */
const Accordion = ({ defaultActiveKey, activeKey, onSelect, children, className, ...props }) => {
  return (
    <AccordionRoot
      type="single"
      collapsible
      defaultValue={defaultActiveKey ? String(defaultActiveKey) : undefined}
      value={activeKey ? String(activeKey) : undefined}
      onValueChange={onSelect}
      className={cn("w-full rounded-2xl border border-white/15 bg-white/5 backdrop-blur-md divide-y divide-white/10", className)}
      {...props}
    >
      {children}
    </AccordionRoot>
  );
};

Accordion.Item = function AccordionItemWrapper({ eventKey, children, className, ...props }) {
  return (
    <AccordionItem value={String(eventKey)} className={className} {...props}>
      {children}
    </AccordionItem>
  );
};

Accordion.Header = function AccordionHeaderWrapper({ children, className, ...props }) {
  return (
    <AccordionTrigger className={className} {...props}>
      {children}
    </AccordionTrigger>
  );
};

Accordion.Body = function AccordionBodyWrapper({ children, className, ...props }) {
  return (
    <AccordionContent className={className} {...props}>
      {children}
    </AccordionContent>
  );
};

export {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
};
