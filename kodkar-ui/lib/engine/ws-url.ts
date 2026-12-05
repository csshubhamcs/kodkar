/**
 * Build a WebSocket URL for the Kodkar backend.
 *
 * Resolution order:
 *   1. NEXT_PUBLIC_KODKAR_API_URL — explicit override (production builds bake this in).
 *      Accepts either ws:/wss: or http:/https: (auto-converted).
 *   2. Local-dev shortcut — when frontend is on localhost:7001, route to localhost:7070
 *      (matches the layout produced by `make start`).
 *   3. Same-origin fallback — for setups that proxy WebSockets through the frontend host.
 */
export function wsUrl(path: string): string {
  const override = process.env.NEXT_PUBLIC_KODKAR_API_URL;
  if (override) {
    const base = override
      .replace(/^https:/, "wss:")
      .replace(/^http:/, "ws:")
      .replace(/\/+$/, "");
    return `${base}${path}`;
  }

  // Local dev: frontend :7001 or :3000 (Next.js) → backend :7070 (Spring Boot)
  if (
    typeof window !== "undefined" &&
    window.location.hostname === "localhost" &&
    (window.location.port === "7001" || window.location.port === "3000")
  ) {
    return `ws://localhost:7070${path}`;
  }

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${path}`;
}
