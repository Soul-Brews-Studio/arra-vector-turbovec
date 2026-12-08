/**
 * arra-vector-turbovec: there is no adapter code here. TurboVec (arra-oracle-v3 services/turbovec) already speaks
 * `vector-proxy-v1`, so declaring the engine in plugin.json is all arra's factory needs: it builds `adapter: "turbovec"`
 * as a proxy client of `vectorEngines[0].endpoint`. This file only answers the status route.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const manifest = () => JSON.parse(readFileSync(join(import.meta.dir, 'plugin.json'), 'utf8')) as { vectorEngines: Array<{ name: string; endpoint: string }> };

/** GET /api/plugins/arra-vector-turbovec/status: the endpoint arra will use and whether the service answers there. */
export const status = () => statusFor(manifest().vectorEngines[0].endpoint);

export async function statusFor(endpoint: string) {
  try {
    const response = await fetch(`${endpoint.replace(/\/+$/, '')}/health`, { signal: AbortSignal.timeout(1500) });
    const health = await response.json().catch(() => null) as { status?: string; name?: string; version?: string; protocol?: string } | null;
    return { engine: 'turbovec', protocol: 'vector-proxy-v1', endpoint, reachable: response.ok, ready: response.ok && health?.status === 'ok', health };
  } catch (error) {
    return { engine: 'turbovec', protocol: 'vector-proxy-v1', endpoint, reachable: false, ready: false, error: `nothing answers at ${endpoint}: start the service (python3 services/turbovec/server.py --port 8082)${error instanceof Error && error.name === 'TimeoutError' ? ' (timed out)' : ''}` };
  }
}
