'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const s = require('../lib/unity-storage.js');

const isWin = process.platform === 'win32';
const tmp = () => fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'kaihen-')));
const put = (root, rel, bytes = 10) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(bytes, 1)); return p; };
// Windows ではジャンクション、それ以外ではシンボリックリンク
const linkDir = (target, at) => { fs.mkdirSync(path.dirname(at), { recursive: true }); fs.symlinkSync(target, at, isWin ? 'junction' : 'dir'); };
function project(root, name, { library = true } = {}) {
  const d = path.join(root, name);
  put(d, 'ProjectSettings/ProjectVersion.txt', 0);
  fs.writeFileSync(path.join(d, 'ProjectSettings/ProjectVersion.txt'), 'm_EditorVersion: 2022.3.22f1\nm_EditorVersionWithRevision: 2022.3.22f1 (abc)\n');
  put(d, 'Assets/Shop/dress.fbx', 300 * 1024); put(d, 'Assets/Shop/dress.fbx.meta', 100);
  put(d, 'Assets/scene.unity', 50); put(d, 'Packages/manifest.json', 20); put(d, 'UserSettings/EditorUserSettings.asset', 5);
  if (library) { put(d, 'Library/ArtifactDB', 4000); put(d, 'Library/Artifacts/00/aa', 6000); put(d, 'Library/PackageCache/x/y.cs', 500); put(d, 'Temp/old', 70); }
  return d;
}
// 消してはいけないものの一覧と中身を記録して、あとで同じか比べる
function snapshot(d) {
  const out = {};
  const go = (p) => { for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, e.name); const rel = path.relative(d, q);
    if (rel === 'Library' || rel === 'Temp') continue;
    if (e.isDirectory()) go(q); else out[rel] = e.isSymbolicLink() ? 'link' : fs.readFileSync(q).toString('base64');
  } };
  go(d); return out;
}

test('容量：Library と Temp だけを「作り直せる」に数える', async () => {
  const d = project(tmp(), 'P');
  const { summary: r } = await s.scanProject(d);
  assert.equal(r.rebuildable, 4000 + 6000 + 500 + 70);
  assert.equal(r.total, r.rebuildable + r.keep);
  assert.equal(r.sizes.Assets, 300 * 1024 + 150);
  assert.equal(r.unity, '2022.3.22f1');
});

test('掃除：作品の本体は1バイトも変わらず、Library と Temp が消える', async () => {
  const d = project(tmp(), 'P');
  const before = snapshot(d);
  const r = await s.cleanProject(d, { commands: [] });
  assert.equal(r.freed, 10570);
  assert.equal(r.failed, 0);
  assert.deepEqual(fs.readdirSync(d).sort(), ['Assets', 'Packages', 'ProjectSettings', 'UserSettings']);
  assert.deepEqual(snapshot(d), before);
});

test('掃除：Library の中のリンク（ジャンクション）は外すだけで、先のファイルは残る', async () => {
  const root = tmp(); const d = project(root, 'P');
  const outside = path.join(root, 'たいせつ'); put(outside, 'work.psd', 999); put(outside, 'deep/a.txt', 5);
  linkDir(outside, path.join(d, 'Library/linked'));
  linkDir(outside, path.join(d, 'Library/Artifacts/00/linked2'));
  linkDir(path.join(d, 'Assets'), path.join(d, 'Library/toAssets'));
  const before = snapshot(d);
  const scan = await s.scanProject(d);
  assert.equal(scan.summary.sizes.Library, 10500, 'リンクの先は容量に数えない');
  const r = await s.cleanProject(d, { commands: [] });
  assert.equal(r.failed, 0);
  assert.equal(fs.existsSync(path.join(d, 'Library')), false);
  assert.equal(fs.statSync(path.join(outside, 'work.psd')).size, 999);
  assert.equal(fs.existsSync(path.join(outside, 'deep/a.txt')), true);
  assert.deepEqual(snapshot(d), before);
});

test('掃除：Library そのものがリンクなら触らない', async () => {
  const root = tmp(); const d = project(root, 'P', { library: false });
  const other = path.join(root, 'moved-library'); put(other, 'ArtifactDB', 100);
  linkDir(other, path.join(d, 'Library'));
  await assert.rejects(s.cleanProject(d, { commands: [] }), { code: 'linked' });
  assert.equal(fs.existsSync(path.join(other, 'ArtifactDB')), true);
  assert.equal(fs.lstatSync(path.join(d, 'Library')).isSymbolicLink(), true);
});

test('掃除：Unity プロジェクトでないフォルダの Library は消さない', async () => {
  const d = path.join(tmp(), 'home'); put(d, 'Library/important.txt', 10); put(d, 'Assets/a', 1);
  await assert.rejects(s.cleanProject(d, { commands: [] }), { code: 'not-project' });
  assert.equal(fs.existsSync(path.join(d, 'Library/important.txt')), true);
});

test('掃除：開いている Unity があれば止まる', async () => {
  const root = tmp(); const d = project(root, 'My Avatar');
  const before = fs.readdirSync(path.join(d, 'Library')).sort();
  const cmd = `"C:\\Unity\\Unity.exe" -projectPath "${d}"`;
  await assert.rejects(s.cleanProject(d, { commands: [cmd] }), { code: 'in-use' });
  await assert.rejects(s.cleanProject(d, { commands: [''] }), { code: 'in-use' }, 'コマンドが読めない Unity');
  await assert.rejects(s.cleanProject(d, { commands: null }), { code: 'cannot-check' }, 'プロセスを調べられない');
  assert.deepEqual(fs.readdirSync(path.join(d, 'Library')).sort(), before);
  // 名前が似ているだけの別プロジェクトは止めない
  await s.cleanProject(d, { commands: [`Unity.exe -projectPath "${d}_v2"`] });
  assert.equal(fs.existsSync(path.join(d, 'Library')), false);
});

test('ロックファイル：Windows では Unity が落ちた残骸なら掃除できる。ほかの OS では止まる', async () => {
  const d = project(tmp(), 'P'); put(d, 'Temp/UnityLockfile', 0);
  if (isWin) { await s.cleanProject(d, { commands: [] }); assert.equal(fs.existsSync(path.join(d, 'Library')), false); }
  else await assert.rejects(s.cleanProject(d, { commands: [] }), { code: 'in-use' });
});

test('Windows：中のファイルが開かれていたら、何も消さずに止まる', { skip: !isWin }, async () => {
  const { spawn } = require('child_process');
  const d = project(tmp(), 'P');
  const db = path.join(d, 'Library', 'ArtifactDB');
  // Unity と同じように、別のプロセスが排他でファイルを開いたままにする
  const ps = spawn('powershell.exe', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${db}','Open','ReadWrite','None'); 'ready'; [Console]::In.ReadLine() | Out-Null; $f.Close()`]);
  await new Promise((res, rej) => { ps.stdout.on('data', (x) => String(x).includes('ready') && res()); ps.on('exit', () => rej(new Error('powershell'))); });
  const before = fs.readdirSync(d).sort();
  await assert.rejects(s.cleanProject(d, { commands: [] }), { code: 'in-use' });
  assert.deepEqual(fs.readdirSync(d).sort(), before);
  assert.equal(fs.existsSync(path.join(d, 'Library/Artifacts/00/aa')), true);
  ps.removeAllListeners('exit'); ps.stdin.end('\n'); await new Promise((r) => ps.on('close', r));
  assert.equal((await s.cleanProject(d, { commands: [] })).freed, 10570);
});

test('Windows：動いている Unity の一覧を実際に取れる', { skip: !isWin }, async () => {
  assert.deepEqual(await s.unityCommandLines(), []);
});

test('途中で止まった掃除の残りも、次に数えて消せる', async () => {
  const d = project(tmp(), 'P');
  fs.renameSync(path.join(d, 'Library'), path.join(d, 'Library.kaihen-deleting-abc123'));
  put(d, 'Library/ArtifactDB', 11);
  const { summary } = await s.scanProject(d);
  assert.equal(summary.rebuildable, 10570 + 11);
  await s.cleanProject(d, { commands: [] });
  assert.deepEqual(fs.readdirSync(d).filter((n) => /Library|Temp/.test(n)), []);
});

test('読み取り専用のファイルも消せる', async () => {
  const d = project(tmp(), 'P'); fs.chmodSync(path.join(d, 'Library/ArtifactDB'), 0o444);
  assert.equal((await s.cleanProject(d, { commands: [] })).failed, 0);
});

test('消してよい名前は Library と Temp だけ', () => {
  for (const n of ['Assets', 'Packages', 'ProjectSettings', 'UserSettings', 'Logs', 'obj', 'library2', 'Library_backup', 'Assets.kaihen-deleting-abc', 'Library.kaihen-deleting-../x']) assert.equal(s.isRebuildable(n), false, n);
  for (const n of ['Library', 'Temp', 'Library.kaihen-deleting-abc1']) assert.equal(s.isRebuildable(n), true, n);
});

test('探す：ALCOM・Unity Hub・追加フォルダ・隣のプロジェクトをまとめて、重複なしで見つける', async () => {
  const root = tmp();
  const a = project(root, 'vcc/A'), b = project(root, 'vcc/B'), c = project(root, 'hub/C'), e = project(root, 'extra/x/y/E');
  const env = { LOCALAPPDATA: path.join(root, 'L'), APPDATA: path.join(root, 'R') };
  fs.mkdirSync(path.join(root, 'L/VRChatCreatorCompanion'), { recursive: true }); fs.mkdirSync(path.join(root, 'R/UnityHub'), { recursive: true });
  fs.writeFileSync(path.join(root, 'L/VRChatCreatorCompanion/settings.json'), '\uFEFF' + JSON.stringify({ userProjects: [a, path.join(root, 'gone')], projectBackupPath: path.join(root, 'bak') }));
  fs.writeFileSync(path.join(root, 'R/UnityHub/projects-v1.json'), JSON.stringify({ schema_version: 'v1', data: { [c]: { path: c, title: 'C' } } }));
  const r = await s.discover({ roots: [path.join(root, 'extra')], registered: [a, ''], env });
  assert.deepEqual(r.projects.sort(), [a, b, c, e].sort());
  assert.equal(r.backupDir, path.join(root, 'bak'));
});

test('探す：設定ファイルが壊れていても止まらない', async () => {
  const root = tmp(); fs.mkdirSync(path.join(root, 'VRChatCreatorCompanion'));
  fs.writeFileSync(path.join(root, 'VRChatCreatorCompanion/settings.json'), '{broken');
  assert.deepEqual((await s.discover({ env: { LOCALAPPDATA: root } })).projects, []);
});

test('重複：同じ場所・同じサイズの素材だけを数える', async () => {
  const root = tmp(); const ps = ['A', 'B', 'C'].map((n) => project(root, n));
  put(ps[0], 'Assets/Only/one.png', 400 * 1024);
  put(ps[2], 'Assets/Shop/dress.fbx', 301 * 1024); // C だけサイズ違い
  const dup = s.findDuplicates(await Promise.all(ps.map((p) => s.scanProject(p))));
  assert.equal(dup.length, 1);
  assert.deepEqual([dup[0].folder, dup[0].extra, dup[0].projects.length], ['Shop', 300 * 1024, 2]);
});

test('全体：途中でやめられる', async () => {
  const root = tmp(); project(root, 'A'); const ac = new AbortController(); ac.abort();
  await assert.rejects(s.scanAll({ roots: [root], env: {}, signal: ac.signal }), { code: 'canceled' });
  const r = await s.scanAll({ roots: [root], env: {} });
  assert.equal(r.projects.length, 1); assert.equal(r.drives.length, 1); assert.ok(r.drives[0].free > 0);
});
