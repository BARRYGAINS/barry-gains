import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-9 place-items-center rounded-xl bg-gradient-primary font-display text-sm font-bold text-primary-foreground shadow-glow",
        className,
      )}
      aria-hidden="true"
    >
      BG
    </span>
  );
}

export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn("font-display text-base font-bold tracking-tight", className)}>
      BARRY <span className="text-gradient">GAINS</span>
    </span>
  );
}
