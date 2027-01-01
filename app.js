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
// 読み上げ用。助詞の「は」は「わ」、「を」は「お」にする（ちはやぶる・いまはた などは「は」のまま）
const spoken = s => s.split('/').map(l => {
  const lit = t => t.replace(/は(?!やぶ|やみ|かる|げし|た(?!だ))/g, 'わ').replace(/を/g, 'お');
  let out = '', last = 0;
  for (const m of l.matchAll(TOKEN)) { out += lit(l.slice(last, m.index)) + (m[2] || m[4]); last = m.index + m[0].length; }
  return out + lit(l.slice(last));
}).join('、');
const NOTES = NOTES_RAW.trim().split('\n').map(l => l.split('|'));
const POEMS = POEMS_RAW.trim().split('\n').map((line, i) => {
  const [no, who, kami, shimo] = mark(line).split('|');
  return {
    no: +no, who: ruby(who), kami: kami.split('/').map(ruby), shimo: shimo.split('/').map(ruby),
    yomi: kana(kami).replace(/^おうこ/, 'おおこ'), // 44番は「おおことの」と読む
    say: [spoken(kami), spoken(shimo)],
    sound: [kami, shimo].map(s => s.split('/').map(kana)), // 声の判定用の読み
    meaning: ruby(NOTES[i][1]), scene: NOTES[i][2],
  };
});
// 決まり字: ほかの歌と区別がつくまでの文字
for (const p of POEMS) {
  let n = 1;
  while (POEMS.some(q => q !== p && q.yomi.startsWith(p.yomi.slice(0, n)))) n++;
  p.kimari = p.yomi.slice(0, n);
  // 声のテストで先に読む句の数。出だしが同じ歌（朝ぼらけ など）は2句読んで区別する
  p.lead = p.sound[0][0].length >= n ? 1 : 2;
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
// sure: 声で言えた・自分で「おぼえた」をおした。2回待たずに「おぼえた」にする
function record(p, ok, sure) {
  const r = log[p.no] ||= { n: 0 };
  if (!ok) {
    r.n = 0;
    if (r.lv) r.lv = Math.floor(r.lv / 2); // わすれたら段階を半分にもどす
  } else if (r.n < 2) {
    r.n = sure ? 2 : r.n + 1;
    if (r.n === 2) { r.lv = Math.max(1, r.lv || 0); r.due = today() + STEPS[r.lv - 1]; }
  } else if (due(p)) {
    r.lv = Math.min(STEPS.length, r.lv + 1);
    r.due = today() + STEPS[r.lv - 1];
  }
  save('hyakunin-v2', log);
}

// 押しまちがえても選びなおせるように、画面を出したときの記録から数えなおす
function keeper(p) {
  const before = log[p.no] && { ...log[p.no] };
  return ok => {
    if (before) log[p.no] = { ...before }; else delete log[p.no];
    record(p, ok, true);
  };
}

// ---------- 読み上げ ----------
const synth = window.speechSynthesis;
const RATES = { slow: [0.6, 'ゆっくり'], mid: [0.8, 'ふつう'], fast: [1, 'はやい'] };
let rate = load('hyakunin-rate', 'mid');
if (!RATES[rate]) rate = 'mid';
let playing = 0; // 画面がかわるか止めると増える。古い読み上げの続きを動かさないための番号
let utter; // 読み終わる前に消されないように持っておく
let mic; // 聞きとり中のマイク
function hush() {
  playing++;
  mic?.cancel();
  mic = null;
  if (synth && (synth.speaking || synth.pending)) synth.cancel();
}
function voice() {
  const ja = synth.getVoices().filter(v => v.lang.replace('_', '-').startsWith('ja'));
  return ja.find(v => /Kyoko|O-ren|Google/i.test(v.name)) || ja[0];
}
// 読み終わると true、音が出せないと false
const say = text => new Promise(done => {
  if (!synth) return done(false);
  utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'ja-JP';
  utter.rate = RATES[rate][0];
  const v = voice();
  if (v) utter.voice = v;
  const limit = setTimeout(() => done(true), 6000 + text.length * 700); // 終わりの合図が来ない端末への備え
  utter.onend = () => { clearTimeout(limit); done(true); };
  utter.onerror = () => { clearTimeout(limit); done(false); };
  synth.speak(utter);
});
const wait = sec => new Promise(done => setTimeout(done, sec * 1000));
const NO_SOUND = '音が出せませんでした。もう一度おしてみてください。';
// ボタンをおすと読み、読んでいる間におすと止まる
async function readAloud(button, parts) {
  const on = button.getAttribute('aria-pressed') === 'true';
  hush();
  const label = button.dataset.label ||= button.textContent;
  const set = v => { button.setAttribute('aria-pressed', v); button.textContent = v ? '止める' : label; };
  if (on) return set(false);
  set(true);
  const my = playing;
  for (const t of parts) {
    const ok = await say(t);
    if (my !== playing) return;
    if (!ok) { button.insertAdjacentHTML('afterend', `<span class="bad" role="alert">${NO_SOUND}</span>`); break; }
  }
  set(false);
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
  hush();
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
      <button class="main" data-voice>声でテスト</button>
      <button class="sub" data-play>ランダム再生</button>
    </div>
    <div class="head"><h2>歌の一覧</h2><div class="seg" role="group" aria-label="ならべ方">
      <button data-order="no" aria-pressed="${order === 'no'}">番号順</button><button data-order="kimari" aria-pressed="${order !== 'no'}">決まり字順</button></div></div>
    <p class="key">${Object.keys(LABEL).map(s => `<span><i class="${s}"></i>${LABEL[s]} ${count(s)}</span>`).join('')}</p>
    <div class="board">${board()}</div>
    <button class="plain" data-name>名前をかえる</button>`,
  {
    '[data-go]': () => quiz(pick(inRange())),
    '[data-voice]': () => voiceTest(pick(inRange())),
    '[data-play]': () => player(inRange()),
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
    <div class="bar"><button class="plain" data-quit>やめる</button><button class="sub" data-say>上の句を聞く</button><span>${i + 1} / ${set.length}問</span></div>
    <div class="yomi">${lines(p.kami)}</div>
    <div class="result" role="status"><b>つづきはどれ？</b></div>
    <div class="cards">${choices.map(c => `<button class="card" data-c="${c.no}">${lines(c.shimo)}</button>`).join('')}</div>`,
  {
    '[data-quit]': home,
    '[data-say]': el => readAloud(el, app.querySelector('.right') ? p.say : p.say.slice(0, 1)),
    '[data-c]': el => {
      const ok = +el.dataset.c === p.no;
      record(p, ok);
      hush();
      const s = app.querySelector('[data-say]');
      s.setAttribute('aria-pressed', false);
      s.textContent = s.dataset.label = '歌を聞く';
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

function finish(set, missed, again = quiz) {
  show(`
    <div><h1>${set.length}問中 ${set.length - missed.length}問 正解</h1>
    <p>${missed.length ? 'まちがえた歌を見なおしてみよう。' : 'ぜんぶ正解！'}</p></div>
    ${missed.length ? `<ul class="list">${missed.map(p => `<li><button data-no="${p.no}">${p.no}番　${p.kami[0]}</button></li>`).join('')}</ul>` : ''}
    <div class="stack">${missed.length ? '<button class="main" data-retry>まちがえた歌をもう一度</button>' : ''}
    <button class="${missed.length ? 'plain' : 'main'}" data-home>はじめの画面へ</button></div>`,
  {
    '[data-retry]': () => again(shuffle(missed)),
    '[data-home]': home,
    '[data-no]': el => detail(+el.dataset.no, () => finish(set, missed, again)),
  });
}

function detail(no, back = home) {
  const p = POEMS[no - 1];
  const list = order === 'no' ? POEMS : BY_KIMARI;
  const at = list.indexOf(p), prev = list[at - 1], next = list[at + 1];
  const badge = () => {
    const s = state(p), days = learned(p) ? log[no].due - today() : 0;
    return `<span class="badge ${s}">${LABEL[s]}${s === 'ok' ? `（復習は${days === 1 ? '明日' : days + '日後'}）` : ''}</span>`;
  };
  const keep = keeper(p);
  const press = () => app.querySelectorAll('[data-keep]').forEach(b =>
    b.setAttribute('aria-pressed', b.dataset.keep === '1' ? state(p) === 'ok' : state(p) === 'ng'));
  show(`
    <div class="bar"><button class="plain" data-back>もどる</button><span>${no}番</span></div>
    <p class="tags">${kimariTag(p)}<span data-badge role="status">${badge()}</span></p>
    <div class="yomi">${lines([...p.kami, ...p.shimo])}</div>
    <div class="pair"><button class="sub" data-keep="1">おぼえた</button><button class="sub" data-keep="0">まだおぼえていない</button></div>
    <div class="pair"><button class="sub" data-say>歌を聞く</button><button class="sub" data-voice>声でテスト</button></div>
    <p class="who">${p.who}</p>
    ${note(p)}
    <div class="nav">${prev ? `<button class="plain" data-to="${prev.no}">まえの歌</button>` : '<span></span>'}${next ? `<button class="plain" data-to="${next.no}">つぎの歌</button>` : ''}</div>`,
  {
    '[data-say]': el => readAloud(el, p.say),
    '[data-keep]': el => { keep(el.dataset.keep === '1'); app.querySelector('[data-badge]').innerHTML = badge(); press(); },
    '[data-voice]': () => voiceTest([p], () => detail(no, back)),
    '[data-back]': back, '[data-to]': el => detail(+el.dataset.to, back),
  });
  press();
}

// 声でテスト: 歌の出だしを読む → つづきを声に出して言う → 聞きとって判定する
function voiceTest(set, back = home) {
  const start = () => { save('hyakunin-mic', true); recite(set, back); };
  if (!Recognition || load('hyakunin-mic', false)) return recite(set, back);
  show(`<h1>声でテスト</h1>
    <p>歌の出だしが流れます。「つづきをどうぞ」と出たら、下の句のおわりまで声に出して言ってください。言えたかどうかをアプリが判定します。</p>
    <p>はじめに、マイクと音声認識を使ってよいか聞かれます。声は文字にするために、Appleなどの音声認識サービスに送られることがあります。このアプリは声を保存しません。</p>
    <div class="stack"><button class="main" data-start>はじめる</button><button class="plain" data-back>もどる</button></div>`,
  { '[data-start]': start, '[data-back]': back });
}
const MIC_HELP = {
  'not-allowed': 'マイクを使えませんでした。ブラウザの設定で、マイクと音声認識を許可してください。',
  'service-not-allowed': '音声認識を使えませんでした。ホーム画面から開いているときは、Safariで開くと使えることがあります。',
  network: '音声認識にはインターネットが必要です。',
  'audio-capture': 'マイクが見つかりませんでした。',
  silent: '声を聞きとれませんでした。',
};
async function recite(set, back, i = 0, missed = [], kept) {
  if (i >= set.length) return back === home ? finish(set, missed, s => voiceTest(s)) : back();
  const p = set[i], keep = kept || keeper(p), all = [...p.kami, ...p.shimo];
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  show(`
    <div class="bar"><button class="plain" data-quit>やめる</button><span>${i + 1} / ${set.length}首</span></div>
    <div class="yomi lead${p.lead}">${lines(all)}</div>
    <p class="say" role="status">出だしを聞いてね</p>
    <p class="heard" aria-live="off"></p>
    <div class="stack" data-act></div>`, { '[data-quit]': back }, 'recite');
  const my = playing;
  const status = app.querySelector('.say'), heard = app.querySelector('.heard'), act = app.querySelector('[data-act]');
  const buttons = (html, fns) => {
    act.innerHTML = html;
    for (const [k, fn] of Object.entries(fns)) act.querySelector(`[data-${k}]`).addEventListener('click', fn);
  };
  const again = () => recite(set, back, i, missed, keep); // 言いなおしは、はじめの記録から数える
  const go = ok => recite(set, back, i + 1, ok ? missed : [...missed, p]);
  const nextLabel = i + 1 < set.length ? 'つぎへ' : back === home ? 'けっかを見る' : 'おわる';
  const open = () => {
    app.querySelector('.yomi').classList.remove('lead1', 'lead2');
    app.insertAdjacentHTML('beforeend', `<p class="tags">${kimariTag(p)}</p>${note(p)}`);
  };
  // 判定が出たあと。聞きまちがいのときは自分で直せる
  const result = (ok, text, fix) => {
    keep(ok);
    status.innerHTML = `<b class="${ok ? '' : 'bad'}">${text}</b>`;
    buttons(`<button class="main" data-next>${nextLabel}</button>
      <div class="pair">${ok ? '' : '<button class="sub" data-again>もう一度言う</button>'}<button class="sub" data-fix>${ok ? '言えなかった' : '言えていた'}</button></div>`, {
      next: () => go(ok),
      ...(ok ? {} : { again }),
      fix: () => result(!ok, ok ? '「にがて」に入れました' : '「おぼえた」にしました'),
    });
    act.querySelector('[data-next]').focus({ preventScroll: true });
  };
  // 声を判定できないときは、答えを見て自分で決める
  const self = text => {
    status.innerHTML = `<b>${text || 'つづきを声に出して言ってみよう'}</b>`;
    buttons(`${Recognition ? '<button class="main" data-again>もう一度言う</button>' : ''}<button class="sub" data-look>答えを見て自分で決める</button>`, {
      ...(Recognition ? { again } : {}),
      look: () => {
        open();
        status.innerHTML = '<b>つづきを言えた？</b>';
        buttons('<div class="pair"><button class="main" data-yes>言えた</button><button class="sub" data-no>言えなかった</button></div>', {
          yes: () => result(true, '「おぼえた」にしました'),
          no: () => result(false, '「にがて」に入れました'),
        });
      },
    });
  };
  for (const t of p.say[0].split('、').slice(0, p.lead)) {
    const ok = await say(t);
    if (my !== playing) return;
    if (!ok) break; // 音が出なくても、出だしは見えているのでつづける
  }
  if (!Recognition) return self();
  status.innerHTML = '<b class="live">つづきをどうぞ</b>';
  const session = mic = listen({
    onText: t => { heard.textContent = `聞こえたことば：${t}`; },
    enough: texts => likeness(texts[0], p.sound[1].join('')) >= 0.9,
  });
  buttons('<button class="main" data-done>言いおわった</button><button class="plain" data-giveup>わからない</button>', {
    done: () => session.stop(),
    giveup: () => { session.cancel(); open(); result(false, '答えを見ておぼえよう'); },
  });
  const { texts, error } = await session.done;
  if (my !== playing || error === 'cancel') return;
  mic = null;
  if (error) return self((MIC_HELP[error] || '声を聞きとれませんでした。') + (error === 'silent' && installed ? 'ホーム画面から開いているときは、Safariで開くと使えることがあります。' : ''));
  const j = judge(p, texts);
  open();
  j.lines.forEach((ok, k) => { if (!ok && k >= (j.ok ? 3 : p.lead)) app.querySelector(`.yomi .l${k + 1}`).classList.add('miss'); });
  result(j.ok, j.ok ? 'おぼえています！' : 'もう少し！');
  if (app.querySelector('.miss')) heard.insertAdjacentHTML('beforeend', '<br>赤い句は、うまく聞きとれませんでした。');
}

// ランダム再生: 上の句 → 考える時間 → 下の句（1〜2回）→ 次の歌まで待つ、を止めるまで続ける
let gap = load('hyakunin-gap', 3);
let times = load('hyakunin-times', 1); // 下の句を読む回数
let next = load('hyakunin-next', 3); // 読み終わってから次の歌までの秒数。0 は自動で進まない
function player(pool) {
  let list = shuffle(pool), i = 0, lock;
  const options = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}"${k === String(v) ? ' selected' : ''}>${t}</option>`).join('');
  const awake = async () => {
    try { lock = await navigator.wakeLock?.request('screen'); } catch {}
    if (app.className !== 'player') sleep(); // 許可を待つ間に画面を出たとき
  };
  const sleep = () => { lock?.release().catch(() => {}); lock = null; };
  const go = step => {
    i += step;
    if (i < 0) i = 0;
    if (i >= list.length) {
      const last = list[list.length - 1];
      list = shuffle(pool); i = 0;
      if (list.length > 1 && list[0] === last) list.push(list.shift()); // 同じ歌が続かないように
    }
    run();
  };
  async function run() {
    const p = list[i];
    let paused = false, ended = false;
    show(`
      <div class="bar"><button class="plain" data-quit>やめる</button><span>${i + 1} / ${list.length}首</span></div>
      <div class="yomi wait">${lines([...p.kami, ...p.shimo])}</div>
      <p class="tags" role="status">上の句</p>
      <div class="ctrl"><button class="sub" data-step="-1"${i ? '' : ' disabled'}>まえへ</button><button class="main" data-pause>止める</button><button class="sub" data-step="1">つぎへ</button></div>
      <div class="opts"><label>考える時間<select data-gap>${options({ 1: '1秒', 3: '3秒', 5: '5秒', 10: '10秒' }, gap)}</select></label>
      <label>下の句を読む回数<select data-times>${options({ 1: '1回', 2: '2回' }, times)}</select></label>
      <label>次の歌まで<select data-next>${options({ 1: '1秒', 3: '3秒', 5: '5秒', 10: '10秒', 15: '15秒', 30: '30秒', 0: '自動で進まない' }, next)}</select></label>
      <label>読む速さ<select data-rate>${options(Object.fromEntries(Object.entries(RATES).map(([k, v]) => [k, v[1]])), rate)}</select></label></div>`,
    {
      '[data-quit]': () => { sleep(); home(); },
      '[data-step]': el => go(+el.dataset.step),
      '[data-pause]': () => paused ? run() : stop(),
    }, 'player');
    app.querySelector('[data-gap]').addEventListener('change', e => { gap = +e.target.value; save('hyakunin-gap', gap); });
    app.querySelector('[data-times]').addEventListener('change', e => { times = +e.target.value; save('hyakunin-times', times); });
    app.querySelector('[data-next]').addEventListener('change', e => {
      next = +e.target.value; save('hyakunin-next', next);
      if (ended && next) go(1); // 待っているときに自動へかえたら、すぐ進む
    });
    app.querySelector('[data-rate]').addEventListener('change', e => { rate = e.target.value; save('hyakunin-rate', rate); });
    const status = app.querySelector('.tags');
    const stop = text => {
      hush(); sleep(); paused = true; ended = false;
      app.querySelector('[data-pause]').textContent = 'つづける';
      status.textContent = text || '止めています';
    };
    stopPlayer = stop;
    if (!lock) awake();
    const my = playing;
    const ok = await say(p.say[0]);
    if (my !== playing) return;
    if (!ok) return stop(NO_SOUND);
    status.textContent = '下の句は？';
    await wait(gap);
    if (my !== playing) return;
    app.querySelector('.yomi').classList.remove('wait');
    status.innerHTML = kimariTag(p);
    app.insertAdjacentHTML('beforeend', note(p));
    for (let n = 0; n < times; n++) {
      if (n) await wait(1);
      if (my !== playing) return;
      const ok2 = await say(p.say[1]);
      if (my !== playing) return;
      if (!ok2) return stop(NO_SOUND);
    }
    if (!next) {
      sleep(); paused = ended = true;
      app.querySelector('[data-pause]').textContent = 'もう一度';
      return;
    }
    await wait(next);
    if (my === playing) go(1);
  }
  run();
}
let stopPlayer;

applyName();
if (name || Object.keys(log).length) home(); else naming();
// 日付がかわってから開きなおしたとき、今日の復習を出しなおす
let shownDay = today();
document.addEventListener('visibilitychange', () => {
  // 画面を閉じると音声が途中で切れるので、止めておく
  if (document.hidden) {
    if (app.className === 'player') stopPlayer();
    else if (mic) mic.stop();
    else app.querySelector('[data-say][aria-pressed=true]')?.click();
  }
  if (!document.hidden && shownDay !== today()) {
    shownDay = today();
    if (app.querySelector('[data-go]')) home();
  }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
