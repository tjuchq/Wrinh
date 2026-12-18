"use strict";
/* ================================================================
 * js/pages/p6.js —— 页6 · 押韵助手（v14）
 *
 * 定位：拟音五套已录入；邻韵组五时代齐备（切韵 55/盛唐 25/韵图 23/北宋 21/金蒙 18 组）。
 *
 * 输入：一个韵脚字（只允许一个字；多输时取第一个）。
 * 时代：切韵 / 盛唐 / 韵图 / 北宋 / 金蒙 / 中原 / 上古 / 战汉 / 东汉 /
 *       魏晋 / 东晋 / 明清（拟音未录入，时代目前只作标记）。
 * 三档：
 *   同韵（严格）：与韵脚在所选拟音时代的韵母（去声调）相同；盛唐 a/aˤ、aŋ/aˤŋ、aˤk/ak
 *     与韵图 a/aˤ、ɛˤk/ɛk、ɛˤŋ/ɛŋ 算同一韵（2026-12-16 用户口径：同韵合并列出，不再当邻韵）；
 *   邻韵（时代默认）：切韵（55）/盛唐（25）/韵图（23）/北宋（21）/金蒙（18）组；
 *   自选习惯：从韵母清单里勾选若干韵母，列出这些韵母的全部字。
 * 结果可导出 TXT。本页只读数据，不写入任何数据文件。
 * ================================================================ */

const P6 = {

  /* 拟音时代分四组：超切（切韵前五个）/ 中古（切韵~金蒙）/ 近古 / 方言（后两组暂不展开） */
  ERA_GROUPS: [
    { name: "超切", eras: ["上古", "战汉", "东汉", "魏晋", "东晋"] },
    { name: "中古", eras: ["切韵", "盛唐", "韵图", "北宋", "金蒙"] },
    { name: "近古", eras: [] },
    { name: "方言", eras: [] }
  ],

  state: {
    query: "",
    era: "盛唐",
    eraGroup: "中古",   // 当前时代大类（双层选择的第一层）
    baseIdx: 0,     // 韵脚多音时选第几个读音作基准
    varPick: {},    // 输入字 → 选定的繁体/异体字形
    sel: {},        // 自选习惯：韵母 → bool
    rows: null,
    toneMode: "strict",  // strict=不同声调不相押 | shangqu=仅上去通押 | shu=平上去通押
    freqClass: "very",   // 默认极常用（与页5一致）
    sortMode: "w",       // w|total|mu|muIpa|ym_mu|ym_muIpa（后四种为「列开」分组显示）
    mixAll: false,       // 三类混排：同韵+邻韵+自选合并为一个列表
    ruTong: true,        // 入声韵尾通押模式（北宋，默认勾选；去掉后按普通邻韵组）
    useWei: false,       // 使用微韵（切韵：韵脚为脂韵舌齿音合口时可选；同韵只留该类、邻韵改 ɨj）
    linSel: {}           // 邻韵组勾选：韵母 → bool（缺省=勾选）
  },

  buildJudge(){
    const map = new Map();
    const d = DataHub.get("中古韵字判定表.csv");
    ((d && d.objects) || []).forEach(o => {
      const ch = o["字"];
      if (!ch) return;
      if (!map.has(ch)) map.set(ch, []);
      map.get(ch).push(o);
    });
    this.judgeMap = map;
    return map;
  },

  /* 内置简→繁：借页1 的简繁表，输入简体自动转正字 */
  s2tCands(ch){
    if (typeof P1 === "undefined") return [];
    try{
      if (!P1.charMap || !P1.charMap.size) P1.buildS2T();
      return P1.charMap.get(ch) || [];
    }catch(e){ return []; }
  },

  /* 判定索引：为空则重建（防止挂载早于数据就绪） */
  judge(){
    if (!this.judgeMap || !this.judgeMap.size) this.buildJudge();
    return this.judgeMap;
  },

  ymOf(o){ return P5.ymOf(o); },
  markOf(o){ return P5.markOf(o); },

  allYms(){
    /* 按所选拟音时代的韵母（已去声调）列 */
    const map = this.judge();
    const eraNow = this.state.era || "切韵";
    const s = new Set();
    map.forEach((rows, ch) => rows.forEach(o => {
      this.eraYmList(ch, o, eraNow).forEach(y => s.add(y));
    }));
    const arr = this.eraOrder(eraNow);
    return [...s].sort((a, b) => {
      const ra = this.unitRank(a, arr), rb = this.unitRank(b, arr);
      if (ra[0] !== rb[0]) return ra[0] - rb[0];
      if (ra[1] !== rb[1]) return ra[1] - rb[1];
      return a.localeCompare(b, "zh");
    });
  },
  /* 各时代默认声调口径：北宋/金蒙全濁上归去 → 默认「仅上去通押」；其余默认严格 */
  defaultToneOf(era){
    return (era === "北宋" || era === "金蒙") ? "shangqu" : "strict";
  },
  /* 当前时代的固定韵母排序（utils.js 的 YIN_ORD_BY_ERA_DEFAULT） */
  eraOrder(era){
    const t = (typeof YIN_ORD_BY_ERA_DEFAULT !== "undefined") ? YIN_ORD_BY_ERA_DEFAULT : null;
    return (t && t[era || this.state.era]) || [];
  },
  /* 同串韵母按等拆分的时代（切韵：冬/鍾、模/虞、覃/凡嚴、沃/燭、合/業乏） */
  UNIT_SPLIT: { "切韵": ["oŋ", "o", "əm", "ok", "əp", "ət"], "盛唐": ["ən", "ət"] },
  /* 条件拆分：同韵默认按串合并，勾选本组邻韵后收窄到本等（2026-12-15 用户口径 B） */
  COND_SPLIT: { "盛唐": ["ən", "ət"] },
  /* 押韵同一韵（同韵合并）：组内韵母押韵上算同一韵——同韵合并列出，也不再当邻韵
     （2026-12-16 用户口径：盛唐 a/aˤ、aŋ/aˤŋ、aˤk/ak；韵图 a/aˤ、ɛˤk/ɛk、ɛˤŋ/ɛŋ；
     切韵、北宋不合并——ˤ 在那里区分重韵，只作邻韵） */
  SAME_MERGE: { "盛唐": [["aˤ", "a"], ["aŋ", "aˤŋ"], ["aˤk", "ak"]],
                "韵图": [["aˤ", "a"], ["ɛˤk", "ɛk"], ["ɛˤŋ", "ɛŋ"]] },
  /* 与给定韵母（可多个）押韵同韵的其它韵母（不含自身，按表内顺序） */
  mergePartners(yms, era){
    const t = this.SAME_MERGE[era || this.state.era];
    if (!t) return [];
    const base = (Array.isArray(yms) ? yms : [yms]).map(y => this.baseYmOf(y)).filter(Boolean);
    const out = [];
    base.forEach(b => {
      const g = t.find(x => x.indexOf(b) >= 0);
      (g || []).forEach(v => {
        if (base.indexOf(v) < 0 && out.indexOf(v) < 0) out.push(v);
      });
    });
    return out;
  },
  unitOfYm(ym, o, era){
    if (!ym) return ym;
    const sp = this.UNIT_SPLIT[era || this.state.era];
    const d = o ? (o["等"] || "") : "";
    if (sp && sp.indexOf(ym) >= 0 && (d === "一" || d === "三")) return ym + "@" + d;
    return ym;
  },
  baseYmOf(t){ return String(t || "").replace(/@[一三]$/, ""); },
  ymLabel(t){
    if (t === "追") return "i（追）";
    return String(t || "").replace(/@一$/, "（一）").replace(/@三$/, "（三）");
  },
  unitRank(t, order){
    const b = this.baseYmOf(t);
    const ia = order.indexOf(b);
    const d = /@三$/.test(t) ? 1 : 0;
    return [(ia < 0 ? 9999 : ia), d];
  },

  /* 北宋邻韵组（用户 2026-12-03 给定；21 组覆盖全部 53 个北宋韵母，舒 14＋入 7） */
  BEISONG_LINYUN: [
    ["uŋ"],
    ["ɑŋ", "aŋ"],
    ["i", "ɨ", "yj", "uj"],
    ["ɯ", "u"],
    ["ɑj", "aj"],
    ["in", "yn", "ɨn", "un"],
    ["ɑn", "an", "ɛn"],
    ["ɑw", "aw", "ɛw"],
    ["ʌ"],
    ["a"],
    ["iŋ", "yjŋ", "iˤŋ", "ɨjŋ"],
    ["iw", "ɨw"],
    ["im", "ɨm"],
    ["ɑm", "am", "ɛm"],
    ["uk"],
    ["ɑwk", "awk"],
    ["it", "yt", "ɨt", "ut"],
    ["ɑt", "at", "ɛt"],
    ["ik", "yjk", "iˤk", "ɨjk"],
    ["ip", "ɨp"],
    ["ɑp", "ap", "ɛp"]
  ],
  /* 北宋入声「韵尾通押」模式的分组（默认模式；去掉勾选用 BEISONG_LINYUN 的入声组） */
  BEISONG_RU_TONG: [
    ["uk"],
    ["ɑwk", "awk"],
    ["it", "yt", "ik", "yjk", "iˤk", "ɨjk", "ip"],
    ["ɨt", "ut", "ɨp"],
    ["ɛt", "ɛp"],
    ["ɑt", "at", "ɑp", "ap"]
  ],
  /* 金蒙邻韵组（用户 2026-12-03 给定；18 组覆盖全部 42 个金蒙韵母） */
  JINMENG_LINYUN: [
    ["uŋ"],
    ["aŋ"],
    ["i", "yj", "ɨ", "uj"],
    ["u"],
    ["aj"],
    ["in", "yn", "ɨn", "un"],
    ["ɔn", "an", "ɛn"],
    ["aw", "ɛw"],
    ["ʌ", "ɔ"],
    ["a", "ɛ"],
    ["iŋ", "yŋ", "ɨŋ"],
    ["iw", "ɨw"],
    ["im", "ɨm"],
    ["am", "ɛm"],
    ["uʔ"],
    ["awʔ"],
    ["iʔ", "yʔ", "yjʔ", "ɨjʔ", "ajʔ"],
    ["əʔ", "ʌʔ", "ɔʔ", "aʔ", "ɛʔ"]
  ],
  /* 韵图邻韵组（用户 2026-12-15 给定；23 组覆盖全部 47 个韵图韵母） */
  YUNTU_LINYUN: [
    ["ɨwŋ", "uŋ"],
    ["ɑŋ", "aˤwŋ"],
    ["i", "ɛj"],
    ["ɨ", "u"],
    ["ɑj", "aˤj"],
    ["in", "un", "ɨn"],
    ["ɑn", "aˤn", "ɛn"],
    ["ɑw", "aˤw", "ɛw"],
    ["ɑ"],
    ["aˤ", "a"],
    ["ɛŋ", "ɛˤŋ"],
    ["ɨŋ"],
    ["ɨw"],
    ["im"],
    ["ɑm", "aˤm", "ɛm"],
    ["ɨwk", "uk"],
    ["ɑk", "aˤwk"],
    ["it", "ut", "ɨt"],
    ["ɑt", "aˤt", "ɛt"],
    ["ɛk", "ɛˤk"],
    ["ɨk"],
    ["ip"],
    ["ɑp", "aˤp", "ɛp"]
  ],
  /* 切韵邻韵组（用户 2026-12-15 给定；舒 35 组＋入 20 组；oŋ/o/əm/ok/əp/ət 按等拆一三；「追」＝脂韵呼合的舌齿音类，勾选只列该类） */
  QIEYUN_LINYUN: [
    ["uŋ"],
    ["oŋ@一", "oŋ@三"],
    ["oˤŋ"],
    ["e", "eˤ"],
    ["i", "ɨ"],
    ["ɨj", "追"],
    ["ə"],
    ["o@一", "o@三"],
    ["ej"],
    ["ɑj"],
    ["eˤj"],
    ["aˤj"],
    ["əj"],
    ["in", "ɨn"],
    ["un"],
    ["ən"],
    ["ɑn"],
    ["aˤn"],
    ["en", "eˤn"],
    ["əw"],
    ["aˤw"],
    ["ew"],
    ["ɑ"],
    ["a", "aˤ"],
    ["ɑŋ"],
    ["aˤŋ", "aŋ", "eˤŋ"],
    ["eŋ"],
    ["ɨŋ"],
    ["əŋ"],
    ["u", "iw"],
    ["im"],
    ["əm@一", "əm@三"],
    ["ɑm"],
    ["aˤm"],
    ["em", "eˤm"],
    ["uk"],
    ["ok@一", "ok@三"],
    ["oˤk"],
    ["it", "ɨt"],
    ["ut"],
    ["ət@一", "ət@三"],
    ["ɑt"],
    ["aˤt"],
    ["et", "eˤt"],
    ["ɑk"],
    ["aˤk", "ak"],
    ["eˤk"],
    ["ek"],
    ["ɨk"],
    ["ək"],
    ["ip"],
    ["əp@一", "əp@三"],
    ["ɑp"],
    ["aˤp"],
    ["ep", "eˤp"]
  ],
  /* 盛唐邻韵组（用户 2026-12-15 给定；舒 16 组＋入 9 组；ən/ət 按等拆一三；同韵默认合并、勾本组邻韵后收窄到本等） */
  SHENGTANG_LINYUN: [
    ["ɨwŋ", "uŋ"],
    ["aˤwŋ"],
    ["ie", "i", "ɨj"],
    ["ɨ", "u"],
    ["ej", "ɑj", "aˤj", "əj"],
    ["in", "ɨn", "un", "ən@一"],
    ["ən@三", "ɑn", "aˤn", "en"],
    ["ɑw", "aˤw", "ew"],
    ["ɑ"],
    ["aˤ", "a"],
    ["ɑŋ"],
    ["aŋ", "aˤŋ", "eŋ"],
    ["ɨŋ"],
    ["ɨw"],
    ["im"],
    ["ɑm", "aˤm", "em", "əm"],
    ["ɨwk", "uk"],
    ["aˤwk"],
    ["it", "ɨt", "ut", "ət@一"],
    ["ət@三", "ɑt", "aˤt", "et"],
    ["ɑk"],
    ["ak", "aˤk", "ek"],
    ["ɨk"],
    ["ip"],
    ["ɑp", "aˤp", "ep", "əp"]
  ],
  /* 该韵母所属邻韵组（五时代均有表；其他返回 null） */
  linyunGroup(ym, era){
    const e = era || this.state.era;
    if (!ym) return null;
    if (e === "金蒙")
      return this.JINMENG_LINYUN.find(g => g.indexOf(ym) >= 0) || null;
    if (e === "韵图")
      return this.YUNTU_LINYUN.find(g => g.indexOf(ym) >= 0) || null;
    if (e === "切韵")
      return this.QIEYUN_LINYUN.find(g => g.indexOf(ym) >= 0) || null;
    if (e === "盛唐")
      return this.SHENGTANG_LINYUN.find(g => g.indexOf(ym) >= 0) || null;
    if (e !== "北宋") return null;
    if (this.state.ruTong && this.codaCls(ym) === "ru"){
      const g = this.BEISONG_RU_TONG.find(x => x.indexOf(ym) >= 0);
      if (g) return g;
    }
    return this.BEISONG_LINYUN.find(g => g.indexOf(ym) >= 0) || null;
  },
  /* 尾类：鼻尾 / 入声尾 / 无（含 -j/-w 收尾） */
  codaCls(v){
    const s = String(v || "").split("@")[0];
    if (/[mnŋ]$/.test(s)) return "nasal";
    if (/[ptkʔ]$/.test(s)) return "ru";
    return "open";
  },
  /* 自选韵母清单：排除本韵（含两读各值）及其邻韵组，且尾类与本韵一致 */
  selYms(baseYm){
    const list = Array.isArray(baseYm) ? baseYm : (baseYm ? [baseYm] : []);
    const coda = this.codaCls(list[0] || "");
    const ban = new Set(list);
    if (this.state.useWei && this.state.rows && this.state.rows.isZhuiBase){
      ban.add("ɨj");
    } else {
      list.forEach(ym => {
        const lg = this.linyunGroup(ym);
        (lg || []).forEach(y => ban.add(y));
      });
    }
    return this.allYms().filter(y => !ban.has(y) && this.codaCls(y) === coda);
  },

  /* 字频分级与排序：口径/阈值与页5共用（P5.FREQ_CLASSES）；
     列开四种：切韵＝按判定表「母/韻+等」的字，拟音＝按当前时代拟音的声母/韵母（IPA） */
  SORTS: [
    ["w", "按诗文库字频"],
    ["total", "按总字频"],
    ["mu", "按切韵声母列开"],
    ["muIpa", "按拟音声母列开"],
    ["ym_mu", "按切韵韵母+声母列开"],
    ["ym_muIpa", "按拟音韵母+声母列开"]
  ],
  freqMap(){
    if (this._freqMap && this._freqMap.size) return this._freqMap;
    let m = null;
    if (typeof P5 !== "undefined"){
      if (P5.freqMap && P5.freqMap.size) m = P5.freqMap;
      else if (P5.buildFreq) m = P5.buildFreq();
    }
    this._freqMap = m || new Map();
    return this._freqMap;
  },
  freqClassObj(){
    const list = (typeof P5 !== "undefined" && P5.FREQ_CLASSES) ? P5.FREQ_CLASSES : [];
    return list.find(c => c.key === this.state.freqClass) ||
      list[list.length - 1] || { key: "all", x: 0, y: 0 };
  },

  /* 分级过滤 → 每字只留一条 → 按当前排序模式排序 */
  viewList(list){
    const cls = this.freqClassObj();
    const fm = this.freqMap();
    const fw = ch => { const x = fm.get(ch); return x ? x.w : 0; };
    const ft = ch => { const x = fm.get(ch); return x ? x.t : 0; };
    let out = (list || []).slice();
    if (cls.key !== "all"){
      out = out.filter(x => {
        const f = fm.get(x.ch);
        return !!f && f.w >= cls.x && f.t >= cls.y;
      });
    }
    const seen = new Set();
    out = out.filter(x => {
      if (!x.ch || seen.has(x.ch)) return false;
      seen.add(x.ch);
      return true;
    });
    const MU = P5.MU_ORDER, YUN = P5.YUN_ORDER, DENG = P5.DENG_ORDER;
    const muIdx = v => { const i = MU.indexOf(v); return i < 0 ? 9999 : i; };
    const yunIdx = x => [YUN.indexOf(x.yun) < 0 ? 9999 : YUN.indexOf(x.yun),
                         DENG.indexOf(x.deng) < 0 ? 9999 : DENG.indexOf(x.deng)];
    /* 拟音列开：声母顺序按三十六母序折算（同一 IPA 并入最前者），韵母顺序按本时代固定韵母序 */
    const smRankMap = this.ipaSmRank(out);
    const smIdx = x => { const k = this.ipaSmOf(x); return smRankMap.has(k) ? smRankMap.get(k) : 9999; };
    const ord = this.eraOrder();
    const ymIpaIdx = x => { const i = ord.indexOf(this.baseYmOf(this.ipaYmOf(x))); return i < 0 ? 9999 : i; };
    const byFreq = (a, b) => fw(b.ch) - fw(a.ch) || ft(b.ch) - ft(a.ch);
    const mode = this.state.sortMode;
    if (mode === "w") out.sort(byFreq);
    else if (mode === "total") out.sort((a, b) => ft(b.ch) - ft(a.ch) || fw(b.ch) - fw(a.ch));
    else if (mode === "mu") out.sort((a, b) => muIdx(a.mu) - muIdx(b.mu) || byFreq(a, b));
    else if (mode === "muIpa") out.sort((a, b) => smIdx(a) - smIdx(b) || byFreq(a, b));
    else if (mode === "ym_muIpa")
      out.sort((a, b) => ymIpaIdx(a) - ymIpaIdx(b) || smIdx(a) - smIdx(b) || byFreq(a, b));
    else out.sort((a, b) => {
      const ya = yunIdx(a), yb = yunIdx(b);
      return ya[0] - yb[0] || ya[1] - yb[1] || muIdx(a.mu) - muIdx(b.mu) || byFreq(a, b);
    });
    return out;
  },

  /* 列开用的拟音键：声母＝当前时代拟音声母；韵母＝当前时代拟音韵母（两读取前者，去括号注） */
  ipaSmOf(x){ return (x && x.sm) || "（无）"; },
  ipaYmOf(x){
    const v = String((x && x.ymv) || "").split(" / ")[0].replace(/（[^）]*）/g, "").trim();
    return v || "（无）";
  },
  /* IPA 声母 → 三十六母序里的最前位次（同一 IPA 覆盖多个母时并到一处） */
  ipaSmRank(rows){
    const MU = (typeof P5 !== "undefined" && P5.MU_ORDER) ? P5.MU_ORDER : [];
    const m = new Map();
    (rows || []).forEach(x => {
      const k = this.ipaSmOf(x);
      const i = MU.indexOf(x.mu);
      const v = i < 0 ? 9999 : i;
      if (!m.has(k) || m.get(k) > v) m.set(k, v);
    });
    return m;
  },

  /* 多音字集合（判定表里同一字多条读音）；数据未就绪时不缓存 */
  isPoly(ch){
    if (!this._polySet){
      const map = this.judge();
      if (!map.size) return false;
      const s = new Set();
      map.forEach((rows, c) => { if (rows.length > 1) s.add(c); });
      this._polySet = s;
    }
    return this._polySet.has(ch);
  },
  /* 当前时代该字是否存在「同一读音两读韵母」（如北宋 不 u / ɨw） */
  dualSet(){
    const era = this.state.era || "切韵";
    if (this._dualCache && this._dualCache.era === era) return this._dualCache.set;
    const map = this.judge();
    const s = new Set();
    map.forEach((rows, ch) => rows.forEach(o => {
      if ((this.eraVal(ch, o, era, "ym") || "").indexOf(" / ") >= 0) s.add(ch);
    }));
    this._dualCache = { era, set: s };
    return s;
  },
  isDual(ch){ return this.dualSet().has(ch); },
  chipHtml(ch){
    const poly = this.isPoly(ch), dual = this.isDual(ch);
    const mark = poly || dual;
    const tip = poly && dual ? "多音·两读" : (dual ? "两读" : (poly ? "多音" : ""));
    return '<span class="chip' + (mark ? " poly-dot" : "") + '" data-p6-ch="' + esc(ch) + '"' +
      (mark ? ' title="' + tip + '"' : "") + ">" + esc(ch) + "</span>";
  },

  /* 渲染字表：字频两种平铺；「列开」声母一层、韵母+声母两层
     （切韵列开的标题是判定表的母/韵字，拟音列开是当前时代 IPA，标题走衬线字体） */
  renderList(list){
    const show = this.viewList(list);
    if (!show.length) return '<div class="mount-note">（无）</div>';
    const mode = this.state.sortMode;
    if (mode === "w" || mode === "total")
      return '<div class="yg-wrap">' + show.map(x => this.chipHtml(x.ch)).join("") + "</div>";
    const ipa = (mode === "muIpa" || mode === "ym_muIpa");
    const MU = P5.MU_ORDER;
    const muRank = v => { const i = MU.indexOf(v); return i < 0 ? 9999 : i; };
    const smRank = ipa ? this.ipaSmRank(show) : null;
    const smKey = x => ipa ? this.ipaSmOf(x) : (x.mu || "（无）");
    const smOrd = k => ipa ? (smRank.has(k) ? smRank.get(k) : 9999) : muRank(k);
    const groupBySm = arr => {
      const gs = new Map();
      arr.forEach(x => {
        const k = smKey(x);
        if (!gs.has(k)) gs.set(k, []);
        gs.get(k).push(x);
      });
      return [...gs.keys()].sort((a, b) => smOrd(a) - smOrd(b) ||
        String(a).localeCompare(String(b), "zh")).map(k =>
        '<div class="p6-grp"><span class="p6-grh' + (ipa ? " yin" : "") + '">' + esc(k) + "</span>" +
        '<div class="yg-wrap">' + gs.get(k).map(x => this.chipHtml(x.ch)).join("") + "</div></div>").join("");
    };
    if (mode === "mu" || mode === "muIpa") return groupBySm(show);
    const YUN = P5.YUN_ORDER;
    const ord = this.eraOrder();
    const groups = new Map();
    show.forEach(x => {
      let key;
      if (ipa) key = this.ipaYmOf(x);
      else {
        const y = x.yun || "（无）";
        key = (P5.NORM_YM_DENG && P5.NORM_YM_DENG[y]) ? y + (x.deng || "") : y;
      }
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(x);
    });
    const ymOrd = k => {
      if (ipa) { const i = ord.indexOf(this.baseYmOf(k)); return i < 0 ? 9999 : i; }
      const i = YUN.indexOf(k.replace(/[一二三四]$/, ""));
      return i < 0 ? 9999 : i;
    };
    const order = [...groups.keys()].sort((a, b) => {
      const ra = ymOrd(a), rb = ymOrd(b);
      if (ra !== rb) return ra - rb;
      if (!ipa) {
        const da = P5.DENG_ORDER.indexOf(a.slice(-1)), db = P5.DENG_ORDER.indexOf(b.slice(-1));
        if ((da < 0 ? 9 : da) !== (db < 0 ? 9 : db)) return (da < 0 ? 9 : da) - (db < 0 ? 9 : db);
      }
      return String(a).localeCompare(String(b), "zh");
    });
    return order.map(k =>
      '<div class="p6-grp1"><div class="p6-grh1' + (ipa ? " yin" : "") + '">' + esc(k) + "</div>" +
      groupBySm(groups.get(k)) + "</div>").join("");
  },

  /* 声调通押：strict 同调 | shangqu 上去通押 | shu 平上去通押（入声独立） */
  toneOk(t, baseT){
    if (!t || !baseT) return true;
    const mode = this.state.toneMode;
    if (mode === "strict") return t === baseT;
    if (mode === "shangqu"){
      const g = x => (x === "上" || x === "去") ? "上去" : x;
      return g(t) === g(baseT);
    }
    const g = x => x === "入" ? "入" : "舒";
    return g(t) === g(baseT);
  },

  readingsOf(ch){
    const map = this.judge();
    let rows = (map.get(ch) || []).slice();
    if (!rows.length){
      for (const t of this.s2tCands(ch)){
        const rr = map.get(t);
        if (rr && rr.length){ rows = rr.slice(); break; }
      }
    }
    const common = commonReadingOf(ch);
    if (common)
      rows.sort((a, b) => (a["音韻地位"] === common ? -1 : 0) -
                          (b["音韻地位"] === common ? -1 : 0));
    else
      rows.sort((a, b) => (b["小韻號"] ? 1 : 0) - (a["小韻號"] ? 1 : 0));   // 无常见音时廣韻行优先
    return rows;
  },

  /* 兼容旧接口：粘贴韵文取行尾韵脚（本页只用第一个字，但保留给自测/复用） */
  feetFromText(text){
    const out = [];
    (text || "").split(/\r\n|\r|\n/).forEach(line => {
      const m = line.match(/([㐀-鿿])[^㐀-鿿]*$/);
      if (m) out.push({ ch: m[1], mark: "" });
    });
    return out;
  },

  /* 右击结果字：展示全部读音并直接带《廣韻》释义（不提供选择） */
  async showReadings(ch, ev){
    await ensureGlossLoaded();
    const old = document.getElementById("p6-readpop");
    if (old) old.remove();
    const rows = this.readingsOf(ch);
    if (!rows.length){ toast("判定表未收录「" + ch + "」"); return; }
    const pop = document.createElement("div");
    pop.id = "p6-readpop";
    pop.style.cssText = "position:fixed;z-index:60;background:#fffdf6;border:1px solid #d8d2c4;" +
      "border-radius:8px;padding:10px 12px;box-shadow:0 4px 18px rgba(0,0,0,.2);font-size:15px;" +
      "line-height:1.7;max-width:min(560px,92vw);max-height:60vh;overflow:auto";
    pop.innerHTML =
      '<div style="font-weight:bold;margin-bottom:4px">字「' + esc(ch) + "」" +
      (rows.length > 1 ? "有 " + rows.length + " 个读音" : "只有 1 个读音") +
      ' <button id="p6-readpop-close" style="float:right;border:none;background:none;cursor:pointer;font-size:16px;line-height:1">✕</button></div>' +
      rows.map(o => {
        const g = glossForReading(ch, o["反切"]);
        const yin = this.eraVal(ch, o, this.state.era || "切韵", "yin") || "";
        return '<div class="gloss-row"><div class="gloss-rh">' + esc(o["音韻地位"] || "") +
          (yin ? '　<span class="yin" style="font-size:18px">' + esc(yin) + "</span>" : "") +
          (o["反切"] ? "　反切 " + esc(o["反切"]) : "") + "</div>" +
          (g ? '<div class="gloss-tx">' + esc(g) + "</div>" : "") + "</div>";
      }).join("") +
      '<div class="mount-note" style="margin:4px 0 0">请人工核验读音是否为你需要的音。</div>';
    document.body.appendChild(pop);
    pop.style.left = Math.max(8, Math.min((ev && ev.clientX) || 200,
      window.innerWidth - (pop.offsetWidth + 24))) + "px";
    pop.style.top = Math.max(8, Math.min((ev && ev.clientY) || 120,
      window.innerHeight - (pop.offsetHeight + 24))) + "px";
    pop.querySelector("#p6-readpop-close").onclick = () => pop.remove();
    setTimeout(() => document.addEventListener("click", function close(){
      pop.remove();
      document.removeEventListener("click", close);
    }), 0);
  },

  /* 结果行：字 + 读音标识 + 切韵母/韵/等 + 当前时代拟音的声母/韵母（供「列开」分组） */
  rowOf(ch, o, eraNow){
    return { ch, mark: this.markOf(o), mu: o["母"] || "", yun: o["韻"] || "", deng: o["等"] || "",
             sm: this.eraVal(ch, o, eraNow, "sm"), ymv: this.eraVal(ch, o, eraNow, "ym") };
  },
  collectByYm(ym, toneCk){
    const map = this.judge();
    const eraNow = this.state.era || "切韵";
    const out = [];
    map.forEach((rows, ch) => {
      rows.forEach(o => {
        if (this.eraYmList(ch, o, eraNow).indexOf(ym) >= 0 && (!toneCk || toneCk(o)))
          out.push(this.rowOf(ch, o, eraNow));
      });
    });
    /* 同字同标识去重 */
    const seen = new Set();
    return out.filter(x => {
      const k = x.ch + "|" + x.mark;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  },

  /* 按韵母串（忽略 @等 后缀）收集：供盛唐 ən/ət 默认合并同韵用 */
  collectByYmBase(baseYm, toneCk){
    const map = this.judge();
    const eraNow = this.state.era || "切韵";
    const out = [];
    map.forEach((rows, ch) => {
      rows.forEach(o => {
        if (this.eraYmList(ch, o, eraNow).some(y => this.baseYmOf(y) === baseYm) &&
            (!toneCk || toneCk(o)))
          out.push(this.rowOf(ch, o, eraNow));
      });
    });
    const seen = new Set();
    return out.filter(x => {
      const k = x.ch + "|" + x.mark;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  },

  /* 「i（追）」类：切韵脂韵呼合的舌齿音（含半舌來、日） */
  isZhui(o){
    if (!o || o["韻"] !== "脂" || o["呼"] !== "合") return false;
    return /^[知徹澄孃精清從心邪莊初崇生俟章昌常書船日來]$/.test(o["母"] || "");
  },
  collectByZhui(toneCk){
    const map = this.judge();
    const eraNow = this.state.era || "切韵";
    const out = [];
    map.forEach((rows, ch) => {
      rows.forEach(o => {
        if (this.isZhui(o) && (!toneCk || toneCk(o)))
          out.push(this.rowOf(ch, o, eraNow));
      });
    });
    const seen = new Set();
    return out.filter(x => {
      const k = x.ch + "|" + x.mark;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  },

  run(){
    let q = String(this.state.query || "");
    if (!q.trim()) q = "人";   // 留空时用默认字，不写回输入框
    const chs = Array.from(q).filter(ch => CJK_ONE_RE.test(ch));
    if (!chs.length){ toast("请输入一个韵脚字"); return; }
    if (chs.length > 1) toast("只取第一个字作韵脚");
    const srcCh = chs[0];
    const cands = (typeof P1 !== "undefined" && P1.charCands) ? P1.charCands(srcCh) : null;
    const variants = (cands && cands.length) ? cands.slice() : [srcCh];
    const pick = this.state.varPick[srcCh];
    const ch = variants.indexOf(pick) >= 0 ? pick :
      (typeof P1 !== "undefined" && P1.commonGlyph ? P1.commonGlyph(variants) : variants[0]);
    const readings = this.readingsOf(ch);
    if (!readings.length) toast("判定表未收录「" + ch + "」：可到第 1 页手动填音韻地位，或改查其异体/繁体字形");
    const base = readings[this.state.baseIdx] || readings[0] || null;
    const eraNow = this.state.era || "切韵";
    /* 两读读音按两条韵母处理：baseYms 可含两个值 */
    const baseYms = base ? this.eraYmList(ch, base, eraNow) : [];
    const baseYm = baseYms[0] || "";
    const baseTone = base ? (base["聲"] || "") : "";
    const isZhuiBase = !!base && eraNow === "切韵" && this.isZhui(base);
    /* 同韵合并伙伴（盛唐 aˤ↔a、aŋ↔aˤŋ）：并入同韵，不再算邻韵 */
    const mergedYms = this.mergePartners(baseYms.length ? baseYms : baseYm, eraNow);
    if (this.state.rows && (this.state.rows.ch !== ch || this.state.rows.baseYm !== baseYm))
      this.state.useWei = false;
    /* 邻韵（时代默认）：各基准韵值所属邻韵组的并集 */
    const lin = [];
    const lgSet = [];
    if (isZhuiBase && this.state.useWei){
      lgSet.push("ɨj");
    } else {
      baseYms.forEach(ym => {
        const g = this.linyunGroup(ym, eraNow);
        (g || []).forEach(v => { if (lgSet.indexOf(v) < 0) lgSet.push(v); });
      });
    }
    const lg = lgSet.length ? lgSet : null;
    const linHasRu = baseYms.some(y => this.codaCls(y) === "ru");
    /* 同韵（严格）：默认按韵母串；盛唐 ən/ət 勾了本组其他邻韵后收窄到本等 */
    const condSplit = (this.COND_SPLIT[eraNow] || []).indexOf(this.baseYmOf(baseYm)) >= 0;
    const narrowed = condSplit && lg &&
      lg.some(v => v !== baseYm && this.state.linSel[v] === true);
    const same = [];
    if (isZhuiBase && this.state.useWei){
      const seenW = new Set();
      this.collectByZhui(o => this.toneOk(o["聲"], baseTone)).forEach(x => {
        const k = x.ch + "|" + x.mark;
        if (seenW.has(k)) return;
        seenW.add(k);
        same.push(x);
      });
    } else if (baseYms.length){
      const seenS = new Set();
      const pushSame = x => {
        const k = x.ch + "|" + x.mark;
        if (seenS.has(k)) return;
        seenS.add(k);
        same.push(x);
      };
      baseYms.forEach(ym => {
        if (condSplit && !narrowed)
          this.collectByYmBase(this.baseYmOf(ym), o => this.toneOk(o["聲"], baseTone)).forEach(pushSame);
        else
          this.collectByYm(ym, o => this.toneOk(o["聲"], baseTone)).forEach(pushSame);
      });
      mergedYms.forEach(ym =>
        this.collectByYm(ym, o => this.toneOk(o["聲"], baseTone)).forEach(pushSame));
    }
    if (lg){
      lg.forEach(ym => {
        if (baseYms.indexOf(ym) >= 0 || mergedYms.indexOf(ym) >= 0) return;
        if (this.state.linSel[ym] !== true) return;
        (ym === "追" ? this.collectByZhui(o => this.toneOk(o["聲"], baseTone))
                     : this.collectByYm(ym, o => this.toneOk(o["聲"], baseTone)))
          .forEach(x => lin.push({ ym, ch: x.ch, mark: x.mark, mu: x.mu,
                                   yun: x.yun, deng: x.deng }));
      });
    }
    const seenL = new Set();
    const linU = lin.filter(x => {
      const k = x.ym + "|" + x.ch + "|" + x.mark;
      if (seenL.has(k)) return false;
      seenL.add(k);
      return true;
    });
    /* 自选习惯：勾选的韵母 → 按当前声调口径筛选后的字
       （排除本韵及其邻韵组；尾类须与本韵一致） */
    const custom = [];
    const map = this.judge();
    const allowed = new Set(this.selYms(baseYms.length ? baseYms : baseYm));
    Object.keys(this.state.sel).forEach(ym => {
      if (!this.state.sel[ym] || !allowed.has(ym)) return;
      map.forEach((rows, c2) => rows.forEach(o => {
        if (this.eraYmList(c2, o, eraNow).indexOf(ym) >= 0 &&
            this.toneOk(o["聲"], baseTone))
          custom.push(Object.assign(this.rowOf(c2, o, eraNow), { ym }));
      }));
    });
    const seen = new Set();
    const customU = custom.filter(x => {
      const k = x.ym + "|" + x.ch + "|" + x.mark;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    this.state.rows = { ch, srcCh, variants, readings, base, baseYm, baseYms, isZhuiBase, mergedYms,
                        same, lin: linU, linGroup: lg, linHasRu, custom: customU };
  },

  yinIdx(){
    if (!this.yinMap || !this.yinMap.size){
      const m = new Map();
      const d = DataHub.get("中古拟音表.csv");
      ((d && d.objects) || []).forEach(o => m.set(o["字"] + "|" + o["音韻地位"], o));
      this.yinMap = m;
    }
    return this.yinMap;
  },
  eraVal(ch, o, era, kind){
    if (!o || ["切韵", "盛唐", "韵图", "北宋", "金蒙"].indexOf(era) < 0) return "";
    const y = this.yinIdx().get(ch + "|" + (o["音韻地位"] || ""));
    if (!y) return "";
    let v = y[era + (kind === "yin" ? "拟音" : (kind === "sm" ? "声母" : "韵母"))] || "";
    if (kind === "sm") return v.replace(/[˥˦˧˨˩]+/g, "");
    if (kind !== "yin"){
      v = v.replace(/[˥˦˧˨˩]+/g, "");
      if (era === "切韵") v = v.replace(/[ʔh]$/, "");
    }
    return v;
  },

  /* 某读音在当前时代的韵母列表（两读按「 / 」拆成两条；不读作一个整体） */
  eraYmList(ch, o, era){
    const raw = this.eraVal(ch, o, era, "ym") || "";
    const e = era || this.state.era;
    return raw.split(" / ").map(x => x.trim().replace(/（[^）]*）/g, ""))
      .filter(Boolean).map(y => this.unitOfYm(y, o, e));
  },

  exportTxt(){
    const r = this.state.rows;
    if (!r){ toast("先计算再导出"); return; }
    const sameView = this.viewList(r.same);
    const customView = this.viewList(r.custom);
    const linView = this.viewList(r.lin || []);
    const L = [];
    const ymTxtRaw = this.eraVal(r.ch, r.base, this.state.era || "切韵", "ym") || this.ymLabel(r.baseYm);
    const ymTxt = (r.mergedYms && r.mergedYms.length)
      ? ymTxtRaw.replace(/（[^）]*）/g, "").replace(/ *\/ */g, " / ") +
        "（含" + r.mergedYms.join("、") + "）"
      : ymTxtRaw;
    L.push("韵脚	" + r.ch + "	基准读音	" + (r.base ? this.markOf(r.base) : "") +
      "	韵母	" + ymTxt +
      "	时代	" + (this.state.era || "未录入"));
    L.push("");
    if (this.state.mixAll){
      const mix = this.viewList((r.same || []).concat(r.lin || [], r.custom || []));
      L.push("【三类混排（同韵+邻韵+自选）】");
      L.push(mix.length ? mix.map(x => x.ch).join(" ") : "（无）");
      downloadFile("押韵助手_" + stamp() + ".txt", L.join("\r\n"), "text/plain;charset=utf-8");
      return;
    }
    L.push("【同韵（严格）】");
    L.push("字	读音标识");
    if (!sameView.length) L.push("（无）");
    sameView.forEach(x => L.push(x.ch + "	" + (x.mark || "")));
    L.push("");
    L.push("【邻韵（时代默认）】");
    const lg = this.linyunGroup(r.baseYm);
    if (lg){
      const lgShow = lg.filter(y => (r.mergedYms || []).indexOf(this.baseYmOf(y)) < 0);
      L.push("邻韵组	" + (lgShow.length ? lgShow.map(y => this.ymLabel(y)).join(" ") : "（已并入同韵）"));
      if (!linView.length) L.push("（无）");
      linView.forEach(x => L.push(x.ch + "	" + (x.mark || "") + "	" + (x.ym || "")));
    } else {
      L.push("（「" + this.state.era + "」的默认邻韵表尚未设置）");
    }
    L.push("");
    L.push("【自选习惯】");
    L.push("字	读音标识	韵母");
    if (!customView.length) L.push("（无）");
    customView.forEach(x => L.push(x.ch + "	" + (x.mark || "") + "	" + (x.ym || "")));
    downloadFile("押韵助手_" + stamp() + ".txt", L.join("\r\n"), "text/plain;charset=utf-8");
  },

  render(el){
    const out = document.getElementById("p6-out");
    if (!out) return;
    const r = this.state.rows;
    const curGroup = this.ERA_GROUPS.find(g => g.name === this.state.eraGroup) ||
      this.ERA_GROUPS.find(g => g.eras.includes(this.state.era)) || this.ERA_GROUPS[1];
    const groupOpts = this.ERA_GROUPS.map(g =>
      '<option value="' + esc(g.name) + '"' + (g.name === curGroup.name ? " selected" : "") + ">" +
      esc(g.name) + (g.eras.length ? "" : "（未录入）") + "</option>").join("");
    const eraIn = curGroup.eras.includes(this.state.era) ? this.state.era : "";
    const eraPicks = curGroup.eras.length
      ? curGroup.eras.map(e => '<button class="p6-erapick' + (eraIn === e ? " on" : "") +
          '" data-era="' + esc(e) + '">' + esc(e) +
          (curGroup.name === "中古" ? "" : "（未录入）") + "</button>").join("")
      : '<button class="p6-erapick" disabled>（未录入）</button>';
    const curLabel = curGroup.name + " · " + (eraIn || "（未录入）");

    const sel = this.state.sel;

    let ctrl = '<div class="opt-row" style="flex-wrap:wrap;gap:10px">' +
      '<label>韵脚：<input id="p6-ch" type="text" enterkeyhint="search" maxlength="4" placeholder="默认字：人" style="width:86px;text-align:center" value="' + esc(this.state.query) + '"></label>' +
      '<label>声调：<select id="p6-tone">' +
      '<option value="strict"' + (this.state.toneMode === "strict" ? " selected" : "") + ">不同声调不相押</option>" +
      '<option value="shangqu"' + (this.state.toneMode === "shangqu" ? " selected" : "") + ">仅上去通押</option>" +
      '<option value="shu"' + (this.state.toneMode === "shu" ? " selected" : "") + ">平上去通押</option>" +
      "</select></label>" +
      '<label>字频：<select id="p6-freqclass">' +
      P5.FREQ_CLASSES.map(c => '<option value="' + c.key + '"' +
        (this.state.freqClass === c.key ? " selected" : "") + ">" + esc(c.name) + "</option>").join("") +
      "</select></label>" +
      '<label>排序：<select id="p6-sortmode">' +
      this.SORTS.map(s => '<option value="' + s[0] + '"' +
        (this.state.sortMode === s[0] ? " selected" : "") + ">" + esc(s[1]) + "</option>").join("") +
      "</select></label>" +
      '<label><input type="checkbox" id="p6-mixall"' +
      (this.state.mixAll ? " checked" : "") + "> 三类混排</label>" +
      '<button id="p6-run" class="btn-primary">计算</button>' +
      '<button id="p6-txt">导出 TXT</button>' +
      "</div>" +
      '<div style="margin-top:10px">' +
      '<div class="mount-note" style="margin:0 0 4px">先点时代大类 → 再点拟音时代；当前：' + esc(curLabel) + "</div>" +
      '<div class="opt-row" style="flex-wrap:wrap;gap:8px;align-items:center">' +
      '<label>时代大类：<select id="p6-eragroup" style="min-width:170px">' + groupOpts + "</select></label>" +
      "</div>" +
      '<div class="opt-row" style="flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px">' +
      '<span class="mount-note" style="margin:0">拟音时代：</span>' +
      '<span id="p6-erapicks">' + eraPicks + "</span>" +
      "</div></div>";

    let ctrlEl = document.getElementById("p6-controls");
    if (!ctrlEl){
      ctrlEl = document.createElement("div");
      ctrlEl.id = "p6-controls";
      ctrlEl.className = "panel";
      out.appendChild(ctrlEl);
    }
    ctrlEl.innerHTML = ctrl;

    let res = document.getElementById("p6-result");
    if (!res){
      res = document.createElement("div");
      res.id = "p6-result";
      out.appendChild(res);
    }

    let body;
    if (!r){
      body = '<div class="ds-empty">输入一个韵脚字 → 选时代 → 点「计算」。</div>';
    } else {
      const sameView = this.viewList(r.same);
      const customView = this.viewList(r.custom);
      const linView = this.viewList(r.lin || []);
      const eraNow = this.state.era || "切韵";
      const yinCell = r.readings.length > 1
        ? '<select id="p6-base" class="yin">' + r.readings.map((o, i) => {
            const y = this.eraVal(r.ch, o, eraNow, "yin");
            return '<option value="' + i + '"' + (i === this.state.baseIdx ? " selected" : "") + ">" +
              esc((y || "拟音") + "（" + (o["音韻地位"] || this.markOf(o)) + "）") + "</option>";
          }).join("") + "</select>"
        : '<span class="p6-sum-yin yin">' + esc(this.eraVal(r.ch, r.base, eraNow, "yin") || "未录入") + "</span>";
      const ymShown = this.eraVal(r.ch, r.base, eraNow, "ym") || r.baseYm;
      const ymText = (r.mergedYms && r.mergedYms.length)
        ? ymShown.replace(/（[^）]*）/g, "").replace(/ *\/ */g, " / ") +
          "（含" + r.mergedYms.join("、") + "）"
        : ymShown;
      const sameSet = new Set(sameView.map(x => x.ch));
      const customExtra = customView.filter(x => !sameSet.has(x.ch)).length;
      const linExtra = linView.filter(x => !sameSet.has(x.ch)).length;
      const lgNow = r.linGroup || this.linyunGroup(r.baseYm, eraNow);
      const ymsAvail = this.selYms(r.baseYms || r.baseYm);
      const varSel = (r.variants && r.variants.length > 1)
        ? '<label>异体：<select id="p6-var">' +
          r.variants.map(v => '<option value="' + esc(v) + '"' +
            (v === r.ch ? " selected" : "") + ">" + esc(v) + "</option>").join("") +
          "</select></label>"
        : "";
      let linRows = "";
      const linBtns = '<div class="btn-row" style="margin:4px 0 6px"><button id="p6-linall">全选</button>' +
        '<button id="p6-linok" class="btn-primary" style="margin-left:12px">确定</button>' +
        '<span class="mount-note" style="margin:0">只列勾选韵部的组内字（按当前声调口径）</span>' +
        '<button id="p6-copylin" style="margin-left:12px">复制邻韵字</button></div>';
      if (lgNow){
        const ruToggle = (this.state.era === "北宋" && (r.linHasRu || this.codaCls(r.baseYm) === "ru"))
          ? '<div class="opt-row" style="flex-wrap:wrap;gap:8px;align-items:center;margin:2px 0 4px">' +
            '<label><input type="checkbox" id="p6-rutong"' +
            (this.state.ruTong ? " checked" : "") + "> 入声韵尾通押模式</label>" +
            '<span class="mount-note" style="margin:0">默认勾选；去掉后按普通邻韵组</span></div>'
          : "";
        const weiToggle = r.isZhuiBase
          ? '<div class="opt-row" style="flex-wrap:wrap;gap:8px;align-items:center;margin:2px 0 4px">' +
            '<label><input type="checkbox" id="p6-wei"' +
            (this.state.useWei ? " checked" : "") + "> 使用微韵</label>" +
            '<span class="mount-note" style="margin:0">勾选后同韵只留脂韵舌齿音合口；邻韵改为 ɨj 并默认勾选</span></div>'
          : "";
        const arrL = this.eraOrder(eraNow);
        const linChoices = lgNow.filter(y =>
          (r.baseYms || [r.baseYm]).indexOf(y) < 0 &&
          (r.mergedYms || []).indexOf(this.baseYmOf(y)) < 0);
        linRows = ruToggle + weiToggle +
          (linChoices.length
            ? '<div class="opt-row" style="flex-wrap:wrap;gap:2px">' +
              linChoices.slice().sort((a, b) => {
                const ra = this.unitRank(a, arrL), rb = this.unitRank(b, arrL);
                return ra[0] - rb[0] || ra[1] - rb[1] || a.localeCompare(b, "zh");
              }).map(y =>
                '<label style="margin-right:8px"><input type="checkbox" data-p6-lin="' + esc(y) + '"' +
                (this.state.linSel[y] === true ? " checked" : "") +
                '> <span class="yin" style="font-size:20px">' + esc(this.ymLabel(y)) + "</span></label>").join("") +
              "</div>"
            : '<div class="mount-note" style="margin:0">本组其它韵母都已并入同韵，没有可勾的邻韵。</div>') +
          linBtns;
      } else {
        linRows = '<div class="mount-note">「' + esc(this.state.era || "当前时代") +
          "」还没有内置默认邻韵组（已备：切韵、盛唐、韵图、北宋、金蒙）。</div>" + linBtns;
      }
      const linSection = lgNow ? linRows + this.renderList(r.lin) : linRows;
      const ymPickRow = ymsAvail.map(y =>
        '<label style="margin-right:8px"><input type="checkbox" data-p6-ym="' + esc(y) + '"' +
        (sel[y] ? " checked" : "") + '> <span class="yin" style="font-size:20px">' + esc(this.ymLabel(y)) + "</span></label>").join("");
      body =
        '<div class="p6-summary">' +
        '<span class="p6-sum-char"><b>' + esc(r.ch) + "</b></span>" + varSel +
        '<label>拟音：' + yinCell + "</label>" +
        '<span>韵母：<span class="yin">' + esc(ymText || "—") + "</span></span>" +
        '<span>同韵字数：' + sameView.length + "</span>" +
        '<span>邻韵增加：' + (lgNow ? linExtra : "—") + "</span>" +
        '<span>自选增加：' + customExtra + "</span>" +
        "</div>" +
        '<div class="mount-note">特别警示：多音字的默认读音可能不是你想要的音，请人工核验；右击结果中的字可查看全部读音。</div>' +
        (this.state.mixAll
          ? "<h3>三类混排（同韵 + 邻韵 + 自选）</h3>" +
            '<div class="btn-row" style="margin:2px 0 6px"><button id="p6-copymix">复制混排字</button>' +
            '<span class="mount-note" style="margin:0">按上方字频分级与排序混排</span></div>' +
            this.renderList((r.same || []).concat(r.lin || [], r.custom || [])) +
            "<h3 style=\"margin-top:14px\">邻韵（时代默认）</h3>" + linRows +
            "<h3 style=\"margin-top:14px\">自选习惯（勾选韵母）</h3>" +
            '<div class="opt-row" style="flex-wrap:wrap;gap:2px">' + ymPickRow + "</div>" +
            '<div class="btn-row" style="margin:4px 0 6px"><button id="p6-selok" class="btn-primary">确定</button>' +
            '<span class="mount-note" style="margin:0">已排除本韵及其邻韵组，尾类与本韵一致；结果并入混排</span></div>'
          : "<h3>同韵（严格）</h3>" +
            '<div class="btn-row" style="margin:2px 0 6px"><button id="p6-copysame">复制同韵字</button>' +
            '<span class="mount-note" style="margin:0">也可直接框选字块复制</span></div>' +
            this.renderList(r.same) +
            "<h3 style=\"margin-top:14px\">邻韵（时代默认）</h3>" +
            linSection +
            "<h3 style=\"margin-top:14px\">自选习惯（勾选韵母）</h3>" +
            '<div class="opt-row" style="flex-wrap:wrap;gap:2px">' + ymPickRow + "</div>" +
            '<div class="btn-row" style="margin:4px 0 6px"><button id="p6-selok" class="btn-primary">确定</button>' +
            '<span class="mount-note" style="margin:0">已排除本韵及其邻韵组，尾类与本韵一致；按当前声调口径列字</span>' +
            '<button id="p6-copycustom" style="margin-left:12px">复制自选字</button></div>' +
            this.renderList(r.custom));
    }
    res.innerHTML = body;
    res.querySelectorAll(".chip[data-p6-ch]").forEach(ch =>
      ch.addEventListener("contextmenu", ev => {
        ev.preventDefault();
        P6.showReadings(ch.dataset.p6Ch, ev);
      }));

    /* 事件 */
    const run = () => {
      const q = document.getElementById("p6-ch").value;
      const cjk = Array.from(q).filter(ch => CJK_ONE_RE.test(ch));
      const first = cjk[0] || "人";
      const same = P6.state.rows && P6.state.rows.srcCh === first;
      const bs = document.getElementById("p6-base");
      P6.state.baseIdx = (same && bs) ? (parseInt(bs.value, 10) || 0) : 0;
      P6.state.query = q;
      P6.run();
      P6.render(el);
    };
    document.getElementById("p6-run").addEventListener("click", run);
    document.getElementById("p6-txt").addEventListener("click", () => P6.exportTxt());
    const ch = document.getElementById("p6-ch");
    ch.addEventListener("keydown", e => { if (e.key === "Enter") run(); });
    const eg = document.getElementById("p6-eragroup");
    eg.addEventListener("change", () => {
      const g = P6.ERA_GROUPS.find(x => x.name === eg.value);
      P6.state.eraGroup = g ? g.name : "中古";
      P6.state.era = g && g.eras.length ? g.eras[0] : "";
      P6.state.toneMode = P6.defaultToneOf(P6.state.era);
      P6.state.linSel = {};
      P6.state.rows = null;
      P6.render(el);
    });
    ctrlEl.querySelectorAll(".p6-erapick[data-era]").forEach(b =>
      b.addEventListener("click", () => {
        P6.state.era = b.dataset.era;
        P6.state.toneMode = P6.defaultToneOf(P6.state.era);
        P6.state.linSel = {};
        P6.state.rows = null;
        P6.render(el);
      }));
    const bs = document.getElementById("p6-base");
    if (bs) bs.addEventListener("change", () => {
      P6.state.baseIdx = parseInt(bs.value, 10) || 0;
      P6.run();
      P6.render(el);
    });
    const vs = document.getElementById("p6-var");
    if (vs) vs.addEventListener("change", () => {
      P6.state.varPick[P6.state.rows.srcCh] = vs.value;
      P6.state.baseIdx = 0;
      P6.run();
      P6.render(el);
    });
    const tm = document.getElementById("p6-tone");
    tm.addEventListener("change", () => {
      P6.state.toneMode = tm.value;
      P6.state.rows = null;
      P6.render(el);
    });
    const fc = document.getElementById("p6-freqclass");
    if (fc) fc.addEventListener("change", () => {
      P6.state.freqClass = fc.value;
      P6.render(el);
    });
    const sm = document.getElementById("p6-sortmode");
    if (sm) sm.addEventListener("change", () => {
      P6.state.sortMode = sm.value;
      P6.render(el);
    });
    const mx = document.getElementById("p6-mixall");
    if (mx) mx.addEventListener("change", () => {
      P6.state.mixAll = mx.checked;
      P6.render(el);
    });
    const selok = res.querySelector("#p6-selok");
    if (selok) selok.addEventListener("click", () => {
      const sel = {};
      res.querySelectorAll("[data-p6-ym]").forEach(cb => {
        sel[cb.dataset.p6Ym] = cb.checked;
      });
      P6.state.sel = sel;
      P6.run();
      P6.render(el);
    });
    const linok = res.querySelector("#p6-linok");
    if (linok) linok.addEventListener("click", () => {
      res.querySelectorAll("input[data-p6-lin]").forEach(cb => {
        P6.state.linSel[cb.dataset.p6Lin] = cb.checked;
      });
      P6.run();
      P6.render(el);
    });
    const lall = res.querySelector("#p6-linall");
    if (lall){
      const linBoxes = () => Array.from(res.querySelectorAll("input[data-p6-lin]"));
      const syncAllText = () => {
        const list = linBoxes();
        lall.textContent = (list.length > 0 && list.every(cb => cb.checked)) ? "全不选" : "全选";
      };
      lall.addEventListener("click", () => {
        const list = linBoxes();
        const allOn = list.length > 0 && list.every(cb => cb.checked);
        list.forEach(cb => { cb.checked = !allOn; });
        syncAllText();
      });
      linBoxes().forEach(cb => cb.addEventListener("change", syncAllText));
      syncAllText();
    }
    const wv = res.querySelector("#p6-wei");
    if (wv) wv.addEventListener("change", () => {
      P6.state.useWei = wv.checked;
      if (wv.checked) P6.state.linSel["ɨj"] = true;
      P6.run();
      P6.render(el);
    });
    const rt = res.querySelector("#p6-rutong");
    if (rt) rt.addEventListener("change", () => {
      P6.state.ruTong = rt.checked;
      P6.run();
      P6.render(el);
    });
    const cl = res.querySelector("#p6-copylin");
    if (cl) cl.addEventListener("click", () => {
      const chars = P6.viewList(P6.state.rows ? P6.state.rows.lin : []).map(x => x.ch);
      if (!chars.length){ toast("没有可复制的字"); return; }
      copyText(chars.join(" "));
      toast("已复制邻韵字 " + chars.length + " 个");
    });
    const cs = res.querySelector("#p6-copysame");
    if (cs) cs.addEventListener("click", () => {
      const chars = P6.viewList(P6.state.rows ? P6.state.rows.same : []).map(x => x.ch);
      if (!chars.length){ toast("没有可复制的字"); return; }
      copyText(chars.join(" "));
      toast("已复制同韵字 " + chars.length + " 个");
    });
    const ccu = res.querySelector("#p6-copycustom");
    if (ccu) ccu.addEventListener("click", () => {
      const chars = P6.viewList(P6.state.rows ? P6.state.rows.custom : []).map(x => x.ch);
      if (!chars.length){ toast("没有可复制的字"); return; }
      copyText(chars.join(" "));
      toast("已复制自选字 " + chars.length + " 个");
    });
    const cmix = res.querySelector("#p6-copymix");
    if (cmix) cmix.addEventListener("click", () => {
      const r0 = P6.state.rows || {};
      const chars = P6.viewList((r0.same || []).concat(r0.lin || [], r0.custom || [])).map(x => x.ch);
      if (!chars.length){ toast("没有可复制的字"); return; }
      copyText(chars.join(" "));
      toast("已复制混排字 " + chars.length + " 个");
    });
  }
};

/* ============ 页面注册：⑥ 押韵助手 ============ */
registerPage({
  id: "p6",
  nav: "⑥ 押韵助手",
  title: "押韵助手",
  tag: { text: "已开发", cls: "tag-ok" },
  desc: "1. 给出<b>一个韵脚字</b>（只允许一个字；内置简→繁），选择拟音时代，列出与它可押韵的字，分三档：" +
    "① <b>同韵（严格）</b>：与韵脚在所拟音时代里韵母相同（不含声调，声调另由下方口径限制）；" +
    "② <b>邻韵（时代默认）</b>：每个时代内置一组默认邻韵，按邻韵组列出同组其他韵部的字，可勾选要用哪些邻韵；" +
    "③ <b>自选习惯</b>：从韵母清单里勾选若干韵母，按当前声调口径列出这些韵母的字，只列与本韵同尾类（鼻尾/入声尾/无尾）的韵母。<br>" +
    "2. 声调可选：不同声调不相押（默认）/ 仅上去通押（北宋/金蒙） / 平上去通押（入声独立）。<br>" +
    "3. 字频分级与页5一致（极常用/较常用/一般/全部）；排序六种：按诗文库字频（默认）/按总字频/按切韵声母列开/按拟音声母列开/按切韵韵母+声母列开/按拟音韵母+声母列开。<br>" +
    "结果可导出 TXT。本页只读数据，不写入任何数据文件。",
  deps: ["中古韵字判定表.csv", "中古音韵地位表.csv", "异体字表.csv", "简繁词组.csv",
         "生僻字表.csv", "广韵释义表.csv", "中古拟音表.csv"],

  mount(el){
    el.innerHTML = "";
    el.appendChild(buildHead(this));
    const out = document.createElement("div");
    out.id = "p6-out";
    el.appendChild(out);
    P6.buildJudge();
    P6.render(el);
  },

  render(el){ P6.render(el); }
});