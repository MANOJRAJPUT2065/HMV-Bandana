import { cn } from "@/lib/utils";

/** College crest shown next to the app name. */
export function HmvLogo({ className }: { className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}hmv-logo.png`}
      alt="Hans Raj Mahila Maha Vidyalaya logo"
      width={90}
      height={88}
      className={cn("h-10 w-10 shrink-0 object-contain", className)}
    />
  );
}
