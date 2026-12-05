import { ArrowRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import HeroEditorCard from "@/components/HeroEditorCard";
import KeywordLegend from "@/components/KeywordLegend";
import TranspilePanel from "@/components/TranspilePanel";
import { ButtonLink } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui";
import { CAPABILITIES, HERO_OUTPUT, HERO_SOURCE } from "@/lib/homepage-data";

export default function Home() {
  return (
    <>
      <Navbar />

      <main className="flex-1">
        {/* ── Hero ──────────────────────────────────────────────────────────
            The promise is one sentence long: you write in Hindi, and it runs.
            Nothing above the fold names a target, a compiler or a runtime —
            what Kodkar emits is a fact about the toolchain, not about the
            language, and a reader deciding whether to try it does not need it.

            Depth on this screen comes entirely from the card on the right,
            which is a real object in perspective. There is no background
            texture behind it; a dot grid is the house style of every cloud
            console on earth and says nothing about this one. */}
        <section className="border-b border-line">
          <div className="mx-auto grid max-w-shell gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.02fr_1fr] lg:items-center lg:gap-16 lg:py-24">
            <div className="rise">
              <Eyebrow>Hinglish mein coding</Eyebrow>

              <h1 className="mt-4 text-display font-semibold tracking-[-0.03em] text-balance text-fg">
                Hindi mein socho.
                <br />
                <span className="text-brand">Code</span> mein likho.
              </h1>

              <p className="mt-5 max-w-prose text-lead text-fg-muted">
                Kodkar ke keywords koi naye shabd nahi hain —{" "}
                <em className="not-italic text-fg">boldo</em>,{" "}
                <em className="not-italic text-fg">manlo</em>,{" "}
                <em className="not-italic text-fg">yadi</em> roz bolte ho. Likho, Run dabao,
                chal gaya.
              </p>

              <p className="mt-3 max-w-prose text-base text-fg-subtle">
                The keywords are ordinary Hindi verbs. You write in Hindi, and it runs — in
                the browser tab you already have open.
              </p>

              <div className="mt-8">
                <ButtonLink href="/playground" variant="brand" size="lg">
                  Playground kholo
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </ButtonLink>
              </div>
            </div>

            {/* The program is above the fold on purpose: on a language's front
                page the code is the argument and everything else is a caption
                for it. Here it is also the only place the page spends motion. */}
            <div className="rise lg:w-full lg:justify-self-end">
              <HeroEditorCard
                code={HERO_SOURCE}
                filename="namaste.kod"
                output={HERO_OUTPUT}
                playgroundHref={`/playground?code=${encodeURIComponent(HERO_SOURCE)}`}
              />
            </div>
          </div>
        </section>

        {/* ── What you get ──────────────────────────────────────────────────
            Promoted directly under the hero: the first question after "what is
            it" is "what does it give me". Each card is a low, raised plane —
            the same physicality as the hero card, at a tenth of the strength. */}
        <section className="border-b border-line">
          <div className="mx-auto max-w-shell px-4 py-16 sm:px-6 lg:py-20">
            <div className="mb-8 max-w-prose">
              <Eyebrow>What you get</Eyebrow>
              <h2 className="mt-3 text-h2 font-semibold tracking-tight text-balance text-fg">
                Ek chhoti bhasha, poora toolchain.
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {CAPABILITIES.map((c) => (
                <div
                  key={c.title}
                  className="raised-sm rounded-lg border border-line bg-surface p-5"
                >
                  <h3 className="text-h4 font-semibold tracking-tight text-fg">{c.title}</h3>
                  <p className="mt-2 text-base text-fg-muted">{c.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── The language, entire ──────────────────────────────────────────
            No count anywhere. The list is the useful thing and the language is
            going to grow; a number printed on the homepage only ever becomes
            wrong. */}
        <section className="border-b border-line">
          <div className="mx-auto max-w-shell px-4 py-16 sm:px-6 lg:py-20">
            <div className="mb-8 max-w-prose">
              <Eyebrow>Keywords</Eyebrow>
              <h2 className="mt-3 text-h2 font-semibold tracking-tight text-balance text-fg">
                Jo bolte ho, wahi likhte ho.
              </h2>
              <p className="mt-3 text-body text-fg-muted">
                Har keyword ek aam Hindi shabd hai. Yahan teeno dikh rahe hain — jaise type
                karte ho, jaise likha jaata hai, aur uska seedha matlab.
              </p>
            </div>

            <KeywordLegend />

            <p className="mt-4 text-xs text-fg-subtle">
              Kisi bhi keyword par click karke uska tutorial kholo.
            </p>
          </div>
        </section>

        {/* ── Under the hood ────────────────────────────────────────────────
            The dual-target story, demoted to where it belongs: a detail for the
            reader who scrolled looking for it. It is a capability of the
            product, not a line in the pitch. */}
        <section className="border-b border-line bg-surface-2/40">
          <div className="mx-auto max-w-shell px-4 py-16 sm:px-6 lg:py-20">
            <div className="mb-8 max-w-prose">
              <Eyebrow>Under the hood</Eyebrow>
              <h2 className="mt-3 text-h2 font-semibold tracking-tight text-balance text-fg">
                Andar kya ho raha hai.
              </h2>
              <p className="mt-3 text-body text-fg-muted">
                Likhne ke liye ye jaanna zaroori nahi — par agar poochhoge to jawab yeh hai.
                Kodkar ek real compiler hai, aur jo code nikalta hai woh aisa hai jaise kisi
                insaan ne likha ho: inferred types, native operators, koi runtime wrapper
                nahi. Tab badal kar doosra target dekho.
              </p>
            </div>

            <TranspilePanel />
          </div>
        </section>

        {/* ── Close ─────────────────────────────────────────────────────── */}
        <section>
          <div className="mx-auto max-w-shell px-4 py-16 text-center sm:px-6 lg:py-24">
            <h2 className="mx-auto max-w-prose text-h1 font-semibold tracking-[-0.02em] text-balance text-fg">
              Pehla program likhne mein do minute lagenge.
            </h2>
            <p className="mx-auto mt-4 max-w-prose text-body text-fg-muted">
              Editor already has something in it. Change a word, press Run, see what happens.
            </p>
            <div className="mt-8 flex justify-center">
              <ButtonLink href="/playground" variant="brand" size="lg">
                Shuru karo
                <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
