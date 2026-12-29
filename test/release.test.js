import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync('index.html', 'utf8');

test('website version matches the release metadata and the visible version', () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
  assert.ok(page.includes(`<meta name="version" content="${version}">`));
  assert.ok(page.includes(`إصدار الموقع <bdi>${version}</bdi>`));
});

test('home-screen icon and social preview match the website metadata', () => {
  const size = file => {
    const png = readFileSync(file);
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
  };
  assert.match(page, /rel="apple-touch-icon" sizes="180x180" href="icons\/apple-touch-icon\.png"/);
  assert.deepEqual(size('icons/apple-touch-icon.png'), [180, 180]);
  assert.match(page, /rel="manifest" href="site\.webmanifest"/);
  const manifest = JSON.parse(readFileSync('site.webmanifest', 'utf8'));
  for (const [purpose, side] of [['any', 192], ['any', 512], ['maskable', 512]]) {
    const icon = manifest.icons.find(i => i.purpose === purpose && i.sizes === `${side}x${side}`);
    assert.ok(icon, `Missing ${side}px ${purpose} icon`);
    assert.deepEqual(size(icon.src), [side, side]);
  }
  const og = name => page.match(new RegExp(`property="og:${name}" content="([^"]+)"`))[1];
  assert.equal(og('image'), new URL('share.png', og('url')).href);
  assert.deepEqual(size('share.png'), [Number(og('image:width')), Number(og('image:height'))]);
});
