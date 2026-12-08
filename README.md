# arra-vector-turbovec

TurboVec as an [arra-oracle](https://github.com/Soul-Brews-Studio/arra-oracle-v3) vector engine. The TurboVec service (`services/turbovec` in arra-oracle-v3, a small Python server) already speaks `vector-proxy-v1`, so this plugin has no adapter code: `plugin.json` declares the engine and its endpoint, and arra's factory builds `adapter: "turbovec"` as a proxy client of it.

## Install

```
maw plugin install Soul-Brews-Studio/arra-vector-turbovec
```

Update: `maw plugin update arra-vector-turbovec`

## Quick start

Start the service (it stays in arra-oracle-v3), check, then choose the engine for a collection (Studio, Vector; or `oracle_vector_set`; or `ORACLE_VECTOR_DB=turbovec`):

```
python3 services/turbovec/server.py --port 8082 --backend auto
curl http://127.0.0.1:47778/api/plugins/arra-vector-turbovec/status
oracle_vector_set  collection=<name>  adapter=turbovec
```

| Route | What it does |
|---|---|
| `GET /api/plugins/arra-vector-turbovec/status` | the endpoint arra will use, whether the service answers there, its `/health` |

## Configuration

The endpoint is `vectorEngines[0].endpoint` in `plugin.json` (default `http://127.0.0.1:8082`, the service's default port). A collection can name its own: `PUT /api/vector/config/<collection>` with `{ "adapter": "turbovec", "endpoint": "http://..." }` wins over the manifest. The service is one index, so a second collection needs a second service on another port and its own `endpoint`.

## Notes

- Moved out of core in arra-oracle-v3 #3143 (phase B): core no longer builds `turbovec`, so this plugin is what answers `adapter: "turbovec"`. Without it installed, a collection naming it fails with "moved to plugin ... which is not installed"; a config that uses only `lancedb` or `sqlite-vec` never needs it. See `PHASE-B.md`.
- Core still resolves the endpoint the way its adapter did: the collection's own `endpoint`, then `ORACLE_TURBOVEC_URL`, then `TURBOVEC_URL`, then the manifest's `endpoint` (arra-oracle-v3 `src/vector/engine-env.ts`). The service takes no key or token, so there is no secret to place.
- `services/turbovec` is not part of this plugin and stays in arra-oracle-v3.

## Development

```
git clone https://github.com/Soul-Brews-Studio/arra-vector-turbovec && cd arra-vector-turbovec
bun install
just check
just test
just prove     # arra's loader and factory (ARRA_SRC=/path/to/arra-oracle-v3): same requests as core's TurboVecAdapter; the checkout needs src/vector/engine-registry.ts (arra-oracle-v3 delta or later)
```

Versioning: CalVer `yy.m.d-alpha.HMM`, `just calver` to bump.
