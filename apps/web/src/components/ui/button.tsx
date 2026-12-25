import { Slot } from "radix-ui";
import { cva } from "class-variance-authority";
import { cn } from "../../lib/utils";
import type { ComponentProps } from "react";
const variants = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-semibold text-sm transition hover:brightness-125 disabled:opacity-50",
  {
    variants: {
      secondary: {
        true: "border border-white/15 bg-white/5",
        false: "primary",
      },
    },
  },
);
export function Button({
  asChild,
  secondary = false,
  className,
  ...props
}: ComponentProps<"button"> & { asChild?: boolean; secondary?: boolean }) {
  const C = asChild ? Slot.Root : "button";
  return <C className={cn(variants({ secondary }), className)} {...props} />;
}
