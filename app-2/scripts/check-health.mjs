// Exercise the real PHP router, including the case where PostgreSQL is unreachable.
// Run with Node 22+ after composer install. Optional CLI arguments go to PHP.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';

async function check(databaseUrl, ready) {
  const env = { ...process.env, DATABASE_URL: databaseUrl, YII_ENV: 'test' };
  delete env.PHP_CLI_SERVER_WORKERS;
  const child = spawn(process.env.PHP_BINARY || 'php', [
    ...process.argv.slice(2), '-S', '127.0.0.1:0', '-t', 'backend/web', 'backend/web/router.php',
  ], { cwd: new URL('../', import.meta.url), env, stdio: ['ignore', 'ignore', 'pipe'] });
  const lines = createInterface({ input: child.stderr });
  const timeout = setTimeout(() => child.kill(), 15000);
  try {
    const root = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', code => reject(new Error('PHP server exited before startup: ' + code)));
      lines.on('line', line => {
        const url = line.match(/http:\/\/127\.0\.0\.1:\d+/);
        if (url) resolve(url[0]);
      });
    });
    const request = (path, method = 'GET') => fetch(root + path, {
      method, redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    for (const path of ['/', '/health']) {
      const live = await request(path);
      assert.equal(live.status, 200);
      assert.equal((await live.json()).ok, true);
    }
    const status = ready ? 200 : 503;
    const response = await request('/api/health');
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const result = await response.json();
    assert.deepEqual(Object.keys(result).sort(), ['db', 'ok', 'service', 'timestamp']);
    assert.equal(result.ok, ready);
    assert.equal(result.db, ready ? 'up' : 'down');
    assert.equal(result.service, 'look-backend');
    const head = await request('/api/health', 'HEAD');
    assert.equal(head.status, status);
    assert.equal(await head.text(), '');
    assert.equal((await request('/api/health', 'OPTIONS')).status, 204);
    console.log('PASS /health 200, /api/health', status, result.db);
  } finally {
    clearTimeout(timeout);
    lines.close();
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'close');
      child.kill();
      await stopped;
    }
  }
}

await check('postgresql://test@127.0.0.1:1/unreachable', false);
const local = process.env.P3_TEST_DATABASE_URL;
if (local) {
  assert.equal(new URL(local).hostname, '127.0.0.1', 'Use a disposable local database only');
  await check(local, true);
} else {
  console.log('SKIP healthy PostgreSQL case. Set P3_TEST_DATABASE_URL for a local test DB.');
}
