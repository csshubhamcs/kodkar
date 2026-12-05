import { createElement } from "react";
import {
  ArrowRightLeft,
  Braces,
  CircleQuestionMark,
  CircleSlash,
  CornerDownLeft,
  GitBranch,
  GitFork,
  Hash,
  type LucideIcon,
  MessageSquare,
  Repeat,
  RotateCw,
  SquareDashed,
  SquareFunction,
  StepForward,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";

/**
 * `kodkar-lang-config.json` names icons using the Material Symbols vocabulary —
 * that file is the backend's source of truth and is shared with the LSP, so the
 * frontend maps those names onto Lucide components rather than editing the
 * config. Adding a keyword only needs a new entry here if it introduces an icon
 * name we haven't mapped yet.
 */
const ICONS: Record<string, LucideIcon> = {
  alt_route: GitFork,
  arrow_range: ArrowRightLeft,
  call_split: GitBranch,
  chat: MessageSquare,
  circle: CircleSlash,
  fork_right: GitFork,
  functions: SquareFunction,
  help: CircleQuestionMark,
  key: Braces,
  keyboard_return: CornerDownLeft,
  loop: Repeat,
  numbers: Hash,
  replay: RotateCw,
  stairs: StepForward,
  toggle_off: ToggleLeft,
  toggle_on: ToggleRight,
};

/**
 * Renders the icon for a config icon name, falling back to a neutral glyph.
 * Icons here are always decorative — the keyword text next to them carries the
 * meaning — so they are hidden from assistive technology.
 */
export function KeywordIcon({ name, className }: { name: string; className?: string }) {
  return createElement(ICONS[name] ?? SquareDashed, { className, "aria-hidden": true });
}
