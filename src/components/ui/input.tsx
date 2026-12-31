import * as React from "react";
import { cn } from "@/lib/cn";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = "text", ...props }, ref) => {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        "flex h-10 w-full rounded-[6px] border border-[#d6dce6] bg-white px-3 py-2 text-sm text-[#182233] placeholder:text-[#8692a6] transition-colors disabled:cursor-not-allowed disabled:bg-[#f4f6f9] disabled:text-[#64748b] focus-visible:border-[#3652b3] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#3652b3]/20",
        className,
      )}
      {...props}
    />
  );
});
Input.displayName = "Input";
