import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { ThemeProvider, THEME_BOOT_SCRIPT } from "@/lib/theme-context";

/* ───────────────────────────────────────────────────────────────────────────
   One superfamily, three scripts.

   IBM Plex Sans and IBM Plex Sans Devanagari were drawn as companions — same
   skeleton, same weight axis, matched metrics — so a Hinglish line like
   `boldo — बोल दो` sits on one baseline instead of looking like two fonts
   shoved together. Plex Mono completes it for code. It is also the right
   register for the product: Plex reads as an engineering institution's
   typeface, which is the half of "coding, but fun" that has to stay credible.

   Self-hosted through next/font rather than a <link> to Google: no render-
   blocking third-party stylesheet, no layout shift (Next generates matched
   fallback metrics), and no request leaving the visitor's browser.
   ─────────────────────────────────────────────────────────────────────────── */

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-plex-sans",
});

const plexDevanagari = IBM_Plex_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-plex-devanagari",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: {
    default: "Kodkar — Hinglish mein code likho",
    template: "%s — Kodkar",
  },
  description:
    "Kodkar is a programming language whose keywords are ordinary Hindi verbs. Write boldo, manlo and yadi; run it as Java or JavaScript, right in the browser.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf7f0" },
    { media: "(prefers-color-scheme: dark)", color: "#14110e" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${plexSans.variable} ${plexDevanagari.variable} ${plexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Resolve the theme before the first paint. Without this the page
            paints dark and then snaps to light for everyone who chose light. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
