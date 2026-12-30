// 容量の画面：Unity プロジェクトの容量を見せて、作り直せるデータだけを選んで消す
/* global $, t, ic, esc, db, save, render, toast, fmtBytes, switchView, closeModal, openSettings, I18N, init, bg */
/* eslint-disable no-unused-vars */
'use strict';

const OLD_DAYS = 30; // これより長く開いていないものを「まとめて選ぶ」の対象にする
const AUTO_SCAN_DAYS = 3;
const DAY = 864e5;
const st = { data: null, job: null, sel: new Set(), open: new Set(), tab: 'projects', sort: 'rebuildable', result: null };

const samePath = (a, b) => String(a || '').replace(/[\\/]+/g, '/').replace(/\/$/, '').toLowerCase() === String(b || '').replace(/[\\/]+/g, '/').replace(/\/$/, '').toLowerCase();
const storageProjectOf = (p) => st.data && st.data.projects.find((x) => samePath(x.path, p));
const avatarsIn = (p) => db.avatars.filter((a) => a.projectPath && samePath(a.projectPath, p.path));
const sum = (list, k) => list.reduce((n, x) => n + x[k], 0);
const daysSince = (ms) => Math.floor((Date.now() - ms) / DAY);
const dateText = (ms) => new Date(ms).toLocaleDateString(I18N.getLang(), { month: 'numeric', day: 'numeric' });
function agoText(ms) {
  if (!ms) return t('不明');
  const d = daysSince(ms);
  if (d < 1) return t('今日');
  if (d < 60) return t('{n}日前', { n: d });
  if (d < 730) return t('{n}か月前', { n: Math.floor(d / 30.4) });
  return t('{n}年前', { n: Math.floor(d / 365) });
}
const isOld = (p) => p.rebuildable > 0 && daysSince(p.lastOpened) >= OLD_DAYS;
const cleanable = (p) => p.rebuildable > 0;

function storageNavText() { return st.data && st.data.scannedAt ? fmtBytes(sum(st.data.projects, 'total')) : ''; }

// ================= 画面 =================
let last = { total: null, boxes: new Map(), open: new Set() }; // 前に見せていた値。変わった分だけ動かす
function renderStorage(enter) {
  const box = $('#storage');
  const d = st.data;
  if (!d || !d.scannedAt) {
    box.innerHTML = `
      <header class="top" data-glass="3"><h1>${t('容量')}</h1></header>
      ${jobBar()}
      ${st.job ? '' : `<div class="invite">
        <div class="shelf-art" aria-hidden="true"><i style="height:46%"></i><i style="height:78%"></i><i style="height:32%"></i><i style="height:60%"></i></div>
        <h2>${t('Unityプロジェクトの容量を調べる')}</h2>
        <p>${t('ALCOM・VCC・Unity Hubに登録したプロジェクトと、その隣にあるものを自動で探します。調べるだけでは何も消えません。')}</p>
        <div class="inline-row"><button type="button" class="primary" data-st="scan">${t('調べる')}</button>
        <button type="button" class="ghost" data-st="addRoot">${ic('plus')}${t('探すフォルダを追加')}</button></div>
        ${rootsLine()}
      </div>`}`;
    return;
  }
  const ps = d.projects;
  const total = sum(ps, 'total'), re = sum(ps, 'rebuildable');
  for (const p of [...st.sel]) if (!ps.some((x) => x.path === p && cleanable(x))) st.sel.delete(p);
  box.innerHTML = `
    <header class="top" data-glass="3"><h1>${t('容量')}</h1>
      <span class="hint">${t('{date}に調べました', { date: dateText(d.scannedAt) })}</span>
      <button type="button" class="ghost" data-st="addRoot">${ic('plus')}${t('探すフォルダを追加')}</button>
      <button type="button" class="ghost" data-st="scan" ${st.job ? 'disabled' : ''}>${ic('refresh')}${t('調べ直す')}</button>
    </header>
    ${jobBar()}
    ${resultBar()}
    <div class="st-sum">
      <p class="st-total">${t('Unityプロジェクト{n}個で', { n: ps.length })} <b id="stTotal">${fmtBytes(total)}</b></p>
      <p>${re > 0 ? t('このうち {size} は、消してもUnityが作り直せるデータです。', { size: `<b class="re">${fmtBytes(re)}</b>` }) : t('片付けられるデータは、今はありません。')}${growthText()}</p>
    </div>
    ${ps.length ? shelves() : ''}
    <div class="tabs" role="tablist">
      ${[['projects', t('プロジェクト'), ps.length], ['dups', t('重複している素材'), d.duplicates.length], ['outside', t('プロジェクトの外'), d.outside.length]]
        .map(([k, l, n]) => `<button type="button" role="tab" aria-selected="${st.tab === k}" data-st-tab="${k}">${l}<span>${n}</span></button>`).join('')}
    </div>
    ${st.tab === 'projects' ? projectsTab() : st.tab === 'dups' ? dupsTab() : outsideTab()}
    <div class="action-bar ${st.sel.size && st.tab === 'projects' ? '' : 'hidden'}" data-glass="4"></div>`;
  updateSelection();
  animateStorage(enter, total);
}

// 棚の箱は下から立ち上がり、片付けると、しま模様が引いて箱が縮む。数字も前の値から動く
function animateStorage(enter, total) {
  const boxes = new Map();
  document.querySelectorAll('#storage .pbox').forEach((el, n) => {
    const bar = el.querySelector('i'), now = { grow: el.style.flexGrow, w: bar.style.width };
    const old = last.boxes.get(el.dataset.box);
    boxes.set(el.dataset.box, now);
    if (enter || !old) move(el, [{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 560, delay: Math.min(n * 38, 500), easing: SPRING });
    else if (old.grow !== now.grow || old.w !== now.w) {
      move(el, [{ flexGrow: old.grow }, { flexGrow: now.grow }], { duration: 1000, delay: 120 });
      move(bar, [{ width: old.w }, { width: now.w }], { duration: 900 });
    }
  });
  const num = $('#stTotal');
  if (num && (enter || (last.total != null && last.total !== total))) countTo(num, enter || last.total == null ? 0 : last.total, total, fmtBytes);
  for (const p of st.open) if (!last.open.has(p)) {
    const row = [...document.querySelectorAll('#storage [data-row]')].find((r) => r.dataset.row === p);
    if (row) row.querySelectorAll('.more td > *').forEach((x, n) => move(x, [{ opacity: 0, transform: 'translateY(-12px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: n * 45 }));
  }
  last = { ...last, total, boxes, open: new Set(st.open) };
}

function rootsLine() {
  const r = db.settings.storageRoots;
  return r.length ? `<p class="hint">${t('追加したフォルダ：')}${r.map(esc).join('、')}</p>` : '';
}

function growthText() {
  const h = st.data.history;
  const prev = h[h.length - 2], now = h[h.length - 1];
  if (!prev || !now || now.cleaned) return ''; // 片付けた直後は、結果の帯に量が出ている
  const diff = now.total - prev.total;
  if (Math.abs(diff) < 100 * 1048576) return '';
  return ' ' + t(diff > 0 ? '{date}から {size} 増えています。' : '{date}から {size} 減りました。', { date: dateText(prev.at), size: fmtBytes(Math.abs(diff)) });
}

// ドライブごとの棚。箱の幅がプロジェクトの大きさ、しま模様が作り直せる分
function shelves() {
  const d = st.data;
  const drives = d.drives.map((dr) => ({ ...dr, ps: d.projects.filter((p) => p.drive === dr.name).sort((a, b) => b.total - a.total) })).filter((x) => x.ps.length);
  const max = Math.max(...drives.map((x) => sum(x.ps, 'total')), 1);
  return `<div class="shelves">
    ${drives.map((dr) => {
      const total = sum(dr.ps, 'total');
      const low = dr.size && dr.free / dr.size < 0.1;
      return `<div class="shelf">
        <div class="shelf-name"><b>${esc(dr.name.replace(/[\\/]+$/, '') || dr.name)}</b><span>${fmtBytes(total)}</span></div>
        <div class="shelf-row" style="--w:${Math.max(12, (total / max) * 100)}%">
          <div class="boxes">${dr.ps.filter((p) => p.total > 0).map((p) => `
            <button type="button" class="pbox ${st.sel.has(p.path) ? 'on' : ''}" data-box="${esc(p.path)}" style="flex-grow:${p.total / 1048576}"
              title="${esc(p.name)}&#10;${fmtBytes(p.total)}（${t('作り直せる分')} ${fmtBytes(p.rebuildable)}）">
              <span class="lbl">${esc(p.name)}</span><i style="width:${(p.rebuildable / p.total) * 100}%"></i></button>`).join('')}</div>
        </div>
        ${dr.free != null ? `<div class="shelf-free ${low ? 'low' : ''}">${t('空き {free} / {size}', { free: fmtBytes(dr.free), size: fmtBytes(dr.size) })}</div>` : ''}
      </div>`;
    }).join('')}
    <div class="legend"><span><i class="swatch keep"></i>${t('作品のデータ')}</span><span><i class="swatch re"></i>${t('Unityが作り直せるデータ')}</span></div>
  </div>`;
}

function projectsTab() {
  const ps = [...st.data.projects].sort({
    rebuildable: (a, b) => b.rebuildable - a.rebuildable,
    total: (a, b) => b.total - a.total,
    opened: (a, b) => a.lastOpened - b.lastOpened,
  }[st.sort]);
  if (!ps.length) return `<div class="empty">${t('Unityプロジェクトが見つかりませんでした。<br>「探すフォルダを追加」で、プロジェクトを置いているフォルダを選んでください。')}</div>`;
  const old = ps.filter(isOld);
  return `
    <div class="st-tools">
      ${old.length ? `<button type="button" class="ghost" data-st="pickOld">${t('{d}日以上開いていない{n}個を選ぶ', { d: OLD_DAYS, n: old.length })}<b class="re">${fmtBytes(sum(old, 'rebuildable'))}</b></button>` : ''}
      <label class="sort">${t('並び順')}<select data-st-sort>
        ${[['rebuildable', '片付けられる量'], ['total', '合計の大きさ'], ['opened', '長く開いていない順']].map(([k, l]) => `<option value="${k}" ${st.sort === k ? 'selected' : ''}>${t(l)}</option>`).join('')}</select></label>
    </div>
    <table class="ptable">
      <thead><tr><th class="c-check"></th><th>${t('プロジェクト')}</th><th class="num">${t('最後に開いた')}</th><th class="num">${t('作品')}</th><th class="num">${t('作り直せる')}</th><th class="num">${t('合計')}</th><th class="c-more"></th></tr></thead>
      ${ps.map(projectRow).join('')}
    </table>`;
}

function projectRow(p) {
  const avs = avatarsIn(p);
  const opened = st.open.has(p.path);
  return `<tbody class="${st.sel.has(p.path) ? 'on' : ''} ${opened ? 'opened' : ''}" data-row="${esc(p.path)}">
    <tr>
      <td class="c-check"><input type="checkbox" data-pick="${esc(p.path)}" aria-label="${esc(p.name)}" ${st.sel.has(p.path) ? 'checked' : ''} ${cleanable(p) && !st.job ? '' : 'disabled'}></td>
      <td class="c-name"><button type="button" class="pname" data-more="${esc(p.path)}">${esc(p.name)}</button>
        <div class="s">${avs.length ? avs.map((a) => esc(a.name)).join('、') : esc(p.path)}</div></td>
      <td class="num">${agoText(p.lastOpened)}</td>
      <td class="num">${fmtBytes(p.keep)}</td>
      <td class="num re">${p.linked && p.linked.length ? t('対象外') : p.rebuildable ? fmtBytes(p.rebuildable) : '0'}</td>
      <td class="num"><b>${fmtBytes(p.total)}</b></td>
      <td class="c-more"><button type="button" class="icon-btn" data-more="${esc(p.path)}" aria-expanded="${opened}" title="${t('くわしく見る')}">${ic('chevron')}</button></td>
    </tr>
    ${opened ? `<tr class="more"><td></td><td colspan="6">${projectMore(p, avs)}</td></tr>` : ''}
  </tbody>`;
}

function projectMore(p, avs) {
  const folders = Object.entries(p.sizes).filter(([k, n]) => k && n > 0).sort((a, b) => b[1] - a[1]);
  const max = p.assetFolders.length ? p.assetFolders[0].bytes : 1;
  const unsaved = avs.filter((a) => !a.packagePath);
  let advice = '';
  if (avs.length && !unsaved.length) advice = t('登録したアバターは、すべてunitypackageに保存してあります。別のプロジェクトで読み込めることを確かめたら、このプロジェクトのフォルダごと消して、さらに {size} 空けられます。フォルダを消すのは、エクスプローラーでご自身で行ってください。', { size: fmtBytes(p.keep) });
  else if (unsaved.length) advice = t('{names}をunitypackageで保存しておくと、使い終わったあとにプロジェクトごと片付けられます。', { names: unsaved.map((a) => `「${esc(a.name)}」`).join('') });
  return `<div class="more-grid">
    <div><h4>${t('Assetsの中で大きいフォルダ')}</h4>
      ${p.assetFolders.length ? p.assetFolders.map((f) => `<div class="bar-row"><span title="${esc(f.name)}">${esc(f.name)}</span><i><b style="width:${(f.bytes / max) * 100}%"></b></i><em>${fmtBytes(f.bytes)}</em></div>`).join('') : `<div class="hint">${t('フォルダはありません')}</div>`}</div>
    <div><h4>${t('フォルダごとの内訳')}</h4>
      ${folders.map(([k, n]) => `<div class="kv"><span>${esc(k)}</span><em>${fmtBytes(n)}</em></div>`).join('')}
      ${p.unity ? `<div class="kv"><span>Unity</span><em>${esc(p.unity)}</em></div>` : ''}</div>
    </div>
    ${p.linked && p.linked.length ? `<p class="hint">${t('Libraryが別の場所へのリンクになっているので、片付けの対象から外しています。')}</p>` : ''}
    ${p.unreadable ? `<p class="hint">${t('読めなかったフォルダやファイルが{n}個あり、実際の容量はもう少し大きい可能性があります。', { n: p.unreadable })}</p>` : ''}
    ${advice ? `<p class="advice">${advice}</p>` : ''}
    <div class="inline-row"><button type="button" class="ghost" data-open-path="${esc(p.path)}">${ic('folder')}${t('フォルダを開く')}</button>
      ${avs.map((a) => `<button type="button" class="ghost" data-goto-av="${a.id}">${ic('avatar')}${esc(a.name)}</button>`).join('')}
      <span class="path">${esc(p.path)}</span></div>`;
}

function dupsTab() {
  const list = st.data.duplicates;
  if (!list.length) return `<div class="empty">${t('複数のプロジェクトに入っている素材は見つかりませんでした。')}</div>`;
  const name = (p) => (st.data.projects.find((x) => x.path === p) || { name: p }).name;
  const max = list[0].extra;
  return `<p class="note">${t('同じ場所に同じサイズで入っているファイルを、Assetsのフォルダごとにまとめた目安です。中身までは比べていません。ここからは消せないので、使わないプロジェクトを丸ごと整理するときの参考にしてください。')}</p>
    <table class="ptable dup"><thead><tr><th>${t('Assetsのフォルダ')}</th><th>${t('入っているプロジェクト')}</th><th class="num">${t('重なっている分')}</th></tr></thead>
    <tbody>${list.map((g) => `<tr><td class="c-name"><b>${esc(g.folder)}</b></td><td><div class="s wrap">${g.projects.map((p) => esc(name(p))).join('、')}</div></td>
      <td class="num"><div class="bar-cell"><i><b style="width:${(g.extra / max) * 100}%"></b></i><span>${fmtBytes(g.extra)}</span></div></td></tr>`).join('')}</tbody></table>`;
}

const OUTSIDE = {
  backup: ['プロジェクトのバックアップ（ALCOM・VCC）', 'バックアップしたzipがたまる場所です。いらないものは、開いてご自身で消せます。'],
  cache: ['Unityがダウンロードしたパッケージの控え', '別のプロジェクトで同じパッケージを使うときに読まれます。'],
  store: ['Asset Storeからダウンロードしたもの', '買ったものは、あとでもう一度ダウンロードできます。'],
  gi: ['ライトの計算の控え', 'Unityの Preferences にある GI Cache の画面から消せます。'],
};
function outsideTab() {
  const list = [...st.data.outside].sort((a, b) => b.bytes - a.bytes);
  if (!list.length) return `<div class="empty">${t('プロジェクトの外でUnityが使っているフォルダは見つかりませんでした。')}</div>`;
  return `<p class="note">${t('プロジェクトの容量には入っていない、Unityまわりのフォルダです。このアプリからは消しません。')}</p>
    ${list.map((o) => `<div class="row out"><div class="mini">${ic(o.kind === 'backup' ? 'box' : 'storage')}</div>
      <div class="info"><div class="n plain">${t(OUTSIDE[o.kind][0])}</div><div class="s wrap">${t(OUTSIDE[o.kind][1])}</div></div>
      <b class="num">${fmtBytes(o.bytes)}</b>
      <button type="button" class="ghost" data-open-path="${esc(o.path)}">${ic('folder')}${t('開く')}</button></div>`).join('')}`;
}

// ================= 進み具合と結果 =================
function jobText(j) {
  if (j.kind === 'clean') return [t('片付けています {i}/{n}：{name}', { i: j.i || 1, n: j.n || 1, name: esc(j.name || '') }), j.expected ? j.done / j.expected : 0, t('{size} 空きました', { size: fmtBytes(j.done || 0) })];
  if (j.phase === 'scan') return [t('調べています {i}/{n}：{name}', { i: j.i, n: j.n, name: esc(j.name) }), (j.i - 1) / j.n, fmtBytes(j.bytes)];
  return [j.phase === 'outside' ? t('プロジェクトの外を調べています…') : t('プロジェクトを探しています…'), j.phase === 'outside' ? 1 : 0, ''];
}
function jobInner() {
  const [text, ratio, right] = jobText(st.job);
  return `<div class="job-text"><span>${text}</span><em>${right}</em>${st.job.kind === 'scan' ? `<button type="button" class="ghost small" data-st="cancel">${t('やめる')}</button>` : ''}</div>
    <div class="meter"><i style="width:${Math.min(100, ratio * 100)}%"></i></div>`;
}
const jobBar = () => (st.job ? `<div class="job" id="jobBar">${jobInner()}</div>` : '');

const WHY = {
  'in-use': 'Unityで開いているため、何も消していません。Unityを閉じてから、もう一度試してください。',
  'cannot-check': 'Unityで開いているかどうかを確かめられなかったため、何も消していません。',
  linked: 'Libraryが別の場所へのリンクになっているため、何も消していません。',
  'not-project': 'Unityプロジェクトが見つかりませんでした。「調べ直す」を押してください。',
};
function resultBar() {
  const r = st.result;
  if (!r) return '';
  const ok = r.filter((x) => x.ok), ng = r.filter((x) => !x.ok), partial = ok.filter((x) => x.failed);
  return `<div class="result ${ok.length ? '' : 'none'}"><button type="button" class="icon-btn close" data-st="closeResult" title="${t('閉じる')}">${ic('close')}</button>
    <p><b>${ok.length ? t('{size} 空きました', { size: fmtBytes(sum(ok, 'freed')) }) : t('何も消していません')}</b>${ok.length ? `　${t('{n}個のプロジェクトを片付けました', { n: ok.length })}` : ''}</p>
    ${partial.map((x) => `<p class="hint">${esc(x.name)}：${t('{n}個のファイルは消せませんでした。もう一度片付けると、続きから消せます。', { n: x.failed })}</p>`).join('')}
    ${ng.map((x) => `<p class="hint">${esc(x.name)}：${WHY[x.code] ? t(WHY[x.code]) : t('片付けられませんでした（{msg}）', { msg: esc(x.error || x.code) })}</p>`).join('')}</div>`;
}

// ================= 選ぶ =================
const selected = () => st.data.projects.filter((p) => st.sel.has(p.path));
function updateSelection() {
  const list = selected();
  const bar = document.querySelector('#storage .action-bar');
  if (!bar) return;
  const show = list.length && st.tab === 'projects' && !st.job;
  if (show && !last.bar) move(bar, [{ transform: 'translateY(110px) scale(.94)' }, { transform: 'none' }], { duration: 480, easing: SPRING });
  last.bar = show;
  bar.classList.toggle('hidden', !show);
  bar.innerHTML = `<span>${t('{n}個を選択中', { n: list.length })}</span><button type="button" class="link" data-st="clearSel">${t('選択を外す')}</button>
    <button type="button" class="primary" data-st="confirm">${t('{size} を片付ける', { size: fmtBytes(sum(list, 'rebuildable')) })}</button>`;
  document.querySelectorAll('#storage [data-row]').forEach((r) => {
    const on = st.sel.has(r.dataset.row);
    r.classList.toggle('on', on);
    r.querySelector('[data-pick]').checked = on;
  });
  document.querySelectorAll('#storage [data-box]').forEach((b) => b.classList.toggle('on', st.sel.has(b.dataset.box)));
}

// ================= 消す前の確認 =================
function openCleanConfirm() {
  const list = selected();
  if (!list.length || st.job) return;
  const size = fmtBytes(sum(list, 'rebuildable'));
  modalState = { type: 'clean', paths: list.map((p) => p.path) };
  $('#modal').innerHTML = `
    <h2>${t('{n}個のプロジェクトから {size} を消します', { n: list.length, size })}</h2>
    <div class="clean-list">${list.map((p) => `<div class="kv"><span>${esc(p.name)}<small>${agoText(p.lastOpened)}</small></span><em>${fmtBytes(p.rebuildable)}</em></div>`).join('')}</div>
    <div class="two what">
      <div><h4 class="re">${t('消すもの')}</h4><p>Library、Temp</p><p class="hint">${t('Unityが読み込んだ結果の控えです。次に開いたときに、Unityが作り直します。')}</p></div>
      <div><h4>${t('残すもの')}</h4><p>Assets、Packages、ProjectSettings、UserSettings</p><p class="hint">${t('アバターや素材、設定には触りません。')}</p></div>
    </div>
    <ul class="clean-notes">
      <li>${t('次に開くときは、素材の読み込み直しで時間がかかります。')}</li>
      <li>${t('PC用とAndroid用の切り替えと、最後に開いていたシーンは、選び直しになります。')}</li>
      <li>${t('Unityで開いているプロジェクトは、飛ばして何もしません。')}</li>
      <li>${t('ごみ箱には入らず、すぐに消えます。')}</li>
    </ul>
    <div class="foot"><button type="button" class="ghost" data-act="cancel">${t('キャンセル')}</button><button type="submit" class="primary">${t('{size} を消す', { size })}</button></div>`;
  showModal();
  $('#modal [data-act=cancel]').focus(); // Enter で消えないように、最初はキャンセルに合わせる
}
async function runClean() {
  const paths = modalState.paths;
  closeModal();
  st.result = null;
  st.job = { kind: 'clean', n: paths.length };
  render();
  const r = await window.api.storageClean(paths);
  st.job = null;
  if (r.ok) { st.data = r.state; st.result = r.results; st.sel.clear(); }
  else toast(t('ほかの処理が動いています。終わってから試してください'));
  render();
  $('main').scrollTop = 0;
}

// ================= 調べる =================
async function runScan(quiet = false) {
  if (st.job) return false;
  st.job = { kind: 'scan', quiet };
  st.result = null;
  if (!quiet || view === 'storage') render();
  const r = await window.api.storageScan({ roots: db.settings.storageRoots, registered: db.avatars.map((a) => a.projectPath).filter(Boolean) });
  st.job = null;
  if (r.ok) st.data = r.state;
  else if (!quiet && r.code !== 'canceled') toast(t('調べられませんでした（{msg}）', { msg: r.error || r.code }));
  if (view === 'storage' || !modalState) render();
  return r.ok;
}
async function addRoot() {
  const p = await window.api.pickPath('folder');
  if (!p) return;
  if (!db.settings.storageRoots.some((r) => samePath(r, p))) { db.settings.storageRoots.push(p); await save(); }
  runScan();
}
function openStorageFor(p) {
  const x = storageProjectOf(p);
  st.tab = 'projects';
  if (x) { st.open.add(x.path); if (cleanable(x)) st.sel.add(x.path); }
  switchView('storage');
  const row = x && [...document.querySelectorAll('[data-row]')].find((r) => r.dataset.row === x.path);
  if (row) row.scrollIntoView({ block: 'center' });
}

// 一度でも調べたことがある人だけ、起動時に静かに調べ直す。決めた容量を超えていたら知らせる
async function autoScan() {
  const s = db.settings;
  if (!s.storageAuto || !st.data.scannedAt || Date.now() - st.data.scannedAt < AUTO_SCAN_DAYS * DAY) return;
  if (await runScan(true)) notifyIfOver();
}
async function notifyIfOver() {
  const s = db.settings, total = sum(st.data.projects, 'total');
  if (!s.storageLimit || total < s.storageLimit * 1073741824 || Date.now() - s.storageNotified < 7 * DAY) return;
  s.storageNotified = Date.now();
  await save();
  const body = t('このうち {size} は片付けられます。', { size: fmtBytes(sum(st.data.projects, 'rebuildable')) });
  window.api.storageNotify({ title: t('Unityプロジェクトが {size} になりました', { size: fmtBytes(total) }), body });
}

const storageSettings = (d) => `
  <label class="check"><input type="checkbox" data-set="storageAuto" ${d.storageAuto ? 'checked' : ''}> ${t('アプリを開いたときに、{n}日おきに容量を調べ直す', { n: AUTO_SCAN_DAYS })}</label>
  <div class="field" style="margin-top:12px"><label>${t('知らせる容量（0にすると知らせません）')}</label>
    <div class="inline-row">${t('合計が')}<input type="number" min="0" step="10" data-set="storageLimit" value="${d.storageLimit}" style="width:100px">${t('GBを超えたら、Windowsの通知で知らせる')}</div></div>
  <h4>${t('探すフォルダ')}</h4>
  <p class="hint">${t('ALCOM・VCC・Unity Hubに登録したプロジェクトは、ここに足さなくても見つかります。')}</p>
  ${d.storageRoots.map((r, i) => `<div class="row"><div class="info"><div class="n plain">${esc(r)}</div></div><button type="button" class="icon-btn" data-del-root="${i}" title="${t('外す')}">${ic('close')}</button></div>`).join('')}
  <button type="button" class="ghost" data-act="addRoot">${ic('plus')}${t('フォルダを追加')}</button>`;

// ================= イベント =================
$('#storage').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const act = b.dataset.st;
  if (act === 'scan') runScan();
  if (act === 'cancel') window.api.storageCancel();
  if (act === 'addRoot') addRoot();
  if (act === 'pickOld') { st.data.projects.filter(isOld).forEach((p) => st.sel.add(p.path)); updateSelection(); }
  if (act === 'clearSel') { st.sel.clear(); updateSelection(); }
  if (act === 'confirm') openCleanConfirm();
  if (act === 'closeResult') { st.result = null; render(); }
  if (b.dataset.stTab) { st.tab = b.dataset.stTab; render(); }
  if (b.dataset.more) { st.open.has(b.dataset.more) ? st.open.delete(b.dataset.more) : st.open.add(b.dataset.more); render(); }
  if (b.dataset.openPath) { const err = await window.api.showPath(b.dataset.openPath); if (err) toast(err); }
  if (b.dataset.gotoAv) switchView('avatars', b.dataset.gotoAv);
  if (b.dataset.box) {
    st.tab = 'projects';
    st.open.add(b.dataset.box);
    render();
    const row = [...document.querySelectorAll('[data-row]')].find((r) => r.dataset.row === b.dataset.box);
    if (row) row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
});
$('#storage').addEventListener('change', (e) => {
  if (e.target.dataset.pick) { e.target.checked ? st.sel.add(e.target.dataset.pick) : st.sel.delete(e.target.dataset.pick); updateSelection(); }
  if (e.target.dataset.stSort != null) { st.sort = e.target.value; render(); }
});
window.api.onStorageProgress((d) => {
  if (!st.job) return;
  Object.assign(st.job, d);
  const bar = $('#jobBar');
  if (bar) bar.innerHTML = jobInner();
});
window.api.onStorageOpen(() => { if (!modalState) switchView('storage'); });

async function initStorage() {
  st.data = await window.api.storageState();
  setTimeout(autoScan, 20000);
}

init();
