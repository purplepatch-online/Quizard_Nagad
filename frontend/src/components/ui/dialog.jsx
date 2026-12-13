"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    data-popup-overlay=""
    className={cn(
      "fixed inset-0 z-[1100] bg-slate-900/60 backdrop-blur-sm ",
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const DialogContent = React.forwardRef(
  ({ className, children, showCloseButton = true, ...props }, ref) => (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          "!fixed !left-1/2 !top-1/2 !-translate-x-1/2 !-translate-y-1/2 z-[1101] grid w-full max-w-[420px] max-h-[90dvh] overflow-y-auto gap-4 border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl rounded-3xl",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none disabled:pointer-events-none">
            <X className="h-5 w-5" />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
);
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }) => (
  <div
    className={cn(
      "flex flex-col space-y-1.5 text-center sm:text-left pb-2 border-b border-slate-100",
      className
    )}
    {...props}
  />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 pt-2 border-t border-slate-100",
      className
    )}
    {...props}
  />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-bold leading-none tracking-tight text-slate-900",
      className
    )}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-slate-500", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

/**
 * Bootstrap Modal Drop-in Compatibility Component
 * Allows existing modals (<Modal show={...} onHide={...} centered ...>) to work smoothly
 * with shadcn UI under the hood without DOM prop leakage.
 */
const Modal = ({ 
  show, 
  onHide, 
  children, 
  className, 
  dialogClassName, 
  contentClassName,
  centered, 
  size, 
  backdrop,
  keyboard,
  animation,
  ...props 
}) => {
  return (
    <Dialog open={show} onOpenChange={(open) => !open && onHide && onHide()}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          className={cn(
            "fixed left-[50%] top-[50%] z-[1101] w-[92vw] max-w-[420px] max-h-[92dvh] min-h-0 overflow-y-auto overscroll-contain [touch-action:pan-y] [-webkit-overflow-scrolling:touch] translate-x-[-50%] translate-y-[-50%] border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl rounded-3xl focus:outline-none",
            size === "lg" && "max-w-[540px]",
            size === "sm" && "max-w-[340px]",
            dialogClassName,
            contentClassName,
            className
          )}
          aria-describedby={undefined}
          {...props}
        >
          <DialogPrimitive.Title className="sr-only">Modal Dialog</DialogPrimitive.Title>
          {children}
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
};

Modal.Header = function ModalHeader({ children, closeButton, onHide, className, ...props }) {
  return (
    <div className={cn("flex items-center justify-between pb-3 border-b border-slate-100", className)} {...props}>
      <div className="flex-1">{children}</div>
      {closeButton && (
        <DialogPrimitive.Close
          type="button"
          className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900"
          onClick={onHide}
        >
          <X className="h-5 w-5" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      )}
    </div>
  );
};

Modal.Title = function ModalTitle({ children, className, ...props }) {
  return (
    <h3 className={cn("text-lg font-bold text-slate-900 tracking-wide", className)} {...props}>
      {children}
    </h3>
  );
};

Modal.Body = function ModalBody({ children, className, ...props }) {
  return <div className={cn("py-4 text-slate-700", className)} {...props}>{children}</div>;
};

Modal.Footer = function ModalFooter({ children, className, ...props }) {
  return (
    <div className={cn("flex items-center justify-end gap-2 pt-3 border-t border-slate-100", className)} {...props}>
      {children}
    </div>
  );
};

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
  Modal,
};
