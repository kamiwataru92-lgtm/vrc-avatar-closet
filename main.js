const { app, BrowserWindow, ipcMain, dialog, shell, net } = require('electron');
const path = require('path');
const fs = require('fs');

const dataDir = () => app.getPath('userData');
const dataFile = () => path.join(dataDir(), 'data.json');
const imageDir = () => path.join(dataDir(), 'images');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#15131c',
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
  if (!app.isPackaged) return; // 開発中は無効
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
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('update:check', async () => {
  if (!autoUpdater) return { ok: false, error: app.isPackaged ? '更新機能を読み込めませんでした' : 'インストール版でのみ使えます' };
  try { await autoUpdater.checkForUpdates(); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e.message || e).split('\n')[0] }; }
});
ipcMain.handle('update:install', () => { if (autoUpdater) autoUpdater.quitAndInstall(); });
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
    title: '画像を選択',
    properties: ['openFile'],
    filters: [{ name: '画像', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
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
    title: kind === 'folder' ? 'フォルダを選択' : 'ファイルを選択',
    properties: [kind === 'folder' ? 'openDirectory' : 'openFile'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  return r.filePaths[0];
});

ipcMain.handle('path:show', (_e, p) => {
  if (!p) return 'パスが空です';
  if (!fs.existsSync(p)) return '見つかりません（移動・削除された可能性があります）';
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

async function boothFetch(url, asBuffer = false) {
  const res = await net.fetch(url, { headers: { 'User-Agent': UA, Referer: BOOTH + '/', 'Accept-Language': 'ja' } });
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

async function getItem(id) {
  const j = JSON.parse(await boothFetch(`${BOOTH}/ja/items/${id}.json`));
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
    thumb: img.resized || img.original ? await toDataUrl(img.resized || img.original) : '',
  };
}

async function searchIds(keyword) {
  const html = await boothFetch(`${BOOTH}/ja/search/${encodeURIComponent(keyword)}`);
  const ids = [];
  for (const m of html.matchAll(/\/items\/(\d{3,})/g)) if (!ids.includes(m[1])) ids.push(m[1]);
  return ids;
}

ipcMain.handle('booth:search', async (_e, keywords) => {
  // keywords: 候補の検索ワード（具体的な順）。最初にヒットしたもので結果を返す
  try {
    for (const kw of keywords) {
      if (!kw || !kw.trim()) continue;
      const ids = (await searchIds(kw.trim())).slice(0, 8);
      if (ids.length) {
        const items = (await Promise.all(ids.map((id) => getItem(id).catch(() => null)))).filter(Boolean);
        if (items.length) return { ok: true, keyword: kw, items };
      }
    }
    return { ok: true, keyword: keywords[keywords.length - 1] || '', items: [] };
  } catch (e) {
    return { ok: false, error: 'BOOTHに接続できませんでした（' + e.message + '）' };
  }
});

ipcMain.handle('booth:item', async (_e, urlOrId) => {
  const m = String(urlOrId).match(/items\/(\d+)/) || String(urlOrId).match(/^\s*(\d+)\s*$/);
  if (!m) return { ok: false, error: 'BOOTHの商品URLではないようです' };
  try { return { ok: true, item: await getItem(m[1]) }; }
  catch (e) { return { ok: false, error: '商品情報を取得できませんでした（' + e.message + '）' }; }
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
  try {
    root = root || defaultLibrary();
    if (!src || !fs.existsSync(src)) return { ok: false, error: '元のファイルが見つかりません' };
    if (isInside(root, src)) return { ok: true, path: src, skipped: true };
    if (isInside(src, root)) return { ok: false, error: '専用フォルダを含むフォルダは移動できません' };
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
    return { ok: false, error: e.code === 'EBUSY' || e.code === 'EPERM' ? 'ファイルが使用中のため移動できませんでした（Unityなどで開いていないか確認してください）' : '移動できませんでした（' + e.message + '）' };
  }
});
