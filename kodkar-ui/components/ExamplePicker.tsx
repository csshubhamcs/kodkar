"use client";

import { ChevronDown, ListTree } from "lucide-react";
import { exampleGroups, examples } from "@/lib/examples";

interface Props {
  onPick: (code: string) => void;
}

/**
 * The examples menu.
 *
 * A native `<select>` with `<optgroup>`s rather than a bespoke popover: there
 * are 125 examples across six syntax areas, and the platform control gives
 * keyboard navigation, type-ahead, and a usable full-screen picker on phones
 * for free. A hand-rolled menu would be worse at all three.
 */
export default function ExamplePicker({ onPick }: Props) {
  const groups = exampleGroups
    .map((g) => ({ ...g, items: examples.filter((e) => e.group === g.key) }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="relative flex min-w-0 items-center">
      <ListTree
        className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-fg-faint"
        aria-hidden
      />
      <select
        aria-label="Load an example"
        value=""
        onChange={(e) => {
          const picked = examples.find((ex) => ex.id === e.target.value);
          if (picked) onPick(picked.code);
          // Reset so the same example can be picked twice in a row.
          e.target.value = "";
        }}
        className="h-8 w-full min-w-0 cursor-pointer appearance-none rounded-sm border border-line-strong bg-surface py-0 pr-7 pl-8 text-xs font-medium text-fg transition-colors duration-150 hover:bg-surface-2 focus:border-brand focus:outline-none"
      >
        <option value="" disabled>
          Examples
        </option>
        {groups.map((g) => (
          <optgroup key={g.key} label={g.label}>
            {g.items.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-fg-faint"
        aria-hidden
      />
    </div>
  );
}
