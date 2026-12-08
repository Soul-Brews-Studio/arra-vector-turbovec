/**
 * Through arra's real loader and factory (ARRA_SRC): `adapter: "turbovec"` resolves to this plugin's engine and talks to the
 * TurboVec service exactly as core's own TurboVecAdapter does. Phase A (core still has its own turbovec): the loader refuses
 * our name and core's built-in wins. Phase B is simulated by taking "turbovec" off arra's built-in list for the test.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARRA_SRC, arra } from './_arra.ts';

const root = join(import.meta.dir, '..');
const NAME = 'arra-vector-turbovec';

describe.skipIf(!ARRA_SRC)('arra loads the plugin and the factory resolves adapter "turbovec"', () => {
  let plugins: string;
  let service: ReturnType<typeof Bun.serve>;
  let requests: Array<{ method: string; path: string; body?: unknown }> = [];
  const builtin: string[] = [];
  let names: any;
  const url = () => `http://127.0.0.1:${service.port}/turbo`;

  const install = () => {
    rmSync(join(plugins, NAME), { recursive: true, force: true });
    cpSync(root, join(plugins, NAME), { recursive: true, filter: (src) => !/node_modules|\.git(\/|$)/.test(src) });
    const path = join(plugins, NAME, 'plugin.json');
    const manifest = JSON.parse(readFileSync(path, 'utf8'));
    manifest.vectorEngines[0].endpoint = url(); // the stub stands in for the TurboVec service
    writeFileSync(path, JSON.stringify(manifest));
  };

  beforeAll(async () => {
    plugins = mkdtempSync(join(tmpdir(), 'arra-vt-plugins-'));
    names = await arra('vector/engine-names.ts');
    builtin.push(...names.BUILTIN_VECTOR_ENGINES);
    // the same stub core's own turbovec test uses (tests/http/vector/turbovec.test.ts)
    service = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
      const { pathname } = new URL(request.url);
      const body = request.method === 'GET' || request.method === 'DELETE' ? undefined : await request.json();
      requests.push({ method: request.method, path: pathname, body });
      if (pathname === '/turbo/health') return Response.json({ status: 'ok', name: 'turbovec-test', version: '1' });
      if (pathname === '/turbo/vectors/stats') return Response.json({ count: 3, name: 'turbo_docs' });
      if (pathname === '/turbo/vectors/add') return Response.json({ success: true, count: 1 });
      if (pathname === '/turbo/vectors/query') return Response.json({ ids: ['doc-1'], documents: ['hello turbo'], distances: [0.05], metadatas: [{ type: 'learning' }] });
      if (pathname === '/turbo/vectors/collection') return Response.json({ success: true });
      return new Response('not found', { status: 404 });
    } });
  });
  afterEach(async () => {
    names.BUILTIN_VECTOR_ENGINES.splice(0, names.BUILTIN_VECTOR_ENGINES.length, ...builtin);
    const registry = await arra('vector/engine-registry.ts');
    for (const engine of registry.listVectorEngines()) registry.unregisterVectorEngine(engine.name);
    requests = [];
  });
  afterAll(() => { service?.stop(true); if (plugins) rmSync(plugins, { recursive: true, force: true }); });

  async function load(warnings: string[] = []) {
    install();
    const { loadUnifiedPlugins } = await arra('plugins/unified-loader.ts');
    const { syncPluginVectorEngines } = await arra('plugins/vector-engine-registration.ts');
    const runtime = await loadUnifiedPlugins({ dirs: [plugins], warn: (m: string) => warnings.push(m) });
    return { runtime, sync: () => syncPluginVectorEngines(runtime.vectorEngines) };
  }
  const ops = async (store: any) => {
    const docs = [{ id: 'doc-1', document: 'hello turbo', metadata: { type: 'learning' }, vector: [1, 2, 3] }];
    await store.connect();
    await store.addDocuments(docs);
    const result = await store.query('hello', 2, { type: 'learning' });
    const byId = await store.queryById('doc-1', 1);
    const info = await store.getCollectionInfo();
    await store.deleteCollection();
    return { name: store.name, result, byId, info, requests: requests.splice(0) };
  };

  test('today (core keeps its own turbovec): the loader refuses our name, the plugin does not load and core\'s adapter serves "turbovec"', async () => {
    const warnings: string[] = [];
    const { runtime } = await load(warnings);
    expect(runtime.pluginCount).toBe(0);
    expect(warnings.join('\n')).toContain('vectorEngines.turbovec is a built-in engine name');
    const { createVectorStore } = await arra('vector/factory.ts');
    const { TurboVecAdapter } = await arra('vector/adapters/turbovec.ts');
    expect(createVectorStore({ type: 'turbovec', collectionName: 'turbo_docs', proxyEndpoint: url() })).toBeInstanceOf(TurboVecAdapter);
    const { registerVectorEngine } = await arra('vector/engine-registry.ts');
    expect(() => registerVectorEngine({ name: 'turbovec', plugin: NAME, create: () => { throw new Error('unused'); } })).toThrow('is built in');
  });

  test('once core stops claiming the name: the plugin loads and registers "turbovec" at its manifest endpoint', async () => {
    names.BUILTIN_VECTOR_ENGINES.splice(names.BUILTIN_VECTOR_ENGINES.indexOf('turbovec'), 1); // phase B, step 1
    const { runtime, sync } = await load();
    expect(runtime.pluginCount).toBe(1);
    expect(runtime.servers).toEqual([]); // no process of ours: the TurboVec service is the engine
    expect(runtime.vectorEngines.map((e: any) => [e.plugin, e.engine.name, e.engine.endpoint, e.routePrefix])).toEqual([[NAME, 'turbovec', url(), undefined]]);
    expect(sync()).toEqual({ registered: ['turbovec'], skipped: [], removed: [] });
    const { createVectorStore } = await arra('vector/factory.ts');
    const { TurboVecAdapter } = await arra('vector/adapters/turbovec.ts');
    const store = createVectorStore({ type: 'turbovec', collectionName: 'turbo_docs' });
    expect(store.name).toBe('turbovec');
    expect((store as any).endpoint).toBe(url());
    expect(store).not.toBeInstanceOf(TurboVecAdapter);
  });

  test('parity: the plugin engine sends the service the same requests and answers the same JSON as core\'s TurboVecAdapter', async () => {
    const { TurboVecAdapter } = await arra('vector/adapters/turbovec.ts');
    const core = await ops(new TurboVecAdapter('turbo_docs', url()));
    names.BUILTIN_VECTOR_ENGINES.splice(names.BUILTIN_VECTOR_ENGINES.indexOf('turbovec'), 1);
    (await load()).sync();
    const { createVectorStore } = await arra('vector/factory.ts');
    const plugin = await ops(createVectorStore({ type: 'turbovec', collectionName: 'turbo_docs' }));
    expect(core.requests.map((r) => `${r.method} ${r.path}`)).toEqual(['GET /turbo/health', 'POST /turbo/vectors/add', 'POST /turbo/vectors/query', 'POST /turbo/vectors/query', 'GET /turbo/vectors/stats', 'DELETE /turbo/vectors/collection']);
    expect(JSON.stringify(plugin)).toBe(JSON.stringify(core));
  });

  test('a collection\'s own endpoint (proxyEndpoint, from vector-server.json) wins over the manifest\'s', async () => {
    names.BUILTIN_VECTOR_ENGINES.splice(names.BUILTIN_VECTOR_ENGINES.indexOf('turbovec'), 1);
    (await load()).sync();
    const { createVectorStore } = await arra('vector/factory.ts');
    expect((createVectorStore({ type: 'turbovec', collectionName: 'c', proxyEndpoint: 'http://127.0.0.1:9' }) as any).endpoint).toBe('http://127.0.0.1:9');
  });

  // Core's TurboVecAdapter falls back to ORACLE_TURBOVEC_URL / TURBOVEC_URL (src/vector/adapters/turbovec.ts:12); the registered engine uses the manifest endpoint: PHASE-B.md item 1.
  test.todo('ORACLE_TURBOVEC_URL and TURBOVEC_URL still pick the endpoint when the collection names none');

  test('uninstall: a reload without the plugin unregisters the engine', async () => {
    names.BUILTIN_VECTOR_ENGINES.splice(names.BUILTIN_VECTOR_ENGINES.indexOf('turbovec'), 1);
    const { runtime, sync } = await load();
    sync();
    const registry = await arra('vector/engine-registry.ts');
    expect(registry.registeredVectorEngineNames()).toEqual(['turbovec']);
    rmSync(join(plugins, NAME), { recursive: true, force: true });
    await runtime.reload();
    const { syncPluginVectorEngines } = await arra('plugins/vector-engine-registration.ts');
    expect(syncPluginVectorEngines(runtime.vectorEngines).removed).toEqual(['turbovec']);
    expect(registry.registeredVectorEngineNames()).toEqual([]);
  });
});
