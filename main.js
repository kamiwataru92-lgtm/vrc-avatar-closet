const { app, BrowserWindow, ipcMain, dialog, shell, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const I18N = require('./renderer/i18n.js');
const storage = require('./lib/unity-storage.js');
const tr = I18N.t;

// お試し版：公開前に試すための版。本番の登録データを写した別の場所で動かし、自動更新とファイルの移動はしない。
// 作り方は scripts/build-preview.js
const PREVIEW = !!require('./package.json').preview;
if (PREVIEW) {
  const real = app.getPath('userData');
  const dir = real + ' お試し版';
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(path.join(real, 'data.json'))) fs.copyFileSync(path.join(real, 'data.json'), path.join(dir, 'data.json'));
  }
  app.setPath('userData', dir);
}

const dataDir = () => app.getPath('userData');
const dataFile = () => path.join(dataDir(), 'data.json');
const imageDir = () => path.join(dataDir(), 'images');

function createWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#22262e',
    title: 'VRC改変アセット管理',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // リンクは外部ブラウザで開く
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

let mainWin = null;
app.whenReady().then(() => {
  fs.mkdirSync(imageDir(), { recursive: true });
  createWindow();
  mainWin = BrowserWindow.getAllWindows()[0];
  setupUpdater();
});

// ---- 自動アップデート（GitHub Releases） ----
let autoUpdater = null;
const sendUpdate = (status, data = {}) => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('update:status', { status, ...data }); };
function setupUpdater() {
  if (!app.isPackaged || PREVIEW) return; // 開発中とお試し版は無効
  try { ({ autoUpdater } = require('electron-updater')); } catch { return; }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpdate('checking'));
  autoUpdater.on('update-available', (i) => sendUpdate('available', { version: i.version }));
  autoUpdater.on('update-not-available', () => sendUpdate('latest'));
  autoUpdater.on('download-progress', (p) => sendUpdate('progress', { percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => sendUpdate('downloaded', { version: i.version }));
  autoUpdater.on('error', (e) => sendUpdate('error', { message: String(e && e.message || e).split('\n')[0] }));
  // 起動して少ししてから確認し、その後は3時間ごと
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 5000);
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 3 * 60 * 60 * 1000);
}
ipcMain.handle('app:version', () => app.getVersion() + (PREVIEW ? ' ' + tr('お試し版') : ''));
ipcMain.handle('app:setLang', (_e, lang) => {
  I18N.setLang(lang);
  if (mainWin && !mainWin.isDestroyed()) mainWin.setTitle(tr('VRC改変アセット管理'));
});
ipcMain.handle('update:check', async () => {
  if (!autoUpdater) return { ok: false, error: app.isPackaged ? tr('更新機能を読み込めませんでした') : tr('インストール版でのみ使えます') };
  try { await autoUpdater.checkForUpdates(); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e.message || e).split('\n')[0] }; }
});
ipcMain.handle('update:install', () => { if (autoUpdater) autoUpdater.quitAndInstall(); });
app.setAppUserModelId('com.kamiwataru92.kaihencloset'); // Windows の通知に必要
app.on('window-all-closed', () => app.quit());

// ---- データ読み書き ----
ipcMain.handle('data:load', () => {
  try {
    return JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
  } catch {
    return { avatars: [], assets: [] };
  }
});

ipcMain.handle('data:save', (_e, data) => {
  const tmp = dataFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  // 1世代バックアップ
  if (fs.existsSync(dataFile())) fs.copyFileSync(dataFile(), dataFile() + '.bak');
  fs.renameSync(tmp, dataFile());
  return true;
});

// ---- 画像：アプリのフォルダにコピーして保存 ----
function storeImage(src) {
  const ext = path.extname(src).toLowerCase() || '.png';
  const name = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
  const dest = path.join(imageDir(), name);
  fs.copyFileSync(src, dest);
  return dest;
}

ipcMain.handle('image:pick', async () => {
  const r = await dialog.showOpenDialog({
    title: tr('画像を選択'),
    properties: ['openFile'],
    filters: [{ name: tr('画像'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  return storeImage(r.filePaths[0]);
});

ipcMain.handle('image:store', (_e, src) => {
  if (!src || !fs.existsSync(src)) return null;
  return storeImage(src);
});

// ---- パス選択・オープン ----
ipcMain.handle('path:pick', async (_e, kind) => {
  const r = await dialog.showOpenDialog({
    title: kind === 'folder' ? tr('フォルダを選択') : tr('ファイルを選択'),
    properties: [kind === 'folder' ? 'openDirectory' : 'openFile'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  return r.filePaths[0];
});

ipcMain.handle('path:show', (_e, p) => {
  if (!p) return tr('パスが空です');
  if (!fs.existsSync(p)) return tr('見つかりません（移動・削除された可能性があります）');
  if (fs.statSync(p).isDirectory()) shell.openPath(p);
  else shell.showItemInFolder(p);
  return '';
});

ipcMain.handle('path:exists', (_e, p) => !!p && fs.existsSync(p));

ipcMain.handle('url:open', (_e, url) => {
  if (/^https?:\/\//.test(url)) shell.openExternal(url);
});

ipcMain.handle('data:openDir', () => shell.openPath(dataDir()));


// ---- BOOTH 検索 ----
const BOOTH = process.env.VRC_BOOTH_BASE || 'https://booth.pm';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

// adult: true のときはBOOTHの年齢確認（18歳以上）を済ませた状態で取得する。設定でユーザーが自分で確認してオンにしたときだけ
// BOOTH 用の専用セッション（Cookie 置き場）。手で付けた Cookie ヘッダーは送信時に捨てられるため、
// 年齢確認の Cookie（BOOTH の「はい」ボタンと同じ adult=t）はこのセッションに保存して送る
let boothSession = null;
async function getBoothSession(adult) {
  const { session } = require('electron');
  if (!boothSession) boothSession = session.fromPartition('booth');
  const u = new URL(BOOTH);
  if (adult === undefined) return boothSession; // 画像取得などは年齢確認の状態を変えない
  if (adult) {
    await boothSession.cookies.set({ url: BOOTH, name: 'adult', value: 't', path: '/', domain: u.hostname === 'localhost' || /^\d/.test(u.hostname) ? undefined : '.' + u.hostname.replace(/^www\./, ''), expirationDate: Math.floor(Date.now() / 1000) + 86400 });
  } else {
    for (const c of await boothSession.cookies.get({ name: 'adult' })) await boothSession.cookies.remove(BOOTH, c.name);
  }
  return boothSession;
}

async function boothFetch(url, asBuffer = false, adult = undefined) {
  const headers = { 'User-Agent': UA, Referer: BOOTH + '/', 'Accept-Language': 'ja' };
  const ses = await getBoothSession(adult);
  const res = await ses.fetch(url, { headers, credentials: 'include' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return asBuffer ? Buffer.from(await res.arrayBuffer()) : res.text();
}

async function toDataUrl(url) {
  try {
    const buf = await boothFetch(url, true);
    const ext = (url.match(/\.(png|webp|gif)(\?|$)/i) || [, 'jpeg'])[1].toLowerCase();
    return `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${buf.toString('base64')}`;
  } catch { return ''; }
}

async function getItem(id, adult = false) {
  const j = JSON.parse(await boothFetch(`${BOOTH}/ja/items/${id}.json`, false, adult));
  const img = (j.images && j.images[0]) || {};
  return {
    id: String(j.id || id),
    name: j.name || '',
    url: j.url || `${BOOTH}/ja/items/${id}`,
    shop: (j.shop && j.shop.name) || '',
    price: j.price || '',
    category: (j.category && j.category.name) || '',
    tags: (j.tags || []).map((t) => t.name).filter(Boolean),
    image: img.original || img.resized || '',
    full: true,
    thumb: img.resized || img.original ? await toDataUrl(img.resized || img.original) : '',
  };
}

const decodeHtml = (t) => String(t || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).trim();

// 検索結果ページの商品カードを読み取る（商品ごとのJSON取得はしない＝速い）
async function searchCards(keyword, adult = false) {
  const html = await boothFetch(`${BOOTH}/ja/search/${encodeURIComponent(keyword)}${adult ? '?adult=include' : ''}`, false, adult);
  if (adult && /18歳以上ですか/.test(html) && !/data-product-id=/.test(html)) throw Object.assign(new Error(tr('R18の年齢確認を通過できませんでした')), { ageGate: true });
  const cards = [];
  for (const block of html.split(/<li class="item-card/).slice(1)) {
    const id = (block.match(/data-product-id="(\d+)"/) || [])[1];
    if (!id) continue;
    const title = decodeHtml((block.match(/class="item-card__title[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1]);
    const shop = decodeHtml((block.match(/class="item-card__shop-name"[^>]*>([\s\S]*?)<\/div>/) || [])[1]);
    const cat = (block.match(/item-card__category-anchor[^>]*href="[^"]*\/browse\/([^"?]+)/) || [])[1];
    const price = decodeHtml((block.match(/class="price[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1]);
    const thumb = (block.match(/data-original="([^"]+)"/) || [])[1] || '';
    let category = '';
    try { category = cat ? decodeURIComponent(cat) : ''; } catch {}
    cards.push({ id, name: title || decodeHtml((block.match(/data-product-name="([^"]*)"/) || [])[1]), shop, category, price, thumbUrl: thumb, url: `${BOOTH}/ja/items/${id}`, tags: [] });
  }
  if (!cards.length) for (const m of html.matchAll(/\/items\/(\d{3,})/g)) if (!cards.some((c) => c.id === m[1])) cards.push({ id: m[1], name: '', shop: '', category: '', price: '', thumbUrl: '', url: `${BOOTH}/ja/items/${m[1]}`, tags: [] });
  return cards;
}

// ファイル名の単語が商品名・ショップ名にどれだけ含まれるか（0〜1）
const norm = (t) => String(t || '').toLowerCase().normalize('NFKC').replace(/[\s_\-.・【】\[\]()（）「」]/g, '');
function matchScore(card, tokens) {
  if (!tokens.length) return 0;
  const name = norm(card.name), shop = norm(card.shop);
  let hit = 0, total = 0;
  for (const t of tokens) {
    const w = norm(t);
    if (w.length < 2) continue;
    total += w.length;
    if (name.includes(w)) hit += w.length;
    else if (shop.includes(w)) hit += w.length * 0.5;
  }
  return total ? hit / total : 0;
}

ipcMain.handle('booth:search', async (_e, keywords, opts = {}) => {
  // keywords[0] がファイル名から作った一番具体的なワード。BOOTHは人気順なので、自分で関連度順に並べ直す
  try {
    const tokens = String(keywords[0] || '').split(/\s+/).filter(Boolean);
    const seen = new Map();
    let usedKw = keywords[0] || '';
    for (const kw of keywords.slice(0, 4)) {
      if (!kw || !kw.trim()) continue;
      const cards = (await searchCards(kw.trim(), !!opts.adult)).slice(0, 30);
      cards.forEach((c, i) => { if (!seen.has(c.id)) seen.set(c.id, { ...c, rank: seen.size + i / 100, score: matchScore(c, tokens) }); });
      const best = Math.max(0, ...[...seen.values()].map((c) => c.score));
      if (best >= 0.6) { usedKw = kw; break; } // 十分一致する候補が見つかったら追加検索しない
      usedKw = kw;
    }
    const all = [...seen.values()].sort((a, b) => b.score - a.score || a.rank - b.rank);
    const good = all.filter((c) => c.score > 0);
    const items = (good.length ? good : all).slice(0, 8);
    await Promise.all(items.map(async (c) => { c.thumb = c.thumbUrl ? await toDataUrl(c.thumbUrl) : ''; }));
    return { ok: true, keyword: usedKw, items, lowMatch: !good.length };
  } catch (e) {
    return { ok: false, error: e.ageGate ? e.message : tr('BOOTHに接続できませんでした（{msg}）', { msg: e.message }) };
  }
});

ipcMain.handle('booth:item', async (_e, urlOrId, opts = {}) => {
  const m = String(urlOrId).match(/items\/(\d+)/) || String(urlOrId).match(/^\s*(\d+)\s*$/);
  if (!m) return { ok: false, error: tr('BOOTHの商品URLではないようです') };
  try { return { ok: true, item: await getItem(m[1], !!opts.adult) }; }
  catch (e) { return { ok: false, error: tr('商品情報を取得できませんでした（{msg}）', { msg: e.message }) }; }
});

ipcMain.handle('booth:saveImage', async (_e, url) => {
  try {
    const buf = await boothFetch(url, true);
    const ext = (url.match(/\.(png|webp|gif|jpe?g)(\?|$)/i) || [, 'jpg'])[1].toLowerCase();
    const dest = path.join(imageDir(), `booth_${Date.now()}.${ext}`);
    fs.writeFileSync(dest, buf);
    return dest;
  } catch { return null; }
});


// ---- 専用フォルダ（ライブラリ）への移動 ----
const defaultLibrary = () => path.join(app.getPath('documents'), '改変クローゼット');
const safeName = (n) => (String(n || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[\s.]+$/g, '').trim().slice(0, 80) || '名称未設定');
const isInside = (root, p) => {
  const rel = path.relative(path.resolve(root), path.resolve(p));
  return rel === '' || (!!rel && !rel.startsWith('..') && !path.isAbsolute(rel));
};
function uniquePath(p) {
  if (!fs.existsSync(p)) return p;
  const dir = path.dirname(p), ext = path.extname(p), base = path.basename(p, ext);
  for (let i = 2; ; i++) {
    const c = path.join(dir, `${base} (${i})${ext}`);
    if (!fs.existsSync(c)) return c;
  }
}

ipcMain.handle('lib:default', () => defaultLibrary());
ipcMain.handle('lib:isInside', (_e, root, p) => !!p && isInside(root || defaultLibrary(), p));
ipcMain.handle('lib:open', (_e, root) => {
  const r = root || defaultLibrary();
  fs.mkdirSync(r, { recursive: true });
  return shell.openPath(r);
});

ipcMain.handle('lib:move', (_e, { src, root, category, name }) => {
  if (PREVIEW) return { ok: false, error: tr('お試し版では、ファイルを移動しません') };
  try {
    root = root || defaultLibrary();
    if (!src || !fs.existsSync(src)) return { ok: false, error: tr('元のファイルが見つかりません') };
    if (isInside(root, src)) return { ok: true, path: src, skipped: true };
    if (isInside(src, root)) return { ok: false, error: tr('専用フォルダを含むフォルダは移動できません') };
    const dir = path.join(root, safeName(category), safeName(name));
    fs.mkdirSync(dir, { recursive: true });
    const dest = uniquePath(path.join(dir, path.basename(src)));
    try {
      fs.renameSync(src, dest);
    } catch (e) {
      if (e.code !== 'EXDEV') throw e;
      // 別ドライブ：コピーしてから元を削除
      fs.cpSync(src, dest, { recursive: true, errorOnExist: true });
      fs.rmSync(src, { recursive: true, force: true });
    }
    return { ok: true, path: dest };
  } catch (e) {
    return { ok: false, error: e.code === 'EBUSY' || e.code === 'EPERM' ? tr('ファイルが使用中のため移動できませんでした（Unityなどで開いていないか確認してください）') : tr('移動できませんでした（{msg}）', { msg: e.message }) };
  }
});

// ---- KonoAsset からの引き継ぎ ----
// KonoAsset のデータフォルダ: <dataDir>/metadata/*.json（一覧）, images/（サムネ）, data/<ID>/（ファイル本体）
function konoDefaultDir() {
  // 設定でデータフォルダを変えている場合は preference.json の dataDirPath にある
  const prefPath = path.join(process.env.LOCALAPPDATA || path.join(app.getPath('home'), 'AppData', 'Local'), 'dev.konoasset.app', 'preference.json');
  try {
    const p = JSON.parse(fs.readFileSync(prefPath, 'utf8'));
    if (p.dataDirPath && fs.existsSync(path.join(p.dataDirPath, 'metadata'))) return p.dataDirPath;
  } catch {}
  const doc = path.join(app.getPath('documents'), 'KonoAsset');
  return fs.existsSync(path.join(doc, 'metadata')) ? doc : '';
}

function readKonoFile(dir, name) {
  const f = path.join(dir, 'metadata', name);
  if (!fs.existsSync(f)) return [];
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  const list = Array.isArray(j) ? j : Array.isArray(j.data) ? j.data : []; // 新形式 {version, data} / 旧形式 [...]
  return list.map((a) => {
    const d = a.description || {};
    const imgName = d.imageFilename || (d.imagePath ? path.basename(d.imagePath) : '');
    const img = imgName ? path.join(dir, 'images', imgName) : '';
    const dataPath = path.join(dir, 'data', String(a.id));
    return {
      id: String(a.id),
      name: d.name || '',
      creator: d.creator || '',
      tags: d.tags || [],
      memo: d.memo || '',
      boothItemId: d.boothItemId || null,
      category: a.category || '',
      supportedAvatars: a.supportedAvatars || [],
      image: img && fs.existsSync(img) ? img : '',
      path: fs.existsSync(dataPath) ? dataPath : '',
      createdAt: d.createdAt || null,
    };
  });
}

ipcMain.handle('kono:detect', () => konoDefaultDir());
ipcMain.handle('kono:read', (_e, dir) => {
  try {
    if (!dir || !fs.existsSync(path.join(dir, 'metadata'))) return { ok: false, error: tr('KonoAssetのデータが見つかりません（metadata フォルダがありません）') };
    return {
      ok: true,
      dir,
      avatars: readKonoFile(dir, 'avatars.json'),
      wearables: readKonoFile(dir, 'avatarWearables.json'),
      worldObjects: readKonoFile(dir, 'worldObjects.json'),
      others: readKonoFile(dir, 'otherAssets.json'),
    };
  } catch (e) {
    return { ok: false, error: tr('KonoAssetのデータを読み込めませんでした（{msg}）', { msg: e.message }) };
  }
});

// ---- Unity 用シェイプキースクリプトの書き出し ----
ipcMain.handle('unity:saveScript', async () => {
  const r = await dialog.showOpenDialog({ title: tr('Unityプロジェクトのフォルダを選択'), properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
  let dir = r.filePaths[0];
  if (fs.existsSync(path.join(dir, 'Assets'))) dir = path.join(dir, 'Assets', 'Editor');
  else if (path.basename(dir) === 'Assets') dir = path.join(dir, 'Editor');
  try {
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, 'KaihenClosetShapeKeys.cs');
    fs.copyFileSync(path.join(__dirname, 'renderer', 'unity', 'KaihenClosetShapeKeys.cs'), dest);
    return { ok: true, path: dest };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// ---- 容量の計算（ファイル・フォルダ） ----
async function sizeOf(p, deadline) {
  const st = await fs.promises.lstat(p);
  if (!st.isDirectory()) return st.size;
  let total = 0;
  for (const ent of await fs.promises.readdir(p, { withFileTypes: true })) {
    if (Date.now() > deadline) throw new Error('timeout');
    if (ent.isSymbolicLink()) continue;
    try { total += await sizeOf(path.join(p, ent.name), deadline); } catch (e) { if (e.message === 'timeout') throw e; }
  }
  return total;
}
ipcMain.handle('fs:size', async (_e, p) => {
  if (!p || !fs.existsSync(p)) return { ok: false };
  try { return { ok: true, bytes: await sizeOf(p, Date.now() + 60000) }; }
  catch { return { ok: false }; }
});
ipcMain.handle('fs:isDir', (_e, p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } });

// ---- Unity プロジェクトの容量整理 ----
// 調べた結果は storage.json に置く。登録データの data.json とは分けてあり、壊れても調べ直せばよい
const storageFile = () => path.join(dataDir(), 'storage.json');
const EMPTY_STORAGE = { version: 1, scannedAt: 0, projects: [], duplicates: [], outside: [], drives: [], history: [] };
let storageState = null;
function getStorage() {
  if (!storageState) {
    try { storageState = { ...EMPTY_STORAGE, ...JSON.parse(fs.readFileSync(storageFile(), 'utf8')) }; }
    catch { storageState = { ...EMPTY_STORAGE }; }
  }
  return storageState;
}
function saveStorage(next) {
  storageState = next;
  const tmpFile = storageFile() + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(next), 'utf8');
  fs.renameSync(tmpFile, storageFile());
}
const totals = (projects) => ({ total: projects.reduce((n, p) => n + p.total, 0), rebuildable: projects.reduce((n, p) => n + p.rebuildable, 0) });

let storageJob = null; // 調べる・消すは同時に1つだけ
let lastSent = 0;
function sendStorage(d, force) {
  if (!force && Date.now() - lastSent < 100) return;
  lastSent = Date.now();
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('storage:progress', d);
}

ipcMain.handle('storage:state', () => getStorage());
ipcMain.handle('storage:cancel', () => { if (storageJob && storageJob.abort) storageJob.abort.abort(); });
ipcMain.handle('storage:scan', async (_e, { roots = [], registered = [] } = {}) => {
  if (storageJob) return { ok: false, code: 'busy' };
  storageJob = { abort: new AbortController() };
  try {
    const r = await storage.scanAll({ roots, registered, signal: storageJob.abort.signal, onProgress: (d) => sendStorage({ kind: 'scan', ...d }, true) });
    const at = Date.now();
    const history = [...getStorage().history, { at, ...totals(r.projects), n: r.projects.length }].slice(-60);
    saveStorage({ ...EMPTY_STORAGE, ...r, scannedAt: at, history });
    return { ok: true, state: storageState };
  } catch (e) {
    return { ok: false, code: e.code === 'canceled' ? 'canceled' : 'error', error: e.message };
  } finally { storageJob = null; }
});

ipcMain.handle('storage:clean', async (_e, paths) => {
  if (storageJob) return { ok: false, code: 'busy' };
  storageJob = {};
  // 画面から届いた文字列をそのまま消さない。自分で調べて見つけたプロジェクトだけを対象にする
  const known = new Map(getStorage().projects.map((p) => [storage.pathKey(p.path), p]));
  const targets = [...new Set(paths || [])].map((p) => known.get(storage.pathKey(p))).filter(Boolean);
  const expected = targets.reduce((n, p) => n + p.rebuildable, 0);
  const results = [];
  let done = 0;
  try {
    for (const [i, p] of targets.entries()) {
      const prog = (force) => sendStorage({ kind: 'clean', i: i + 1, n: targets.length, name: p.name, done, expected }, force);
      prog(true);
      try { results.push({ path: p.path, name: p.name, ok: true, ...(await storage.cleanProject(p.path, { onFile: (n) => { done += n; prog(); } })) }); }
      catch (e) { results.push({ path: p.path, name: p.name, ok: false, code: e.code || 'error', error: e.message }); }
      // 消したあとの容量は、差し引きではなく数え直す
      const again = await storage.scanProject(p.path).catch(() => null);
      if (again) Object.assign(p, again.summary, { lastOpened: p.lastOpened, cleanedAt: Date.now() });
    }
    const st = getStorage();
    saveStorage({ ...st, drives: await storage.drivesFor(st.projects), history: results.some((r) => r.ok) ? [...st.history, { at: Date.now(), ...totals(st.projects), n: st.projects.length, cleaned: true }].slice(-60) : st.history });
    return { ok: true, results, state: storageState };
  } finally { storageJob = null; }
});

// 決めた容量を超えたときの Windows の通知
ipcMain.handle('storage:notify', (_e, { title, body }) => {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: String(title), body: String(body) });
  n.on('click', () => {
    if (!mainWin || mainWin.isDestroyed()) return;
    if (mainWin.isMinimized()) mainWin.restore();
    mainWin.focus();
    mainWin.webContents.send('storage:open');
  });
  n.show();
});
