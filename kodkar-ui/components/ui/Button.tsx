import Link from "next/link";
import { cn } from "@/lib/utils";

type Variant = "brand" | "primary" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";

/* Filled variants carry an inner top rim so they read as lit from above. Press
   is a 1px optical nudge, never a scale transform — buttons in a developer
   tool should feel like keys, not like balloons. */
const VARIANTS: Record<Variant, string> = {
  brand:
    "bg-brand-solid text-brand-fg border border-brand-solid " +
    "shadow-[var(--edge-top-inverse),var(--shadow-sm)] " +
    "hover:bg-brand-hover hover:border-brand-hover " +
    "active:translate-y-px active:shadow-[var(--shadow-xs)]",
  primary:
    "bg-primary text-primary-fg border border-primary " +
    "shadow-[var(--edge-top-inverse),var(--shadow-sm)] " +
    "hover:bg-primary-hover hover:border-primary-hover " +
    "active:translate-y-px active:shadow-[var(--shadow-xs)]",
  secondary:
    "bg-surface text-fg border border-line-strong raised-sm " +
    "hover:bg-surface-2 active:translate-y-px active:shadow-none",
  ghost:
    "bg-transparent text-fg-muted border border-transparent " +
    "hover:bg-surface-2 hover:text-fg",
};

const SIZES: Record<Size, string> = {
  sm: "h-8 px-3 text-sm gap-1.5 rounded-sm",
  md: "h-9 px-4 text-base gap-2 rounded-md",
  lg: "h-11 px-5 text-body gap-2 rounded-md",
};

const BASE =
  "inline-flex items-center justify-center font-medium whitespace-nowrap cursor-pointer " +
  "transition-[background-color,border-color,box-shadow,transform,color] duration-150 " +
  "ease-[var(--ease-out)] select-none " +
  "disabled:pointer-events-none disabled:opacity-50";

interface CommonProps {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: React.ReactNode;
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: CommonProps & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={cn(BASE, VARIANTS[variant], SIZES[size], className)} {...props} />;
}

export function ButtonLink({
  variant = "secondary",
  size = "md",
  className,
  href,
  ...props
}: CommonProps & { href: string } & Omit<React.ComponentProps<typeof Link>, "href" | "className">) {
  return (
    <Link href={href} className={cn(BASE, VARIANTS[variant], SIZES[size], className)} {...props} />
  );
}

/** Square, icon-only button. `label` is required — it becomes the accessible name. */
export function IconButton({
  label,
  className,
  size = "md",
  ...props
}: {
  label: string;
  size?: "sm" | "md";
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        BASE,
        "rounded-md border border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg",
        size === "sm" ? "h-8 w-8" : "h-9 w-9",
        className,
      )}
      {...props}
    />
  );
}
