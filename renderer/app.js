'use strict';

const CATEGORIES = [
  { key: 'base', label: 'アバター素体', color: '#ffd36b', icon: 'avatar' },
  { key: 'outfit', label: '衣装', color: '#ff7ab6', icon: 'outfit' },
  { key: 'hair', label: '髪', color: '#ffb46b', icon: 'hair' },
  { key: 'makeup', label: 'メイク・テクスチャ', color: '#c77dff', icon: 'makeup' },
  { key: 'accessory', label: 'アクセサリー', color: '#6bd5ff', icon: 'accessory' },
  { key: 'gimmick', label: '小物・ギミック', color: '#7dffb3', icon: 'gimmick' },
  { key: 'tool', label: 'シェーダー・ツール', color: '#9d96b3', icon: 'tool' },
  { key: 'other', label: 'その他', color: '#6f6888', icon: 'box' },
];
const catOf = (k) => CATEGORIES.find((c) => c.key === k) || CATEGORIES[CATEGORIES.length - 1];

let db = { avatars: [], assets: [] };
let view = 'avatars'; // avatars / assets / presets / storage
let catFilter = '';
let selectedId = null;
let modalState = null; // { type, item, image, assetIds }

const $ = (s) => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const imgUrl = (p) => (p ? 'file:///' + encodeURI(p.replace(/\\/g, '/')).replace(/#/g, '%23') : '');
const bg = (p) => (p ? `style="background-image:url('${imgUrl(p)}')"` : '');
const IMG_EXT = /\.(png|jpe?g|webp|gif)$/i;

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  const fresh = t.classList.contains('hidden');
  t.classList.remove('hidden');
  if (fresh) move(t, [{ transform: 'translate(-50%, 90px) scale(.9)' }, { transform: 'translate(-50%, 0)' }], { duration: 420, easing: SPRING });
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), 2200);
}

async function save() {
  try { await window.api.save(db); } catch (e) { toast(t('保存に失敗しました') + ': ' + e.message); }
}

// ================= 素体（キメラ対応） =================
const avatarBases = (a) => (a.chimera ? [a.headBase, a.bodyBase] : [a.base]).filter(Boolean);
function baseText(a) {
  if (a.chimera) return `${t('頭')} ${a.headBase || '-'} ＋ ${t('体')} ${a.bodyBase || '-'}`;
  return a.base || '';
}
const allBases = () => [...new Set(db.avatars.flatMap(avatarBases))];

// ================= シェイプキー =================
const FACE_RE = /eye|mouth|brow|cheek|nose|lip|tooth|teeth|tongue|jaw|face|blink|smile|vrc\.|mth|目|瞳|口|眉|頬|鼻|唇|歯|舌|まつ|まぶた|あご|顎|笑|怒|泣|照|表情|あ$|い$|う$|え$|お$/i;
function guessShapeGroup(mesh, name) {
  if (/face|head|顔|頭/i.test(mesh || '')) return 'face';
  return FACE_RE.test(name) ? 'face' : 'body';
}
// クリップボードの文字（Unityスクリプトの JSON か「名前 値」の行）を読み取る
function parseShapeKeys(text) {
  text = String(text || '').trim();
  const out = [];
  try {
    const j = JSON.parse(text);
    if (j && j.kaihenCloset === 'shapekeys' && Array.isArray(j.meshes)) {
      for (const m of j.meshes) for (const k of m.keys || []) out.push({ mesh: m.mesh || '', name: k.name, value: Number(k.value) || 0 });
      return out;
    }
  } catch {}
  for (const line of text.split(/\r?\n/)) {
    const mm = line.trim().match(/^(.+?)[\s,:=\t]+(-?\d+(?:\.\d+)?)\s*$/);
    if (mm) out.push({ mesh: '', name: mm[1].trim(), value: Number(mm[2]) });
  }
  return out;
}
function shapeKeysToUnityJson(keys) {
  const byMesh = new Map();
  for (const k of keys) {
    if (!k.name) continue;
    if (!byMesh.has(k.mesh || '')) byMesh.set(k.mesh || '', []);
    byMesh.get(k.mesh || '').push({ name: k.name, value: Number(k.value) || 0 });
  }
  return JSON.stringify({ kaihenCloset: 'shapekeys', meshes: [...byMesh].map(([mesh, ks]) => ({ mesh, keys: ks })) });
}

// ================= 画面の種類 =================
const VIEW_TYPE = { avatars: 'avatar', assets: 'asset', presets: 'preset' };
const TYPE_VIEW = { avatar: 'avatars', asset: 'assets', preset: 'presets' };
const listOf = (type) => (type === 'avatar' ? db.avatars : type === 'preset' ? db.presets : db.assets);
const VIEW_TITLE = { avatars: 'アバター', assets: 'アセット', presets: 'プリセット' };

// ================= 一覧 =================
const linkedAssets = (a) => a.assetIds.map((id) => db.assets.find((x) => x.id === id)).filter(Boolean);
function renderNav() {
  const n = { avatars: db.avatars.length || '', assets: db.assets.length || '', presets: db.presets.length || '', storage: storageNavText() };
  document.querySelectorAll('[data-count]').forEach((el) => { el.textContent = n[el.dataset.count]; });
}
function renderCats() {
  const box = $('#catFilter');
  box.classList.toggle('hidden', view !== 'assets' || !db.assets.length);
  if (view !== 'assets') return;
  const count = (k) => db.assets.filter((a) => a.category === k).length;
  box.innerHTML = [['', t('すべて'), db.assets.length], ...CATEGORIES.map((c) => [c.key, t(c.label), count(c.key)])]
    .filter(([k, , n]) => !k || n || k === catFilter)
    .map(([k, l, n]) => `<button type="button" class="cat-tab" aria-pressed="${k === catFilter}" data-cat="${k}">${esc(l)}<span>${n}</span></button>`).join('');
}
const cardHtml = (a, { cls, icon, meta, foot }) => `
  <button type="button" class="card ${cls} ${a.id === selectedId ? 'selected' : ''}" data-id="${a.id}">
    <span class="thumb" ${bg(a.image)}>${a.image ? '' : ic(icon)}</span>
    <span class="name">${esc(a.name)}</span>
    <span class="meta">${meta}</span>
    <span class="foot-meta">${foot}</span>
  </button>`;

let shown = ''; // 直前に出していた画面。変わったときだけ、登場の動きを付ける
function render() {
  const now = `${view}/${catFilter}`, enter = shown !== now;
  const before = enter ? new Map() : rectsOf('#list .card', 'id');
  shown = now;
  renderNav();
  moveLens();
  setAmbience();
  $('#library').classList.toggle('hidden', view === 'storage');
  $('#storage').classList.toggle('hidden', view !== 'storage');
  if (view === 'storage') { $('#detail').classList.add('hidden'); renderStorage(enter); updateGlass(); return; }
  $('#viewTitle').textContent = t(VIEW_TITLE[view]);
  renderCats();
  const q = $('#search').value.trim().toLowerCase();
  const list = $('#list');
  const empty = $('#empty');
  list.dataset.view = view;
  const all = listOf(VIEW_TYPE[view]);
  let items, html, first;

  if (view === 'presets') {
    items = all.filter((a) => !q || [a.name, a.base, a.memo].join(' ').toLowerCase().includes(q));
    const cnt = (a, g) => (a.shapeKeys || []).filter((k) => k.group === g).length;
    // 値の並びをそのまま小さな棒グラフにして、プリセットごとの違いを見せる
    const bars = (a) => (a.shapeKeys || []).slice(0, 24).map((k) => `<i style="height:${Math.max(4, Math.min(100, Math.abs(k.value)))}%"></i>`).join('');
    html = items.map((a) => `
      <button type="button" class="card preset-card ${a.id === selectedId ? 'selected' : ''}" data-id="${a.id}">
        <span class="bars">${bars(a)}</span>
        <span class="name">${esc(a.name)}</span>
        <span class="meta">${esc(a.base || t('共通'))}</span>
        <span class="foot-meta">${t('顔')} ${cnt(a, 'face')}　${t('体')} ${cnt(a, 'body')}</span>
      </button>`);
    first = t('まだプリセットがありません。<br>アバターの編集画面で「プリセットとして保存」を押すか、「追加」から作れます。');
  } else if (view === 'avatars') {
    items = all.filter((a) => !q || [a.name, ...avatarBases(a), a.memo].join(' ').toLowerCase().includes(q));
    html = items.map((a) => cardHtml(a, { cls: 'av', icon: 'avatar', meta: esc(baseText(a) || t('素体未設定')), foot: `${t('アセット')} ${linkedAssets(a).length}` }));
    first = t('まだアバターがありません。<br>右上の「追加」から改変アバターを登録しましょう。');
  } else {
    items = all.filter((a) =>
      (!catFilter || a.category === catFilter) &&
      (!q || [a.name, a.shop, a.compat, a.tags, a.memo, t(catOf(a.category).label)].join(' ').toLowerCase().includes(q)));
    html = items.map((a) => {
      const c = catOf(a.category);
      const used = db.avatars.filter((v) => v.assetIds.includes(a.id)).length;
      return cardHtml(a, { cls: 'as', icon: c.icon, meta: esc(a.shop || t('ショップ未設定')), foot: `<b class="dot" style="--c:${c.color}"></b>${t(c.label)}　${t('使用')} ${used}` });
    });
    first = t('まだアセットがありません。<br>「追加」か、unitypackage や zip をこの画面にドラッグ&ドロップで登録できます。');
  }
  list.innerHTML = html.join('');
  empty.innerHTML = all.length ? t('見つかりませんでした') : first;
  empty.classList.toggle('hidden', items.length > 0);
  renderDetail();
  glideCards(before, enter);
  updateGlass();
}

// ================= 詳細パネル =================
async function renderDetail() {
  const panel = $('#detail');
  const item = listOf(VIEW_TYPE[view]).find((a) => a.id === selectedId);
  if (!item) { panel.classList.add('hidden'); return; }
  if (panel.classList.contains('hidden')) move(panel, [{ opacity: 0, transform: 'translateX(60px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: SPRING });
  panel.classList.remove('hidden');
  if (panel.dataset.shows !== item.id) { panel.dataset.shows = item.id; panel.scrollTop = 0; }

  if (view === 'presets') {
    panel.innerHTML = `
      <button type="button" class="close icon-btn" data-act="close" title="${t('閉じる')}">${ic('close')}</button>
            <h2>${esc(item.name)}</h2>
      <div class="sub">${t('対象の素体：')}${esc(item.base || t('共通'))}</div>
      ${item.memo ? `<div class="memo">${esc(item.memo)}</div>` : ''}
      <div class="actions"><button type="button" class="ghost" data-act="edit">${t('編集')}</button></div>
      ${shapeKeysDetail(item) || `<div class="hint">${t('このタブにシェイプキーがありません')}</div>`}`;
    return;
  }
  if (view === 'avatars') {
    const assets = item.assetIds.map((id) => db.assets.find((x) => x.id === id)).filter(Boolean);
    const groups = CATEGORIES.map((c) => ({ c, list: assets.filter((a) => a.category === c.key) })).filter((g) => g.list.length);
    panel.innerHTML = `
      <button type="button" class="close icon-btn" data-act="close" title="${t('閉じる')}">${ic('close')}</button>
      ${item.image ? `<div class="big-thumb av" ${bg(item.image)}></div>` : ''}
      <h2>${esc(item.name)}</h2>
      <div class="sub">${item.chimera ? esc(baseText(item)) : t('素体：') + esc(item.base || t('未設定'))}</div>
      ${item.memo ? `<div class="memo">${esc(item.memo)}</div>` : ''}
      <div class="actions">
        <button type="button" class="ghost" data-act="edit">${t('編集')}</button>
        <button type="button" class="ghost" data-act="copyList">${t('使用アセットをコピー')}</button>
      </div>
      ${storageDetail(item)}
      ${shapeKeysDetail(item)}
      <h3>${t('使っているアセット（{n}）', { n: assets.length })}<button type="button" class="ghost" data-act="link">${ic('plus')}${t('紐づけ')}</button></h3>
      ${groups.length ? groups.map((g) => `
        <div class="group-title"><b class="dot" style="--c:${g.c.color}"></b>${t(g.c.label)}</div>
        ${g.list.map((a) => `
          <div class="row">
            <div class="mini" ${bg(a.image)}>${a.image ? '' : ic(g.c.icon)}</div>
            <div class="info">
              <div class="n" data-goto="${a.id}">${esc(a.name)}</div>
              <div class="s">${esc(a.shop || '')}</div>
            </div>
            ${a.url ? `<button type="button" class="icon-btn" title="${t('BOOTHを開く')}" data-url="${esc(a.url)}">${ic('link')}</button>` : ''}
            ${a.path ? `<button type="button" class="icon-btn" title="${t('フォルダを開く')}" data-path="${esc(a.path)}">${ic('folder')}</button>` : ''}
            <button type="button" class="icon-btn" title="${t('紐づけを外す')}" data-unlink="${a.id}">${ic('close')}</button>
          </div>`).join('')}`).join('')
      : `<div class="hint">${t('まだ紐づいていません。「紐づけ」から選べます。')}</div>`}
    `;
  } else {
    const c = catOf(item.category);
    const users = db.avatars.filter((v) => v.assetIds.includes(item.id));
    const exists = item.path ? await window.api.pathExists(item.path) : true;
    const inLib = item.path ? await window.api.libIsInside(db.settings.libraryDir, item.path) : true;
    if (selectedId !== item.id) return; // 非同期中に選択が変わった
    panel.innerHTML = `
      <button type="button" class="close icon-btn" data-act="close" title="${t('閉じる')}">${ic('close')}</button>
      ${item.image ? `<div class="big-thumb" ${bg(item.image)}></div>` : ''}
      <h2>${esc(item.name)}</h2>
      <div class="sub"><b class="dot" style="--c:${c.color}"></b>${t(c.label)}　${esc(item.shop || t('ショップ未設定'))}</div>
      ${item.compat ? `<div class="sub">${t('対応素体：')}${esc(item.compat)}</div>` : ''}
      ${item.tags ? item.tags.split(/[,、\s]+/).filter(Boolean).map((tag) => `<span class="chip">${esc(tag)}</span>`).join('') : ''}
      ${item.memo ? `<div class="memo">${esc(item.memo)}</div>` : ''}
      <div class="actions">
        <button type="button" class="ghost" data-act="edit">${t('編集')}</button>
        ${item.url ? `<button type="button" class="ghost" data-url="${esc(item.url)}">${ic('link')}${t('BOOTH/ショップを開く')}</button>` : ''}
        ${item.path ? `<button type="button" class="ghost" data-path="${esc(item.path)}">${ic('folder')}${t('フォルダを開く')}</button>` : ''}
        ${item.path && exists && !inLib ? `<button type="button" class="ghost" data-act="moveLib">${ic('box')}${t('専用フォルダへ移動')}</button>` : ''}
      </div>
      ${item.path ? `<div class="path ${exists ? '' : 'missing'}">${exists ? '' : t('見つかりません：')}${esc(item.path)}</div>` : ''}
      <h3>${t('使っているアバター（{n}）', { n: users.length })}</h3>
      ${users.length ? users.map((v) => `
        <div class="row">
          <div class="mini" ${bg(v.image)}>${v.image ? '' : ic('avatar')}</div>
          <div class="info"><div class="n" data-goto-avatar="${v.id}">${esc(v.name)}</div><div class="s">${esc(baseText(v))}</div></div>
        </div>`).join('') : `<div class="hint">${t('どのアバターにも使われていません。')}</div>`}
    `;
  }
}

$('#detail').addEventListener('click', async (e) => {
  const tg = e.target.closest('button, [data-goto], [data-goto-avatar]');
  if (!tg) return;
  if (tg.dataset.url) return window.api.openUrl(tg.dataset.url);
  if (tg.dataset.path) {
    const err = await window.api.showPath(tg.dataset.path);
    if (err) toast(err);
    return;
  }
  if (tg.dataset.goto) { switchView('assets', tg.dataset.goto); return; }
  if (tg.dataset.gotoAvatar) { switchView('avatars', tg.dataset.gotoAvatar); return; }
  if (tg.dataset.unlink) {
    const av = db.avatars.find((a) => a.id === selectedId);
    av.assetIds = av.assetIds.filter((id) => id !== tg.dataset.unlink);
    await save(); render();
    return;
  }
  const act = tg.dataset.act;
  if (act === 'close') { selectedId = null; render(); }
  if (act === 'edit') openForm(VIEW_TYPE[view], selectedId);
  if (act === 'link') openLinkPicker();
  if (act === 'moveLib') {
    const a = db.assets.find((x) => x.id === selectedId);
    if (a && confirm(t('「{name}」のファイルを専用フォルダへ移動しますか？', { name: a.name })) && await moveToLibrary(a)) { await save(); render(); }
  }
  if (act === 'moveAvPkg') {
    const av = db.avatars.find((a) => a.id === selectedId);
    if (av && confirm(t('「{name}」のファイルを専用フォルダへ移動しますか？', { name: av.name })) && await moveAvatarPackage(av)) { await save(); render(); }
    return;
  }
  if (act === 'toStorage') { openStorageFor(db.avatars.find((a) => a.id === selectedId).projectPath); return; }
  if (act === 'copyShapes' || act === 'copyShapesText') {
    const av = listOf(VIEW_TYPE[view]).find((a) => a.id === selectedId);
    const text = act === 'copyShapes' ? shapeKeysToUnityJson(av.shapeKeys || []) : (av.shapeKeys || []).map((k) => `${k.name}\t${k.value}`).join('\n');
    await navigator.clipboard.writeText(text);
    toast(act === 'copyShapes' ? t('Unity用にコピーしました（Unityで「シェイプキーを貼り付け」）') : t('クリップボードにコピーしました'));
    return;
  }
  if (act === 'copyList') {
    const av = db.avatars.find((a) => a.id === selectedId);
    const text = [`【${av.name}】${av.chimera ? baseText(av) : t('素体：') + (av.base || '-')}`]
      .concat(av.assetIds.map((id) => db.assets.find((x) => x.id === id)).filter(Boolean)
        .map((a) => `・[${t(catOf(a.category).label)}] ${a.name}${a.shop ? ' / ' + a.shop : ''}${a.url ? ' ' + a.url : ''}`))
      .join('\n');
    await navigator.clipboard.writeText(text);
    toast(t('クリップボードにコピーしました'));
  }
});

function switchView(v, id = null) {
  view = v;
  selectedId = id;
  document.querySelectorAll('.nav[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  $('#search').value = '';
  catFilter = '';
  render();
}

// ================= フォーム =================
function openForm(type, id = null, preset = {}) {
  const src = id ? listOf(type).find((x) => x.id === id) : null;
  const item = { ...(src || {}), ...preset };
  modalState = { type, id, image: item.image || '' };
  const m = $('#modal');

  if (type === 'preset') {
    m.innerHTML = `
      <h2>${id ? t('プリセットを編集') : t('プリセットを追加')}</h2>
      <div class="two">
        <div class="field"><label>${t('プリセット名')}</label><input name="name" required value="${esc(item.name)}" placeholder="${t('例：舞夜 細身ボディ')}"></div>
        <div class="field"><label>${t('対象の素体（任意）')}</label><input name="base" list="baseList" value="${esc(item.base)}" placeholder="${t('例：舞夜')}"></div>
      </div>
      <datalist id="baseList">${allBases().map((b) => `<option value="${esc(b)}">`).join('')}</datalist>
      <div class="field"><label>${t('シェイプキー')}</label><div id="shapeEditor"></div></div>
      <div class="field"><label>${t('メモ')}</label><textarea name="memo">${esc(item.memo)}</textarea></div>
      ${formFoot(id)}`;
    modalState.shapeKeys = (item.shapeKeys || []).map((k) => ({ ...k }));
    modalState.shapeTab = (item.shapeKeys || []).some((k) => k.group === 'face') && !(item.shapeKeys || []).some((k) => k.group === 'body') ? 'face' : 'body';
    drawShapeEditor();
  } else if (type === 'avatar') {
    m.innerHTML = `
      <h2>${id ? t('アバターを編集') : t('アバターを追加')}</h2>
      ${imgField()}
      <div class="two">
        <div class="field"><label>${t('名前（改変の呼び名）')}</label><input name="name" required value="${esc(item.name)}" placeholder="${t('例：黒ドレス舞夜')}"></div>
        <div class="field single-base ${item.chimera ? 'hidden' : ''}"><label>${t('素体')}</label><input name="base" list="baseList" value="${esc(item.base)}" placeholder="${t('例：舞夜')}"></div>
      </div>
      <label class="check" style="margin-bottom:10px"><input type="checkbox" name="chimera" ${item.chimera ? 'checked' : ''}> ${t('キメラ（頭と体で別の素体を使う）')}</label>
      <div class="two chimera-bases ${item.chimera ? '' : 'hidden'}">
        <div class="field"><label>${t('頭の素体')}</label><input name="headBase" list="baseList" value="${esc(item.headBase)}" placeholder="${t('例：舞夜')}"></div>
        <div class="field"><label>${t('体の素体')}</label><input name="bodyBase" list="baseList" value="${esc(item.bodyBase)}" placeholder="${t('例：桔梗')}"></div>
      </div>
      <datalist id="baseList">${allBases().map((b) => `<option value="${esc(b)}">`).join('')}</datalist>
      <div class="field"><label>${t('unitypackage（改変後のアバターの保存データ）')}</label>
        <div class="inline"><input name="packagePath" value="${esc(item.packagePath)}" placeholder="${t('ドラッグ&ドロップでもOK')}">
          <button type="button" class="ghost" data-pick-av="packagePath">${t('ファイル')}</button></div>
        <div class="hint" style="margin-top:4px">${t('Unityでアバターを右クリック →「Kaihen Closet」→「改変アバターをunitypackageで保存」で書き出せます。')} <button type="button" class="link" data-sk="script">${t('Unity用スクリプトを入れる')}</button></div></div>
      <div class="field"><label>${t('Unityプロジェクトのフォルダ（任意）')}</label>
        <div class="inline"><input name="projectPath" value="${esc(item.projectPath)}" placeholder="${t('例：C:\\VRC\\MyAvatarProject')}">
          <button type="button" class="ghost" data-pick-av="projectPath">${t('フォルダ')}</button></div></div>
      <div class="field"><label>${t('シェイプキー')}</label><div id="shapeEditor"></div></div>
      <div class="field"><label>${t('メモ（改変のポイント、Blueprint IDなど）')}</label><textarea name="memo">${esc(item.memo)}</textarea></div>
      ${formFoot(id)}`;
    modalState.shapeKeys = (item.shapeKeys || []).map((k) => ({ ...k }));
    modalState.shapeTab = 'face';
    drawShapeEditor();
  } else {
    m.innerHTML = `
      <h2>${id ? t('アセットを編集') : t('アセットを追加')}</h2>
      <div class="booth-box">
        <div class="field" style="margin:0"><label>${t('BOOTHで商品を探す')}</label>
          <div class="inline"><input id="boothKw" value="${esc(item.path ? keywordsFromFile(item.path)[0] : (item.name || ''))}" placeholder="${t('商品名・ショップ名など')}">
          <button type="button" class="ghost" data-act="boothSearch">${ic('search')}${t('検索')}</button></div></div>
        <div id="boothResults"></div>
      </div>
      ${imgField()}
      <div class="field"><label>${t('アセット名')}</label><input name="name" required value="${esc(item.name)}" placeholder="${t('例：〇〇ワンピース')}"></div>
      <div class="two">
        <div class="field"><label>${t('種類')}</label><select name="category">${CATEGORIES.map((c) => `<option value="${c.key}" ${item.category === c.key ? 'selected' : ''}>${t(c.label)}</option>`).join('')}</select></div>
        <div class="field"><label>${t('ショップ名')}</label><input name="shop" list="shopList" value="${esc(item.shop)}"></div>
      </div>
      <datalist id="shopList">${[...new Set(db.assets.map((a) => a.shop).filter(Boolean))].map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
      <div class="field"><label>${t('BOOTH / ショップのURL（貼って「取得」で自動入力）')}</label>
        <div class="inline"><input name="url" value="${esc(item.url)}" placeholder="https://〇〇.booth.pm/items/...">
        <button type="button" class="ghost" data-act="boothFetchUrl">${t('取得')}</button></div></div>
      <div class="field"><label>${t('PC上の保存場所（unitypackage・zip・フォルダ）')}</label>
        <div class="inline"><input name="path" value="${esc(item.path)}" placeholder="${t('ドラッグ&ドロップでもOK')}">
          <button type="button" class="ghost" data-pick="file">${t('ファイル')}</button>
          <button type="button" class="ghost" data-pick="folder">${t('フォルダ')}</button></div></div>
      <div class="two">
        <div class="field"><label>${t('対応素体')}</label><input name="compat" value="${esc(item.compat)}" placeholder="${t('例：舞夜, 桔梗')}"></div>
        <div class="field"><label>${t('タグ（カンマ区切り）')}</label><input name="tags" value="${esc(item.tags)}" placeholder="${t('例：黒, 地雷系')}"></div>
      </div>
      <div class="field"><label>${t('メモ')}</label><textarea name="memo">${esc(item.memo)}</textarea></div>
      ${formFoot(id)}`;
  }
  showModal();
  m.querySelector('[name=name]').focus();
  if (type === 'asset' && !id && item.path && !item.url) runBoothSearch(keywordsFromFile(item.path));
}

function imgField() {
  return `<div class="field"><label>${t('サムネイル画像')}</label><div class="img-pick">
    <div class="prev" id="imgPrev" ${bg(modalState.image)}>${modalState.image ? '' : ic('image')}</div>
    <div><button type="button" class="ghost" data-act="pickImg">${t('画像を選ぶ')}</button>
    ${modalState.image ? `<button type="button" class="ghost" data-act="clearImg">${t('外す')}</button>` : ''}
    <div class="hint" style="margin-top:6px">${t('VRChatのスクショなどをドロップしてもOK')}</div></div></div></div>`;
}
function formFoot(id) {
  return `<div class="foot">
    ${id ? `<button type="button" class="danger" data-act="delete">${t('削除')}</button>` : ''}
    <button type="button" class="ghost" data-act="cancel">${t('キャンセル')}</button>
    <button type="submit" class="primary">${t('保存')}</button></div>`;
}
function setModalImage(p) {
  modalState.image = p;
  const prev = $('#imgPrev');
  if (prev) { prev.style.backgroundImage = p ? `url('${imgUrl(p)}')` : ''; prev.innerHTML = p ? '' : ic('image'); }
}
function closeModal() {
  const wasSettings = modalState && modalState.type === 'settings';
  if (wasSettings) applySettings(db.settings);
  hideModal(); $('#modal').classList.remove('wide'); $('#modal').oninput = null; $('#modal').onchange = null; modalState = null;
  if (wasSettings) { applyLanguage(); render(); }
}

$('#modal').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b || !modalState) return;
  if (b.dataset.pick) {
    const p = await window.api.pickPath(b.dataset.pick);
    if (p) {
      $('#modal [name=path]').value = p;
      const nameInput = $('#modal [name=name]');
      if (!nameInput.value) nameInput.value = baseName(p);
    }
    return;
  }
  const act = b.dataset.act;
  if (act === 'boothSearch') { const kw = $('#boothKw').value.trim(); if (kw) runBoothSearch([kw]); return; }
  if (act === 'boothFetchUrl') { fetchBoothUrl(); return; }
  if (b.dataset.boothPick) { applyBoothItem(modalState.booth[Number(b.dataset.boothPick)]); return; }
  if (b.dataset.boothOpen) { window.api.openUrl(b.dataset.boothOpen); return; }
  if (act === 'cancel') closeModal();
  if (act === 'pickImg') { const p = await window.api.pickImage(); if (p) setModalImage(p); }
  if (act === 'clearImg') setModalImage('');
  if (act === 'delete') {
    const isAv = modalState.type === 'avatar';
    const name = $('#modal [name=name]').value;
    if (!confirm(t('「{name}」を削除しますか？\n（PC上のファイルは消えません）', { name }))) return;
    if (isAv) db.avatars = db.avatars.filter((a) => a.id !== modalState.id);
    else if (modalState.type === 'preset') db.presets = db.presets.filter((a) => a.id !== modalState.id);
    else {
      db.assets = db.assets.filter((a) => a.id !== modalState.id);
      db.avatars.forEach((v) => { v.assetIds = v.assetIds.filter((id) => id !== modalState.id); });
    }
    selectedId = null;
    closeModal(); await save(); render();
  }
});

$('#modal').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'boothKw') { e.preventDefault(); const kw = e.target.value.trim(); if (kw) runBoothSearch([kw]); }
});

$('#modal').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!modalState) return;
  const f = Object.fromEntries(new FormData(e.target).entries());
  if (modalState.type === 'clean') return runClean();
  if (modalState.type === 'pick') return applyLinkPicker();
  if (modalState.type === 'kono') return runKonoImport();
  if (modalState.type === 'settings') {
    db.settings = modalState.draft; modalState = null; closeModal(); await save(); applyLanguage(); render(); toast(t('設定を保存しました')); return;
  }
  const isAv = modalState.type === 'avatar';
  const isPreset = modalState.type === 'preset';
  const listArr = listOf(modalState.type);
  let item = modalState.id ? listArr.find((x) => x.id === modalState.id) : null;
  if (!item) {
    item = { id: uid(), createdAt: Date.now(), ...(isAv ? { assetIds: [] } : {}) };
    listArr.unshift(item);
  }
  Object.assign(item, f, { image: modalState.image, updatedAt: Date.now() });
  if (isAv || isPreset) item.shapeKeys = cleanShapeKeys(modalState.shapeKeys);
  if (isPreset) delete item.image;
  if (isAv) {
    item.chimera = !!f.chimera;
  }
  if (!isAv && !isPreset && db.settings.autoMove && item.path) await moveToLibrary(item, true);
  if (isAv && db.settings.autoMove && item.packagePath) await moveAvatarPackage(item, true);
  if (TYPE_VIEW[modalState.type] !== view) switchView(TYPE_VIEW[modalState.type]);
  selectedId = item.id;
  closeModal(); await save(); render();
  toast(t('保存しました'));
});



// ================= 改変アバターの保存データ（unitypackage / Unityプロジェクト） =================
async function moveAvatarPackage(av, quiet = false) {
  const r = await window.api.libMove({ src: av.packagePath, root: db.settings.libraryDir, category: t('改変アバター'), name: av.name });
  if (!r.ok) { toast(r.error); return false; }
  if (r.skipped) { if (!quiet) toast(t('すでに専用フォルダに入っています')); return true; }
  av.packagePath = r.path;
  setTimeout(() => toast(t('専用フォルダに移動しました')), 600);
  return true;
}
function fmtBytes(n) {
  if (n == null) return '';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n < 10 && i ? 1 : 0)} ${u[i]}`;
}
const sizeCache = new Map();
async function fillSizes() {
  for (const el of document.querySelectorAll('[data-size-of]')) {
    const p = el.dataset.sizeOf;
    if (!sizeCache.has(p)) sizeCache.set(p, window.api.sizeOf(p));
    const r = await sizeCache.get(p);
    if (el.isConnected) el.textContent = r.ok ? fmtBytes(r.bytes) : '—';
  }
}
function storageDetail(av) {
  if (!av.packagePath && !av.projectPath) return '';
  const name = (p) => esc(p.split(/[\\/]/).pop());
  setTimeout(fillSizes, 0);
  const scanned = av.projectPath && storageProjectOf(av.projectPath);
  return `<h3>${t('保存データ')}</h3>
    ${av.packagePath ? `<div class="row">
      <div class="mini">${ic('box')}</div>
      <div class="info"><div class="n" title="${esc(av.packagePath)}">${name(av.packagePath)}</div><div class="s">unitypackage　<span data-size-of="${esc(av.packagePath)}">…</span></div></div>
      <button type="button" class="icon-btn" title="${t('フォルダを開く')}" data-path="${esc(av.packagePath)}">${ic('folder')}</button>
      <button type="button" class="icon-btn" title="${t('専用フォルダへ移動')}" data-act="moveAvPkg">${ic('save')}</button>
    </div>` : ''}
    ${av.projectPath ? `<div class="row">
      <div class="mini">${ic('storage')}</div>
      <div class="info"><div class="n" title="${esc(av.projectPath)}">${name(av.projectPath)}</div><div class="s">${t('Unityプロジェクト')}　${scanned ? fmtBytes(scanned.total) : `<span data-size-of="${esc(av.projectPath)}">${t('計算中…')}</span>`}</div></div>
      <button type="button" class="icon-btn" title="${t('フォルダを開く')}" data-path="${esc(av.projectPath)}">${ic('folder')}</button>
    </div>
    ${scanned && scanned.rebuildable > 0 ? `<button type="button" class="ghost wide-btn" data-act="toStorage">${t('このうち {size} は片付けられます', { size: fmtBytes(scanned.rebuildable) })}${ic('chevron')}</button>` : ''}
    ${av.packagePath ? `<div class="hint">${t('unitypackageを別のプロジェクトに読み込んで問題がないことを確認できたら、このUnityプロジェクトは削除して容量を空けられます。')}</div>` : ''}` : ''}`;
}


// ================= シェイプキーの共通処理・プリセット =================
const cleanShapeKeys = (keys) => (keys || []).filter((k) => k.name && String(k.name).trim()).map((k) => ({ ...k, name: String(k.name).trim(), value: Number(k.value) || 0, group: k.group || guessShapeGroup(k.mesh, k.name) }));
// 同じ名前は値を上書き、無いものは追加する
function mergeShapeKeys(target, incoming) {
  let added = 0, updated = 0;
  for (const g of incoming) {
    const ex = target.find((k) => k.name === g.name && (!g.mesh || !k.mesh || k.mesh === g.mesh));
    if (ex) { ex.value = g.value; updated++; }
    else { target.push({ ...g, group: g.group || guessShapeGroup(g.mesh, g.name) }); added++; }
  }
  return { added, updated };
}
function presetOptions() {
  // フォームに入力中の素体に合うものを先に並べる
  const f = Object.fromEntries(new FormData($('#modal')).entries());
  const bases = [f.base, f.headBase, f.bodyBase].filter(Boolean);
  const fits = (p) => !p.base || bases.includes(p.base);
  return [...db.presets].sort((a, b) => Number(fits(b)) - Number(fits(a))).map((p) => {
    const n = (g) => (p.shapeKeys || []).filter((k) => k.group === g).length;
    return `<option value="${p.id}">${fits(p) ? '★ ' : ''}${esc(p.name)}（${p.base ? esc(p.base) + '・' : ''}${t('顔')}${n('face')} ${t('体')}${n('body')}）</option>`;
  }).join('');
}

// ================= シェイプキー編集（アバターのフォーム内） =================
function drawShapeEditor() {
  const box = $('#shapeEditor');
  if (!box || !modalState) return;
  const keys = modalState.shapeKeys;
  const tab = modalState.shapeTab;
  const count = (g) => keys.filter((k) => k.group === g).length;
  const rows = keys.map((k, i) => ({ k, i })).filter(({ k }) => k.group === tab);
  box.innerHTML = `
    <div class="shape-tools">
      <button type="button" class="ghost" data-sk="paste">${ic('copy')}${t('クリップボードから取り込む')}</button>
      <button type="button" class="ghost" data-sk="add">${ic('plus')}${t('行を追加')}</button>
      <button type="button" class="ghost" data-sk="script">${ic('puzzle')}${t('Unity用スクリプトを入れる')}</button>
    </div>
    <div class="shape-tools">
      ${db.presets.length ? `<select data-sk-preset class="preset-select"><option value="">${t('プリセットを適用…')}</option>${presetOptions()}</select>` : ''}
      ${modalState.type === 'avatar' ? `<button type="button" class="ghost" data-sk="savePreset">${ic('preset')}${t('今のタブをプリセットとして保存')}</button>` : ''}
    </div>
    <div class="shape-tabs">
      <button type="button" class="${tab === 'face' ? 'on' : ''}" data-sk-tab="face">${t('顔')}（${count('face')}）</button>
      <button type="button" class="${tab === 'body' ? 'on' : ''}" data-sk-tab="body">${t('体')}（${count('body')}）</button>
    </div>
    <div class="shape-list">
      ${rows.length ? rows.map(({ k, i }) => `
        <div class="shape-row">
          <input class="sk-name" data-sk-i="${i}" data-sk-f="name" value="${esc(k.name)}" placeholder="${t('シェイプキー名')}" title="${esc(k.mesh ? 'Mesh: ' + k.mesh : '')}">
          <input class="sk-val" type="number" step="any" data-sk-i="${i}" data-sk-f="value" value="${esc(k.value)}">
          <button type="button" class="icon-btn" title="${tab === 'face' ? t('体に移す') : t('顔に移す')}" data-sk-move="${i}">${ic(tab === 'face' ? 'body' : 'face')}</button>
          <button type="button" class="icon-btn" title="${t('削除')}" data-sk-del="${i}">${ic('close')}</button>
        </div>`).join('') : `<div class="hint">${t('Unityでアバターを右クリック →「Kaihen Closet」→「シェイプキーをコピー」してから「クリップボードから取り込む」を押すと、まとめて保存できます。')}</div>`}
    </div>`;
}

$('#modal').addEventListener('input', (e) => {
  if (!modalState || (modalState.type !== 'avatar' && modalState.type !== 'preset')) return;
  const el = e.target;
  if (el.dataset.skI != null) { modalState.shapeKeys[Number(el.dataset.skI)][el.dataset.skF] = el.value; return; }
  if (el.dataset.skPreset != null) {
    const pr = db.presets.find((x) => x.id === el.value);
    el.value = '';
    if (!pr) return;
    const r = mergeShapeKeys(modalState.shapeKeys, (pr.shapeKeys || []).map((k) => ({ ...k })));
    drawShapeEditor();
    toast(t('プリセットを適用しました（追加 {a}・更新 {u}）', { a: r.added, u: r.updated }));
    return;
  }
  if (el.name === 'chimera') {
    $('#modal .single-base').classList.toggle('hidden', el.checked);
    $('#modal .chimera-bases').classList.toggle('hidden', !el.checked);
  }
});

$('#modal').addEventListener('click', async (e) => {
  if (!modalState || (modalState.type !== 'avatar' && modalState.type !== 'preset')) return;
  const b = e.target.closest('button');
  if (!b) return;
  const st = modalState;
  if (b.dataset.sk === 'savePreset') {
    const keys = cleanShapeKeys(st.shapeKeys.filter((k) => k.group === st.shapeTab));
    if (!keys.length) { toast(t('このタブにシェイプキーがありません')); return; }
    const f = Object.fromEntries(new FormData($('#modal')).entries());
    const base = f.chimera ? (st.shapeTab === 'face' ? f.headBase : f.bodyBase) : f.base;
    const name = `${(f.name || '').trim() || t('無題')} ${t(st.shapeTab === 'face' ? '顔' : '体')}`;
    db.presets.unshift({ id: uid(), name, base: base || '', memo: '', shapeKeys: keys, createdAt: Date.now(), updatedAt: Date.now() });
    await save();
    toast(t('プリセット「{name}」を保存しました（プリセット欄で名前を変えられます）', { name }));
    return;
  }
  if (b.dataset.pickAv) {
    const p = await window.api.pickPath(b.dataset.pickAv === 'projectPath' ? 'folder' : 'file');
    if (p) $(`#modal [name=${b.dataset.pickAv}]`).value = p;
    return;
  }
  if (b.dataset.skTab) { st.shapeTab = b.dataset.skTab; drawShapeEditor(); }
  if (b.dataset.skDel != null) { st.shapeKeys.splice(Number(b.dataset.skDel), 1); drawShapeEditor(); }
  if (b.dataset.skMove != null) { const k = st.shapeKeys[Number(b.dataset.skMove)]; k.group = k.group === 'face' ? 'body' : 'face'; drawShapeEditor(); }
  if (b.dataset.sk === 'add') {
    st.shapeKeys.push({ mesh: '', name: '', value: 100, group: st.shapeTab });
    drawShapeEditor();
    const names = document.querySelectorAll('#shapeEditor .sk-name');
    if (names.length) names[names.length - 1].focus();
  }
  if (b.dataset.sk === 'paste') {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch {}
    const got = parseShapeKeys(text);
    if (!got.length) { toast(t('クリップボードにシェイプキーが見つかりませんでした')); return; }
    const r = mergeShapeKeys(st.shapeKeys, got);
    drawShapeEditor();
    toast(t('シェイプキーを取り込みました（追加 {a}・更新 {u}）', { a: r.added, u: r.updated }));
  }
  if (b.dataset.sk === 'script') {
    const r = await window.api.saveUnityScript();
    if (r.ok) toast(t('Unity用スクリプトを入れました：{p}', { p: r.path }));
    else if (!r.canceled) toast(r.error);
  }
});

function shapeKeysDetail(av) {
  const keys = av.shapeKeys || [];
  if (!keys.length) return '';
  const group = (g, label) => {
    const ks = keys.filter((k) => k.group === g);
    if (!ks.length) return '';
    return `<div class="group-title">${t(label)}（${ks.length}）</div>
      <div class="shape-view">${ks.map((k) => `<div><span>${esc(k.name)}</span><b>${esc(k.value)}</b></div>`).join('')}</div>`;
  };
  return `<h3>${t('シェイプキー（{n}）', { n: keys.length })}
      <span><button type="button" class="ghost" data-act="copyShapes" title="${t('Unityで「シェイプキーを貼り付け」すると反映できます')}">${t('Unity用にコピー')}</button>
      <button type="button" class="icon-btn" data-act="copyShapesText" title="${t('テキストでコピー')}">${ic('text')}</button></span></h3>
    ${group('face', '顔')}${group('body', '体')}`;
}

// ================= アセット紐づけ =================
function openLinkPicker() {
  const av = db.avatars.find((a) => a.id === selectedId);
  if (!db.assets.length) { toast(t('先に「アセット」タブでアセットを登録してください')); return; }
  modalState = { type: 'pick', on: new Set(av.assetIds) };
  const m = $('#modal');
  m.innerHTML = `
    <h2>${t('「{name}」に使っているアセット', { name: esc(av.name) })}</h2>
    <input type="search" id="pickSearch" placeholder="${t('絞り込み')}" style="width:100%;margin-bottom:10px">
    <div class="pick-list" id="pickList"></div>
    <div class="foot"><button type="button" class="ghost" data-act="cancel">${t('キャンセル')}</button><button type="submit" class="primary">${t('決定')}</button></div>`;
  const draw = () => {
    const q = $('#pickSearch').value.toLowerCase();
    const avBases = avatarBases(av);
    const compatFirst = (a) => (avBases.some((b) => (a.compat || '').includes(b)) ? 0 : 1);
    $('#pickList').innerHTML = db.assets
      .filter((a) => !q || [a.name, a.shop, a.compat, a.tags].join(' ').toLowerCase().includes(q))
      .sort((a, b) => compatFirst(a) - compatFirst(b))
      .map((a) => {
        const c = catOf(a.category);
        return `<div class="row ${modalState.on.has(a.id) ? 'on' : ''}" data-pid="${a.id}">
          <div class="mini" ${bg(a.image)}>${a.image ? '' : ic(c.icon)}</div>
          <div class="info"><div class="n">${esc(a.name)}</div><div class="s">${t(c.label)}${a.shop ? ' / ' + esc(a.shop) : ''}${a.compat ? '　' + t('対応：') + esc(a.compat) : ''}</div></div>
          <span class="tick">${modalState.on.has(a.id) ? ic('check') : ''}</span></div>`;
      }).join('');
  };
  m.oninput = (e) => { if (e.target.id === 'pickSearch') draw(); };
  showModal();
  draw();
  $('#pickList').addEventListener('click', (e) => {
    const r = e.target.closest('[data-pid]');
    if (!r) return;
    const id = r.dataset.pid;
    modalState.on.has(id) ? modalState.on.delete(id) : modalState.on.add(id);
    draw();
  });
}
async function applyLinkPicker() {
  const av = db.avatars.find((a) => a.id === selectedId);
  // 既存の並び順を保ちつつ追加分を末尾に
  av.assetIds = av.assetIds.filter((id) => modalState.on.has(id)).concat([...modalState.on].filter((id) => !av.assetIds.includes(id)));
  $('#modal').oninput = null;
  closeModal(); await save(); render();
}

// ================= ドラッグ&ドロップ =================
const baseName = (p) => p.split(/[\\/]/).pop().replace(/\.(unitypackage|zip|7z|rar)$/i, '');
let dragDepth = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); if (++dragDepth === 1 && !modalState && view !== 'storage') $('#dropHint').classList.remove('hidden'); });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#dropHint').classList.add('hidden'); } });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('#dropHint').classList.add('hidden');
  const file = e.dataTransfer.files[0];
  if (!file) return;
  const p = window.api.filePath(file);
  if (!p) return;
  if (modalState && modalState.type !== 'pick') {
    if (IMG_EXT.test(p)) { const stored = await window.api.storeImage(p); if (stored) setModalImage(stored); }
    else if (modalState.type === 'avatar') {
      if (/\.unitypackage$/i.test(p)) { $('#modal [name=packagePath]').value = p; if (!$('#modal [name=name]').value) $('#modal [name=name]').value = baseName(p); }
      else if (await window.api.isDir(p)) $('#modal [name=projectPath]').value = p;
    }
    else if (modalState.type === 'asset') {
      $('#modal [name=path]').value = p;
      if (!$('#modal [name=name]').value) $('#modal [name=name]').value = baseName(p);
      if (!$('#modal [name=url]').value) { const kws = keywordsFromFile(p); $('#boothKw').value = kws[0] || ''; runBoothSearch(kws); }
    }
    return;
  }
  if (modalState || view === 'storage') return;
  if (IMG_EXT.test(p)) { toast(t('画像は追加・編集画面にドロップしてください')); return; }
  // アバター画面に unitypackage を落としたら「改変アバター」として登録
  if (view === 'avatars' && /\.unitypackage$/i.test(p)) { openForm('avatar', null, { packagePath: p, name: baseName(p) }); return; }
  openForm('asset', null, { path: p, name: baseName(p), category: 'outfit' });
});



// ================= BOOTH 自動検索 =================
const NOISE = /^(unitypackage|package|booth|ver|version|update|updated|latest|full|ver\d+|v\d+|対応|用|版|最新)$/i;
function keywordsFromFile(p) {
  let s = p.split(/[\\/]/).pop().replace(/\.(unitypackage|zip|7z|rar)$/i, '');
  s = s.replace(/[\[\]【】()（）「」『』]/g, ' ')
    .replace(/(^|[\s_\-.])(v|ver|version)?[\s_.]?\d+(\.\d+)+[a-z]?(?=$|[\s_\-.])/gi, ' ') // v1.2.3 / 1.0.2
    .replace(/(^|[\s_\-.])(v|ver)\d+(?=$|[\s_\-.])/gi, ' ')                              // v2 / ver3
    .replace(/[_\-.+~]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2');
  const words = s.split(/\s+/).map((w) => w.replace(/(対応|用)$/, '')).filter((w) => w && !NOISE.test(w));
  // 登録済みの素体名（アバター名）を除いた版も試す
  const bases = (db.avatars || []).flatMap(avatarBases).map((b) => b.toLowerCase());
  const noBase = words.filter((w) => !bases.includes(w.toLowerCase()));
  const out = [
    words.join(' '),
    noBase.join(' '),
    words.slice(1).join(' '),      // 先頭がアバター名のことが多い
    words.slice(0, 3).join(' '),
    words.slice(1, 3).join(' '),
    words.slice(-2).join(' '),
  ];
  return [...new Set(out.filter((k) => k && k.length >= 2))].slice(0, 5);
}

const BOOTH_CAT = { '3D衣装': 'outfit', '3D髪型': 'hair', '3D装飾品': 'accessory', '3D小道具': 'gimmick', '3Dテクスチャ': 'makeup', '3Dツール・システム': 'tool', '3Dモーション・アニメーション': 'other', '3Dキャラクター': 'other' };
function guessCategory(item) {
  const text = item.name + ' ' + item.tags.join(' ');
  if (/髪|ヘア|hair/i.test(text)) return 'hair';
  if (/メイク|make\s?up|ネイル|瞳|アイテクスチャ|フェイス/i.test(text)) return 'makeup';
  return BOOTH_CAT[item.category] || (/衣装|服|ドレス|コート|水着|スカート/.test(text) ? 'outfit' : 'other');
}

async function runBoothSearch(keywords) {
  const box = $('#boothResults');
  if (!box || !modalState) return;
  const token = (modalState.boothToken = Math.random());
  box.innerHTML = `<div class="hint booth-status">${t('BOOTHを検索中…（{kw}）', { kw: esc(keywords[0]) })}</div>`;
  const r = await window.api.boothSearch(keywords, { adult: !!db.settings.includeAdult });
  if (!modalState || modalState.boothToken !== token || !$('#boothResults')) return;
  if (!r.ok) { box.innerHTML = `<div class="hint booth-status warn">${ic('warn')}${esc(r.error)}<br>${t('下の欄に手入力してください。')}</div>`; return; }
  if (!r.items.length) {
    box.innerHTML = `<div class="hint booth-status warn">${t('見つかりませんでした。検索ワードを変えて検索するか、BOOTHのURLを貼って「取得」、または手入力してください。')}</div>`;
    return;
  }
  showBoothItems(r.items, r.lowMatch
    ? t('商品名が一致する候補はありませんでした（「{kw}」の人気順）。違う場合は検索ワードを変えるか、URLを貼って「取得」してください', { kw: r.keyword })
    : t('一致しそうな順に並べています：使っている商品を選んでください'));
}

function showBoothItems(items, title) {
  modalState.booth = items;
  $('#boothResults').innerHTML = `<div class="hint booth-status">${esc(title)}</div>
    <div class="booth-list">${items.map((it, i) => `
      <div class="row booth-item">
        <div class="mini" style="${it.thumb ? `background-image:url('${it.thumb}')` : ''}">${it.thumb ? '' : ic('asset')}</div>
        <div class="info"><div class="n" title="${esc(it.name)}">${esc(it.name)}</div>
          <div class="s">${esc(it.shop)}　${esc(it.price)}　${esc(it.category)}</div></div>
        <button type="button" class="icon-btn" title="${t('ブラウザで確認')}" data-booth-open="${esc(it.url)}">${ic('link')}</button>
        <button type="button" class="ghost" data-booth-pick="${i}">${t('これ')}</button>
      </div>`).join('')}</div>`;
}

async function fetchBoothUrl() {
  const url = $('#modal [name=url]').value.trim();
  if (!url) { toast(t('BOOTHの商品URLを貼ってください')); return; }
  $('#boothResults').innerHTML = `<div class="hint booth-status">${t('商品情報を取得中…')}</div>`;
  const r = await window.api.boothItem(url, { adult: !!db.settings.includeAdult });
  if (!modalState || !$('#boothResults')) return;
  if (!r.ok) { $('#boothResults').innerHTML = `<div class="hint booth-status warn">${ic('warn')}${esc(r.error)}</div>`; return; }
  showBoothItems([r.item], t('取得した商品'));
  applyBoothItem(r.item);
}

async function applyBoothItem(it) {
  if (!it || !modalState) return;
  if (!it.full) {
    // 検索結果には一部の情報しかないので、商品ページから詳しい情報（タグ・大きい画像）を取る
    const r = await window.api.boothItem(it.url, { adult: !!db.settings.includeAdult });
    if (!modalState) return;
    if (r.ok) Object.assign(it, r.item, { thumb: it.thumb || r.item.thumb, full: true });
  }
  const set = (n, v) => { const el = $(`#modal [name=${n}]`); if (el && v) el.value = v; };
  set('name', it.name); set('shop', it.shop); set('url', it.url);
  set('category', guessCategory(it));
  const bases = allBases();
  const compat = bases.filter((b) => it.tags.includes(b) || it.name.includes(b));
  if (compat.length && !$('#modal [name=compat]').value) set('compat', compat.join(', '));
  document.querySelectorAll('.booth-item').forEach((r, i) => r.classList.toggle('on', modalState.booth[i] === it));
  toast(t('BOOTHの情報を入力しました'));
  if (!modalState.image && it.image) {
    const p = await window.api.boothSaveImage(it.image);
    if (p && modalState) setModalImage(p);
  }
}


// ================= 専用フォルダへの移動 =================
async function moveToLibrary(item, quiet = false) {
  const r = await window.api.libMove({ src: item.path, root: db.settings.libraryDir, category: t(catOf(item.category).label), name: item.name });
  if (!r.ok) { toast(r.error); return false; }
  if (r.skipped) { if (!quiet) toast(t('すでに専用フォルダに入っています')); return true; }
  item.path = r.path;
  setTimeout(() => toast(t('専用フォルダに移動しました')), 600);
  return true;
}



// ================= KonoAsset からの引き継ぎ =================
// KonoAsset の「カテゴリ」は自由入力なので、名前から近い種類を推測する
function mapKonoCategory(kind, cat, name) {
  if (kind === 'avatar') return 'base';
  const text = `${cat} ${name}`;
  if (/髪|ヘア|hair/i.test(text)) return 'hair';
  if (/メイク|テクスチャ|ネイル|瞳|make\s?up|texture|nail/i.test(text)) return 'makeup';
  if (/衣装|服|ドレス|コート|水着|スカート|靴|outfit|cloth|dress|wear/i.test(text)) return 'outfit';
  if (/アクセ|装飾|ピアス|メガネ|眼鏡|帽子|accessor|glasses|hat/i.test(text)) return 'accessory';
  if (/シェーダー|ツール|スクリプト|shader|tool|script|editor/i.test(text)) return 'tool';
  if (/ギミック|小物|プロップ|gimmick|prop/i.test(text)) return 'gimmick';
  return kind === 'wearable' ? 'outfit' : 'other';
}

async function openKonoImport(dir) {
  dir = dir || (await window.api.konoDetect());
  modalState = { type: 'kono', dir, data: null, includeWorld: false };
  const m = $('#modal');
  const draw = () => {
    const st = modalState;
    const d = st.data;
    const done = new Set(db.assets.map((a) => a.konoId).filter(Boolean));
    const pick = d ? [...d.avatars, ...d.wearables, ...d.others, ...(st.includeWorld ? d.worldObjects : [])] : [];
    const fresh = pick.filter((x) => !done.has(x.id));
    st.fresh = fresh;
    m.innerHTML = `
      <h2>${t('KonoAssetから引き継ぐ')}</h2>
      <div class="field"><label>${t('KonoAssetのデータフォルダ')}</label>
        <div class="inline"><input readonly value="${esc(st.dir || '')}">
        <button type="button" class="ghost" data-act="konoPick">${t('変更')}</button></div></div>
      ${!st.dir ? `<div class="hint booth-status warn">${t('見つかりませんでした。KonoAssetのデータフォルダ（metadata フォルダが入っている場所）を選んでください。')}</div>` : ''}
      ${st.error ? `<div class="hint booth-status warn">${ic('warn')}${esc(st.error)}</div>` : ''}
      ${d ? `
        <div class="kono-counts">
          <div>${t('アバター素体：{n}件', { n: d.avatars.length })}</div>
          <div>${t('衣装・髪・アクセなど：{n}件', { n: d.wearables.length })}</div>
          <div>${t('その他：{n}件', { n: d.others.length })}</div>
          <label class="check"><input type="checkbox" data-kono="world" ${st.includeWorld ? 'checked' : ''}> ${t('ワールド用アセットも取り込む')}（${d.worldObjects.length}）</label>
        </div>
        ${pick.length - fresh.length ? `<div class="hint">${t('取り込み済みのもの（{n}件）はスキップします', { n: pick.length - fresh.length })}</div>` : ''}
        <div class="hint" style="margin-top:6px">${t('ファイル本体はKonoAssetのフォルダに置いたまま、その場所を登録します。')}</div>
        <div class="hint" id="konoProgress"></div>` : ''}
      <div class="foot">
        <button type="button" class="ghost" data-act="cancel">${t('キャンセル')}</button>
        <button type="submit" class="primary" ${fresh.length ? '' : 'disabled'}>${t('取り込む')}${fresh.length ? `（${fresh.length}）` : ''}</button></div>`;
  };
  const load = async () => {
    modalState.data = null; modalState.error = '';
    if (modalState.dir) {
      const r = await window.api.konoRead(modalState.dir);
      if (!modalState || modalState.type !== 'kono') return;
      if (r.ok) modalState.data = r; else modalState.error = r.error;
    }
    draw();
  };
  modalState.draw = draw;
  m.onchange = (e) => { if (e.target.dataset.kono === 'world') { modalState.includeWorld = e.target.checked; draw(); } };
  showModal();
  draw();
  await load();
  modalState.load = load;
}

$('#modal').addEventListener('click', async (e) => {
  if (!modalState || modalState.type !== 'kono') return;
  const b = e.target.closest('button');
  if (b && b.dataset.act === 'konoPick') {
    const p = await window.api.pickPath('folder');
    if (p && modalState && modalState.type === 'kono') { modalState.dir = p; await modalState.load(); }
  }
});

async function runKonoImport() {
  const st = modalState;
  const d = st.data;
  const kindOf = new Map();
  d.avatars.forEach((x) => kindOf.set(x.id, 'avatar'));
  d.wearables.forEach((x) => kindOf.set(x.id, 'wearable'));
  d.worldObjects.forEach((x) => kindOf.set(x.id, 'world'));
  d.others.forEach((x) => kindOf.set(x.id, 'other'));
  $('#modal [type=submit]').disabled = true;
  let n = 0;
  for (const x of st.fresh) {
    const prog = $('#konoProgress');
    if (prog) prog.textContent = t('取り込み中… {i}/{n}', { i: n + 1, n: st.fresh.length });
    const kind = kindOf.get(x.id);
    const image = x.image ? await window.api.storeImage(x.image) : '';
    db.assets.push({
      id: uid(),
      konoId: x.id,
      name: x.name,
      category: mapKonoCategory(kind, x.category, x.name),
      shop: x.creator,
      url: x.boothItemId ? `https://booth.pm/ja/items/${x.boothItemId}` : '',
      path: x.path,
      image: image || '',
      compat: x.supportedAvatars.join(', '),
      tags: [...(kind === 'world' ? ['World'] : []), ...(x.category ? [x.category] : []), ...x.tags].join(', '),
      memo: x.memo,
      createdAt: x.createdAt || Date.now(),
      updatedAt: Date.now(),
    });
    n++;
  }
  await save();
  closeModal();
  switchView('assets');
  toast(t('{n}件を取り込みました', { n }));
}

// ================= 自動アップデート =================
let updateState = { status: 'idle' };
function renderUpdateBar() {
  const bar = $('#updateBar');
  const u = updateState;
  if (u.status === 'progress' || u.status === 'available') {
    bar.innerHTML = t('新しいバージョン{v}をダウンロード中…{p}', { v: u.version ? ' v' + esc(u.version) : '', p: u.percent != null ? ' ' + u.percent + '%' : '' });
    bar.classList.remove('hidden');
  } else if (u.status === 'downloaded') {
    bar.innerHTML = `${t('v{v} の準備ができました', { v: esc(u.version) })} <button type="button" class="primary" id="doUpdate">${t('再起動して更新')}</button><button type="button" class="icon-btn" id="laterUpdate" title="${t('あとで（終了時に更新されます）')}">${ic('close')}</button>`;
    bar.classList.remove('hidden');
    $('#doUpdate').onclick = () => window.api.installUpdate();
    $('#laterUpdate').onclick = () => bar.classList.add('hidden');
  } else bar.classList.add('hidden');
  const st = $('#updStatus');
  if (st) st.textContent = { checking: t('確認中…'), latest: t('最新版です'), available: t('ダウンロード中…'), progress: t('ダウンロード中… {p}%', { p: u.percent }), downloaded: t('v{v} をダウンロード済み（再起動で更新）', { v: u.version }), error: t('確認できませんでした：') + (u.message || '') }[u.status] || '';
}
window.api.onUpdate((d) => {
  if (d.status === 'progress') updateState = { ...updateState, status: 'progress', percent: d.percent };
  else updateState = { ...updateState, ...d };
  renderUpdateBar();
});

// ================= 見た目の設定 =================
const THEMES = {
  closet:  { name: 'クローゼット（標準）', bg: '#22262e', panel: '#2b303a', panel2: '#373d49', line: '#474e5c', text: '#f2f2ef', sub: '#a9b0bd', accent: '#f3a6b4', accent2: '#8ecdc3' },
  sakura:  { name: 'さくら', bg: '#15131c', panel: '#1e1b28', panel2: '#272335', line: '#352f47', text: '#ece8f5', sub: '#9d96b3', accent: '#ff7ab6', accent2: '#8f7dff' },
  night:   { name: 'ミッドナイト', bg: '#0e1320', panel: '#151c2e', panel2: '#1d263c', line: '#2a3652', text: '#e6edf8', sub: '#8d9bb8', accent: '#5ab0ff', accent2: '#7dffd8' },
  mint:    { name: 'ミント', bg: '#111a18', panel: '#172320', panel2: '#1f2e2a', line: '#2c403a', text: '#e5f5f0', sub: '#8fb0a6', accent: '#5fe0b0', accent2: '#ffd36b' },
  gothic:  { name: 'ゴシック', bg: '#0c0a0b', panel: '#161214', panel2: '#201a1d', line: '#36292e', text: '#efe6ea', sub: '#a08f96', accent: '#d6345a', accent2: '#b89cff' },
  milk:    { name: 'ミルク（明るい）', bg: '#f6f3f7', panel: '#ffffff', panel2: '#efe9f2', line: '#ddd3e2', text: '#2b2433', sub: '#7a6f85', accent: '#e85a9b', accent2: '#7a63e8' },
  sky:     { name: 'スカイ（明るい）', bg: '#eef4fa', panel: '#ffffff', panel2: '#e4edf6', line: '#cfdcea', text: '#1f2a37', sub: '#66788c', accent: '#2f8fe8', accent2: '#13b38a' },
  latte:   { name: 'ラテ（明るい）', bg: '#f5efe7', panel: '#fffaf4', panel2: '#efe5d8', line: '#e0d2c0', text: '#3a2e25', sub: '#8a7867', accent: '#c7814a', accent2: '#8aa05a' },
  pastel:  { name: 'パステル', bg: '#fdf2f8', panel: '#ffffff', panel2: '#fbe6f1', line: '#f2cfe1', text: '#3d2a36', sub: '#9a7a8c', accent: '#ff6fb1', accent2: '#73c5ff' },
};
const COLOR_KEYS = [['bg', '背景'], ['panel', 'パネル'], ['panel2', 'パネル(濃)'], ['text', '文字'], ['sub', '薄い文字'], ['accent', 'メイン色'], ['accent2', 'サブ色'], ['line', '枠線']];
const FONTS = [
  ['BIZ UDPGothic', 'BIZ UDPゴシック（標準）'], ['Yu Gothic UI', '游ゴシック UI'], ['Meiryo', 'メイリオ'],
  ['UD Digi Kyokasho NK-R', 'UDデジタル教科書体'], ['Yu Mincho', '游明朝'], ['MS PGothic', 'MS Pゴシック'],
  ['Segoe UI', 'Segoe UI（英字）'], ['Malgun Gothic', 'マルゴシック（韓国語）'],
  ['Microsoft YaHei', 'Microsoft YaHei（簡体字）'], ['Microsoft JhengHei', 'Microsoft JhengHei（繁体字）'], ['__custom', 'その他（名前を入力）'],
];
const DEFAULT_SETTINGS = { uiVersion: 2, theme: 'closet', colors: {}, font: 'BIZ UDPGothic', customFont: '', scale: 100, card: 190, autoMove: true, libraryDir: '', includeAdult: false, lang: '',
  storageRoots: [], glass: true, motion: true, storageAuto: true, storageLimit: 100, storageNotified: 0 };
// 前の標準のままだった人だけ、新しい標準の見た目に切り替える。自分で選んだ色やフォントは変えない
function migrateSettings(st) {
  if (!st || st.uiVersion >= 2) return st;
  if (st.theme === 'sakura' && !Object.keys(st.colors || {}).length) st.theme = 'closet';
  if (st.font === 'Yu Gothic UI') st.font = 'BIZ UDPGothic';
  st.uiVersion = 2;
  return st;
}

function applySettings(st) {
  const r = document.documentElement.style;
  const base = THEMES[st.theme] || THEMES.closet;
  for (const [k] of COLOR_KEYS) r.setProperty('--' + k, st.colors[k] || base[k]);
  // 明るい背景では、警告の赤を濃くして読めるようにする
  const bgHex = st.colors.bg || base.bg;
  const light = [1, 3, 5].reduce((n, i) => n + parseInt(bgHex.slice(i, i + 2), 16), 0) > 384;
  r.setProperty('--danger', light ? '#c4303a' : '#ff8a80');
  const font = st.font === '__custom' ? st.customFont : st.font;
  r.setProperty('--font', font ? `"${font.replace(/"/g, '')}"` : '"BIZ UDPGothic"');
  r.setProperty('--card', st.card + 'px');
  const cls = document.documentElement.classList;
  cls.toggle('light', light);
  cls.toggle('no-glass', !st.glass || matchMedia('(prefers-reduced-transparency: reduce)').matches);
  cls.toggle('no-motion', !st.motion);
  updateGlass();
  setAmbience();
  document.documentElement.style.zoom = st.scale / 100;
}

const SETTING_TABS = [['look', '見た目'], ['general', '全般'], ['files', 'ファイル'], ['storage', '容量']];
const pageOf = (k) => (modalState.tab === k ? '' : 'hidden');
async function openSettings(tab = 'look') {
  const draft = JSON.parse(JSON.stringify(db.settings));
  draft.lang = draft.lang || I18N.getLang();
  modalState = { type: 'settings', tab, draft, defaultLib: await window.api.libDefault(), version: await window.api.appVersion() };
  const m = $('#modal');
  m.classList.add('wide');
  const draw = () => {
    const base = THEMES[draft.theme] || THEMES.closet;
    m.innerHTML = `
      <h2>${t('設定')}</h2>
      <div class="set-tabs" role="tablist">${SETTING_TABS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${modalState.tab === k}" data-tab="${k}">${t(l)}</button>`).join('')}</div>
      <div class="set-page" ${pageOf('general')}>
      <div class="field"><label>${t('言語 / Language')}</label><select data-set="lang">
        ${I18N.LANGS.map((l) => `<option value="${l.code}" ${draft.lang === l.code ? 'selected' : ''}>${l.label}</option>`).join('')}</select></div>
      <h4>${t('BOOTH検索')}</h4>
      <label class="check"><input type="checkbox" data-set="includeAdult" ${draft.includeAdult ? 'checked' : ''}> ${t('R18商品も検索する（18歳以上の方のみ）')}</label>
      <h4>${t('アップデート')}</h4>
      <div class="inline-row">${t('現在のバージョン：')}<b>v${esc(modalState.version)}</b>
        <button type="button" class="ghost" data-act="checkUpdate">${t('更新を確認')}</button>
        <span class="hint" id="updStatus"></span></div>
      <div class="hint" style="margin-top:6px">${t('新しい版は起動時に自動で確認・ダウンロードされます。')}</div>
      </div>
      <div class="set-page" ${pageOf('look')}>
      <div class="field"><label>${t('テーマ')}</label><div class="presets">
        ${Object.entries(THEMES).map(([k, th]) => `
          <button type="button" class="preset ${draft.theme === k ? 'on' : ''}" data-theme="${k}">
            <div class="sw"><i style="background:${th.bg}"></i><i style="background:${th.panel2}"></i><i style="background:${th.accent}"></i><i style="background:${th.accent2}"></i></div>
            <div class="pn">${t(th.name)}</div></button>`).join('')}
      </div></div>
      <div class="field"><label>${t('色を細かく変える（テーマの上書き）')}</label><div class="colors">
        ${COLOR_KEYS.map(([k, l]) => `<label><input type="color" data-color="${k}" value="${draft.colors[k] || base[k]}">${t(l)}${draft.colors[k] ? '*' : ''}</label>`).join('')}
      </div>
      <div><button type="button" class="link" data-act="resetColors">${t('色の上書きをリセット')}</button></div></div>
      <div class="two">
        <div class="field"><label>${t('フォント')}</label><select data-set="font">
          ${FONTS.map(([v, l]) => `<option value="${v}" ${draft.font === v ? 'selected' : ''}>${t(l)}</option>`).join('')}</select></div>
        <div class="field ${draft.font === '__custom' ? '' : 'hidden'}"><label>${t('フォント名（PCに入っているもの）')}</label>
          <input data-set="customFont" value="${esc(draft.customFont)}" placeholder="${t('例：M PLUS Rounded 1c')}"></div>
      </div>
      <div class="font-prev">${t('あいうえお アセット 改変 Avatar 123 — このフォントで表示されます')}</div>
      <div class="two" style="margin-top:12px">
        <div class="field"><label>${t('文字・UIの大きさ：')}<b id="scaleV">${draft.scale}%</b></label><input type="range" min="80" max="140" step="5" data-set="scale" value="${draft.scale}"></div>
        <div class="field"><label>${t('カードの大きさ：')}<b id="cardV">${draft.card}px</b></label><input type="range" min="120" max="300" step="10" data-set="card" value="${draft.card}"></div>
      </div>
      <h4>${t('ガラスと動き')}</h4>
      <label class="check"><input type="checkbox" data-set="glass" ${draft.glass ? 'checked' : ''}> ${t('ガラスの質感（背景の透けと屈折）')}</label>
      <label class="check"><input type="checkbox" data-set="motion" ${draft.motion ? 'checked' : ''}> ${t('画面の動き')}</label>
      <p class="hint">${t('Unityと同時に使っていて重く感じるときは、切ると軽くなります。')}</p>
      </div>
      <div class="set-page" ${pageOf('files')}>
      <label class="check"><input type="checkbox" data-set="autoMove" ${draft.autoMove ? 'checked' : ''}> ${t('追加したファイルを専用フォルダに移動する')}</label>
      <div class="field" style="margin-top:12px"><label>${t('専用フォルダ（この中に「種類 ＞ アセット名」のフォルダで整理されます）')}</label>
        <div class="inline"><input readonly value="${esc(draft.libraryDir || modalState.defaultLib)}">
        <button type="button" class="ghost" data-act="pickLib">${t('変更')}</button>
        <button type="button" class="ghost" data-act="openLib">${t('開く')}</button></div></div>
      <h4>${t('引き継ぎ')}</h4>
      <button type="button" class="ghost" data-act="konoImport">${t('KonoAssetから取り込む')}</button>
      <h4>${t('データの保存場所')}</h4>
      <button type="button" class="ghost" data-act="openData">${ic('folder')}${t('フォルダを開く')}</button>
      </div>
      <div class="set-page" ${pageOf('storage')}>${storageSettings(draft)}</div>
      <div class="foot">
        <button type="button" class="danger" data-act="resetAll">${t('すべて初期設定に戻す')}</button>
        <button type="button" class="ghost" data-act="cancel">${t('キャンセル')}</button>
        <button type="submit" class="primary">${t('保存')}</button></div>`;
    applySettings(draft);
    renderUpdateBar();
  };
  modalState.draw = draw;
  m.oninput = (e) => {
    const el = e.target;
    if (el.dataset.color) { draft.colors[el.dataset.color] = el.value; applySettings(draft); return; }
    const k = el.dataset.set;
    if (!k) return;
    if (k === 'includeAdult' && el.checked && !confirm(t('R18商品を検索に含めます。\nあなたは18歳以上ですか？'))) { el.checked = false; return; }
    draft[k] = el.type === 'checkbox' ? el.checked : (el.type === 'range' || el.type === 'number') ? Math.max(0, Number(el.value) || 0) : el.value;
    if (k === 'scale') $('#scaleV').textContent = draft.scale + '%';
    if (k === 'card') $('#cardV').textContent = draft.card + 'px';
    if (k === 'lang') { applyLanguage(draft.lang); render(); }
    if (k === 'font' || k === 'lang') draw(); else applySettings(draft);
  };
  m.onchange = (e) => { if (e.target.dataset.color) draw(); };
  showModal();
  draw();
}

$('#modal').addEventListener('click', (e) => {
  if (!modalState || modalState.type !== 'settings') return;
  const b = e.target.closest('button');
  if (!b) return;
  const d = modalState.draft;
  if (b.dataset.tab) { modalState.tab = b.dataset.tab; modalState.draw(); return; }
  if (b.dataset.act === 'openData') window.api.openDataDir();
  if (b.dataset.act === 'addRoot') { window.api.pickPath('folder').then((p) => { if (p && modalState) { if (!d.storageRoots.includes(p)) d.storageRoots.push(p); modalState.draw(); } }); }
  if (b.dataset.delRoot) { d.storageRoots.splice(Number(b.dataset.delRoot), 1); modalState.draw(); }
  if (b.dataset.theme) { d.theme = b.dataset.theme; d.colors = {}; modalState.draw(); }
  if (b.dataset.act === 'resetColors') { d.colors = {}; modalState.draw(); }
  if (b.dataset.act === 'pickLib') { window.api.pickPath('folder').then((p) => { if (p && modalState) { d.libraryDir = p; modalState.draw(); } }); }
  if (b.dataset.act === 'openLib') window.api.libOpen(d.libraryDir);
  if (b.dataset.act === 'checkUpdate') {
    updateState = { status: 'checking' }; renderUpdateBar();
    window.api.checkUpdate().then((r) => { if (!r.ok) { updateState = { status: 'error', message: r.error }; renderUpdateBar(); } });
  }
  if (b.dataset.act === 'konoImport') { closeModal(); openKonoImport(); return; }
  if (b.dataset.act === 'resetAll') { Object.assign(d, JSON.parse(JSON.stringify(DEFAULT_SETTINGS))); modalState.draw(); }
});

// ================= その他イベント =================
$('#list').addEventListener('click', (e) => {
  const c = e.target.closest('.card');
  if (!c) return;
  selectedId = c.dataset.id === selectedId ? null : c.dataset.id;
  render();
});
document.querySelectorAll('.nav[data-view]').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
$('#search').addEventListener('input', render);
$('#catFilter').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (b) { catFilter = b.dataset.cat; render(); } });
$('#addBtn').addEventListener('click', () => openForm(VIEW_TYPE[view]));
$('#openSettings').addEventListener('click', () => openSettings());
$('#modalBack').addEventListener('mousedown', (e) => { if (e.target.id === 'modalBack') closeModal(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalState) closeModal(); });

// ================= 言語 =================
const t = (key, vars) => I18N.t(key, vars);
function applyLanguage(preview) {
  const lang = I18N.setLang(preview || db.settings.lang || navigator.language);
  window.api.setLang(lang);
  document.documentElement.lang = lang;
  document.title = t('VRC改変アセット管理');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
}

async function init() {
  db = await window.api.load();
  db.presets ||= [];
  db.avatars ||= []; db.assets ||= [];
  db.avatars.forEach((a) => { a.assetIds ||= []; });
  db.settings = { ...JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), ...(migrateSettings(db.settings) || {}) };
  db.settings.colors ||= {};
  applySettings(db.settings);
  document.querySelectorAll('[data-icon]').forEach((el) => el.insertAdjacentHTML('afterbegin', ic(el.dataset.icon)));
  applyLanguage();
  $('#verLabel').textContent = 'v' + await window.api.appVersion();
  await initStorage();
  render();
}
// init() は、すべてのスクリプトを読み込んだあと storage.js の最後で呼ぶ
