'use strict';
// 画面とメイン側で t('…') / tr('…') に渡している日本語が、すべて4言語に訳されているか
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const I18N = require('../renderer/i18n.js');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const used = new Set();
const JA = /[ぁ-んァ-ヶ一-龠]/;
for (const f of ['main.js', 'renderer/app.js', 'renderer/storage.js']) {
  const src = read(f);
  for (const m of src.matchAll(/\bt[r]?\(\s*'((?:[^'\\]|\\.)*)'/g)) used.add(m[1].replace(/\\n/g, '\n').replace(/\\\\/g, '\\'));
  for (const m of src.matchAll(/\bt\([^()'`]*\? '([^']*)' : '([^']*)'/g)) { used.add(m[1]); used.add(m[2]); }
  // 表の中に置いてあって、あとで t() に通す文
  for (const re of [/(?:label|name): '([^']+)'/g, /\['[\w-]+', '([^']+)'\]/g, /\['[^']*[ぁ-ん][^']*', '[^']+'\]/g]) for (const m of src.matchAll(re)) if (m[1]) used.add(m[1]);
}
const st = read('renderer/storage.js');
for (const m of st.match(/const OUTSIDE = \{[\s\S]*?\n\};/)[0].matchAll(/'([^']+)'/g)) used.add(m[1]);
for (const m of st.match(/const WHY = \{[\s\S]*?\n\};/)[0].matchAll(/: '([^']+)'/g)) used.add(m[1]);
for (const m of read('renderer/index.html').matchAll(/data-i18n(?:-ph)?="([^"]+)"/g)) used.add(m[1]);

test('訳が抜けている文がない', () => {
  const have = new Set(I18N.keys());
  const missing = [...used].filter((k) => JA.test(k) && !have.has(k));
  assert.deepEqual(missing, []);
});
test('{name} のような差し込みが、どの言語にもそろっている', () => {
  const vars = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();
  for (const l of ['en', 'ko', 'zh-CN', 'zh-TW']) {
    I18N.setLang(l);
    for (const k of I18N.keys()) assert.equal(vars(I18N.t(k)), vars(k), `${l}: ${k}`);
  }
  I18N.setLang('ja');
});
