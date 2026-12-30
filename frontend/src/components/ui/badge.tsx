import { cva, type VariantProps } from "class-variance-authority";
import { type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
  {
    variants: {
      variant: {
        plum: "bg-plum-soft text-plum border border-plum-border",
        teal: "bg-teal-soft text-teal-hover border border-teal-border",
        success: "bg-emerald-50 text-emerald-800 border border-emerald-200",
        warning: "bg-amber-50 text-amber-800 border border-amber-200",
        danger: "bg-red-50 text-red-800 border border-red-200",
        muted: "bg-warm-subtle text-warm-muted border border-warm-border",
      },
    },
    defaultVariants: {
      variant: "muted",
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function statusVariant(status?: string | null): BadgeProps["variant"] {
  switch (status) {
    case "APPROVED":
    case "RETURNED":
    case "RESOLVED":
    case "CLOSED":
    case "PRESENT":
    case "PAID":
    case "PICKED_UP":
    case "DELIVERED":
    case "COMPLETED":
    case "ALLOWED":
    case "CHECKED_OUT":
      return "success";
    case "READY":
    case "OUT":
    case "CHECKED_IN":
    case "ON_LEAVE":
    case "PREPARING":
    case "IN_PROGRESS":
    case "ACKNOWLEDGED":
      return "teal";
    case "PENDING":
    case "REQUESTED":
    case "PLACED":
    case "BOOKED":
    case "MEDIUM":
      return "warning";
    case "OPEN":
    case "LATE":
    case "ABSENT":
    case "REJECTED":
    case "REFUSED":
    case "DENIED":
    case "REOPENED":
    case "HIGH":
    case "NO_SHOW":
      return "danger";
    case "CANCELLED":
    case "LOW":
    default:
      return "muted";
  }
}
