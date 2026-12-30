import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 min-h-[44px] px-4 py-2 select-none",
  {
    variants: {
      variant: {
        default: "bg-plum text-white hover:bg-plum-hover shadow-sm",
        teal: "bg-teal text-white hover:bg-teal-hover shadow-sm",
        outline:
          "border border-warm-border bg-white text-warm-text hover:bg-warm-subtle",
        ghost: "text-warm-text hover:bg-warm-subtle",
        danger: "bg-red-700 text-white hover:bg-red-800 shadow-sm",
        soft: "bg-plum-soft text-plum hover:bg-plum-border/60",
      },
      size: {
        default: "min-h-[44px] px-4",
        sm: "min-h-[38px] px-3 text-xs",
        lg: "min-h-[48px] px-6 text-base",
        icon: "h-11 w-11 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, children, disabled, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  ),
);
Button.displayName = "Button";
