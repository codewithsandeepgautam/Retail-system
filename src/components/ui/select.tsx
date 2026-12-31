import * as React from "react";
import { cn } from "@/lib/cn";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-[6px] border border-[#d6dce6] bg-white px-3 py-2 text-sm text-[#182233] transition-colors disabled:cursor-not-allowed disabled:bg-[#f4f6f9] focus-visible:border-[#3652b3] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#3652b3]/20",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";
