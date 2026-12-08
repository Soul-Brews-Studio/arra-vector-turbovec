# arra-vector-turbovec: TurboVec as an arra vector engine (a manifest and a status route).  `just` lists the recipes.
# ARRA_SRC: an arra-oracle-v3 checkout, for the tests that run arra's own loader and factory.
plugins := env_var_or_default("ARRA_PLUGINS", env_var("HOME") + "/.arra/plugins")
arra := env_var_or_default("ARRA_SRC", "../arra-oracle-v3")

default:
    @just --list

check:
    bunx tsc --noEmit

# manifest and status handler: no network
test:
    bun test --isolate

# the same, plus arra's loader and factory: the engine against core's TurboVecAdapter, request for request
prove:
    ARRA_SRC={{arra}} bun test --isolate

# copy this checkout into arra's plugin folder (a no-op when it already is that folder)
install:
    #!/usr/bin/env bash
    set -euo pipefail
    dest="{{plugins}}/arra-vector-turbovec"
    if [ "$(cd "$dest" 2>/dev/null && pwd -P)" = "$(pwd -P)" ]; then echo "already installed here: $dest"; exit 0; fi
    mkdir -p "$dest"
    rsync -a --exclude .git --exclude node_modules --exclude tests ./ "$dest/"
    echo "installed: $dest (arra picks it up without a restart)"

# bump the CalVer version (yy.m.d-alpha.HMM) in plugin.json and package.json; `just calver --check` only prints
calver *ARGS:
    bun scripts/calver.ts {{ARGS}}
