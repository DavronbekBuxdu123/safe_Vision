import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const variants = cva("btn", {
  variants: { variant: { default: "", primary: "primary", icon: "iconbtn" } },
  defaultVariants: { variant: "default" },
});
export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> &
    VariantProps<typeof variants> & { asChild?: boolean }
>(({ asChild, variant, className, ...props }, ref) => {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      ref={ref}
      className={cn(variants({ variant }), className)}
      {...props}
    />
  );
});
Button.displayName = "Button";
