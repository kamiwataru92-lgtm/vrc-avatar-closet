// Unity プロジェクトの容量を調べて、Unity が作り直せるデータだけを消す。
// Electron に依存しないので、node だけでテストできる（npm test）。
'use strict';
// Electron の fs は .asar をフォルダ扱いするので、ファイルを消す処理では素の fs を使う
let fs;
try { fs = require('original-fs'); } catch { fs = require('fs'); }
const fsp = fs.promises;
const path = require('path');
const { execFile } = require('child_process');

// 消してよいのはこの2つだけ。どちらも Unity が次に開いたときに作り直す。
// Assets / Packages / ProjectSettings / UserSettings は作品の本体なので、ここには絶対に足さない。
const REBUILDABLE = ['Library', 'Temp'];
// 消す前にこの名前へ変えてから消す。途中で止まっても、次に調べたときに続きを消せる
const TRASH_RE = /^(Library|Temp)\.kaihen-deleting-[0-9a-z]+$/;
const isRebuildable = (name) => REBUILDABLE.includes(name) || TRASH_RE.test(name);

const BATCH = 16;
const DUP_MIN_BYTES = 256 * 1024; // これより小さいファイルは重複の集計に入れない
const isWin = process.platform === 'win32';
const pathKey = (p) => { const r = path.resolve(p); return isWin ? r.toLowerCase() : r; };

class StorageError extends Error { constructor(code, detail) { super(detail || code); this.code = code; } }
const abortCheck = (signal) => { if (signal && signal.aborted) throw new StorageError('canceled'); };

const lstatOrNull = (p) => fsp.lstat(p).catch(() => null);
const readJson = async (p) => { try { return JSON.parse((await fsp.readFile(p, 'utf8')).replace(/^\uFEFF/, '')); } catch { return null; } };

async function isUnityProject(dir) {
  const [assets, ver] = await Promise.all([
    fsp.stat(path.join(dir, 'Assets')).catch(() => null),
    fsp.stat(path.join(dir, 'ProjectSettings', 'ProjectVersion.txt')).catch(() => null),
  ]);
  return !!(assets && assets.isDirectory() && ver && ver.isFile());
}

// ================= プロジェクトを探す =================
const SKIP_DIRS = new Set(['node_modules', '.git', '$recycle.bin', 'system volume information', 'windows', 'program files', 'program files (x86)', 'programdata', 'appdata']);

// フォルダの中から Unity プロジェクトを探す（見つけたプロジェクトの中には入らない）
async function findProjects(root, depth = 3, signal) {
  const found = [];
  let level = [root];
  for (let d = 0; d <= depth && level.length; d++) {
    const next = [];
    for (let i = 0; i < level.length; i += BATCH) {
      abortCheck(signal);
      await Promise.all(level.slice(i, i + BATCH).map(async (dir) => {
        if (await isUnityProject(dir)) { found.push(dir); return; }
        if (d === depth) return;
        const ents = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
        for (const e of ents) if (e.isDirectory() && !SKIP_DIRS.has(e.name.toLowerCase())) next.push(path.join(dir, e.name));
      }));
    }
    level = next;
  }
  return found;
}

// ALCOM / VCC と Unity Hub が持っているプロジェクト一覧。形式が違ったり無かったりしても空で続ける
async function knownFromTools(env = process.env) {
  const out = { projects: [], roots: [], backupDir: '' };
  if (env.LOCALAPPDATA) {
    const s = await readJson(path.join(env.LOCALAPPDATA, 'VRChatCreatorCompanion', 'settings.json'));
    if (s) {
      if (Array.isArray(s.userProjects)) out.projects.push(...s.userProjects);
      if (typeof s.defaultProjectPath === 'string') out.roots.push(s.defaultProjectPath);
      if (typeof s.projectBackupPath === 'string') out.backupDir = s.projectBackupPath;
    }
  }
  if (env.APPDATA) {
    const h = await readJson(path.join(env.APPDATA, 'UnityHub', 'projects-v1.json'));
    const data = h && (h.data || h);
    if (data && typeof data === 'object') for (const v of Object.values(data)) if (v && typeof v.path === 'string') out.projects.push(v.path);
  }
  out.projects = out.projects.filter((p) => typeof p === 'string' && path.isAbsolute(p));
  out.roots = out.roots.filter((p) => path.isAbsolute(p));
  return out;
}

async function discover({ roots = [], registered = [], env = process.env, signal } = {}) {
  const tools = await knownFromTools(env);
  const seen = new Map();
  const add = async (p) => {
    const real = await fsp.realpath(p).catch(() => null);
    if (!real || seen.has(pathKey(real)) || !(await isUnityProject(real))) return;
    seen.set(pathKey(real), real);
  };
  for (const p of [...registered, ...tools.projects]) { abortCheck(signal); if (p && path.isAbsolute(p)) await add(p); }
  // 知っているプロジェクトの隣にあるものも拾う（同じ場所にまとめて置く人が多い）
  const beside = new Map([...seen.values()].map((p) => path.dirname(p)).map((d) => [pathKey(d), d]));
  for (const d of [...tools.roots, ...beside.values()]) for (const p of await findProjects(d, 1, signal)) await add(p);
  for (const r of roots) for (const p of await findProjects(r, 3, signal)) await add(p);
  return { projects: [...seen.values()], backupDir: tools.backupDir };
}

// ================= 容量を数える =================
// リンクやジャンクションの先には入らない（別の場所の容量を数えないため）
async function walk(root, onFile, { signal } = {}) {
  let unreadable = 0;
  const dirs = [root];
  while (dirs.length) {
    abortCheck(signal);
    await Promise.all(dirs.splice(-BATCH).map(async (dir) => {
      let ents;
      try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { unreadable++; return; }
      const files = [];
      for (const e of ents) {
        if (e.isDirectory()) dirs.push(path.join(dir, e.name));
        else if (e.isFile()) files.push(path.join(dir, e.name));
      }
      for (let i = 0; i < files.length; i += BATCH) {
        abortCheck(signal);
        await Promise.all(files.slice(i, i + BATCH).map(async (f) => {
          const st = await lstatOrNull(f);
          if (st) onFile(f, st.size); else unreadable++;
        }));
      }
    }));
  }
  return unreadable;
}

async function folderSize(dir, opts) {
  let n = 0;
  await walk(dir, (_f, size) => { n += size; }, opts);
  return n;
}

// Unity を開くと書き換わるファイルの日時から、最後に開いた日を推定する
const OPEN_MARKS = ['Library/ArtifactDB', 'Library/SourceAssetDB', 'Library/LastSceneManagerSetup.txt', 'UserSettings/EditorUserSettings.asset', 'UserSettings/Layouts', 'Logs', 'ProjectSettings/ProjectVersion.txt'];
async function lastOpened(dir) {
  const times = await Promise.all(OPEN_MARKS.map((m) => fsp.stat(path.join(dir, m)).then((s) => s.mtimeMs, () => 0)));
  return Math.max(...times);
}

async function scanProject(dir, { signal, onBytes } = {}) {
  const sizes = {};
  const assetFolders = new Map();
  const files = new Map(); // 重複を調べるための「Assets からの相対パス → サイズ」
  let total = 0, rebuildable = 0, unreadable = 0;
  const linked = [];
  for (const e of await fsp.readdir(dir, { withFileTypes: true })) {
    abortCheck(signal);
    const p = path.join(dir, e.name);
    let bytes = 0;
    if (e.isDirectory()) {
      const inAssets = e.name === 'Assets';
      unreadable += await walk(p, (f, size) => {
        bytes += size;
        if (onBytes) onBytes(size);
        if (!inAssets) return;
        const rel = path.relative(p, f).split(path.sep);
        if (rel.length > 1) assetFolders.set(rel[0], (assetFolders.get(rel[0]) || 0) + size);
        if (rel.length > 1 && size >= DUP_MIN_BYTES) files.set(rel.join('/'), size);
      }, { signal });
      if (isRebuildable(e.name)) rebuildable += bytes;
    } else if (e.isFile()) {
      const st = await lstatOrNull(p);
      bytes = st ? st.size : 0;
    } else { if (isRebuildable(e.name)) linked.push(e.name); continue; }
    total += bytes;
    const key = e.isDirectory() ? (TRASH_RE.test(e.name) ? e.name.split('.')[0] : e.name) : '';
    sizes[key] = (sizes[key] || 0) + bytes;
  }
  const ver = await fsp.readFile(path.join(dir, 'ProjectSettings', 'ProjectVersion.txt'), 'utf8').catch(() => '');
  return {
    summary: {
      path: dir,
      name: path.basename(dir),
      drive: module.exports.driveOf(dir),
      unity: (ver.match(/m_EditorVersion:\s*(\S+)/) || [])[1] || '',
      total, rebuildable, keep: total - rebuildable, sizes, unreadable, linked,
      lastOpened: await lastOpened(dir),
      assetFolders: [...assetFolders].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes).slice(0, 6),
      scannedAt: Date.now(),
    },
    files,
  };
}

// 同じ場所・同じサイズのファイルが複数のプロジェクトにあれば「同じ素材」とみなし、Assets 直下のフォルダごとにまとめる。
// 中身までは比べないので、目安として見せるだけで、ここから消すことはしない
function findDuplicates(scans) {
  const owners = new Map();
  for (const { summary, files } of scans) for (const [rel, size] of files) {
    const k = `${rel.toLowerCase()}|${size}`;
    if (!owners.has(k)) owners.set(k, { folder: rel.split('/')[0], size, projects: [] });
    owners.get(k).projects.push(summary.path);
  }
  const groups = new Map();
  for (const o of owners.values()) {
    if (o.projects.length < 2) continue;
    const k = o.folder.toLowerCase();
    if (!groups.has(k)) groups.set(k, { folder: o.folder, copy: 0, extra: 0, projects: new Set() });
    const g = groups.get(k);
    g.copy += o.size;
    g.extra += o.size * (o.projects.length - 1);
    o.projects.forEach((p) => g.projects.add(p));
  }
  return [...groups.values()].map((g) => ({ ...g, projects: [...g.projects] })).sort((a, b) => b.extra - a.extra).slice(0, 100);
}

const driveOf = (p) => path.parse(path.resolve(p)).root;
async function driveSpace(p) {
  try { const s = await fsp.statfs(p); return { free: s.bavail * s.bsize, size: s.blocks * s.bsize }; } catch { return { free: null, size: null }; }
}

// プロジェクトの外で Unity まわりが使っている場所。見せるだけで消さない
async function outsideFolders({ env = process.env, backupDir = '', signal } = {}) {
  const list = [];
  const add = (kind, p) => { if (p) list.push({ kind, path: p }); };
  add('backup', backupDir);
  if (env.LOCALAPPDATA) add('cache', path.join(env.LOCALAPPDATA, 'Unity', 'cache'));
  if (env.APPDATA) add('store', path.join(env.APPDATA, 'Unity', 'Asset Store-5.x'));
  if (env.USERPROFILE) add('gi', path.join(env.USERPROFILE, 'AppData', 'LocalLow', 'Unity', 'Caches', 'GiCache'));
  const out = [];
  for (const o of list) {
    const st = await lstatOrNull(o.path);
    if (st && st.isDirectory()) out.push({ ...o, bytes: await folderSize(o.path, { signal }) });
  }
  return out;
}

async function scanAll({ roots, registered, env, signal, onProgress = () => {} } = {}) {
  onProgress({ phase: 'find' });
  const found = await discover({ roots, registered, env, signal });
  const scans = [];
  let bytes = 0;
  for (const [i, dir] of found.projects.entries()) {
    onProgress({ phase: 'scan', i: i + 1, n: found.projects.length, name: path.basename(dir), bytes });
    try { scans.push(await scanProject(dir, { signal, onBytes: (n) => { bytes += n; } })); }
    catch (e) { if (e.code === 'canceled') throw e; } // 途中で消えたプロジェクトは飛ばす
  }
  onProgress({ phase: 'outside', bytes });
  const outside = await outsideFolders({ env, backupDir: found.backupDir, signal });
  const projects = scans.map((s) => s.summary);
  return { projects, duplicates: findDuplicates(scans), outside, drives: await drivesFor(projects) };
}

async function drivesFor(projects) {
  const drives = new Map();
  for (const p of projects) { const d = module.exports.driveOf(p.path); if (!drives.has(d)) drives.set(d, p.path); }
  return Promise.all([...drives].map(async ([name, p]) => ({ name, ...(await module.exports.driveSpace(p)) })));
}

// ================= Unity で開いているかどうか =================
// 動いている Unity.exe の起動コマンド。調べられなかったら null
function unityCommandLines() {
  if (!isWin) return Promise.resolve([]);
  const cmd = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; @(Get-CimInstance Win32_Process -Filter \"Name='Unity.exe'\" | ForEach-Object { '>' + $_.CommandLine }) -join \"`n\"; 'OK'";
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, timeout: 20000 }, (err, out) => {
      const lines = String(out || '').split(/\r?\n/).filter(Boolean);
      resolve(err || lines.pop() !== 'OK' ? null : lines.filter((l) => l[0] === '>').map((l) => l.slice(1)));
    });
  });
}
function commandUsesProject(cmd, dir) {
  if (!cmd) return true; // コマンドが読めない Unity は、念のため「このプロジェクトかもしれない」とみなす
  const n = (s) => s.replace(/\//g, '\\').toLowerCase();
  const c = n(cmd), d = n(dir).replace(/\\+$/, '');
  if (!/-projectpath/i.test(cmd)) return true;
  for (let i = c.indexOf(d); i >= 0; i = c.indexOf(d, i + 1)) if (/^($|["'\s\\])/.test(c.slice(i + d.length))) return true;
  return false;
}
// 迷ったら「開いている」と答える
async function isOpenInUnity(dir, commands) {
  const cmds = commands === undefined ? await unityCommandLines() : commands;
  if (!cmds) throw new StorageError('cannot-check');
  if (cmds.some((c) => commandUsesProject(c, dir))) return true;
  const lock = path.join(dir, 'Temp', 'UnityLockfile');
  if (!(await lstatOrNull(lock))) return false;
  if (!isWin) return true;
  // Unity が落ちるとロックファイルだけが残る。Unity.exe が動いておらず、書き込みで開けるなら残骸
  try { await (await fsp.open(lock, 'r+')).close(); return false; } catch { return true; }
}

// ================= 消す =================
const BUSY = new Set(['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY']);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function removeFile(p) {
  for (let i = 0; ; i++) {
    try { await fsp.unlink(p); return; } catch (e) {
      if (e.code === 'ENOENT') return;
      if (!BUSY.has(e.code) || i >= 3) throw e;
      if (i === 0) await fsp.chmod(p, 0o666).catch(() => {}); // 読み取り専用のファイル
      else await wait(100 * i);
    }
  }
}
// リンクやジャンクションは、リンクそのものだけを外す。先のファイルには触らない
async function removeLink(p) {
  try { await fsp.unlink(p); } catch (e) { if (e.code === 'ENOENT') return; await fsp.rmdir(p); }
}

// dir の中身をすべて消す。別のドライブがつながっている場所には入らない
async function removeTree(dir, dev, stats) {
  const ents = await fsp.readdir(dir, { withFileTypes: true });
  const one = async (e) => {
    const p = path.join(dir, e.name);
    try {
      const st = await fsp.lstat(p);
      if (st.isSymbolicLink()) await removeLink(p);
      else if (st.isDirectory()) {
        if (e.isSymbolicLink() || st.dev !== dev) { stats.failed++; return; }
        await removeTree(p, dev, stats);
      } else { await removeFile(p); stats.bytes += st.size; stats.files++; if (stats.onFile) stats.onFile(st.size); }
    } catch (err) { if (err.code !== 'ENOENT') stats.failed++; }
  };
  const files = ents.filter((e) => !e.isDirectory());
  for (let i = 0; i < files.length; i += BATCH) await Promise.all(files.slice(i, i + BATCH).map(one));
  for (const e of ents) if (e.isDirectory()) await one(e);
  try { await fsp.rmdir(dir); } catch (err) { if (err.code !== 'ENOENT' && err.code !== 'ENOTEMPTY') stats.failed++; }
}

// プロジェクトの Library と Temp を消す。戻り値の freed は実際に消したファイルの合計
async function cleanProject(dir, { onFile, commands } = {}) {
  const real = await fsp.realpath(dir).catch(() => null);
  if (!real || !(await isUnityProject(real))) throw new StorageError('not-project');
  if (await isOpenInUnity(real, commands)) throw new StorageError('in-use');

  const names = (await fsp.readdir(real)).filter(isRebuildable).sort(); // Library が先
  const trash = [];
  const skipped = [];
  for (const name of names) {
    const p = path.join(real, name);
    const st = await fsp.lstat(p);
    if (st.isSymbolicLink()) { skipped.push(name); continue; } // 別の場所へ逃がしてある Library には触らない
    if (!st.isDirectory()) continue;
    if (TRASH_RE.test(name)) { trash.push({ p, dev: st.dev }); continue; }
    const to = `${p}.kaihen-deleting-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    // Windows では、中のファイルを誰かが開いているとフォルダの名前を変えられない。これが最後の安全確認になる
    try { await fsp.rename(p, to); } catch (e) {
      if (e.code === 'ENOENT') continue;
      if (BUSY.has(e.code)) throw new StorageError('in-use');
      throw e;
    }
    trash.push({ p: to, dev: st.dev });
  }
  if (!trash.length && skipped.length) throw new StorageError('linked');
  const stats = { bytes: 0, files: 0, failed: 0, onFile };
  for (const t of trash) await removeTree(t.p, t.dev, stats);
  return { freed: stats.bytes, files: stats.files, failed: stats.failed, skipped };
}

module.exports = { REBUILDABLE, isRebuildable, isUnityProject, findProjects, knownFromTools, discover, scanProject, scanAll, findDuplicates, drivesFor, driveOf, driveSpace, outsideFolders, isOpenInUnity, commandUsesProject, unityCommandLines, cleanProject, pathKey };
