import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[6px] text-sm font-medium transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3652b3]",
  {
    variants: {
      variant: {
        default: "bg-[#3652b3] text-white hover:bg-[#2c4396]",
        secondary:
          "bg-[#f1f3f7] text-[#182233] border border-[#e3e7ee] hover:bg-[#e7ebf2]",
        outline:
          "bg-white text-[#182233] border border-[#d6dce6] hover:bg-[#f7f8fa]",
        ghost: "text-[#3f4d63] hover:bg-[#f1f3f7] hover:text-[#182233]",
        danger: "bg-[#b42318] text-white hover:bg-[#912018]",
        "danger-outline":
          "bg-white text-[#b42318] border border-[#f2c4c0] hover:bg-[#fef2f2]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-11 px-5",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = "button", ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
