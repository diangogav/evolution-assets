// The release notes the player client shows on /releases and posts to Discord.
// The client drops anything malformed, so a broken entry would vanish silently:
// these checks keep releases.json valid before it is published.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'releases.json'), 'utf8'));
const LOCALES = ['es-419', 'en'];
const TONES = new Set(['arcane', 'gold', 'blue']);
const KINDS = new Set(['image', 'gif', 'video']);
const VERSION = /^\d+\.\d+\.\d+(-beta\.\d+)?$/;
const LOCAL_MEDIA = /^releases\/[\w.-]+\/[\w.-]+$/;

const text = (value) => typeof value === 'string' && value.trim().length > 0;

function checkMedia(media, where) {
  assert.ok(KINDS.has(media.kind), `${where}: media kind "${media.kind}"`);
  assert.ok(text(media.alt), `${where}: media needs alt text`);
  for (const key of ['src', 'poster']) {
    const value = media[key];
    if (key === 'poster' && value === undefined) continue;
    assert.ok(text(value), `${where}: media ${key} is missing`);
    if (value.startsWith('https://')) continue;
    assert.match(value, LOCAL_MEDIA, `${where}: media ${key} must be https:// or releases/<version>/<file>`);
    assert.ok(existsSync(join(root, value)), `${where}: ${value} does not exist`);
  }
}

test('the manifest names its schema and both locales', () => {
  assert.equal(manifest.schema, 1);
  for (const locale of LOCALES) assert.ok(Array.isArray(manifest.releases?.[locale]), `missing ${locale}`);
});

test('both locales carry the same versions', () => {
  const [first, second] = LOCALES.map((locale) => manifest.releases[locale].map((entry) => entry.version).sort());
  assert.deepEqual(first, second);
});

for (const locale of LOCALES) {
  test(`every ${locale} release is complete`, () => {
    const seen = new Set();
    for (const entry of manifest.releases[locale]) {
      const where = `${locale} ${entry.version}`;
      assert.match(entry.version, VERSION, `${where}: version`);
      assert.ok(!seen.has(entry.version), `${where}: duplicated`);
      seen.add(entry.version);
      for (const key of ['date', 'title', 'summary']) assert.ok(text(entry[key]), `${where}: ${key}`);
      if (entry.hero !== undefined) checkMedia(entry.hero, `${where} hero`);
      assert.ok(Array.isArray(entry.chapters) && entry.chapters.length > 0, `${where}: chapters`);
      for (const chapter of entry.chapters) {
        const at = `${where} "${chapter.title}"`;
        for (const key of ['eyebrow', 'title', 'description']) assert.ok(text(chapter[key]), `${at}: ${key}`);
        assert.ok(TONES.has(chapter.tone), `${at}: tone "${chapter.tone}"`);
        assert.ok(Array.isArray(chapter.items) && chapter.items.length > 0, `${at}: items`);
        for (const item of chapter.items) {
          if (typeof item === 'string') { assert.ok(text(item), `${at}: empty item`); continue; }
          assert.ok(text(item.text), `${at}: item text`);
          if (item.title !== undefined) assert.ok(text(item.title), `${at}: item title`);
          if (item.media !== undefined) checkMedia(item.media, at);
        }
      }
    }
  });
}
