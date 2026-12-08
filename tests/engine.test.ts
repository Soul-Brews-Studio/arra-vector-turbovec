/** The manifest is the whole engine; the status handler reads the service's /health. */
import { afterAll, describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { status, statusFor } from '../index.ts';

const root = join(import.meta.dir, '..');
const manifest = JSON.parse(readFileSync(join(root, 'plugin.json'), 'utf8'));

describe('plugin.json', () => {
  test('declares one engine named turbovec over vector-proxy-v1 at the TurboVec service default, and no server of its own', () => {
    expect(manifest.name).toBe('arra-vector-turbovec');
    expect(manifest.vectorEngines).toEqual([{ name: 'turbovec', protocol: 'vector-proxy-v1', endpoint: 'http://127.0.0.1:8082' }]); // services/turbovec/README.md: --port 8082
    expect(manifest.server).toBeUndefined();
    expect(manifest.apiRoutes[0]).toMatchObject({ path: '/api/plugins/arra-vector-turbovec/status', handler: 'status' });
    expect(typeof status).toBe('function');
  });
  test('every file is at most 250 lines and nothing imports arra core', () => {
    const files: string[] = [];
    const walk = (dir: string) => { for (const name of readdirSync(dir)) { if (name === 'node_modules' || name === '.git') continue; const p = join(dir, name); statSync(p).isDirectory() ? walk(p) : files.push(p); } };
    walk(root);
    for (const file of files.filter((f) => /\.(ts|json|md)$/.test(f) && !f.endsWith('bun.lock'))) expect([file, readFileSync(file, 'utf8').split('\n').length <= 250]).toEqual([file, true]);
    for (const file of files.filter((f) => f.endsWith('.ts') && !f.includes('/tests/'))) expect(readFileSync(file, 'utf8')).not.toMatch(/from ['"]@\//);
  });
});

describe('status', () => {
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: (request) => {
    const path = new URL(request.url).pathname;
    if (path === '/ok/health') return Response.json({ status: 'ok', name: 'turbovec', version: '1', protocol: 'vector-proxy-v1' });
    if (path === '/degraded/health') return Response.json({ status: 'degraded', name: 'turbovec' });
    if (path === '/down/health') return new Response('no', { status: 503 });
    return new Response('', { status: 404 });
  } });
  afterAll(() => server.stop(true));
  const base = `http://127.0.0.1:${server.port}`;

  test('a healthy service is ready and its health is passed through', async () => {
    expect(await statusFor(`${base}/ok/`)).toEqual({ engine: 'turbovec', protocol: 'vector-proxy-v1', endpoint: `${base}/ok/`, reachable: true, ready: true, health: { status: 'ok', name: 'turbovec', version: '1', protocol: 'vector-proxy-v1' } });
  });
  test('a degraded or failing service is reachable or not, but never ready', async () => {
    expect(await statusFor(`${base}/degraded`)).toMatchObject({ reachable: true, ready: false });
    expect(await statusFor(`${base}/down`)).toMatchObject({ reachable: false, ready: false });
  });
  test('nothing listening says how to start the service', async () => {
    const answer = await statusFor('http://127.0.0.1:1') as { ready: boolean; error: string };
    expect(answer.ready).toBe(false);
    expect(answer.error).toContain('python3 services/turbovec/server.py --port 8082');
  });
});
