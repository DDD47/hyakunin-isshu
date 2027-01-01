'use strict';
const DAY = 864e5;
// おぼえたあと、つぎに復習するまでの日数。正解するたびに右へ進む
const STEPS = [1, 3, 7, 14, 30, 60, 120];
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / DAY);

// ---------- 歌 ----------
const mark = s => s.replace(/\{(.*?)\|(.*?)\}/g, '{$1=$2}');
const TOKEN = /([一-龥々]+)\[(.*?)\]|\{(.*?)=(.*?)\}/g;
const ruby = s => s.replace(TOKEN, (_, k, y, k2, y2) => `<ruby>${k || k2}<rt>${y || y2}</rt></ruby>`);
const kana = s => s.replace(TOKEN, (_, k, y, k2, y2) => y || y2).replace(/\//g, '');
const NOTES = NOTES_RAW.trim().split('\n').map(l => l.split('|'));
const POEMS = POEMS_RAW.trim().split('\n').map((line, i) => {
  const [no, who, kami, shimo] = mark(line).split('|');
  return {
    no: +no, who: ruby(who), kami: kami.split('/').map(ruby), shimo: shimo.split('/').map(ruby),
    yomi: kana(kami).replace(/^おうこ/, 'おおこ'), // 44番は「おおことの」と読む
    meaning: ruby(NOTES[i][1]), scene: NOTES[i][2],
  };
});
// 決まり字: ほかの歌と区別がつくまでの文字
for (const p of POEMS) {
  let n = 1;
  while (POEMS.some(q => q !== p && q.yomi.startsWith(p.yomi.slice(0, n)))) n++;
  p.kimari = p.yomi.slice(0, n);
}
// 決まり字の順: 字数 → 「むすめふさほせ うつしもゆ…」の伝統の並び → 五十音
const HEAD = 'むすめふさほせうつしもゆいちひきはやよかみたこおわなあ';
const BY_KIMARI = [...POEMS].sort((a, b) => a.kimari.length - b.kimari.length ||
  HEAD.indexOf(a.yomi[0]) - HEAD.indexOf(b.yomi[0]) || (a.kimari < b.kimari ? -1 : 1));

// ---------- 記録 ----------
// { 番号: { n: 連続正解数, lv: 復習の段階(1〜7), due: つぎに復習する日 } }
let log = load('hyakunin-v2', null);
if (!log) {
  log = {};
  for (const [no, n] of Object.entries(load('hyakunin-v1', {})))
    log[no] = n >= 2 ? { n: 2, lv: 1, due: today() } : { n };
}
const learned = p => log[p.no]?.n >= 2;
const due = p => learned(p) && log[p.no].due <= today();
const state = p => {
  const r = log[p.no];
  return !r ? 'new' : due(p) ? 'due' : r.n >= 2 ? 'ok' : r.n ? 'try' : 'ng';
};
const LABEL = { ok: 'おぼえた', due: '今日復習', try: 'あと1回', ng: 'にがて', new: 'まだ' };
function record(p, ok) {
  const r = log[p.no] ||= { n: 0 };
  if (!ok) {
    r.n = 0;
    if (r.lv) r.lv = Math.floor(r.lv / 2); // わすれたら段階を半分にもどす
  } else if (r.n < 2) {
    if (++r.n === 2) { r.lv = Math.max(1, r.lv || 0); r.due = today() + STEPS[r.lv - 1]; }
  } else if (due(p)) {
    r.lv = Math.min(STEPS.length, r.lv + 1);
    r.due = today() + STEPS[r.lv - 1];
  }
  save('hyakunin-v2', log);
}

// ---------- 画面 ----------
const app = document.getElementById('app');
let name = load('hyakunin-name', '');
let order = load('hyakunin-order', 'no');
let range = '1';
const title = () => name ? `${name}の百人一首` : '百人一首';
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
function applyName() {
  document.title = title();
  document.querySelector('meta[name="apple-mobile-web-app-title"]').content = title();
}
const shuffle = a => {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const lines = a => `<div class="poem">${a.map((l, i) => `<span class="l${i + 1}">${l}</span>`).join('')}</div>`;
const note = p => `<figure class="note">${drawScene(p.scene)}<figcaption>${p.meaning}</figcaption></figure>`;
const kimariTag = p => `<span class="kimari"><b>${p.kimari.length}字決まり</b>「${p.kimari}」</span>`;
function show(html, actions, cls = '') {
  app.className = cls;
  app.innerHTML = html;
  for (const [sel, fn] of Object.entries(actions))
    app.querySelectorAll(sel).forEach(el => el.addEventListener('click', () => fn(el)));
  scrollTo(0, 0);
}

function inRange() {
  if (range === 'all') return POEMS;
  if (range === 'weak') return POEMS.filter(p => state(p) === 'ng');
  if (range[0] === 'k') return POEMS.filter(p => p.kimari.length === +range[1]);
  return POEMS.filter(p => p.no >= +range && p.no < +range + 10);
}
function rangeOptions() {
  const opt = (v, t) => `<option value="${v}"${v === range ? ' selected' : ''}>${t}</option>`;
  const weak = POEMS.filter(p => state(p) === 'ng').length;
  if (range === 'weak' && !weak) range = '1';
  return (weak ? opt('weak', `にがてな歌（${weak}首）`) : '') +
    `<optgroup label="番号">${Array.from({ length: 10 }, (_, i) => opt(String(i * 10 + 1), `${i * 10 + 1}〜${i * 10 + 10}番`)).join('')}</optgroup>` +
    `<optgroup label="決まり字">${[1, 2, 3, 4, 5, 6].map(n => opt('k' + n, `${n}字決まり（${POEMS.filter(p => p.kimari.length === n).length}首）`)).join('')}</optgroup>` +
    opt('all', 'ぜんぶ');
}
const tile = (p, text) => `<button data-no="${p.no}" class="${state(p)}" aria-label="${p.no}番 ${p.kimari} ${LABEL[state(p)]}">${text}</button>`;
function board() {
  const groups = order === 'no'
    ? Array.from({ length: 10 }, (_, i) => [`${i * 10 + 1}〜${i * 10 + 10}番`, POEMS.slice(i * 10, i * 10 + 10)])
    : [1, 2, 3, 4, 5, 6].map(n => [`${n}字決まり`, BY_KIMARI.filter(p => p.kimari.length === n)]);
  return groups.map(([t, ps], i) => `<section><h3>${t}<span>${ps.filter(learned).length} / ${ps.length}</span></h3>
    <div class="grid ${order}" style="--n:${i + 1}">${ps.map(p => tile(p, order === 'no' ? p.no : p.kimari)).join('')}</div></section>`).join('');
}

function home() {
  const count = s => POEMS.filter(p => state(p) === s).length;
  const dues = POEMS.filter(due).sort((a, b) => log[a.no].due - log[b.no].due);
  const nextDue = Math.min(...POEMS.filter(p => learned(p) && !due(p)).map(p => log[p.no].due - today()));
  const opts = rangeOptions();
  show(`
    <div><h1>${esc(title())}</h1>
    <p class="count">おぼえた歌 <b>${POEMS.filter(learned).length}</b> / 100首</p>
    <div class="meter" aria-hidden="true">${['ok', 'due', 'try', 'ng'].map(s => `<i class="${s}" style="width:${count(s)}%"></i>`).join('')}</div></div>
    ${dues.length ? `<div class="review"><p><b>今日の復習は${dues.length}首</b><br>わすれかけたころに思い出すと、長くおぼえていられるよ。</p><button class="main" data-review>復習する</button></div>`
      : nextDue < Infinity ? `<p class="calm">今日の復習はありません。つぎは${nextDue === 1 ? '明日' : nextDue + '日後'}。</p>` : ''}
    <div class="start">
      <label>どの歌にする？<select>${opts}</select></label>
      <button class="main" data-go>クイズをはじめる</button>
    </div>
    <div class="head"><h2>歌の一覧</h2><div class="seg" role="group" aria-label="ならべ方">
      <button data-order="no" aria-pressed="${order === 'no'}">番号順</button><button data-order="kimari" aria-pressed="${order !== 'no'}">決まり字順</button></div></div>
    <p class="key">${Object.keys(LABEL).map(s => `<span><i class="${s}"></i>${LABEL[s]} ${count(s)}</span>`).join('')}</p>
    <div class="board">${board()}</div>
    <button class="plain" data-name>名前をかえる</button>`,
  {
    '[data-go]': () => quiz(pick(inRange())),
    '[data-review]': () => quiz(shuffle(dues.slice(0, 10))),
    '[data-no]': el => detail(+el.dataset.no),
    '[data-order]': el => {
      order = el.dataset.order; save('hyakunin-order', order);
      const y = scrollY; home(); scrollTo(0, y);
      app.querySelector(`[data-order="${order}"]`).focus({ preventScroll: true });
    },
    '[data-name]': naming,
  });
  const sel = app.querySelector('select');
  sel.addEventListener('change', () => { range = sel.value; });
}

function naming() {
  show(`<h1>だれの百人一首？</h1>
    <form class="stack"><label>名前<input type="text" maxlength="12" autocomplete="off" value="${esc(name)}"></label>
    <p>名前はこの端末の中だけに保存されます。</p>
    <button class="main">きめる</button></form>`, {});
  app.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    name = app.querySelector('input').value.trim();
    save('hyakunin-name', name);
    applyName();
    home();
  });
}

// 今日復習する歌 → まだの歌 → おぼえた歌 の順に、最大10問
function pick(pool) {
  const rank = p => due(p) ? 0 : learned(p) ? 2 : 1;
  return shuffle(pool).sort((a, b) => rank(a) - rank(b)).slice(0, 10);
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
      app.insertAdjacentHTML('beforeend', `<p class="tags">${kimariTag(p)}</p>${note(p)}`);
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
  const list = order === 'no' ? POEMS : BY_KIMARI;
  const at = list.indexOf(p), prev = list[at - 1], next = list[at + 1];
  const s = state(p), days = learned(p) ? log[no].due - today() : 0;
  show(`
    <div class="bar"><button class="plain" data-back>もどる</button><span>${no}番</span></div>
    <p class="tags">${kimariTag(p)}<span class="badge ${s}">${LABEL[s]}${s === 'ok' ? `（復習は${days === 1 ? '明日' : days + '日後'}）` : ''}</span></p>
    <div class="yomi">${lines([...p.kami, ...p.shimo])}</div>
    <p class="who">${p.who}</p>
    ${note(p)}
    <div class="nav">${prev ? `<button class="plain" data-to="${prev.no}">まえの歌</button>` : '<span></span>'}${next ? `<button class="plain" data-to="${next.no}">つぎの歌</button>` : ''}</div>`,
  { '[data-back]': back, '[data-to]': el => detail(+el.dataset.to, back) });
}

applyName();
if (name || Object.keys(log).length) home(); else naming();
// 日付がかわってから開きなおしたとき、今日の復習を出しなおす
let shownDay = today();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && shownDay !== today()) {
    shownDay = today();
    if (app.querySelector('[data-go]')) home();
  }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
