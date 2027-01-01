'use strict';
// 声の聞きとりと判定。聞きとった文は漢字まじりなので、読みになおしながら歌と見くらべる

// 歌の本文にない漢字で聞きとられやすいものの読み（漢字:読み,読み）
const EXTRA = `我:わ,わが 吾:わ 私:わたし,わ 濡:ぬ 干:ほ,ひ 乾:かわ,ほ 蝶:ちょう 長:なが 々: 一:ひと,いち 人:ひと,り,と,びと 独:ひと 二:ふた 鴨:かも 身:み 実:み 移:うつ 写:うつ 徒:いたずら 悪戯:いたずら
降:ふ 振:ふ 古:ふ,ふる 経:へ,ふ 眺:なが 詠:なが 大阪:おうさか 逢:あ,お 会:あ,お 合:あ,お 遭:あ 相:あい,あ 海女:あま 尼:あま 天:あま,あめ,てん 乙女:おとめ 少女:おとめ 姿:すがた 止:とど,と,や 留:と,とど 留める:とむる 暫:しば
積:つ 淵:ふち 縁:ふち,ゆかり 乱:みだ 染:そ 初:そ,はつ 他:ほか 外:そと,と,ほか 奈良:なら 成:な 鳴:な 泣:な 無:な 亡:な 為:な,ため 也:なり 来:き,こ,く 聞:き 効:き 利:き 帰:かえ 返:かえ 変:か,かえ 代:か,よ 替:か 買:か 書:か 掛:か 懸:か 賭:か 欠:か 架:か 駆:か
唐:から 紅:くれない,べに 水:みず,み 括:くく 潜:くぐ 夢:ゆめ 通:かよ,とお 路:じ,みち 道:みち 避:よ 良:よ 善:よ 世:よ 夜:よ,よる 余:よ 因:よ 過:す 過ごして:すぐして 此:こ 澪標:みおつくし 尽:つく,づく 思:おも,おぼ 想:おも 待:ま 松:まつ,ま 出:い,で 宜:む 嵐:あらし 荒:あら 言:い,こと 云:い 秋:あき 飽:あ 錦:にしき 紅葉:もみじ,こうよう 神:かみ 隨:まにま 随:まに 随に:まにまに 間:ま,あいだ 真:ま,まこと 知:し 領:し 繰:く 由:よし 今:いま 行幸:みゆき 幸:みゆき,さち 枯:か 離:か 川:かわ,がわ 河:かわ 皮:かわ
置:お 起:お 惑:まど 窓:まど 菊:きく 聴く:きく 憂:う 浮:う,うき 敢:あ 柵:しがらみ 静:しず 賤:しず 心:こころ,ごころ 散:ち 昔:むかし 友:とも 共:とも 匂:にお 臭:にお 何処:いず,いずこ,どこ 宿:やど 貫:つらぬ 玉:たま 魂:たま 弾:たま 命:いのち 惜:お 余りて:あまりて 余:よ,あま 物:もの 者:もの 問:と 取:と 執:と 訪:と 人知れず:ひとしれず 初めし:そめし 染めし:そめし 末:すえ 山:やま 波:なみ 浪:なみ 越:こ 超:こ 恨:うら 怨:うら 浦:うら 裏:うら 更:さら 中々:なかなか 中中:なかなか 中:なか 仲:なか 徒に:いたずらに 行方:ゆくえ,ゆくか 行く方:ゆくえ 行:ゆ,い,おこな 逝:ゆ 恋:こい 来い:こい 濃い:こい 故意:こい 砕:くだ 頃:ころ 消:き,け 着:き,つ 長く:ながく 猶:なお 尚:なお 直:なお 恨めし:うらめし 朝:あさ 如何:いか,いかに 烏賊:いか 以下:いか 久:ひさ 限:かぎ 流:なが 度:たび 今一度:いまひとたび,いまいちど 一度:ひとたび,いちど 旅:たび 雲:くも 隠:かく,がく 月:つき 影:かげ 其:そ 其れ:それ 忘:わす 傾:かたぶ,かたむ 文:ふみ 踏:ふ 立:た 橋:はし 端:はし 今日:きょう,けふ 九重:ここのえ 此処の:ここの 此処:ここ 関:せき 席:せき 許:ゆる 緩:ゆる 人伝:ひとづて 人づて:ひとづて 人妻:ひとづま 瀬:せ 瀬々:せぜ 網代木:あじろぎ 足代木:あじろぎ 朽:く 名:な 菜:な 花:はな 鼻:はな 甲斐:かい 貝:かい 恋し:こいし 小石:こいし 恋しかる:こいしかる 龍田:たつた 竜田:たつた 立田:たつた 織:お 折:お 織物:おり 葦:あし 足:あし 芦:あし 丸屋:まろや 円:まろ 吹:ふ 袖:そで 霞:かすみ 激:はげ 劇:げき 祈:いの 哀:あわ 憐:あわ 今年:ことし 雲居:くもい 雲井:くもい 紛:まが 沖:おき 起き:おき 奥:おく 割:わ 我ても:われても 幾夜:いくよ 幾:いく 寝覚:ねざめ 目覚:めざ,ねざ 須磨:すま 住ま:すま 関守:せきもり 漏:も 盛:も 洩:も 明:さや,あか,あ 清:さや,きよ 爽:さや 乱れて:みだれて 今朝:けさ 袈裟:けさ 只:ただ 唯:ただ 有明:ありあけ 残:のこ 絶:た,だ 堪:た 耐:た 涙:なみだ 鹿:しか 閨:ねや 寝屋:ねや 隙:ひま 暇:ひま,いとま 面:おも,つら 顔:かお,がお 託:かこ 霧:きり 切:き 夕暮:ゆうぐ 夕:ゆう 尽くし:つくし 忍:しの 偲:しの 弱:よわ 強:つよ 色:いろ 衣:ころも,い 頃も:ころも 片敷:かたし 敷:し 渡:わた 乾く:かわく 渇:かわ 小舟:おぶね 綱:つな 綱手:つなで 悲:かな 哀しも:かなしも 愛:かな,あい 故郷:ふるさと 古里:ふるさと 寒:さむ 打:う 撃:う 討:う 覆:おお,おう 杣:そま 墨染:すみぞめ 墨:すみ 住:す,すみ 初め:ぞめ,そめ,はじめ 我が:わが 若:わか 焼:や 藻塩:もしお 塩:しお 潮:しお 焦:こ 禊:みそぎ 味噌:みそ 夏:なつ 印:しるし 標:しるし 験:しるし 故に:ゆえに 故:ゆえ 有:あ 在:あ 生:い,う,お,な 昔:むかし 程:ほど 高:たか 砂:さ,すな 雪:ゆき 行き:ゆき 白:しろ,しら 声:こえ 越え:こえ 時:とき 更け:ふけ 深:ふか,ふけ 笠:かさ 三:み,さん 御:み,お 宇治山:うじやま 氏:うじ 宇治:うじ 人目:ひとめ 一目:ひとめ 草:くさ 暁:あかつき 里:さと 美:み,よし 吉野:よしの 芳野:よしの 下:お,した,げ 紅:くれない,べに,あか 誓:ちか 恵:めぐ 巡:めぐ 稲:いな 否:いな 易:やす 大:おお 夕方:ゆうがた 方:かた 片:かた 半:なか,はん 逢瀬:おうせ 男女:みなの 峯:みね 峰:みね 波乗り:なみのり 国:くに 黒:くろ 髪:かみ 紙:かみ 千々:ちぢ 千:ち,せん 八:や 百:もも 火:ひ 日:ひ,び 燃:も 門:と,かど 戸:と 舟:ふね,ぶね 船:ふね,ぶね 樹:き 木:き,ぎ 契:ちぎ 見:み 観:み 未:ま,いま 今だ:まだ 未だ:まだ,いまだ 又:また 先:さき 皆:みな 空:そら 鳥:とり,どり 取り:とり 浅:あさ 等:ら,など 増:ま 勝:ま 優:まさ 勝り:まさり 比:くら 倉:くら 暮:く 難:かた,がた 貴:たか 無き:なき 無く:なく 無し:なし 梨:なし 内:うち 家:うち,いえ 後:のち,あと 儘:まま 不:ふ 手:て,で 出て:いで,でて 照:て 事:こと 琴:こと 様:さま 酒:さけ 裂:さ 咲:さ 差:さ 指:さ 刺:さ 然:さ,しか 去:さ 更科:さらしな 社:こそ`;

const HIRA = s => s.normalize('NFKC').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
  .replace(/[^ぁ-ゖ一-龥々ー0-9]/g, '');
// 音がおなじ字をそろえる
const SAME = { ゐ: 'い', ゑ: 'え', を: 'お', ぢ: 'じ', づ: 'ず', ぁ: 'あ', ぃ: 'い', ぅ: 'う', ぇ: 'え', ぉ: 'お', っ: 'つ', ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', ゎ: 'わ' };
const sound = s => s.replace(/./g, c => SAME[c] || c);
const plain = c => c.normalize('NFD')[0]; // 濁点をとる
const PAIR = new Set(['はわ', 'わは', 'へえ', 'えへ', 'ふう', 'うふ', 'ひい', 'いひ', 'ほお', 'おほ', 'むん', 'んむ', 'うお', 'おう', 'ーう', 'ーお', 'ーえ', 'ーい', 'ーあ']);
const differ = (a, b) => a === b ? 0 : PAIR.has(a + b) ? 0.1 : plain(a) === plain(b) ? 0.3 : 1;

const READ = new Map();
const learnWord = (k, y) => { if (!READ.has(k)) READ.set(k, new Set()); READ.get(k).add(sound(y)); };
for (const w of EXTRA.split(/\s+/)) { const [k, y] = w.split(':'); for (const r of y.split(',')) learnWord(k, r); }
for (const m of POEMS_RAW.matchAll(/([一-龥々]+)\[(.*?)\]/g)) learnWord(m[1], m[2]);
['ひと', 'ふた', 'み', 'よ', 'いつ', 'む', 'なな', 'や', 'ここの'].forEach((y, i) => learnWord(String(i + 1), y));
learnWord('1', 'いち');

// 聞きとった文(heard)の中に、読み(want)がどれだけ入っているか。0〜1
const MISS = 1, EXTRA_SOUND = 0.5;
function likeness(heard, want) {
  const h = HIRA(heard), t = [...sound(HIRA(want))], m = t.length;
  const rows = Array.from({ length: h.length + 1 }, () => Array(m + 1).fill(Infinity));
  const fill = row => { row[0] = 0; for (let j = 1; j <= m; j++) row[j] = Math.min(row[j], row[j - 1] + MISS); return row; };
  const step = (row, cost, extra = EXTRA_SOUND) => fill(row.map((v, j) => Math.min(v + extra, j ? row[j - 1] + cost(t[j - 1]) : Infinity)));
  const merge = (to, row) => row.forEach((v, j) => { if (v < to[j]) to[j] = v; });
  let best = m;
  for (let i = 0; i <= h.length; i++) {
    const row = fill(rows[i]);
    best = Math.min(best, row[m]);
    if (i === h.length) break;
    let known = false;
    for (let n = 1; n <= 5 && i + n <= h.length; n++) {
      for (const y of READ.get(h.slice(i, i + n)) || []) {
        known = true;
        let r = row;
        for (const c of y) r = step(r, x => differ(c, x));
        merge(rows[i + n], r);
      }
    }
    if (/[ぁ-ゖー]/.test(h[i])) merge(rows[i + 1], step(row, x => differ(sound(h[i]), x)));
    else { // 読みのわからない漢字は、1〜3音のどれかとみなす
      let r = row;
      for (let n = 0; n < 3; n++) { r = step(r, () => known ? 0.8 : 0.5); merge(rows[i + 1], r); }
    }
  }
  return 1 - best / m;
}

// 下の句が言えていて、ほかの99首のどれよりも近ければ合格
const PASS = 0.65;
function judge(p, texts) {
  const near = q => Math.max(0, ...texts.map(t => likeness(t, q.sound[1].join(''))));
  const score = near(p);
  const ok = score >= PASS && !POEMS.some(q => q !== p && near(q) > score);
  const line = l => Math.max(0, ...texts.map(t => likeness(t, l)));
  return { ok, score, lines: p.sound.flat().map(l => line(l) >= 0.5) };
}

// ---------- マイク ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
// 聞きとりを始める。結果は { texts, error }。texts は候補の文（いちばん確からしいものが先頭）
function listen({ onText, enough }) {
  const rec = new Recognition();
  rec.lang = 'ja-JP';
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 5;
  let texts = [], quiet, finished = false, settle;
  const done = new Promise(r => { settle = r; });
  const end = error => {
    if (finished) return;
    finished = true;
    clearTimeout(quiet);
    try { rec.abort(); } catch {}
    settle({ texts, error });
  };
  // 「終わり」の合図が来ない端末があるので、しばらく静かなら自分で終える
  const arm = sec => { clearTimeout(quiet); quiet = setTimeout(() => end(texts.length ? '' : 'silent'), sec * 1000); };
  rec.onresult = e => {
    const rs = [...e.results];
    const most = Math.max(...rs.map(r => r.length));
    texts = Array.from({ length: most }, (_, k) => rs.map(r => (r[k] || r[0]).transcript).join(''));
    if (!HIRA(texts[0])) { texts = []; return; }
    onText(texts[0]);
    arm(enough(texts) ? 1 : 4);
  };
  rec.onerror = e => end(texts.length ? '' : e.error || 'error');
  rec.onend = () => end(texts.length ? '' : 'silent');
  rec.onstart = () => arm(15);
  arm(60); // はじめは、許可を聞く画面に答える時間がいる
  try { rec.start(); } catch { end('error'); }
  return { done, stop: () => end(texts.length ? '' : 'silent'), cancel: () => end('cancel') };
}
