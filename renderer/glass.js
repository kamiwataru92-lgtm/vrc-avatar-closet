// ガラスの質感（背景の色・屈折）と、画面の動き。
// 何も操作していないときは一切動かさない。Unity と同時に開いていても負担にならないようにするため
/* global db, $, view, listOf, VIEW_TYPE, selectedId, imgUrl */
/* eslint-disable no-unused-vars */
'use strict';

// ================= 動き =================
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)'); // Windows の「アニメーション効果」がオフ
const motionOn = () => !reduceMotion.matches && !document.documentElement.classList.contains('no-motion');
const SPRING = 'cubic-bezier(.3, 1.4, .45, 1)'; // 少し行き過ぎてから戻る
const GLIDE = 'cubic-bezier(.22, .9, .3, 1)';
function move(el, frames, opts = {}) {
  if (!el || !motionOn()) return null;
  return el.animate(frames, { duration: 420, easing: GLIDE, fill: 'backwards', ...opts });
}

// 一覧の並びが変わったとき、カードを前の場所から滑らせる。初めて出るカードは順に浮かび上がらせる
const rectsOf = (sel, key) => new Map([...document.querySelectorAll(sel)].map((el) => [el.dataset[key], el.getBoundingClientRect()]));
function glideCards(before, enter) {
  if (!motionOn()) return;
  let n = 0;
  for (const el of document.querySelectorAll('#list .card')) {
    const r = el.getBoundingClientRect();
    if (r.top > innerHeight) break; // 見えていないカードは動かさない
    const old = before.get(el.dataset.id);
    if (enter || !old) move(el, [{ opacity: 0, transform: 'translateY(26px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: enter ? Math.min(n * 32, 420) : 0 });
    else if (Math.abs(old.left - r.left) + Math.abs(old.top - r.top) > 2) move(el, [{ transform: `translate(${old.left - r.left}px, ${old.top - r.top}px)` }, { transform: 'none' }], { duration: 460 });
    n++;
  }
}

// 左の欄の選択位置。ガラスの玉が伸びながら移動する
let lensY = null;
function moveLens() {
  const lens = $('#navLens'), to = document.querySelector('.nav.active');
  if (!lens || !to) return;
  const y = to.offsetTop;
  lens.style.height = to.offsetHeight + 'px';
  lens.style.transform = `translateY(${y}px)`;
  if (lensY !== null && lensY !== y) {
    const mid = (lensY + y) / 2, stretch = 1 + Math.min(Math.abs(y - lensY) / 130, 0.9);
    move(lens, [
      { transform: `translateY(${lensY}px)` },
      { transform: `translateY(${mid}px) scale(.93, ${stretch})`, offset: 0.38 },
      { transform: `translateY(${y}px) scale(1.03, .92)`, offset: 0.74 },
      { transform: `translateY(${y}px)` },
    ], { duration: 460, easing: 'ease-out' });
  }
  lensY = y;
}

// 数字を前の値から今の値まで動かす
function countTo(el, from, to, fmt) {
  const a = from !== to && move(el, [{ opacity: 1 }, { opacity: 1 }], { duration: 900 });
  if (!a) return;
  const step = () => {
    const p = a.effect.getComputedTiming().progress;
    if (p == null || !el.isConnected) { el.textContent = fmt(to); return; }
    el.textContent = fmt(from + (to - from) * p);
    requestAnimationFrame(step);
  };
  step();
}

function showModal() {
  const back = $('#modalBack');
  back.classList.remove('hidden', 'closing');
  back.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  move(back, [{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
  move($('#modal'), [{ transform: 'translateY(22px) scale(.93)' }, { transform: 'none' }], { duration: 440, easing: SPRING });
}
function hideModal() {
  const back = $('#modalBack');
  const a = !back.classList.contains('hidden') && move(back, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'both' });
  if (!a) { back.classList.add('hidden'); return; }
  back.classList.add('closing');
  move($('#modal'), [{ transform: 'none' }, { transform: 'scale(.96)' }], { duration: 140, fill: 'both' });
  a.onfinish = () => { if (back.classList.contains('closing')) back.classList.add('hidden'); back.classList.remove('closing'); back.getAnimations({ subtree: true }).forEach((x) => x.cancel()); };
}

// ================= 背景の色 =================
// ガラスは、透ける相手がないとただの板に見える。選んでいるアバターや衣装の写真をぼかして背景に敷く。
// 24px まで縮めてから引き伸ばすので、ぼかしの計算は写真を替えたときの1回だけで済む
let tintSrc = '';
function setAmbience() {
  const item = view === 'storage' ? null : listOf(VIEW_TYPE[view]).find((a) => a.id === selectedId);
  const src = document.documentElement.classList.contains('no-glass') ? '' : imgUrl((item && item.image) || '');
  const light = document.documentElement.classList.contains('light');
  const key = src && src + light;
  if (key === tintSrc) return;
  tintSrc = key;
  const box = $('#ambience');
  const old = [...box.querySelectorAll('canvas')];
  const drop = () => old.forEach((c) => { const a = move(c, [{ opacity: getComputedStyle(c).opacity }, { opacity: 0 }], { duration: 700, fill: 'both' }); if (a) a.onfinish = () => c.remove(); else c.remove(); });
  if (!src) { drop(); return; }
  const img = new Image();
  img.onload = () => {
    if (key !== tintSrc) return;
    const c = document.createElement('canvas');
    c.width = 24; c.height = 16;
    const g = c.getContext('2d');
    // 文字の読みやすさが写真の明るさに左右されないように、暗いテーマでは暗く、明るいテーマでは明るく寄せる
    g.filter = `blur(2px) saturate(1.9) brightness(${light ? 1.3 : 0.5})`;
    const s = Math.max(28 / img.width, 20 / img.height);
    g.drawImage(img, 12 - (img.width * s) / 2, -2, img.width * s, img.height * s);
    box.append(c);
    move(c, [{ opacity: 0 }, { opacity: getComputedStyle(c).opacity }], { duration: 900 });
    drop();
  };
  img.src = src;
}

// ================= 屈折 =================
// 縁に近いほど背景を大きくずらす「変位マップ」を部品の大きさに合わせて描き、backdrop-filter に渡す。
// 下を中身が流れる部品（data-glass）だけに使う。大きな板は、ぼかしと縁の光だけにして軽くする
const SVG = 'http://www.w3.org/2000/svg';
let glassSeq = 0;
function lensMap(w, h, r, bezel) {
  const k = 0.5; // 半分の大きさで描いて引き伸ばす（なめらかなので差は見えない）
  const W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(h * k));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), d = g.createImageData(W, H), hw = w / 2, hh = h / 2;
  for (let j = 0, i = 0; j < H; j++) for (let x = 0; x < W; x++, i += 4) {
    const px = (x + 0.5) / k - hw, py = (j + 0.5) / k - hh;
    const qx = Math.abs(px) - (hw - r), qy = Math.abs(py) - (hh - r);
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy);
    const inside = r - (len + Math.min(Math.max(qx, qy), 0)); // 縁からの距離
    let nx = 0, ny = 0;
    if (len > 0) { nx = (ox / len) * Math.sign(px); ny = (oy / len) * Math.sign(py); } else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
    const t = Math.max(0, Math.min(1, 1 - inside / bezel)), m = t * t * Math.sqrt(t); // 縁だけが強く曲がる
    d.data[i] = 127.5 - nx * m * 127; d.data[i + 1] = 127.5 - ny * m * 127; d.data[i + 2] = 128; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return c.toDataURL();
}
function refract(el) {
  const w = el.offsetWidth, h = el.offsetHeight;
  const key = `${w}x${h}${document.documentElement.classList.contains('light') ? 'L' : 'D'}`;
  if (!w || !h || el.dataset.glassSize === key) return;
  el.dataset.glassSize = key;
  const id = (el.dataset.glassId ||= 'glass' + ++glassSeq);
  let f = document.getElementById(id);
  if (!f) {
    f = document.createElementNS(SVG, 'filter'); f.id = id;
    f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('color-interpolation-filters', 'sRGB');
    $('#glassDefs').append(f);
  }
  const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
  // 明るい写真の上を通っても文字が読めるように、透ける背景を暗いテーマでは暗く、明るいテーマでは明るく寄せる
  const tone = document.documentElement.classList.contains('light') ? 'slope=".5" intercept=".5"' : 'slope=".66" intercept="0"';
  for (const [k, v] of [['x', 0], ['y', 0], ['width', w], ['height', h]]) f.setAttribute(k, v);
  f.innerHTML = `<feImage href="${lensMap(w, h, r, Math.min(30, h / 2))}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="${el.dataset.glass || 3}" result="soft"/>
    <feDisplacementMap in="soft" in2="map" scale="120" xChannelSelector="R" yChannelSelector="G" result="bent"/>
    <feColorMatrix in="bent" type="saturate" values="1.6" result="rich"/>
    <feComponentTransfer in="rich">${['R', 'G', 'B'].map((k) => `<feFunc${k} type="linear" ${tone}/>`).join('')}</feComponentTransfer>`;
  el.style.setProperty('--refract', `url(#${id})`);
}
const glassWatch = new ResizeObserver((list) => list.forEach((e) => refract(e.target)));
function updateGlass() {
  const off = document.documentElement.classList.contains('no-glass');
  const seen = new Set();
  document.querySelectorAll('[data-glass]').forEach((el) => {
    if (off) { el.style.removeProperty('--refract'); delete el.dataset.glassSize; glassWatch.unobserve(el); return; }
    glassWatch.observe(el); refract(el); seen.add(el.dataset.glassId);
  });
  // 画面を描き直して無くなった部品の分を片付ける
  document.querySelectorAll('#glassDefs filter').forEach((f) => { if (!seen.has(f.id)) f.remove(); });
}
