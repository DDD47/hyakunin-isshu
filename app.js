'use strict';
const KEY = 'hyakunin-v1';
const POEMS = POEMS_RAW.trim().split('\n').map(line => {
  const [no, who, kami, shimo] = line.replace(/\{(.*?)\|(.*?)\}/g, '{$1=$2}').split('|');
  return { no: +no, who: ruby(who), kami: kami.split('/').map(ruby), shimo: shimo.split('/').map(ruby) };
});
function ruby(s) {
  return s.replace(/([一-龥々]+)\[(.*?)\]|\{(.*?)=(.*?)\}/g,
    (_, k, y, k2, y2) => `<ruby>${k || k2}<rt>${y || y2}</rt></ruby>`);
}

// 記録: { 番号: 連続正解数 }（0 = まちがえたまま、2以上 = おぼえた）
let log = {};
try { log = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const learned = p => log[p.no] >= 2;
const weak = p => log[p.no] === 0;
function record(p, ok) {
  log[p.no] = ok ? (log[p.no] || 0) + 1 : 0;
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch {}
}

const app = document.getElementById('app');
let range = '1';
const shuffle = a => {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const lines = a => `<div class="poem">${a.map((l, i) => `<span class="l${i + 1}">${l}</span>`).join('')}</div>`;
function show(html, actions, cls = '') {
  app.className = cls;
  app.innerHTML = html;
  for (const [sel, fn] of Object.entries(actions))
    app.querySelectorAll(sel).forEach(el => el.addEventListener('click', () => fn(el)));
  scrollTo(0, 0);
}

function inRange() {
  if (range === 'all') return POEMS;
  if (range === 'weak') return POEMS.filter(weak);
  return POEMS.filter(p => p.no >= +range && p.no < +range + 10);
}

function home() {
  const weakCount = POEMS.filter(weak).length;
  if (range === 'weak' && !weakCount) range = '1';
  const opts = Array.from({ length: 10 }, (_, i) => [String(i * 10 + 1), `${i * 10 + 1}〜${i * 10 + 10}番`]);
  opts.push(['all', 'ぜんぶ']);
  if (weakCount) opts.push(['weak', `にがてな歌（${weakCount}首）`]);
  show(`
    <div><h1>百人一首</h1>
    <p class="count">おぼえた歌 <b>${POEMS.filter(learned).length}</b> / 100首</p></div>
    <div class="start">
      <label>どの歌にする？<select>${opts.map(([v, t]) => `<option value="${v}"${v === range ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <button class="main" data-go>クイズをはじめる</button>
    </div>
    <h2>番号をおすと歌が見られるよ</h2>
    <div class="grid">${POEMS.map(p => `<button data-no="${p.no}" class="${learned(p) ? 'ok' : weak(p) ? 'ng' : ''}" aria-label="${p.no}番${learned(p) ? ' おぼえた' : weak(p) ? ' にがて' : ''}">${p.no}</button>`).join('')}</div>
    <p class="key"><span><i class="ok"></i>おぼえた（2回つづけて正解）</span><span><i class="ng"></i>にがて</span></p>`,
  { '[data-go]': () => quiz(pick(inRange())), '[data-no]': el => detail(+el.dataset.no) });
  const sel = app.querySelector('select');
  sel.addEventListener('change', () => { range = sel.value; });
}

// まだおぼえていない歌を先に、最大10問
function pick(pool) {
  return shuffle(pool).sort((a, b) => learned(a) - learned(b)).slice(0, 10);
}

function quiz(set, i = 0, missed = []) {
  if (i >= set.length) return finish(set, missed);
  const p = set[i];
  const choices = shuffle([p, ...shuffle(POEMS.filter(q => q !== p)).slice(0, 3)]);
  show(`
    <div class="bar"><button class="plain" data-quit>やめる</button><span>${i + 1} / ${set.length}問</span></div>
    <div class="yomi">${lines(p.kami)}</div>
    <div class="result" role="status"><b>つづきはどれ？</b></div>
    <div class="cards">${choices.map(c => `<button class="card" data-c="${c.no}">${lines(c.shimo)}</button>`).join('')}</div>`,
  {
    '[data-quit]': home,
    '[data-c]': el => {
      const ok = +el.dataset.c === p.no;
      record(p, ok);
      app.querySelectorAll('.card').forEach(c => {
        c.disabled = true;
        if (+c.dataset.c === p.no) c.classList.add('right');
      });
      if (!ok) el.classList.add('wrong');
      const r = app.querySelector('.result');
      r.innerHTML = `<b class="${ok ? '' : 'bad'}">${ok ? '正解！' : 'ざんねん！'}</b><button class="main">${i + 1 < set.length ? 'つぎへ' : 'けっかを見る'}</button>`;
      const next = r.querySelector('button');
      next.addEventListener('click', () => quiz(set, i + 1, ok ? missed : [...missed, p]));
      next.focus({ preventScroll: true });
      r.scrollIntoView({ block: 'nearest' });
    },
  }, 'quiz');
}

function finish(set, missed) {
  show(`
    <div><h1>${set.length}問中 ${set.length - missed.length}問 正解</h1>
    <p>${missed.length ? 'まちがえた歌を見なおしてみよう。' : 'ぜんぶ正解！'}</p></div>
    ${missed.length ? `<ul class="list">${missed.map(p => `<li><button data-no="${p.no}">${p.no}番　${p.kami[0]}</button></li>`).join('')}</ul>` : ''}
    <div class="stack">${missed.length ? '<button class="main" data-retry>まちがえた歌をもう一度</button>' : ''}
    <button class="${missed.length ? 'plain' : 'main'}" data-home>はじめの画面へ</button></div>`,
  {
    '[data-retry]': () => quiz(shuffle(missed)),
    '[data-home]': home,
    '[data-no]': el => detail(+el.dataset.no, () => finish(set, missed)),
  });
}

function detail(no, back = home) {
  const p = POEMS[no - 1];
  show(`
    <div class="bar"><button class="plain" data-back>もどる</button><span>${no}番</span></div>
    <div class="yomi">${lines([...p.kami, ...p.shimo])}</div>
    <p class="who">${p.who}</p>
    <div class="nav"><button class="plain" data-to="${no - 1}"${no === 1 ? ' hidden' : ''}>まえの歌</button><span></span><button class="plain" data-to="${no + 1}"${no === 100 ? ' hidden' : ''}>つぎの歌</button></div>`,
  { '[data-back]': back, '[data-to]': el => detail(+el.dataset.to, back) });
}

home();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
