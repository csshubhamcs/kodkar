# Kodkar

A Hinglish programming language. Write it once — it runs as Java or JavaScript.

```
kaam namaste(naam) {
  yadi (naam == "Duniya") {
    boldo("Namaste Duniya!")
  } anyatha {
    boldo("Hello " + naam)
  }
}

namaste("Duniya")
```

**Kodkar** (कोडकार) = *kod* + *-kar*, the Hindi suffix for "one who does" —
as in *kalākar* (artist) and *patrakār* (journalist). So: **one who codes.**

🌐 [kodkar.shubhamsinghrajput.com](https://kodkar.shubhamsinghrajput.com)

---

## Run it

```bash
make setup     # first time only
make start     # both services; open http://localhost:7001
```

`make help` lists everything else.

**Needs:** Java 25 JDK (not a JRE) · Node 20+

> One JDK is enough. Earlier versions of this project needed a second, older JDK
> because Xtext's code generator couldn't read Java 25 class files; Xtext 2.43
> fixed that, and the pin is gone. Codegen, compile, test and run all happen on 25.

---

## Keywords

| Kodkar | Meaning | Does |
|--------|---------|------|
| `manlo` | "let's assume" | Declare a variable (reassign with plain `name = value`) |
| `boldo` | "say it" | Print |
| `pucho` | "ask" | Read input — returns text, wrap in `num()` for math |
| `num` | "number" | Text → number (`num("5")` → 5, `num("abc")` → 0) |
| `yadi` / `nahito` / `anyatha` | if / else if / else | Conditionals |
| `jabtak` | "as long as" | While loop |
| `chalao` / `se` / `badha` | "run" / "from" / "step" | For loop — `chalao i = 1 se 10 { … }` |
| `kaam` | "task" | Function |
| `wapas` | "return" | Return |
| `sach` / `jhoot` / `khali` | true / false / null | Literals |

Files end in `.kod`. 125 example programs live in `kodkar-dsl/corpus/`.

---

## Layout

```
kodkar-dsl/     Java · Xtext · Spring Boot   → :7070   compiler + language server
kodkar-ui/      Next.js · Monaco             → :7001   playground, docs, editor
tests/          parity harness (runs both targets, diffs stdout)
.github/        one workflow: test → build two images → release
```

Two projects, two Docker images, one pipeline. Each project has its own
`Dockerfile` and builds independently; nothing is shared at runtime except two
WebSocket endpoints.

---

## How it works

**One grammar. One parser. Two code generators.**

```
Browser (:7001)                      Server (:7070)
┌──────────────────┐                 ┌──────────────────────────────────┐
│ Monaco editor    │ ──── /ws ─────▶ │ Kodkar.xtext → parser → AST      │
│ sandboxed iframe │ ◀─── output ─── │   ├─ JavaEmitter → javac → run   │
│ LSP client       │ ◀─ /ws/lsp ───▶ │   └─ JsEmitter   → JS ──────────▶│
└──────────────────┘                 └──────────────────────────────────┘
```

The browser never parses Kodkar. It sends source over one WebSocket and picks a
target:

- **`java`** — Xtext → `JavaEmitter` → in-memory `javac` → a forked JVM capped at
  128 MB / 30 s. stdout streams back as it's produced.
- **`js`** — Xtext → `JsEmitter` → JavaScript source, returned to the browser and
  run in a sandboxed `<iframe srcdoc>`. Never `eval`. Interactive `pucho()` stays
  client-side via `postMessage`.

The same socket carries LSP, so hover, completion and diagnostics work in the
editor.

`Kodkar.xtext` is the single source of truth. `scripts/check-keyword-drift.mjs`
fails the frontend build if the keyword list ever diverges from the grammar.

---

## Releases

Push to the default branch. That's the whole workflow.

`.github/workflows/release.yml` then:

1. **runs everything** — JUnit, eslint, both builds, and the parity harness
   against a live server. Nothing is published if any of it fails.
2. reads the highest `vX.Y.Z` git tag and computes the next version —
   **first release is `1.0.0`**, then `1.0.1`, `1.0.2`, …
3. builds both Docker images in parallel and pushes them to GHCR
4. tags the repo and cuts a GitHub Release

Pull requests run step 1 only — test, never publish.

```
ghcr.io/<owner>/<repo>-dsl:1.0.1   ghcr.io/<owner>/<repo>-dsl:1.0   …:latest
ghcr.io/<owner>/<repo>-ui:1.0.1    ghcr.io/<owner>/<repo>-ui:1.0    …:latest
```

Bumping defaults to **patch**. Put `#minor` or `#major` anywhere in the commit
message to go higher, or run the workflow manually and choose. Check what's next
before pushing:

```bash
make version     # → "no tags yet -> next release is 1.0.0"
```

No secrets to configure — `GITHUB_TOKEN` already has rights to push to GHCR.

---

## Deploy

Everything ships as **two images**, plus a proxy in front of them:

```
ghcr.io/<owner>/<repo>-dsl:1.0.0    compiler + language server (7070, internal)
ghcr.io/<owner>/<repo>-ui:1.0.0     playground + docs          (7001, internal)
caddy:2-alpine                      TLS + routing              (80/443, public)
```

### The whole deploy — no clone, no build

GitHub builds the images. The server only pulls them. Nothing is compiled there,
and the repository is never checked out.

```bash
# on the server — one file, one variable
curl -fsSLO https://github.com/<you>/<repo>/releases/latest/download/docker-compose.prod.yml

export KODKAR_DOMAIN=kodkar.example.com
docker compose -f docker-compose.prod.yml up -d
```

That is the entire deployment. The release pipeline writes the image name and
version **into** that file before attaching it, so `KODKAR_IMAGE` and
`KODKAR_TAG` are already filled in — `KODKAR_DOMAIN` is the only thing you set.
The Caddy config is inlined in the same file, so there is no second file to copy.

Caddy then obtains a Let's Encrypt certificate on its own, redirects http to
https, and renews without being asked.

**Upgrading** is the same two commands against a newer release, or just:

```bash
KODKAR_TAG=1.0.4 docker compose -f docker-compose.prod.yml up -d
```

**Private images?** `echo $GITHUB_TOKEN | docker login ghcr.io -u <you> --password-stdin` first.

> Requires Docker Compose **v2.23+** on the server (`docker compose version`) —
> that is what supports the inlined config. If yours is older, either upgrade it
> or keep a `Caddyfile` next to the compose file and mount it as a volume.

### How the pieces talk

```
                    Internet
                       │  :443
        ┌────────── caddy ──────────┐        the ONLY container with public ports
        │   kodkar.example.com      │
        └──┬─────────────────────┬──┘
     /ws   │                     │   /
     /ws/lsp                     │
           ▼                     ▼
    ┌─────────────┐       ┌─────────────┐
    │ kodkar-dsl  │◀──────│  kodkar-ui  │    network: kodkar (internal)
    │    :7070    │ /api  │    :7001    │    neither publishes a port
    └─────────────┘       └─────────────┘
```

**One domain is enough, and the backend needs no public URL of its own.** But it
does have to be reachable *through* that domain, and this is the part that trips
people up:

- **UI → backend, server-side.** Purely internal: `http://kodkar-dsl:7070` over
  the Docker network. Never leaves the host.
- **Browser → backend.** The browser opens the compile/LSP WebSocket **itself**,
  so it cannot use an internal address. It opens `wss://kodkar.example.com/ws`
  — the same domain the page came from — and Caddy forwards `/ws*` to the
  compiler. That is why the proxy rule exists, and why `/ws` must be matched
  *before* `/`.

So the compiler is exposed, but only at one path, on one domain, behind TLS —
never as a directly reachable host and port. This is the standard arrangement
(nginx, Caddy and Traefik all do it) and it buys you one certificate, no CORS,
and one image that works on any domain.

> The alternative — a second domain like `api.example.com` — means a second
> certificate, CORS, and rebuilding the UI image whenever the host changes,
> because `NEXT_PUBLIC_*` values are baked in at **build** time. Only do it if
> the two services must live on different machines.

### Oracle Cloud, specifically

Two firewalls, and forgetting the second one is the classic wasted afternoon:

```bash
# 1. VCN security list / NSG — open 80 and 443 ingress from 0.0.0.0/0
#    (Console → Networking → your VCN → Security Lists)

# 2. the instance's own firewall, which Oracle images enable by default
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80  -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save        # Ubuntu
# Oracle Linux:  sudo firewall-cmd --permanent --add-service={http,https} && sudo firewall-cmd --reload
```

Then `docker compose -f docker-compose.prod.yml logs caddy` should show a
certificate being issued. If it retries forever, port 80 is still blocked.

An **Ampere A1** shape (4 OCPU / 24 GB, free tier) is comfortable. On a smaller
1 GB VM, cap the compiler:

```bash
export KODKAR_MAX_CONCURRENT_RUNS=2 KODKAR_DSL_MEMORY=768m
```

### Sizing and limits

| knob | default | why |
|------|---------|-----|
| `KODKAR_MAX_CONCURRENT_RUNS` | `8` | Each run forks a JVM (~128 MB + a core). This bounds memory; over it, requests queue, then get "server is busy". |
| `KODKAR_DSL_MEMORY` | `3g` | Hard ceiling for the compiler container. |
| `KODKAR_ALLOWED_ORIGINS` | your domain | Set automatically from `KODKAR_DOMAIN`. Stops another website opening a socket and spending your CPU. |

`kodkar-dsl` must stay at **one replica** — it holds per-session state for
interactive `pucho()` prompts. `kodkar-ui` is stateless; scale it freely.

### The two compose files, in one line each

| file | what it does | where it runs |
|------|--------------|---------------|
| `docker-compose.yml` | **builds** from source, publishes ports directly, no proxy | your machine — `make up` |
| `docker-compose.prod.yml` | **pulls** published images, adds Caddy, exposes only 80/443 | the server — downloaded from the release |

Same app, opposite jobs: one answers "does my Dockerfile still work", the other
answers "serve this to the internet safely". `make start` is neither — it runs
from source with no Docker at all, which is what you want while writing code.

The prod file is committed here so it is reviewable, but the copy you actually
deploy is the one attached to each GitHub Release, with the image name and
version already substituted in. `make release` runs it from a local checkout if
you happen to have one; the server does not need one.

---

## Tests

Two layers, and they check different things.

```bash
make test        # JUnit -- no server needed
```

Every program in `kodkar-dsl/corpus/` must parse, its Java must compile under
`javac`, and its JavaScript must contain no `/* unknown */` (an emitter gap).
This proves each target **compiles**. It does not run anything.

```bash
make start       # in one terminal
make parity      # in another
```

The parity harness (`tests/parity.mjs`) is the one that matters: it drives the
real `/ws` endpoint, **runs** the emitted JavaScript on node, **runs** the
emitted Java through `javac` and a forked JVM, and diffs the two stdouts.
Divergence fails the run. This is the only check that proves the two targets
*mean the same thing* rather than merely both building.

Currently **125/125 agree**. Zero dependencies -- Node 22+ has a built-in
WebSocket, so there is nothing to install.

---

## Notes

- `kodkar-dsl/src-gen/` and `model/` are generated from `Kodkar.xtext` on every
  build — don't edit them, don't commit them.
- `kodkar-ui/lib/generated/` **is** committed on purpose. The frontend Docker
  build context excludes the backend, so it falls back to that copy.
- Don't scale `kodkar-dsl` past one replica without testing — it holds
  per-session state for interactive `pucho()` prompts.
- Concurrent runs are bounded. Each one forks a JVM (~128 MB, one core), so
  `KODKAR_MAX_CONCURRENT_RUNS` caps how many happen at once — default four per
  available core, which in a container follows the cgroup CPU limit. Over the cap
  requests queue, and past 20s they get a "server is busy" they can act on.
  Measured at 1000 simultaneous runs: all 1000 served, ~12s, peak 2.2 GB.
  Unbounded, the same test peaked at 4 GB and silently lost 71 results.
  Set it with the env var, **not** `JAVA_TOOL_OPTIONS` — the JVM passes that to
  every forked child, and each user program would print "Picked up
  JAVA_TOOL_OPTIONS: …" into its own output panel.
- `KODKAR_ALLOWED_ORIGINS` restricts which page origins may open `/ws`. It
  defaults to `*` so local development needs no setup, and the server logs a
  warning when it starts that way. `docker-compose.prod.yml` sets it to your
  domain. A browser cannot forge `Origin`, so this stops another website driving
  your compiler — it does nothing against a direct client like `curl`, which is
  what the concurrency cap is for.
- User programs run in a forked JVM capped at 128 MB / 30 s and restricted to
  `--limit-modules java.base`, which removes networking, JDBC and scripting from
  their reach. (The old `-Djava.security.manager=allow` flag was dropped: it only
  *permitted* a Security Manager that was never installed, and since JEP 486 it
  stops Java 24+ from starting at all.)
