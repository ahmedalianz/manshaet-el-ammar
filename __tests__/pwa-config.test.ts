import { expect, it } from '@jest/globals';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8');
it('ships an online-first Arabic standalone app with actual installation icons', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  expect(manifest).toMatchObject({
    id: '/',
    lang: 'ar',
    dir: 'rtl',
    start_url: '/',
    scope: '/',
    display: 'standalone',
  });
  for (const icon of manifest.icons)
    expect(existsSync(join(process.cwd(), 'public', icon.src))).toBe(true);
  expect(existsSync(join(process.cwd(), 'public/apple-touch-icon.png'))).toBe(
    true,
  );
  expect(read('public/index.html')).toContain('<html lang="ar" dir="rtl">');
  expect(read('public/index.html')).not.toContain('serviceWorker.register');
});
it('routes record links to the SPA without swallowing asset or OAuth helper requests', () => {
  const config = JSON.parse(read('vercel.json'));
  const route = new RegExp(`^${config.rewrites[0].source}$`);
  for (const path of [
    '/provider/example',
    '/category/plumbing',
    '/admin/request/example',
    '/provider/add',
  ])
    expect(route.test(path)).toBe(true);
  for (const path of [
    '/_expo/static/js/app.js',
    '/assets/photo.png',
    '/manifest.webmanifest',
    '/__/auth/handler',
  ])
    expect(route.test(path)).toBe(false);
  expect(config.headers[0].headers).toContainEqual({
    key: 'Cache-Control',
    value: 'public, max-age=0, must-revalidate',
  });
});
