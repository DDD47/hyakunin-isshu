'use strict';
const DAY = 864e5;
// 正解してから、つぎに復習するまでの日数。最後の日数をあけて言えたら「ばっちり」で、もう復習に出さない
const PACES = { short: [1, 2, 4, 7, 14], mid: [1, 3, 7, 14, 30], long: [2, 5, 10, 20, 45] };
const OK = 4, BEST = 6; // 「おぼえた」「ばっちり」になる段階
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / DAY);

// ---------- 設定 ----------
// size: 1回の問題数（0は全部） pace: 復習の間隔 strict: 声の判定のきびしさ
const conf = { size: 10, pace: 'mid', strict: 0.65, ...load('hyakunin-conf', {}) };
const steps = () => PACES[conf.pace] || PACES.mid;
const few = a => conf.size ? a.slice(0, conf.size) : a;
const options = (o, v) => o.map(([k, t]) => `<option value="${k}"${String(k) === String(v) ? ' selected' : ''}>${t}</option>`).join('');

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
// { 番号: { lv: 段階(0〜6), due: つぎに復習する日, back: わすれる前の段階の半分 } }
// 段階は「日をあけて思い出せた回数」。同じ日に何回正解しても1つしか進まない
//   0 にがて / 1〜3 おぼえかけ / 4〜5 おぼえた（進むには声で言えること） / 6 ばっちり（復習なし）
let log = load('hyakunin-v2', null);
if (!log) {
  log = {};
  for (const [no, n] of Object.entries(load('hyakunin-v1', {}))) log[no] = n >= 2 ? { n: 2, lv: 1, due: today() } : { n };
}
// 前の版の記録（n: 連続正解数）を、いまの段階になおす
function renew(old) {
  for (const [no, x] of Object.entries(old)) {
    if (x.n === undefined) continue;
    const lv = x.n >= 2 ? Math.min(BEST, x.lv || 1) : x.n ? 1 : 0;
    old[no] = { lv };
    if (lv && lv < BEST) old[no].due = x.n >= 2 ? x.due : today();
    if (x.n < 2 && x.lv) old[no].back = Math.min(3, x.lv);
  }
  return old;
}
renew(log);
// 勉強した歌の番号。はじめて開いたときは、記録がある歌を勉強したことにする
let studied = new Set(load('hyakunin-studied', null) || Object.keys(log).map(Number));
const store = () => { save('hyakunin-v2', log); save('hyakunin-studied', [...studied]); };
const level = p => log[p.no]?.lv || 0;
const due = p => log[p.no]?.due <= today();
const stage = p => {
  const lv = level(p);
  return !log[p.no] ? (studied.has(p.no) ? 'st' : 'new') : lv >= BEST ? 'best' : lv >= OK ? 'ok' : lv ? 'try' : 'ng';
};
const state = p => due(p) ? 'due' : stage(p);
const LABEL = { best: 'ばっちり', ok: 'おぼえた', due: '今日復習', try: 'おぼえかけ', ng: 'にがて', st: '勉強した', new: 'まだ' };
// 今日の復習に出す歌: 予定の日がきた歌と、まちがえたままの歌
const review = p => due(p) || (studied.has(p.no) && stage(p) === 'ng');
const needVoice = p => level(p) >= OK; // 4択はまぐれで当たるので、ここから先は声で確かめる
function setLevel(r, lv) {
  r.lv = lv;
  if (lv && lv < BEST) r.due = today() + steps()[lv - 1]; else delete r.due;
}
function record(p, ok, voice) {
  const first = !log[p.no];
  const r = log[p.no] ||= { lv: 0 };
  if (!ok) {
    // わすれたら「にがて」へ。翌日に思い出せたら、前の半分の段階から再開する
    if (r.lv) r.back = Math.floor(Math.max(r.lv, r.back || 0) / 2);
    setLevel(r, 0);
  } else {
    studied.add(p.no);
    if (!r.lv) setLevel(r, first && voice ? 2 : 1); // はじめてのテストで声で言えた歌は、1つ先から
    else if (due(p) && (voice || !needVoice(p))) {
      setLevel(r, Math.max(r.lv + 1, r.back || 0));
      delete r.back;
    }
  }
  store();
}
// テストのあとに出す、つぎの予定
function plan(p) {
  if (stage(p) === 'best') return '「ばっちり」の歌です。もう復習には出ません。';
  if (stage(p) === 'ng') return '今日のうちに、もう一度やってみよう。';
  if (due(p)) return needVoice(p) ? '「声でテスト」で言えたら、つぎの段階へ進みます。' : '';
  const d = log[p.no].due - today();
  return `${LABEL[stage(p)]}　つぎの復習は${d === 1 ? '明日' : d + '日後'}`;
}
// しるしを直接つけかえる
function setMark(p, to) {
  if (to === 'new') { studied.delete(p.no); delete log[p.no]; return; }
  studied.add(p.no);
  if (to === 'st') delete log[p.no];
  else if (stage(p) !== to) setLevel(log[p.no] = {}, { ng: 0, try: 1, ok: OK, best: BEST }[to]);
}
// 押しまちがえても選びなおせるように、画面を出したときの記録から数えなおす
function keeper(p, act = ok => record(p, ok, true)) {
  const before = log[p.no] && { ...log[p.no] };
  return ok => {
    if (before) log[p.no] = { ...before }; else delete log[p.no];
    act(ok);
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
let range = load('hyakunin-range', 'done');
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
  if (range === 'done') return POEMS.filter(p => studied.has(p.no) && stage(p) !== 'best');
  if (range === 'best') return POEMS.filter(p => stage(p) === 'best');
  if (range === 'all') return POEMS;
  if (range === 'weak') return POEMS.filter(p => stage(p) === 'ng');
  if (range[0] === 'k') return POEMS.filter(p => p.kimari.length === +range[1]);
  return POEMS.filter(p => p.no >= +range && p.no < +range + 10);
}
function rangeOptions() {
  const opt = (v, t) => `<option value="${v}"${v === range ? ' selected' : ''}>${t}</option>`;
  const weak = POEMS.filter(p => stage(p) === 'ng').length;
  if (range === 'weak' && !weak) range = 'done';
  const best = POEMS.filter(p => stage(p) === 'best').length;
  if (range === 'best' && !best) range = 'done';
  const studying = POEMS.filter(p => studied.has(p.no) && stage(p) !== 'best').length;
  return opt('done', `勉強した歌${best ? '・ばっちり以外' : ''}（${studying}首）`) +
    (best ? opt('best', `力だめし・ばっちりの歌（${best}首）`) : '') + (weak ? opt('weak', `にがてな歌（${weak}首）`) : '') +
    `<optgroup label="番号">${Array.from({ length: 10 }, (_, i) => opt(String(i * 10 + 1), `${i * 10 + 1}〜${i * 10 + 10}番`)).join('')}</optgroup>` +
    `<optgroup label="決まり字">${[1, 2, 3, 4, 5, 6].map(n => opt('k' + n, `${n}字決まり（${POEMS.filter(p => p.kimari.length === n).length}首）`)).join('')}</optgroup>` +
    opt('all', '百首ぜんぶ');
}
const tile = (p, text) => `<button data-no="${p.no}" class="${state(p)}" aria-label="${p.no}番 ${p.kimari} ${LABEL[state(p)]}">${text}</button>`;
const groups = () => order === 'no'
    ? Array.from({ length: 10 }, (_, i) => [`${i * 10 + 1}〜${i * 10 + 10}番`, POEMS.slice(i * 10, i * 10 + 10)])
    : [1, 2, 3, 4, 5, 6].map(n => [`${n}字決まり`, BY_KIMARI.filter(p => p.kimari.length === n)]);
function board(extra = () => '') {
  return groups().map(([t, ps], i) => `<section><h3>${t}<span>${extra(i) || `${ps.filter(needVoice).length} / ${ps.length}`}</span></h3>
    <div class="grid ${order}" style="--n:${i + 1}">${ps.map(p => tile(p, order === 'no' ? p.no : p.kimari)).join('')}</div></section>`).join('');
}

// 日数は「復習の間隔」の設定に合わせて書く
function meaning() {
  const d = steps(), sum = n => d.slice(0, n).reduce((a, b) => a + b);
  return `<dl>
    <dt>おぼえかけ</dt><dd>1回正解した歌。${d[0]}日後、${d[1]}日後、${d[2]}日後にまた出ます。</dd>
    <dt>おぼえた</dt><dd>${d[2]}日あけても思い出せた歌（早くて${sum(3)}日）。あと2回、${d[3]}日後と${d[4]}日後に声で確かめます。</dd>
    <dt>ばっちり</dt><dd>${d[4]}日あけても声で言えた歌（早くて${sum(5)}日）。もう復習には出ません。</dd>
    <dt>にがて</dt><dd>まちがえた歌。その日のうちにもう一度、つぎは${d[0] === 1 ? '翌日' : d[0] + '日後'}に出ます。</dd>
    <dt>今日復習</dt><dd>今日が復習の日の歌。同じ日に何回正解しても、進むのは1つだけです。</dd></dl>`;
}

function home() {
  const count = s => POEMS.filter(p => state(p) === s).length;
  const at = s => POEMS.filter(p => stage(p) === s).length;
  const dues = POEMS.filter(review).sort((a, b) => (log[a.no].due || 0) - (log[b.no].due || 0));
  const byQuiz = dues.filter(p => !needVoice(p)), byVoice = dues.filter(needVoice);
  const nextDue = Math.min(...POEMS.filter(p => log[p.no]?.due > today()).map(p => log[p.no].due - today()));
  const opts = rangeOptions();
  const fresh = (order === 'no' ? POEMS : BY_KIMARI).find(p => !studied.has(p.no));
  show(`
    <div><div class="top"><h1>${esc(title())}</h1><button class="sub" data-settings>設定</button></div>
    <p class="count"><span>ばっちり <b>${at('best')}</b>首</span><span>おぼえた <b>${at('ok')}</b>首</span><span>勉強した <b>${studied.size}</b>首</span></p>
    <div class="meter" aria-hidden="true">${['best', 'ok', 'due', 'try', 'ng', 'st'].map(s => `<i class="${s}" style="width:${count(s)}%"></i>`).join('')}</div></div>
    ${dues.length ? `<div class="review"><p><b>今日の復習は${dues.length}首</b><br>わすれかけたころに思い出すと、長くおぼえていられるよ。</p><div class="go">${byQuiz.length ? `<button class="main" data-review>クイズで復習（${byQuiz.length}首）</button>` : ''}${byVoice.length ? `<button class="main" data-review-voice>声で復習（${byVoice.length}首）</button>` : ''}</div></div>`
      : nextDue < Infinity ? `<p class="calm">今日の復習はありません。つぎは${nextDue === 1 ? '明日' : nextDue + '日後'}。</p>` : ''}
    ${fresh ? `<button class="sub" data-new>新しい歌を勉強する（${fresh.no}番）</button>` : ''}
    <div class="start">
      <label>どの歌でテストする？<select>${opts}</select></label>
      <button class="main" data-go>クイズをはじめる</button>
      <button class="main" data-voice>声でテスト</button>
      <button class="sub" data-play>ランダム再生</button>
      <p class="empty" role="status"></p>
    </div>
    <div class="head"><h2>歌の一覧</h2><div class="seg" role="group" aria-label="ならべ方">
      <button data-order="no" aria-pressed="${order === 'no'}">番号順</button><button data-order="kimari" aria-pressed="${order !== 'no'}">決まり字順</button></div></div>
    <p class="key">${Object.keys(LABEL).map(s => `<span><i class="${s}"></i>${LABEL[s]} ${count(s)}</span>`).join('')}</p>
    <details><summary>しるしの意味</summary>${meaning()}</details>
    <div class="board">${board()}</div>`,
  {
    '[data-go]': () => quiz(pick(inRange())),
    '[data-voice]': () => voiceTest(pick(inRange(), true)),
    '[data-play]': () => player(inRange()),
    '[data-review]': () => quiz(shuffle(few(byQuiz))),
    '[data-review-voice]': () => voiceTest(shuffle(few(byVoice))),
    '[data-no]': el => detail(+el.dataset.no),
    '[data-order]': el => {
      order = el.dataset.order; save('hyakunin-order', order);
      const y = scrollY; home(); scrollTo(0, y);
      app.querySelector(`[data-order="${order}"]`).focus({ preventScroll: true });
    },
    '[data-new]': () => detail(fresh.no),
    '[data-settings]': settings,
  });
  const sel = app.querySelector('select');
  const check = () => {
    const none = !inRange().length;
    app.querySelectorAll('[data-go], [data-voice], [data-play]').forEach(b => { b.disabled = none; });
    app.querySelector('.empty').textContent = !none ? '' : studied.size ? '勉強した歌は、ぜんぶ「ばっちり」です。新しい歌を勉強しよう。' : '勉強した歌がまだありません。「新しい歌を勉強する」で歌を開いて、「勉強した」をおしてください。';
  };
  sel.addEventListener('change', () => { range = sel.value; save('hyakunin-range', range); check(); });
  check();
}

function naming(back = home) {
  show(`<h1>だれの百人一首？</h1>
    <form class="stack"><label>名前<input type="text" maxlength="12" autocomplete="off" value="${esc(name)}"></label>
    <p>名前はこの端末の中だけに保存されます。</p>
    <button class="main">きめる</button></form>`, {});
  app.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    name = app.querySelector('input').value.trim();
    save('hyakunin-name', name);
    applyName();
    back();
  });
}

// ---------- 設定の画面 ----------
const SEC = n => [n, `${n}秒`];
const FORM = [
  ['テスト', [
    ['1回の問題数', [[5, '5問'], [10, '10問'], [20, '20問'], [0, 'ぜんぶ']], () => conf.size, v => { conf.size = +v; }],
    ['声の判定', [[0.55, 'やさしい'], [0.65, 'ふつう'], [0.75, 'きびしい']], () => conf.strict, v => { conf.strict = +v; }],
    ['復習の間隔', Object.entries({ short: '短め', mid: 'ふつう', long: '長め' }).map(([k, t]) => [k, `${t}（早くて${PACES[k].reduce((a, b) => a + b)}日で「ばっちり」）`]), () => conf.pace, v => { conf.pace = v; }],
  ]],
  ['読み上げとランダム再生', [
    ['読む速さ', Object.entries(RATES).map(([k, v]) => [k, v[1]]), () => rate, v => { rate = v; save('hyakunin-rate', v); }],
    ['考える時間', [1, 3, 5, 10].map(SEC), () => gap, v => { gap = +v; save('hyakunin-gap', gap); }],
    ['下の句を読む回数', [[1, '1回'], [2, '2回']], () => times, v => { times = +v; save('hyakunin-times', times); }],
    ['次の歌まで', [...[1, 3, 5, 10, 15, 30].map(SEC), [0, '自動で進まない']], () => next, v => { next = +v; save('hyakunin-next', next); }],
  ]],
];
function settings() {
  const fields = FORM.flatMap(f => f[1]);
  let k = 0;
  const old = load('hyakunin-backup', null);
  show(`
    <div class="bar"><button class="plain" data-back>もどる</button><span></span></div>
    <h1>設定</h1>
    ${FORM.map(([t, fs]) => `<section class="set"><h2>${t}</h2><div class="opts">${fs.map(([label, o, get]) => `<label>${label}<select data-f="${k++}">${options(o, get())}</select></label>`).join('')}</div></section>`).join('')}
    <section class="set"><h2>しるし</h2><p>「勉強した」「おぼえた」などを、一覧でまとめて直せます。</p><button class="sub" data-marks>しるしを直す</button></section>
    <section class="set"><h2>名前</h2><button class="sub" data-name>名前をかえる</button></section>
    <section class="set"><h2>リセット</h2>
      <button class="sub" data-reset="log">おぼえた記録だけ消す</button>
      <button class="sub danger" data-reset="all">ぜんぶ最初にもどす</button>
      ${old ? `<button class="plain" data-undo>リセット前の記録にもどす（${old.day}）</button>` : ''}</section>`,
  {
    '[data-back]': home,
    '[data-marks]': () => marks(),
    '[data-name]': () => naming(settings),
    '[data-reset]': el => reset(el.dataset.reset),
    '[data-undo]': () => {
      // いまの記録と入れかえるので、まちがえて押しても元にもどせる
      backup(); log = renew(old.log); studied = new Set(old.studied); store(); home();
    },
  });
  app.querySelectorAll('[data-f]').forEach(el => el.addEventListener('change', () => {
    fields[+el.dataset.f][3](el.value);
    save('hyakunin-conf', conf);
  }));
}
function backup() {
  const d = new Date();
  save('hyakunin-backup', { log, studied: [...studied], day: `${d.getMonth() + 1}月${d.getDate()}日` });
}
function reset(kind) {
  const all = kind === 'all';
  show(`
    <h1>${all ? 'ぜんぶ最初にもどしますか？' : 'おぼえた記録を消しますか？'}</h1>
    <p>${all ? `「ばっちり」「おぼえた」「にがて」などの記録と復習の予定、「勉強した」（${studied.size}首）のしるしを、すべて消します。` : `「ばっちり」「おぼえた」「にがて」などの記録と復習の予定を消します。「勉強した」（${studied.size}首）のしるしは残ります。`}</p>
    <p>名前と設定は残ります。消したあとも、設定の画面から1回前の記録にもどせます。</p>
    <div class="stack"><button class="main danger" data-yes>リセットする</button><button class="plain" data-no>やめる</button></div>`,
  {
    '[data-yes]': () => {
      backup();
      log = {};
      if (all) studied = new Set();
      store();
      home();
    },
    '[data-no]': settings,
  });
}
// しるしを直す: つけたいしるしを選んで、歌をおす
let brush = 'st';
function marks(past = []) {
  const BRUSH = ['st', 'try', 'ok', 'best', 'ng', 'new'];
  const change = (ps, to) => {
    past.push(JSON.stringify([log, [...studied]]));
    ps.forEach(p => setMark(p, to));
    store();
    redraw();
  };
  const redraw = () => { const y = scrollY; marks(past); scrollTo(0, y); };
  show(`
    <div class="bar"><button class="plain" data-back>もどる</button><button class="sub" data-undo${past.length ? '' : ' disabled'}>1つ前にもどす</button></div>
    <h1>しるしを直す</h1>
    <div class="brush"><p>つけるしるしを選んで、歌をおしてください。</p>
    <div class="seg six" role="group" aria-label="つけるしるし">${BRUSH.map(b => `<button data-brush="${b}" aria-pressed="${b === brush}">${LABEL[b]}</button>`).join('')}</div></div>
    <p class="key">${Object.keys(LABEL).map(s => `<span><i class="${s}"></i>${LABEL[s]}</span>`).join('')}</p>
    <div class="board">${board(i => `<button class="plain" data-group="${i}">まとめて</button>`)}</div>`,
  {
    '[data-back]': settings,
    '[data-undo]': () => { const [l, s] = JSON.parse(past.pop()); log = l; studied = new Set(s); store(); redraw(); },
    '[data-brush]': el => { brush = el.dataset.brush; redraw(); },
    '[data-no]': el => change([POEMS[el.dataset.no - 1]], brush),
    // まとめて「勉強した」にするときは、おぼえた歌やにがてな歌の記録は消さない
    '[data-group]': el => change(groups()[el.dataset.group][1].filter(p => brush !== 'st' || !log[p.no]), brush),
  });
}

// 今日復習する歌 → まだ正解していない歌 → 予定の日がまだの歌 → ばっちり の順に、設定した問題数まで
function pick(pool, voice) {
  const rank = p => review(p) && (voice || !needVoice(p)) ? 0 : !level(p) ? 1 : stage(p) === 'best' ? 3 : 2;
  return few(shuffle(pool).sort((a, b) => rank(a) - rank(b)));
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
      app.insertAdjacentHTML('beforeend', `<p class="after">${plan(p)}</p><p class="tags">${kimariTag(p)}</p>${note(p)}`);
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
    const g = stage(p), days = log[no]?.due - today();
    return `<span class="badge ${g}">${LABEL[g]}${due(p) ? '（今日復習）' : days > 0 ? `（復習は${days === 1 ? '明日' : days + '日後'}）` : ''}</span>`;
  };
  const keep = keeper(p, ok => { ok ? setMark(p, 'ok') : record(p, false); studied.add(no); store(); });
  const press = () => {
    app.querySelector('[data-badge]').innerHTML = badge();
    app.querySelector('[data-study]').setAttribute('aria-pressed', studied.has(no));
    app.querySelectorAll('[data-keep]').forEach(b =>
      b.setAttribute('aria-pressed', b.dataset.keep === '1' ? needVoice(p) : stage(p) === 'ng'));
  };
  show(`
    <div class="bar"><button class="plain" data-back>もどる</button><span>${no}番</span></div>
    <p class="tags">${kimariTag(p)}<span data-badge role="status">${badge()}</span></p>
    <div class="yomi">${lines([...p.kami, ...p.shimo])}</div>
    <button class="sub" data-study>勉強した</button>
    <div class="pair"><button class="sub" data-keep="1">おぼえた</button><button class="sub" data-keep="0">まだおぼえていない</button></div>
    <div class="pair"><button class="sub" data-say>歌を聞く</button><button class="sub" data-voice>声でテスト</button></div>
    <p class="who">${p.who}</p>
    ${note(p)}
    <div class="nav">${prev ? `<button class="plain" data-to="${prev.no}">まえの歌</button>` : '<span></span>'}${next ? `<button class="plain" data-to="${next.no}">つぎの歌</button>` : ''}</div>`,
  {
    '[data-say]': el => readAloud(el, p.say),
    '[data-study]': () => { studied.has(no) ? studied.delete(no) : studied.add(no); store(); press(); },
    '[data-keep]': el => { keep(el.dataset.keep === '1'); press(); },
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
    buttons(`<button class="main" data-next>${nextLabel}</button><p class="after">${plan(p)}</p>
      <div class="pair">${ok ? '' : '<button class="sub" data-again>もう一度言う</button>'}<button class="sub" data-fix>${ok ? '言えなかった' : '言えていた'}</button></div>`, {
      next: () => go(ok),
      ...(ok ? {} : { again }),
      fix: () => result(!ok, ok ? '「にがて」に入れました' : '「言えた」にしました'),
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
          yes: () => result(true, '「言えた」にしました'),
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
  const j = judge(p, texts, conf.strict);
  open();
  j.lines.forEach((ok, k) => { if (!ok && k >= (j.ok ? 3 : p.lead)) app.querySelector(`.yomi .l${k + 1}`).classList.add('miss'); });
  result(j.ok, j.ok ? '言えました！' : 'もう少し！');
  if (app.querySelector('.miss')) heard.insertAdjacentHTML('beforeend', '<br>赤い句は、うまく聞きとれませんでした。');
}

// ランダム再生: 上の句 → 考える時間 → 下の句（1〜2回）→ 次の歌まで待つ、を止めるまで続ける
let gap = load('hyakunin-gap', 3);
let times = load('hyakunin-times', 1); // 下の句を読む回数
let next = load('hyakunin-next', 3); // 読み終わってから次の歌までの秒数。0 は自動で進まない
function player(pool) {
  let list = shuffle(pool), i = 0, lock;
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
      <div class="opts"><label>考える時間<select data-gap>${options([1, 3, 5, 10].map(SEC), gap)}</select></label>
      <label>下の句を読む回数<select data-times>${options([[1, '1回'], [2, '2回']], times)}</select></label>
      <label>次の歌まで<select data-next>${options([...[1, 3, 5, 10, 15, 30].map(SEC), [0, '自動で進まない']], next)}</select></label>
      <label>読む速さ<select data-rate>${options(Object.entries(RATES).map(([k, v]) => [k, v[1]]), rate)}</select></label></div>`,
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
