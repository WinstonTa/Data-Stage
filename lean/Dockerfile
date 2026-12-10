# Formal Lab Lean runner image: a pinned Lean 4 toolchain + the community REPL
# (JSON in, JSON out, with per-tactic goal states). Core Lean only: no Mathlib.
#
#   docker build -t data-stage-lean:4.36.0 lean
#
# `pnpm lean:serve` runs one throwaway container per check with no network,
# a read-only root filesystem and CPU / memory / process / time limits.

ARG LEAN_VERSION=v4.36.0

FROM debian:bookworm-slim AS build
ARG LEAN_VERSION
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git \
 && rm -rf /var/lib/apt/lists/*
RUN curl -sSfL https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --no-modify-path --default-toolchain "leanprover/lean4:${LEAN_VERSION}"
ENV PATH="/root/.elan/bin:${PATH}"
RUN git clone --depth 1 --branch "${LEAN_VERSION}" \
      https://github.com/leanprover-community/repl.git /repl \
 && cd /repl && lake build repl
RUN cp -rL "$(lean --print-prefix)" /opt/lean

FROM debian:bookworm-slim
COPY --from=build /opt/lean /opt/lean
COPY --from=build /repl/.lake/build/bin/repl /opt/repl/repl
ENV PATH="/opt/lean/bin:/opt/repl:${PATH}" \
    LEAN_PATH="/opt/lean/lib/lean" \
    LD_LIBRARY_PATH="/opt/lean/lib/lean:/opt/lean/lib"
RUN useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin lean
USER lean
WORKDIR /tmp
ENTRYPOINT ["repl"]
