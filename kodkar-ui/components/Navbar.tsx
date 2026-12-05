"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme-context";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { label: "Playground", href: "/playground" },
  { label: "Docs", href: "/docs" },
];

/**
 * The mark: four dots.
 *
 * A pulli kolam is drawn by first laying out a lattice of dots, then tracing a
 * single line around them. Four dots is the smallest lattice there is — and it
 * also reads as a code grid, a 2×2 matrix, a cursor. It carries the Indian
 * reference without a single ornamental curve, which is exactly the brief.
 */
function Mark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid h-6 w-6 shrink-0 place-items-center rounded-sm bg-brand-solid",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-brand-fg">
        <circle cx="5" cy="5" r="1.6" />
        <circle cx="11" cy="5" r="1.6" />
        <circle cx="5" cy="11" r="1.6" />
        <circle cx="11" cy="11" r="1.6" />
      </svg>
    </span>
  );
}

export default function Navbar() {
  const pathname = usePathname();
  const { theme, toggle } = useTheme();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg">
      {/* Full-bleed rather than held to the content shell. Centring the bar
          inside `max-w-shell` pushed the wordmark a long way inboard on a wide
          display — it read as floating rather than as the corner of the page.
          A fixed, modest gutter (16px, 20px from `sm`) puts the mark where the
          eye looks for it without shoving it against the glass. */}
      <div className="flex h-13 w-full items-center gap-2 px-4 sm:px-5">
        <Link
          href="/"
          className="mr-auto flex items-center gap-2.5 rounded-sm py-1 text-body font-semibold tracking-tight text-fg"
        >
          <Mark />
          kodkar
        </Link>

        <nav className="flex items-center">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-13 items-center px-2.5 text-base font-medium sm:px-3",
                  "transition-colors duration-150 ease-[var(--ease-out)]",
                  active ? "text-fg" : "text-fg-muted hover:text-fg",
                )}
              >
                {item.label}
                {/* Sits on the header's own border rather than above it, so the
                    active tab reads as a continuation of the rule. */}
                {active && (
                  <span
                    aria-hidden
                    className="absolute inset-x-2.5 -bottom-px h-0.5 rounded-full bg-brand-solid sm:inset-x-3"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={toggle}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          title={theme === "dark" ? "Light theme" : "Dark theme"}
          className="ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-transparent text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" aria-hidden />
          ) : (
            <Moon className="h-4 w-4" aria-hidden />
          )}
        </button>
      </div>
    </header>
  );
}
