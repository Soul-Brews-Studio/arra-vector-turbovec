# PHASE-B for arra-vector-turbovec (arra-oracle-v3 #3143)

Shared blockers and the validation fix are in `arra-vector-qdrant/PHASE-B.md`. The issue says `turbovec.ts` "folds into the `proxy` adapter": it does, through the registry
(`PluginEngineAdapter` is a `ProxyVectorAdapter` named `turbovec`), so no adapter code moves. Lines are in arra-oracle-v3 `43983c53`.

## Core removals

| what | where |
|---|---|
| delete | `src/vector/adapters/turbovec.ts` (22) |
| `factory.ts` | import `:12`; `case 'turbovec'` `:78-80` |
| `src/vector/engine-names.ts:2` | drop `'turbovec'`; add `turbovec: { plugin: 'arra-vector-turbovec', repo: 'Soul-Brews-Studio/arra-vector-turbovec' }` to `MOVED_VECTOR_ENGINES` (`src/vector/engine-moved.ts`) |
| `src/vector/proxy-contract.ts:9` | `VECTOR_PROXY_LOCAL_BACKENDS` lists `turbovec` (typed backend of `requireVectorProxyContract`); keep or drop with `normalizeLocalBackend` |
| `src/vector/proxy-server.ts:85` | `turbovec` in `vectorDbType`: falls to the default branch afterwards |
| `src/routes/vector/config-model.ts:14` | the `t.Literal('turbovec')`: goes with the validation fix. `collections-model.ts` never had it |
| keep | `services/turbovec/` (the service), `docs/architecture/*` mentions |
| tests | move `tests/http/vector/turbovec.test.ts` (its 1st and 2nd test are covered by `tests/arra-loader.test.ts` here; its 3rd, "config API accepts turbovec as a collection adapter", becomes the validation-fix test: an engine a plugin registered passes `PUT /api/vector/config/:collection`) |
| docs | `docs/RETIRED.md` row (restore: `git checkout <last-commit> -- src/vector/adapters/turbovec.ts`, or install the plugin); one line in `docs/design/plugin-embedder-vector.md` |

## Item 1: the env fallback core's adapter had

`resolveTurboVecEndpoint` (`src/vector/adapters/turbovec.ts:10-14`) takes the collection's endpoint, then `ORACLE_TURBOVEC_URL`, then `TURBOVEC_URL`, and throws a clear error when none is set.
The registered engine always has the manifest's endpoint, so the two variables stop mattering (`tests/arra-loader.test.ts` has the `test.todo`). Options: tell users to edit `plugin.json` or the collection's `endpoint` (the RETIRED row says so),
or have `vector-engine-registration.ts:36-40` read `<NAME>_URL` env first. The live `vector-server.json` has no turbovec collection (its four collections are all lancedb), so nothing breaks today.
