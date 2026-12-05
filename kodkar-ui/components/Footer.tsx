import Link from "next/link";

const LINKS = [
  { label: "Playground", href: "/playground" },
  { label: "Keyword reference", href: "/docs" },
  { label: "Examples", href: "/docs#examples" },
];

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-line bg-bg">
      <div className="mx-auto flex max-w-shell flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:justify-between">
        <div className="max-w-sm">
          <p className="text-body font-semibold tracking-tight text-fg">kodkar</p>
          {/* The name is the thesis: kod + -kar, the Hindi agentive suffix that
              turns a thing into the person who does it — kalaakar, patrakar,
              kodkar. Worth saying out loud rather than leaving as an in-joke. */}
          <p className="mt-1.5 text-sm text-fg-muted">
            <span className="deva text-indigo">कोडकार</span>
            <span className="mx-1.5 text-fg-faint">·</span>
            one who makes code
          </p>
          {/* What Kodkar compiles to is answered on the homepage's "under the
              hood" section, by a reader who went looking for it. It is not the
              sign over the door. */}
          <p className="mt-3 text-sm text-fg-subtle">
            Hindi mein likho. Browser mein chalao.
          </p>
        </div>

        <nav className="flex flex-col gap-2.5" aria-label="Footer">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-sm text-fg-muted transition-colors duration-150 hover:text-fg"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-shell flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 text-xs text-fg-faint sm:px-6">
          <span>Kodkar — a Hinglish programming language</span>
          <span className="ml-auto font-mono">.kod</span>
        </div>
      </div>
    </footer>
  );
}
