.PHONY: help setup start stop restart dsl ui build test parity docker up down logs clean version release

BACKEND_PORT  := 7070
FRONTEND_PORT := 7001

help:
	@echo "Kodkar"
	@echo ""
	@echo "  make setup     install dependencies (first time only)"
	@echo "  make start     run BOTH — dsl on :$(BACKEND_PORT), ui on :$(FRONTEND_PORT)"
	@echo "  make stop      free both ports"
	@echo "  make restart   stop then start"
	@echo ""
	@echo "  make dsl       run the backend only"
	@echo "  make ui        run the frontend only"
	@echo "  make build     compile both"
	@echo "  make test      compile-level tests (JUnit, no server needed)"
	@echo "  make parity    run both targets and diff their output (needs make start)"
	@echo ""
	@echo "  make docker    build both images locally"
	@echo "  make up        run both in Docker"
	@echo "  make down      stop the Docker stack"
	@echo "  make logs      tail Docker logs"
	@echo "  make clean     remove build output"
	@echo ""
	@echo "  make version   show the version the next push will publish"
	@echo "  make release   deploy published images + HTTPS proxy (KODKAR_IMAGE, KODKAR_DOMAIN)"

setup:
	cd kodkar-ui && npm install
	cd kodkar-dsl && ./gradlew build -x test
	@echo "Ready. Run 'make start'."

stop:
	@lsof -ti :$(BACKEND_PORT)  | xargs kill -9 2>/dev/null || true
	@lsof -ti :$(FRONTEND_PORT) | xargs kill -9 2>/dev/null || true
	@echo "Ports $(BACKEND_PORT) and $(FRONTEND_PORT) are free."

# Runs both in parallel. Ctrl-C stops both.
start: stop
	@echo "dsl → http://localhost:$(BACKEND_PORT)   ui → http://localhost:$(FRONTEND_PORT)"
	@$(MAKE) -j2 dsl ui

restart: start

dsl:
	cd kodkar-dsl && ./gradlew bootRun

ui:
	cd kodkar-ui && npm run dev -- -p $(FRONTEND_PORT)

build:
	cd kodkar-dsl && ./gradlew build
	cd kodkar-ui  && npm run build

test:
	cd kodkar-dsl && ./gradlew test

# Executes every corpus program through BOTH targets and diffs stdout.
# Needs the backend running (make start) -- it drives the real /ws endpoint.
parity:
	@curl -sf --max-time 3 http://localhost:7070/health >/dev/null \
	  || { echo "backend not running on :7070 -- run 'make start' first"; exit 1; }
	node tests/parity.mjs

docker:
	docker compose build

up:
	docker compose up -d
	@echo "ui → http://localhost:$(FRONTEND_PORT)"

down:
	docker compose down

logs:
	docker compose logs -f

clean:
	cd kodkar-dsl && ./gradlew clean
	rm -rf kodkar-dsl/src-gen kodkar-dsl/model kodkar-ui/.next

# ---------------------------------------------------------------- release ---

# What the next push to main will publish. Mirrors .github/workflows/release.yml.
version:
	@latest=$$(git tag -l 'v[0-9]*.[0-9]*.[0-9]*' | sed 's/^v//' | sort -V | tail -1); \
	if [ -z "$$latest" ]; then \
	  echo "no tags yet -> next release is 1.0.0"; \
	else \
	  IFS=. read -r ma mi pa <<< "$$latest"; \
	  echo "current v$$latest -> next patch is $$ma.$$mi.$$((pa+1))"; \
	  echo "(put #minor or #major in the commit message to bump higher)"; \
	fi

# ---------------------------------------------------------------- deploy ---

# Run the published images from a local checkout. On a server you do not need
# this (or the repo): download docker-compose.prod.yml from the GitHub Release
# and run `docker compose -f docker-compose.prod.yml up -d`.
#   export KODKAR_IMAGE=ghcr.io/<you>/<repo>  KODKAR_TAG=1.0.0  KODKAR_DOMAIN=...
release:
	@test -n "$$KODKAR_IMAGE"  || { echo "set KODKAR_IMAGE, e.g. ghcr.io/you/kodkar"; exit 1; }
	@test -n "$$KODKAR_DOMAIN" || { echo "set KODKAR_DOMAIN, e.g. kodkar.example.com"; exit 1; }
	docker compose -f docker-compose.prod.yml pull
	docker compose -f docker-compose.prod.yml up -d
	@echo "live at https://$$KODKAR_DOMAIN"
