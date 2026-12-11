import { test, expect } from '@playwright/test';

test('production host serves deep links and keeps API and asset errors separate', async ({
  request,
}) => {
  const route = await request.get('/recurring', { headers: { Accept: 'text/html' } });
  expect(route.ok()).toBeTruthy();
  expect(await route.text()).toContain('<div id="root">');
  expect(await (await request.get('/api/health')).json()).toEqual({ status: 'ok' });
  expect((await request.get('/api/recurring')).status()).toBe(401);
  const unknown = await request.get('/api/unknown', { headers: { Accept: 'text/html' } });
  expect(unknown.status()).toBe(404);
  expect(await unknown.json()).toEqual({ error: 'Not found' });
  expect((await request.get('/assets/missing.js')).status()).toBe(404);
});
