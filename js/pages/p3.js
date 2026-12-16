"use strict";
/* ================================================================
 * js/pages/p3.js —— 页3 · 押韵分析（切韵体系，不超切）
 *
 * 算法：传统法（朱晓农《北宋中原韵辙考》一系）
 *    韵次：相邻两韵脚相押一次为一韵次；字次 = 2×韵次（韵段首尾各 1、中间各 2）
 *    韵离合指数  I = (M+N)(M+N−1)·O / (2·M·N·L) × 100
 *        M/N = 两韵字次，O = 两韵互押韵次
 *        L   = 两韵自押韵次之和 + 互押韵次
 *    判读：I ≥ 90 两韵可合；I < 50 两韵分用；50 ≤ I < 90 关系密切、需检验
 *          （本页按你的要求不做卡方检验，只按这三档着色）
 *
 * M 法：重建中（旧的 Excel 口径已删）。第一步只在内部生成
 *    「M法地位|M法地位」链接（P3.mLinks / mLinksAll），不上页面。
 *    标签取 中古音韵地位表.csv 的 M法地位（摄+韵系+式组+韵图等+开合唇）。
 *
 * 表格版式照朱晓农书中的「韵离合指数表」：
 *   第一列＝各韵字次；阶梯形双曲线左下＝各韵的自押/相押韵次，右上＝各韵之间的离合指数。
 *
 * 韵部层级：与页2 同口径（韵母＝韵＋等）；下方拖拽面板可把韵母并成「韵部」
 *   （对应朱晓农的分辙），每组即矩阵的一列（同时也是一行）。
 * ================================================================ */

/* 多等韵名单（与页2 NORM_YM_DENG 同）：只有 東/庚/麻/歌 的韵母带切韵等 */
const P3_NORM_YM_DENG = { 東: "一三", 庚: "二三", 麻: "二三", 歌: "一三" };

/* 固定顺序：摄 → 韵目 → 等（韵母池与矩阵行列都按它排，可再手动拖动组框调整） */
const P3_SHE_ORDER = ["通","江","止","遇","蟹","臻","山","效","果","假","宕","梗","曾","流","深","咸"];
const P3_YUN_ORDER = ["東","冬","鍾","江","支","脂","之","微","魚","虞","模","齊","佳","皆","灰","咍",
  "祭","泰","夬","廢","真","臻","文","殷","元","魂","痕","寒","刪","山","先","仙","蕭","宵","肴","豪",
  "歌","麻","陽","唐","庚","耕","清","青","蒸","登","尤","侯","幽","侵","覃","談","鹽","添","咸","銜","嚴","凡"];
const p3idx = (arr, v) => { const i = arr.indexOf(v); return i < 0 ? 99 : i; };

/* 互认摄（与页1 SHE_ALLY 同）：江宕/梗曾 ×2，止蟹/遇流效/果假 ×1 */
const P3_SHE_ALLY = {
  江: { 宕: 2 }, 宕: { 江: 2 },
  梗: { 曾: 2 }, 曾: { 梗: 2 },
  止: { 蟹: 1 }, 蟹: { 止: 1 },
  遇: { 流: 1, 效: 1 }, 流: { 遇: 1, 效: 1 }, 效: { 遇: 1, 流: 1 },
  果: { 假: 1 }, 假: { 果: 1 },
};

const P3 = {
  method: "trad",        // trad | msoeg（方法口径）
  zhuangToEr: false,     // 庄组一律归二等（分组口径选项）
  charGrp: {},           // 字级改组：字 → 组名（只影响该字的统计归属，不改整个韵母）
  manualStatus: {},      // 字 → 手填音韻地位（判定表未收录时）
  manualYmInfo: {},      // 手填地位产生的韵母 → 单元信息
  unit: "yunci",         // yunci（韵次：相邻相押）| yunzu（韵组：段内任意两韵脚）
  rowMode: "group",      // group（行=韵部）| yunmu（行=韵母）
  ymMode: "cq",          // 韵部分组口径：cq=切韵韵母组（默认）| yin=按拟音
  yinEra: "切韵",        // 按拟音口径的拟音时代：切韵|盛唐|韵图|北宋|金蒙
  xifen: false,          // 细分：最小标签按「介音+韵母」拆（C̙aˤn 这种，2026-12-16）
  fhk: false,            // 分开合口：切韵口径下小标签加 开/合 后缀（寒开、麻二合，2026-12-16）
  gran: "deng",          // 已取消（保留字段不生效）：韵部粒度固定为「韵+等」
  src: "",               // 数据来源：p1 | text | manual
  segs: [],              // [{title, items:[{ch, ym}]}]
  manual: null,          // 手动输入表：{groups:[{name, z, zManual, cells:[互押/自押韵次]}]}
  manualMode: false,     // 手动输表模式（右上角勾选；进入后只留方法口径+输入表+结果）
  /* 矩阵显示参数（手动调节；字号/行高/列宽默认值＝2026-11-30 版式） */
  view: { fs: 16, padY: 5, padX: 9, cellW: 52, width: 0, height: 0 },
  showRel: false,         // 矩阵「相对字频」列（默认关闭，勾选后才计算；手动输表模式不适用）
  groups: [],            // [{name, items:[韵母]}]
  pool: [],              // 未分组韵母（有序）
  stats: null,
  ymOrder: [],
  ymInfo: {},
  unitOrder: [],
  unitInfo: {},
  charMap: null,
  mfaByPos: null,        // 音韻地位 → M法地位（M 法链接用）
  mfaNo: null,           // M法地位 → 最小小韻號（排序用）
  mfaMeta: null,         // M法地位 → {yun,deng,zu}（映射到页3韵母组用）
  _dragFrom: undefined,

  /* ---------- 取数 ---------- */
  fromP1(silent){
    if (typeof P1 === "undefined" || !P1.state || !P1.state.results ||
        !P1.state.results.length){
      if (!silent) toast("页1还没有处理结果：请先到页1「开始处理」");
      return false;
    }
    const segs = P1.exportSegs();
    if (!segs.length){ if (!silent) toast("页1当前筛选下没有韵段"); return false; }
    /* 页1 同步重建时保留「仅本段」改组：按 bi+字 记住旧 it.grp */
    const keepGrp = new Map();
    (this.segs || []).forEach((s, i) => {
      const bi = this.segsMeta && this.segsMeta[i] ? this.segsMeta[i].bi : i;
      s.items.forEach(it => {
        if (it.grp) keepGrp.set(bi + String.fromCharCode(0) + it.ch, it.grp);
      });
    });
    this.segsMeta = P1.exportSegsMeta();
    this.segs = segs.map((items, i) => ({
      title: "段" + (i + 1),
      items: items.map(it => ({
        ch: it.ch,
        ym: it.ym ? this.normYm(it.ym) : this.ymFromMark(it.val),
        mark: it.val || "",
        pos: it.pos || ""
      }))
    }));
    this.segs.forEach((s, i) => {
      const bi = this.segsMeta && this.segsMeta[i] ? this.segsMeta[i].bi : i;
      s.items.forEach(it => {
        const g = keepGrp.get(bi + String.fromCharCode(0) + it.ch);
        if (g) it.grp = g;
      });
    });
    this.segs.forEach(s => s.items.forEach(it => {
      if (!this.manualStatus[it.ch]) return;
      const c = this.manualCand(it.ch);
      if (!c) return;
      it.ym = c.ym; it.yun = c.yun; it.deng = c.deng; it.zu = c.zu;
      it.pos = c.pos; it.mark = "";
    }));
    this.src = "p1";
    this.afterData();
    return true;
  },

  /* 解析韵段文本：支持「字[韻+等+聲]」与「字(音韻地位)」标识；
     无标识时按段内同类韵打分（次优先常见音）。 */
  fromText(text){
    const segs = [];
    for (const raw of text.split(/\r\n|\r|\n/)){
      /* 去掉圆括号内的普通注音/说明；字(音韻地位) 是预置读音，保留 */
      const line = raw.replace(/[（(]([^）)]*)[）)]/g, (m, c) =>
        parseStatus(c.trim()) ? m : "").trim();
      if (!line) continue;
      const items = [];
      const re = /([\u3400-\u9fff\uf900-\ufaff])(?:\[([^\[\]]*)\])?(?:\(([^()]*)\))?/g;
      let m;
      const rawItems = [];
      while ((m = re.exec(line))){
        rawItems.push({ ch: m[1], mark: (m[2] || "").trim(),
                        pos: (m[3] || "").trim() });
      }
      if (!rawItems.length) continue;
      /* 段内消歧：多音字取「段内支持数」最高的读音（同段韵脚同韵部）；
         逐字仍可在韵段明细里再改 */
      this.resolveSeg(rawItems).forEach(it => items.push(it));
      segs.push({ title: line.slice(0, 24), items });
    }
    if (!segs.length){ toast("没有解析到韵段（每行至少一个汉字）"); return false; }
    this.segs = segs;
    this.src = "text";
    this.afterData();
    return true;
  },

  /* 韵母归一（与页2 同口径）：只有 東/庚/麻/歌 多等韵带切韵等，其余只按韵目 */
  normYm(ym){
    if (!ym) return "";
    const y = ym[0], deng = ym.slice(1);
    if (y === "麻" && deng === "四") return "麻三";   // 用户指定：爹的麻四视同麻三
    const allow = P3_NORM_YM_DENG[y];
    return allow ? ym : y;
  },

  lookupYm(ch){
    const l = this.lookupCands(ch);
    if (!l.length) return "";
    const c = l[0];
    return this.unitKey(c.yun, c.deng, c.zu);
  },

  /* 段内读音消歧（跟韵段）：与页1 同一套打分——
     候选判定值段内支持×100 + 候选韵母支持×5 + 候选本摄支持×3 + 互认摄支持 */
  resolveSeg(raw){
    const cands = raw.map(it => {
      if (this.manualStatus && this.manualStatus[it.ch]){
        const c = this.manualCand(it.ch);
        if (c) return [c];
      }
      if (it.pos){
        const p = parseStatus(it.pos);
        if (p)
          return [{ ym: this.normYm(p.ym + p.dj), pan: "", pos: it.pos, she: "",
                    yun: p.ym, deng: p.dj, zu: "", mark: it.pos }];
      }
      if (it.mark && it.mark.length >= 2){
        const p = parseStatus(it.mark);
        if (p)
          return [{ ym: this.normYm(p.ym + p.dj), pan: "", pos: it.mark, she: "",
                    yun: p.ym, deng: p.dj, zu: "", mark: it.mark }];
        return [{ ym: this.normYm(it.mark.slice(0, -1)), pan: "", she: "", mark: it.mark,
                  yun: "", deng: "", zu: "" }];
      }
      return this.lookupCands(it.ch).map(c => ({
        ym: this.unitKey(c.yun, c.deng, c.zu),
        pan: c.pan || "", pos: c.pos || "", she: c.she || "",
        yun: c.yun, deng: c.deng, zu: c.zu }));
    });
    const chosen = cands.map(l => l[0] || null);
    const cnt = {}, rcnt = {}, scnt = {};
    chosen.forEach(cd => {
      if (!cd) return;
      if (cd.pan) cnt[cd.pan] = (cnt[cd.pan] || 0) + 1;
      if (cd.ym) rcnt[cd.ym] = (rcnt[cd.ym] || 0) + 1;
      if (cd.she) scnt[cd.she] = (scnt[cd.she] || 0) + 1;
    });
    return raw.map((it, i) => {
      const list = cands[i];
      if (!list.length) return { ch: it.ch, ym: "" };
      const self = chosen[i];
      const fixed = !!(it.mark && it.mark.length >= 2) || !!(self && self.manual);
      if (!fixed && list.length > 1 && self){
        cnt[self.pan] = Math.max(0, (cnt[self.pan] || 0) - 1);
        rcnt[self.ym] = Math.max(0, (rcnt[self.ym] || 0) - 1);
        scnt[self.she] = Math.max(0, (scnt[self.she] || 0) - 1);
        let best = self, bs = -1;
        list.forEach(cd => {
          const ally = P3_SHE_ALLY[cd.she] || {};
          let a = 0;
          Object.keys(ally).forEach(k => { a += (scnt[k] || 0) * ally[k]; });
          const s = (cnt[cd.pan] || 0) * 100 + (rcnt[cd.ym] || 0) * 5 +
            (scnt[cd.she] || 0) * 3 + a;
          if (s > bs){ bs = s; best = cd; }
        });
        if (best && bs <= 0){
          const cc = c.candidates.find(x => x.common);
          if (cc) best = cc;
        }
        cnt[self.pan] = (cnt[self.pan] || 0) + 1;
        rcnt[self.ym] = (rcnt[self.ym] || 0) + 1;
        scnt[self.she] = (scnt[self.she] || 0) + 1;
        return { ch: it.ch, ym: best.ym, yun: best.yun, deng: best.deng, zu: best.zu,
                 pos: best.pos || "", mark: it.mark || "" };
      }
      return { ch: it.ch, ym: self ? self.ym : "",
               yun: self ? self.yun : "", deng: self ? self.deng : "", zu: self ? self.zu : "",
               pos: self ? (self.pos || "") : "", mark: self ? (self.mark || "") : "" };
    });
  },

  /* 候选读音：本字 → 繁体候选 → 异体候选
     注意：判定表同时收了简体形（少数简体字另有一条罕用读音，如「圣」→魂韻），
     故简体字优先取其繁体形的读音，本字读音保留在后面（供改音菜单切换）。 */
  manualCand(ch){
    const s = this.manualStatus && this.manualStatus[ch];
    if (!s) return null;
    const p = parseStatus(s);
    if (!p) return null;
    return { ym: this.normYm(p.ym + p.dj), yun: p.ym, deng: p.dj, zu: "",
             she: "", pan: "", pos: s, manual: true };
  },

  lookupCands(ch){
    if (!this.charMap || !Object.keys(this.charMap).length) this.buildCharMap();
    const own = this.charMap[ch];
    let s2t = [];
    if (typeof P1 !== "undefined"){
      try{
        if (!P1.charMap || !P1.charMap.size) P1.buildS2T();
        s2t = P1.charMap.get(ch) || [];
      }catch(e){ /* 数据未就绪时只按字面匹配 */ }
    }
    if (own && !s2t.length) return own;
    const man = this.manualCand(ch);
    const out = man ? [man] : [];
    const push = list => (list || []).forEach(c => out.push(c));
    s2t.forEach(t => push(this.charMap[t]));
    if (!out.length) this.altChars(ch).forEach(t => push(this.charMap[t]));
    push(own);
    if (man && !out.some(c => c.pos === man.pos)) out.unshift(man);
    const seen = new Set();
    return out.filter(c => {
      const k = (c.ym || "") + "|" + (c.zu || "");
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  },

  altChars(ch){
    const out = [];
    if (typeof P1 !== "undefined"){
      try{
        if (!P1.charMap || !P1.charMap.size) P1.buildS2T();
        (P1.charMap.get(ch) || []).forEach(t => out.push(t));
        P1.charMap.forEach((tards, s) => { if (tards.includes(ch)) out.push(s); });
        if (!P1.yitiziGraph || !P1.yitiziGraph.size) P1.buildYitizi();
        (P1.yitiziGraph.get(ch) || []).forEach(t => out.push(t));
      }catch(e){ /* 数据未就绪时只按字面匹配 */ }
    }
    return out;
  },

  sheOfYm(ym){
    if (!this.unitOrder.length) this.buildUnitIndex();
    const info = this.unitInfo[this.symUnit(ym)] || this.ymInfo[ym];
    return info ? info.she : "";
  },

  /* 读音标识 → 韵母（去声调）：兼容「麻三上」与「[麻三上]」「野[麻三上]」 */
  ymFromMark(mark){
    const s = String(mark || "");
    const m = /\[([^\]]+)\]/.exec(s);
    const t = (m ? m[1] : s).trim();
    return t.length >= 2 ? t.slice(0, -1) : "";
  },

  buildCharMap(){
    const map = {};
    const d = DataHub.get("中古韵字判定表.csv");
    if (d && d.objects){
      d.objects.forEach(o => {
        const ch = (o["字"] || "").trim();
        const yun = (o["韻"] || "").trim();
        const deng = (o["等"] || "").trim();
        const zu = (o["組"] || "").trim();
        if (!ch || !yun) return;
        const list = map[ch] = map[ch] || [];
        const ym = this.normYm(yun + deng);
        if (!list.some(x => x.ym === ym && x.zu === zu)){
          const pos = (o["音韻地位"] || "").trim();
          list.push({ ym, yun, deng, zu,
                      she: (o["攝"] || "").trim(),
                      pan: (o["判定值"] || "").trim(),
                      pos,
                      common: (typeof P1 !== "undefined" && P1.commonReading)
                        ? P1.commonReading(ch) === pos : false });
        }
      });
    }
    this.charMap = map;
  },

  /* 单位口径：韵母单元名＝韵+等（与页2 同口径，多等韵才带等）
     庄组归二等开启时，組=莊的字一律按「韻+二」计（如 陽三莊 → 陽二） */
  unitKey(yun, deng, zu){
    if (!yun) return "";
    if (this.zhuangToEr && zu === "莊") return yun + "二";
    return this.normYm(yun + deng);
  },

  /* ---------- 韵部分组口径：切韵韵母组（默认）/ 按拟音 ---------- */
  /* 拟音索引：按所选时代把「字+音韻地位」映射成去声调的韵母（切韵顺带清 ʔ/h） */
  buildYinIndex(){
    const era = this.yinEra || "切韵";
    if (this._yinIdx && this._yinIdx.era === era) return this._yinIdx;
    const yt = DataHub.get("中古拟音表.csv");
    if (!yt || !yt.objects){
      this._yinIdx = null;
      return null;                     // 数据未就绪：不缓存，下次再试
    }
    const em = new Map();
    yt.objects.forEach(o => em.set(o["字"] + "|" + o["音韻地位"], o));
    const byPos = {}, byMark = {}, byChar = {}, sheCnt = {}, stByMark = {}, stFirst = {};
    const byPosC = {}, byMarkC = {}, byCharC = {}, mdPos = {}, mdByCombo = {}, cUnit = {}, unitCombos = {};
    const jd = DataHub.get("中古韵字判定表.csv");
    ((jd && jd.objects) || []).forEach(o => {
      const ch = o["字"]; if (!ch) return;
      const y = em.get(ch + "|" + o["音韻地位"]);
      let v = y ? (y[era + "韵母"] || "") : "";
      v = v.split(" / ")[0].replace(/（[^）]*）/g, "");   // 两读统一取前者（去括号/地名）
      v = v.replace(/[˥˦˧˨˩]+/g, "");
      if (era === "切韵") v = v.replace(/[ʔh]$/, "");
      if (!v) return;
      const kp = ch + "|" + o["音韻地位"];
      if (!(kp in byPos)) byPos[kp] = v;
      const st = o["音韻地位"] || "";
      const mk = this.sToMark(st);
      if (mk){
        const km = ch + "·" + mk;
        if (!(km in byMark)) byMark[km] = v;
        if (!(km in stByMark)) stByMark[km] = st;
      }
      if (!(ch in stFirst)) stFirst[ch] = st;
      if (!(ch in byChar)) byChar[ch] = v;
      /* 韵母细分：介音 + 韵母 → 组合标签（C̙Vˤ＋an → C̙aˤn） */
      const md = y ? String(y[era + "介音"] || "").trim() : "";
      const cmb = yinComboLabel(md, v);
      if (!(kp in byPosC)) byPosC[kp] = cmb;
      if (!(kp in mdPos)) mdPos[kp] = md;
      if (cmb && !(cmb in cUnit)){
        cUnit[cmb] = v;
        mdByCombo[cmb] = md;
        (unitCombos[v] = unitCombos[v] || []).push(cmb);
      }
      if (mk && !(ch + "·" + mk in byMarkC)) byMarkC[ch + "·" + mk] = cmb;
      if (!(ch in byCharC)) byCharC[ch] = cmb;
      const she = (o["攝"] || "").trim();
      if (she){
        const c = sheCnt[v] = sheCnt[v] || {};
        c[she] = (c[she] || 0) + 1;
      }
    });
    const byShe = {};
    Object.keys(sheCnt).forEach(v => {
      const c = sheCnt[v];
      const best = Object.keys(c).sort((a, b) =>
        (c[b] - c[a]) || (p3idx(P3_SHE_ORDER, a) - p3idx(P3_SHE_ORDER, b)))[0];
      if (best) byShe[v] = best;
    });
    this._yinIdx = { era, byPos, byMark, byChar, byShe, rows: em, stByMark, stFirst,
                    byPosC, byMarkC, byCharC, mdPos, mdByCombo, cUnit, unitCombos };
    return this._yinIdx;
  },
  /* 拟音韵母按切韵韵序比较（找不到映射的排最后） */
    /* 各时代拟音韵母固定排序（表在 utils.js：YIN_ORD_BY_ERA_DEFAULT，五套全量） */
  YIN_ORD_BY_ERA: YIN_ORD_BY_ERA_DEFAULT,
  /* 拟音韵母 → 主「韵目|等|呼|舒入」键（按字行计数取多数；每时代缓存） */
  yinOrdKeyMap(era){
    era = era || this.yinEra || "切韵";
    this._yinOrdCache = this._yinOrdCache || {};
    if (this._yinOrdCache[era]) return this._yinOrdCache[era];
    const yt = DataHub.get("中古拟音表.csv");
    const jd = DataHub.get("中古韵字判定表.csv");
    if (!yt || !yt.objects || !jd || !jd.objects) return null;
    const em = new Map();
    yt.objects.forEach(o => em.set(o["字"] + "|" + o["音韻地位"], o));
    const counts = {}, sheCnt = {};
    jd.objects.forEach(o => {
      const ch = o["字"]; if (!ch) return;
      const y = em.get(ch + "|" + o["音韻地位"]);
      let v = y ? (y[era + "韵母"] || "") : "";
      v = v.split(" / ")[0].replace(/（[^）]*）/g, "");
      v = v.replace(/[˥˦˧˨˩]+/g, "");
      if (era === "切韵") v = v.replace(/[ʔh]$/, "");
      const yun = (o["韻"] || "").trim(), deng = (o["等"] || "").trim();
      if (!v || !yun) return;
      const hu = (o["呼"] || "").trim() || "-";
      const ru = o["聲"] === "入";
      const k = yun + "|" + deng + "|" + hu + "|" + (ru ? "入" : "舒");
      const c = counts[v] = counts[v] || {};
      c[k] = (c[k] || 0) + 1;
      const she = (o["攝"] || "").trim();
      if (she){
        const sc = sheCnt[v] = sheCnt[v] || {};
        sc[she] = (sc[she] || 0) + 1;
      }
    });
    const map = {};
    const HUO = ["開", "-", "合"];
    Object.keys(counts).forEach(v => {
      const c = counts[v];
      const best = Object.keys(c).sort((a, b) => {
        const d = c[b] - c[a];
        if (d) return d;
        const [ya, da, ha, ra] = a.split("|"), [yb, db, hb, rb] = b.split("|");
        const iy = p3idx(P3_YUN_ORDER, ya) - p3idx(P3_YUN_ORDER, yb);
        if (iy) return iy;
        const id = "一二三四".indexOf(da) - "一二三四".indexOf(db);
        if (id) return id;
        const ih = HUO.indexOf(ha) - HUO.indexOf(hb);
        if (ih) return ih;
        return ra === "舒" ? -1 : 1;
      })[0];
      const [yun, deng, hu, ru] = best.split("|");
      const sc = sheCnt[v] || {};
      const she = Object.keys(sc).sort((a, b) =>
        (sc[b] - sc[a]) || (p3idx(P3_SHE_ORDER, a) - p3idx(P3_SHE_ORDER, b)))[0] || "";
      map[v] = { y: p3idx(P3_YUN_ORDER, yun), d: Math.max(0, "一二三四".indexOf(deng)),
                 yun, deng, she, key: yun + "|" + deng + "|" + hu, ru: ru === "入" };
    });
    this._yinOrdCache[era] = map;
    return map;
  },
  /* 由北宋固定序列建立模板：主键/韵等键 → 名次（供其他时代近似排序） */
  yinTemplate(){
    if (this._yinTpl) return this._yinTpl;
    const list = (this.YIN_ORD_BY_ERA || {})["北宋"] || [];
    const km = this.yinOrdKeyMap("北宋") || {};
    const exact = {}, yd = {}, sh = {};
    list.forEach((v, i) => {
      const k = km[v];
      if (!k) return;
      const ru = k.ru ? "入" : "舒";
      const e = k.key + "|" + ru;
      if (!(e in exact)) exact[e] = i;
      const y2 = k.yun + "|" + k.deng + "|" + ru;
      if (!(y2 in yd)) yd[y2] = i;
      if (k.she){
        const s2 = k.she + "|" + ru;
        if (!(s2 in sh)) sh[s2] = i;
      }
    });
    this._yinTpl = { exact, yd, sh };
    return this._yinTpl;
  },
  /* 拟音韵母排序：本时代有固定序列用序列；否则按北宋模板近似，再退回切韵韵序 */
  yinOrdCmp(a, b){
    const era = this.yinEra || "切韵";
    const sa = a, sb = b;
    a = this.symUnit(a); b = this.symUnit(b);
    const list = (this.YIN_ORD_BY_ERA || {})[era] || [];
    const ia = list.indexOf(a), ib = list.indexOf(b);
    if (ia >= 0 || ib >= 0){
      const d = (ia < 0 ? 9999 : ia) - (ib < 0 ? 9999 : ib);
      if (d) return d;
    } else {
      const km = this.yinOrdKeyMap(era) || {};
      const tpl = this.yinTemplate();
      const pos = v => {
        const k = km[v];
        if (!k) return 9999;
        const ru = k.ru ? "入" : "舒";
        const e = k.key + "|" + ru;
        if (e in tpl.exact) return tpl.exact[e];
        const y2 = k.yun + "|" + k.deng + "|" + ru;
        if (y2 in tpl.yd) return tpl.yd[y2];
        if (k.she && ((k.she + "|" + ru) in tpl.sh)) return tpl.sh[k.she + "|" + ru];
        return 9999;
      };
      const d = pos(a) - pos(b);
      if (d) return d;
    }
    const m = this.yinOrdKeyMap(era) || {};
    const A = m[a] || { y: 999, d: 9 }, B = m[b] || { y: 999, d: 9 };
    const d0 = (A.y - B.y) || (A.d - B.d);
    if (d0) return d0;
    if (a !== b) return a < b ? -1 : 1;
    const idx = this.buildYinIndex();
    const ma = (idx && idx.mdByCombo[sa]) || "", mb = (idx && idx.mdByCombo[sb]) || "";
    return this.medialRank(ma) - this.medialRank(mb) || (sa < sb ? -1 : sa > sb ? 1 : 0);
  },
  /* 双读变体选择表：页2/页3 共用，独立于页1（页1 只管音韻地位）；键=字|音韻地位|时代 */
  pickStore(){
    const g = (typeof globalThis !== "undefined") ? globalThis : window;
    g.__YIN_PICKS__ = g.__YIN_PICKS__ || {};
    return g.__YIN_PICKS__;
  },
  /* 变体选择改动后，让页2 立即重绘（不经过页1） */
  syncPickToP2(){
    if (typeof P2Graph !== "undefined" &&
        (P2Graph.autoDone || (P2Graph.nodes && P2Graph.nodes.length))){
      try{ P2Graph.rebuild(); }catch(e){ /* 页2 未就绪时忽略 */ }
    }
  },
  /* 页2 改了变体选择后，本页立即刷新（池/韵段/矩阵） */
  refreshAfterPick(){
    this.syncPool();
    this.renderPool();
    this.renderSegs();
    if (this.stats) this.recompute(); else this.renderMatrix();
  },
  /* 清掉某字的双读变体选择（恢复默认＝取前者） */
  clearYinPick(ch){
    const pre = ch + "|";
    const pst = this.pickStore();
    Object.keys(pst).forEach(k => {
      if (k.indexOf(pre) === 0) delete pst[k];
    });
  },
  /* 韵脚当前读音对应的音韻地位（pos → 读音标记 → 该字首条） */
  yinStatusOf(it){
    const idx = this.buildYinIndex();
    if (!idx || !it) return "";
    const ch = it.ch || "";
    if (it.pos && idx.rows.get(ch + "|" + it.pos)) return it.pos;
    const mark = it.mark || "";
    if (mark && idx.stByMark[ch + "·" + mark]) return idx.stByMark[ch + "·" + mark];
    return idx.stFirst[ch] || it.pos || "";
  },
  /* 某读音在所选时代的全部拟音（全串，含声调；地名以空格显示；用于改读音菜单） */
  yinVariantRaw(ch, status){
    const idx = this.buildYinIndex();
    const era = this.yinEra || "切韵";
    if (!idx) return [];
    const row = idx.rows.get(ch + "|" + status);
    const raw = row ? (row[era + "拟音"] || "") : "";
    if (!raw) return [];
    return raw.split(" / ").map(s => s.replace(/（([^）]*)）/g, " $1").trim());
  },
  /* 某读音的指定变体 → 去声调韵母（与默认「前者」同口径） */
  yinPickValue(ch, status, k){
    const idx = this.buildYinIndex();
    const era = this.yinEra || "切韵";
    if (!idx) return "";
    const row = idx.rows.get(ch + "|" + status);
    if (!row) return "";
    const parts = (row[era + "韵母"] || "").split(" / ");
    let v = parts[k] || parts[0] || "";
    v = v.replace(/（[^）]*）/g, "").replace(/[˥˦˧˨˩]+/g, "");
    if (era === "切韵") v = v.replace(/[ʔh]$/, "");
    return v;
  },
  /* 单个韵脚的「口径单位」：cq 用切韵韵母；yin 用拟音韵母（查不到的退回切韵韵母） */
  yinUnitOf(it){
    const idx = this.buildYinIndex();
    if (!idx || !it) return "";
    const ch = it.ch || "";
    const st = this.yinStatusOf(it);
    if (st){
      const era = this.yinEra || "切韵";
      const pick = this.pickStore()[ch + "|" + st + "|" + era];
      if (pick != null){
        const pv = this.yinPickValue(ch, st, pick);
        if (pv) return this.xifen ? yinComboLabel(idx.mdPos[ch + "|" + st] || "", pv) : pv;
      }
    }
    if (it.pos){
      const kp = ch + "|" + it.pos;
      const v = idx.byPos[kp];
      if (v) return this.xifen ? (idx.byPosC[kp] || v) : v;
    }
    let mark = it.mark || "";
    if (!mark && it.pos) mark = this.sToMark(it.pos);
    if (mark){
      const v = idx.byMark[ch + "·" + mark];
      if (v) return this.xifen ? (idx.byMarkC[ch + "·" + mark] || v) : v;
    }
    const v = (ch && idx.byChar[ch]) || "";
    return v ? (this.xifen ? (idx.byCharC[ch] || v) : v) : "";
  },
  unitOf(it){
    if (!it) return "";
    if (this.ymMode !== "yin"){
      const b = it.ym || "";
      return (this.fhk && b) ? b + this.huSuffix(it) : b;
    }
    const v = this.yinUnitOf(it);
    return v || it.ym || "";
  },
  /* 呼：判定表优先，空呼用拟音介音 w/ɥ 兜底（一次性建表） */
  huByPosMap(){
    if (this._huByPos) return this._huByPos;
    const m = {};
    const d = DataHub.get("中古韵字判定表.csv");
    ((d && d.objects) || []).forEach(o => {
      const p2 = o["音韻地位"]; if (!p2) return;
      if (!(p2 in m)) m[p2] = "";
      if (o["呼"]) m[p2] = o["呼"];
    });
    const yt = DataHub.get("中古拟音表.csv");
    ((yt && yt.objects) || []).forEach(o => {
      const p2 = o["音韻地位"]; if (!p2 || m[p2]) return;
      const md = String(o["切韵介音"] || "") + String(o["北宋介音"] || "");
      m[p2] = /[wɥ]/.test(md) ? "合" : "開";
    });
    this._huByPos = m;
    return m;
  },
  huSuffix(it){
    const pos = this.posOfItem ? this.posOfItem(it) : ((it && it.pos) || "");
    const hu = (pos && this.huByPosMap()[pos]) || "";
    return hu === "合" ? "合" : (hu === "開" ? "开" : "");
  },
  /* 分开合口后的标签 → 基础韵母（「合」韵本身是韵目，需查表确认再剥） */
  cqBase(u){
    const t = String(u || "");
    if (this.fhk && t.length >= 2 && /[开合]$/.test(t)){
      const b = t.slice(0, -1);
      if ((this.unitInfo && this.unitInfo[b]) || (this.ymInfo && this.ymInfo[b])) return b;
    }
    return t;
  },
  /* 一键分组的 items 展开（切韵口径·分开合口） */
  expandCqItems(items){
    if (!this.fhk || this.ymMode === "yin") return items.slice();
    const used = this.usedYms();
    const byBase = {};
    used.forEach(u => {
      const b = this.cqBase(u);
      (byBase[b] = byBase[b] || []).push(u);
    });
    const out = [];
    items.forEach(u => {
      const vs = byBase[this.cqBase(u)] || [];
      if (vs.length) out.push.apply(out, vs.slice().sort());
      else out.push(u);
    });
    return out;
  },
  /* 细分符号（组合标签）→ 韵母；未细分或未收录时原样返回 */
  symUnit(sym){
    if (!sym) return sym;
    if (this.ymMode !== "yin") return this.fhk ? this.cqBase(sym) : sym;
    if (!this.xifen) return sym;
    const idx = this.buildYinIndex();
    return (idx && idx.cUnit[sym]) || sym;
  },
  /* 介音排序（同韵母内） */
  medialRank(md){
    const order = ["CV", "CɹV", "CjV", "CʲV", "CˠV", "CwV", "CəV", "CɹwV", "CʲwV", "CˠwV",
                   "CɥV", "CwVˤ", "CəVˤ", "CəwVˤ", "CVˤ"];
    const i = order.indexOf(md);
    return i < 0 ? 99 : i;
  },
  /* 一键分组的 items 展开：细分时把韵母展开成它在用的组合标签 */
  expandYinItems(items){
    if (!this.xifen || this.ymMode !== "yin") return items.slice();
    const idx = this.buildYinIndex();
    if (!idx) return items.slice();
    const used = this.usedYms();
    const out = [];
    items.forEach(u => {
      const u0 = this.symUnit(u);
      const cs = (idx.unitCombos[u0] || []).filter(c => used.has(c));
      if (cs.length){
        out.push.apply(out, cs.sort((x, y) =>
          this.medialRank(idx.mdByCombo[x] || "") - this.medialRank(idx.mdByCombo[y] || "")));
      } else out.push(u);
    });
    return out;
  },
  /* 拟音/拉丁系取值用与页5一致的衬线 IPA 字体（.yin）；中文韵目/摄名不加 */
  ipaCls(s){
    return /^[\u3400-\u9fff]/.test(s || "") ? "" : " yin";
  },
  /* 当前口径下的单位顺序：cq＝固定韵母序；yin＝韵段首见后按字符序 */
  currentUnitOrder(){
    if (this.ymMode !== "yin"){
      const base = this.unitOrder.length ? this.unitOrder : this.ymOrder;
      if (!this.fhk) return base;
      const used = this.usedYms();
      const bi = new Map(base.map((u, i) => [u, i]));
      return [...used].sort((a, b) => {
        const ua = this.cqBase(a), ub = this.cqBase(b);
        const ia = bi.has(ua) ? bi.get(ua) : 9999, ib = bi.has(ub) ? bi.get(ub) : 9999;
        return (ia - ib) || (a < b ? -1 : a > b ? 1 : 0);
      });
    }
    const seen = new Set(), order = [];
    this.segs.forEach(s => s.items.forEach(it => {
      const u = this.unitOf(it);
      if (u && !seen.has(u)){ seen.add(u); order.push(u); }
    }));
    order.sort((a, b) => this.yinOrdCmp(a, b));
    return order;
  },
  /* M法地位 → 当前口径单位（旧逐地位代表字口径；现 M地位落组改按各字自己的单位，保留备用） */
  metaUnit(meta){
    if (!meta) return "";
    const cq = this.unitKey(meta.yun, meta.deng, meta.zu);
    if (this.ymMode !== "yin") return cq;
    const v = this.yinUnitOf({ ch: meta.ch || "", pos: meta.pos || "" });
    return v || cq;
  },
  /* 切换口径：各自保存分组与字级改组，切回时还原 */
  setYmMode(mode){
    if (mode !== "yin") mode = "cq";
    if (mode === this.ymMode) return;
    this._stash = this._stash || {};
    this._stash[this.ymMode] = { groups: this.groups, charGrp: this.charGrp };
    const kept = this._stash[mode];
    this.ymMode = mode;
    this.groups = (kept && kept.groups) ? kept.groups : [];
    this.charGrp = (kept && kept.charGrp) ? kept.charGrp : {};
    this.segs.forEach(s => s.items.forEach(it => { delete it.grp; }));
    const used = this.usedYms();
    this.groups.forEach(g => { g.items = g.items.filter(y => used.has(y)); });
    this.stats = null;
    this.syncPool();
    this.renderPool();
    this.renderSegs();
    this.renderMatrix();
    toast(mode === "yin"
      ? "韵部分组口径：按拟音（" + (this.yinEra || "切韵") + "）——下方韵母池已换成拟音韵母"
      : "韵部分组口径：按切韵韵母组");
  },
  /* 一键细分：每个「介音+韵母」组合各成一组（需 按拟音 + 韵母细分） */
  splitYinGroups(){
    if (this.ymMode !== "yin" || !this.xifen){
      toast("先在「按拟音韵母分组」下勾「韵母细分」，再点一键细分");
      return;
    }
    const used = this.usedYms();
    if (!used.size){ toast("还没有可分组的韵母：请先取数"); return; }
    this.clearCharGroups();
    this.groups = [...used].sort((a, b) => this.yinOrdCmp(a, b))
      .map(u => ({ name: u, items: [u] }));
    this.syncPool();
    this.renderPool();
    this.refreshAfterGroups();
    toast("已按细分拆成 " + this.groups.length + " 组");
  },
  setFhk(on){
    on = !!on;
    if (on === this.fhk) return;
    this.fhk = on;
    this.groups = [];
    this.clearCharGroups();
    this.stats = null;
    this.syncPool();
    this.renderPool();
    this.renderSegs();
    this.renderMatrix();
    toast(on ? "分开合口：切韵韵母按 开/合 拆开（分组已重置）" : "已关分开合口（分组已重置）");
  },
  setXifen(on){
    on = !!on;
    if (on === this.xifen) return;
    this.xifen = on;
    this.groups = [];
    this.clearCharGroups();
    this.stats = null;
    this.syncPool();
    this.renderPool();
    this.renderSegs();
    this.renderMatrix();
    toast(on
      ? "韵母细分：最小标签按「介音+韵母」拆开（" + (this.yinEra || "切韵") + "）——分组已重置"
      : "韵母细分已关：恢复按韵母分组（分组已重置）");
  },
  setYinEra(era){
    if (!era || era === this.yinEra) return;
    this.yinEra = era;
    this._yinIdx = null;
    this.groups = [];
    this.clearCharGroups();
    this.stats = null;
    this.syncPool();
    this.renderPool();
    this.renderSegs();
    this.renderMatrix();
    toast("拟音时代：" + era + "（拟音韵母分组已重置）");
  },

  /* 重新计算各字韵母单元（切换「庄组归二等」时用），然后重建索引与分组 */
  reunit(){
    const had = !!this.stats;
    this.segs.forEach(s => s.items.forEach(it => {
      if (it.yun){
        it.ym = this.unitKey(it.yun, it.deng, it.zu);
        return;
      }
      /* 页1 来源没有存 yun/deng/zu：按当前单元回查候选，补齐后再重算 */
      const l = this.lookupCands(it.ch) || [];
      const cur = it.ym || "";
      const hit = l.find(c => this.normYm(c.yun + c.deng) === cur) || l[0];
      if (hit){
        it.yun = hit.yun; it.deng = hit.deng; it.zu = hit.zu;
        it.pos = hit.pos || it.pos || "";
        it.ym = this.unitKey(it.yun, it.deng, it.zu);
      }
    }));
    this.unitOrder = [];
    this.buildUnitIndex();
    this.afterData();
    if (had) this.recompute();
  },

  /* 单位索引（固定顺序：摄→韵目→等） */
  buildUnitIndex(){
    const order = [], info = {}, seen = new Set();
    const d = DataHub.get("中古韵字判定表.csv");
    if (d && d.objects){
      d.objects.forEach(o => {
        const yun = (o["韻"] || "").trim();
        if (!yun) return;
        const deng = (o["等"] || "").trim();
        const zu = (o["組"] || "").trim();
        const u = this.unitKey(yun, deng, zu);
        if (!u || seen.has(u)) return;
        seen.add(u);
        const no = parseInt(o["小韻號"], 10);
        const effDeng = (this.zhuangToEr && zu === "莊") ? "二" :
          (yun === "麻" && deng === "四" ? "三" : deng);
        info[u] = { yun, deng: effDeng, zu, she: (o["攝"] || "").trim(),
                    no: isFinite(no) ? no : 9999,
                    dengOrder: "一二三四".indexOf(effDeng) };
        order.push(u);
      });
    }
    order.sort((a, b) => {
      const A = info[a], B = info[b];
      const da = "一二三四".indexOf(A.deng), db = "一二三四".indexOf(B.deng);
      return (p3idx(P3_SHE_ORDER, A.she) - p3idx(P3_SHE_ORDER, B.she)) ||
             ((da < 0 ? 9 : da) - (db < 0 ? 9 : db)) ||
             (p3idx(P3_YUN_ORDER, A.yun) - p3idx(P3_YUN_ORDER, B.yun));
    });
    Object.keys(this.manualYmInfo || {}).forEach(ym => {
      if (!info[ym]){ info[ym] = this.manualYmInfo[ym]; order.push(ym); }
    });
    this.unitOrder = order;
    this.unitInfo = info;
  },

  /* ---------- 示例 / 多音字改读音 ---------- */
  /* 示例韵段：与页2 同法——先填进粘贴框（便于手动再生成），再取数 */
  async loadExample(build){
    try{
      const text = await fetchText("示例/力导向韵段.txt");
      const ta = document.getElementById("p3-paste");
      if (ta) ta.value = text;
      if (build && this.fromText(text)) toast("已载入示例：" + this.segs.length + " 段");
    }catch(e){ if (build) toast("示例载入失败：" + humanFetchError(e)); }
  },

  /* 载入手动示例：传统法 / M 法，示例只含代号，不含具体名称 */
  async loadManualExample(msoeg){
    const file = "示例/手动示例.txt";
    try{
      const text = await fetchText(file);
      const all = JSON.parse(text);
      const data = all[msoeg ? "msoeg" : "traditional"] || all;
      this.manual = {
        groups: (data.groups || []).map((g, i) => ({
          name: g.name || this.cnNum(i + 1),
          z: Number(g.z) || 0,
          zManual: g.zManual !== false,
          cells: (data.cells && data.cells[i] ? data.cells[i] : []).map(x => Number(x) || 0)
        })),
        units: (data.units || []).map(u => ({
          gi: Math.max(0, (parseInt(u[0], 10) || 1) - 1),
          sum: Number(u[1]) || 0,
          sumsq: Number(u[2]) || 0
        })),
        process: [], chars: []
      };
      this.manualMode = true;
      this.method = msoeg ? "msoeg" : "trad";
      const mm = document.getElementById("p3-manual-mode");
      if (mm) mm.checked = true;
      const mr = document.querySelector('input[name="p3-method"][value="' +
        this.method + '"]');
      if (mr) mr.checked = true;
      this.stats = null;
      this.applyManualMode();
      if (msoeg) this.computeManualMsoeg();
      else this.computeManual();
      toast(msoeg ? "已载入手动 M 法示例（韵部分组 1..K，M式地位 1..M）"
                  : "已载入手动传统法示例");
    }catch(e){
      toast("手动示例载入失败：" + humanFetchError(e));
    }
  },

  isPolyChar(ch){
    if (typeof P1 === "undefined") return false;
    try{ const j = P1.judgeChar(ch); return !!j && j.status === "poly"; }
    catch(e){ return false; }
  },

  renderSegs(){
    const host = document.getElementById("p3-seglist");
    if (!host) return;
    if (!this.segs.length){
      host.innerHTML = '<div class="mount-note">尚未取数：从页1取结果，或载入示例/粘贴韵段。</div>';
      return;
    }
    host.innerHTML =
      '<div class="mount-note" style="margin:0 0 6px">单击字＝改读音（浅红＝未定读音，单击人工赋值；金色边框＋右上红点＝多音字）· 双击字＝看所在韵段 · 右击字＝把该字韵母移到组（需已建组）。</div>' +
      this.segs.map((s, si) =>
      '<div class="p3-seg-line"><span class="p3-segno">' + (si + 1) + "</span>" +
      s.items.map(it => {
        const poly = this.isPolyChar(it.ch);
        const miss = !it.ym;
        const u = this.ymMode === "yin" ? this.yinUnitOf(it) : "";
        const tip = (miss ? "未定值：单击人工赋值"
          : (poly ? "多音" : (it.ch + "：" + (it.mark || it.ym)))) +
          (u ? "（拟音 " + u + "）" : "");
        return '<span class="chip p3-ch' + (miss ? " p3-miss" : "") +
          (poly ? " p3-poly poly-dot" : "") +
          (this.highlightCh && it.ch === this.highlightCh ? " p3-hl" : "") + '" data-si="' + si +
          '" data-ch="' + esc(it.ch) + '" title="' +
          esc(tip) + '">' +
          esc(it.ch) + (it.mark ? '<i class="p3-mk">' + esc(it.mark) + "</i>" : "") + "</span>";
      }).join("") + "</div>").join("");
  },

  /* 音韻地位串 → 读音标识（与页1/页2 同规则：多等韵带等） */
  sToMark(s){
    const p = parseStatus(s || "");
    if (!p) return "";
    if (p.ym === "麻" && p.dj === "四") p.dj = "三";   // 爹的麻四视同麻三
    const allow = (typeof P1 !== "undefined" && P1.NORM_YM_DENG) ? P1.NORM_YM_DENG[p.ym] : null;
    return allow ? p.ym + p.dj + p.tone : p.ym + p.tone;
  },

  showReadMenu(ch, ev, si){
    if (typeof P1 === "undefined"){ toast("页1脚本未加载"); return; }
    const j = P1.judgeChar(ch);
    const cands = (j.candidates || []).filter(c => c.s);
    if (this.manualStatus[ch] || !cands.length || j.status === "missing"){
      this.showManualMenu(ch, ev, si);
      return;
    }
    if (cands.length === 1 && j.status !== "poly"){
      const vs = this.yinVariantRaw(ch, cands[0].s);
      if (vs.length < 2){
        toast("「" + ch + "」只有一种读音：" + P1.polyOptionLabel(cands[0]));
        return;
      }
    }
    const item = this.segs.flatMap(s => s.items).find(x => x.ch === ch);
    const curMark = item ? (item.mark || item.ym || "") : "";
    const era = this.yinEra || "切韵";
    const curSt = item ? this.yinStatusOf(item) : "";
    const curPick = curSt ? this.pickStore()[ch + "|" + curSt + "|" + era] : undefined;
    const optRows = [];
    cands.forEach(c => {
      const vs = this.yinVariantRaw(ch, c.s);
      const stMatch = curSt ? c.s === curSt : this.sToMark(c.s) === curMark;
      if (!vs.length){
        optRows.push({ v: c.s, k: null, label: P1.polyOptionLabel(c),
          sel: stMatch && curPick == null });
        return;
      }
      vs.forEach((raw, k) => {
        const inner = (c.s || "") + (c.via ? "，读同" + c.via : "") + "，" + raw;
        optRows.push({ v: c.s + "|" + k, k,
          label: c.v + "（" + inner + "）",
          sel: stMatch && (curPick == null ? k === 0 : curPick === k) });
      });
    });
    if (optRows.length && !optRows.some(o => o.sel)) optRows[0].sel = true;
    const curRaw = (curSt && curPick != null)
      ? (this.yinVariantRaw(ch, curSt)[curPick] || "") : "";
    const host = document.getElementById("p3-seglist");
    const old = document.getElementById("p3-ctxmenu");
    if (old) old.remove();
    const menu = document.createElement("div");
    menu.id = "p3-ctxmenu";
    menu.style.cssText = "position:absolute;z-index:20;background:#fffdf6;border:1px solid #d8d2c4;" +
      "border-radius:6px;padding:12px 14px;box-shadow:0 3px 14px rgba(0,0,0,.18);" +
      "font-size:15px;line-height:1.8;min-width:260px";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.appendChild(menu);
    const rect = host.getBoundingClientRect();
    menu.style.left = Math.max(0, Math.min(ev.clientX - rect.left + 8, rect.width - 290)) + "px";
    menu.style.top = (ev.clientY - rect.top + 8) + "px";
    menu.innerHTML =
      '<div style="font-weight:bold;margin-bottom:6px">字「' + esc(ch) + "」改读音" +
      (curMark ? ' <span class="mount-note">当前：' + esc(curMark) +
        (curRaw ? "（" + esc(curRaw) + "）" : "") + "</span>" : "") +
      ' <button id="p3-ctx-close" style="float:right;border:none;background:none;cursor:pointer;font-size:16px;line-height:1">✕</button></div>' +
      '修改为：<select id="p3-ctx-read" style="min-width:220px">' +
      optRows.map(o => '<option value="' + esc(o.v) + '"' +
        (o.sel ? " selected" : "") + ">" + esc(o.label) + "</option>").join("") +
      "</select>" +
      '<div class="opt-row" style="margin-top:6px">生效范围：' +
      '<label><input type="radio" name="p3-rscope" value="all" checked> 全部韵段中的该字</label>' +
      '<label><input type="radio" name="p3-rscope" value="seg"> 仅本段</label></div>' +
      '<div class="btn-row" style="margin-top:8px"><button id="p3-ctx-ok">确定修改</button>' +
      '<button id="p3-ctx-reset">恢复默认</button>' +
      '<button id="p3-ctx-gloss">释义</button>' +
      '<button id="p3-ctx-cancel">取消</button></div>' +
      '<div class="mount-note" style="margin-top:4px">' +
      "改后回写来源（页1 或粘贴框）；页2 有相同韵段时一并同步。拟音按当前时代：" + esc(era) + "。</div>";
    menu.querySelector("#p3-ctx-close").onclick = () => menu.remove();
    menu.querySelector("#p3-ctx-gloss").onclick = ev => showGlossPopup(ch, ev);
    menu.querySelector("#p3-ctx-cancel").onclick = () => menu.remove();
    const scopeOf = () => {
      const el = menu.querySelector('input[name="p3-rscope"]:checked');
      return el ? el.value : "all";
    };
    menu.querySelector("#p3-ctx-reset").onclick = () => {
      const scope = scopeOf();
      menu.remove();
      this.resetReadingOf(ch, scope, si);
    };
    menu.querySelector("#p3-ctx-ok").onclick = () => {
      const raw = menu.querySelector("#p3-ctx-read").value;
      let s = raw, pick = null;
      const bar = raw.lastIndexOf("|");
      if (bar > 0 && /^\d+$/.test(raw.slice(bar + 1))){
        s = raw.slice(0, bar);
        pick = parseInt(raw.slice(bar + 1), 10);
      }
      const scope = scopeOf();
      menu.remove();
      this.applyReadingChange(ch, s, scope, si, pick);
    };
  },

  showManualMenu(ch, ev, si){
    const host = document.getElementById("p3-seglist");
    const old = document.getElementById("p3-ctxmenu");
    if (old) old.remove();
    const menu = document.createElement("div");
    menu.id = "p3-ctxmenu";
    menu.style.cssText = "position:absolute;z-index:20;background:#fffdf6;border:1px solid #d8d2c4;" +
      "border-radius:6px;padding:12px 14px;box-shadow:0 3px 14px rgba(0,0,0,.18);" +
      "font-size:15px;line-height:1.8;min-width:280px";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.appendChild(menu);
    const rect = host.getBoundingClientRect();
    menu.style.left = Math.max(0, Math.min(ev.clientX - rect.left + 8, rect.width - 310)) + "px";
    menu.style.top = (ev.clientY - rect.top + 8) + "px";
    menu.innerHTML =
      '<div style="font-weight:bold;margin-bottom:6px">字「' + esc(ch) + "」人工赋音韻地位" +
      ' <button id="p3-man-close" style="float:right;border:none;background:none;cursor:pointer;font-size:16px;line-height:1">✕</button></div>' +
      '<input id="p3-man-status" style="width:230px;height:30px;padding:3px 6px;border:1px solid var(--line);border-radius:4px;background:#fffdf6;font-size:15px" placeholder="如 端一東平" value="' +
      esc(this.manualStatus[ch] || "") + '">' +
      '<div class="opt-row" style="margin-top:6px">生效范围：' +
      '<label><input type="radio" name="p3-mscope" value="all" checked> 全部韵段中的该字</label>' +
      '<label><input type="radio" name="p3-mscope" value="seg"> 仅本段</label></div>' +
      '<div class="btn-row" style="margin-top:8px"><button id="p3-man-ok">确定赋值</button>' +
      '<button id="p3-man-clear">清除</button><button id="p3-man-cancel">取消</button></div>' +
      '<div class="mount-note" style="margin-top:4px">手填只影响页3当前数据，不写入 CSV。</div>';
    const scopeOf = () => {
      const el = menu.querySelector('input[name="p3-mscope"]:checked');
      return el ? el.value : "all";
    };
    menu.querySelector("#p3-man-close").onclick = () => menu.remove();
    menu.querySelector("#p3-man-cancel").onclick = () => menu.remove();
    menu.querySelector("#p3-man-clear").onclick = () => {
      const scope = scopeOf();
      menu.remove();
      this.applyManualStatus(ch, "", scope, si);
    };
    menu.querySelector("#p3-man-ok").onclick = () => {
      const raw = menu.querySelector("#p3-man-status").value.trim();
      if (!raw){ toast("请填写，或点「清除」"); return; }
      /* 默认直接填音韻地位（如 端一東平）；也兼容旧的 字(音韻地位) 写法 */
      let v = "";
      if (parseStatus(raw)) v = raw;
      else {
        const m = raw.match(/^[\u3400-\u9fff]?\s*[\(\[（【](.+)[\)\]）】]$/);
        if (m) v = m[1].trim();
      }
      if (!v || !parseStatus(v)){
        toast("音韻地位格式无法解析，如 端一東平"); return;
      }
      const scope = scopeOf();
      menu.remove();
      this.applyManualStatus(ch, v, scope, si);
    };
  },

  applyManualStatus(ch, status, scope, si){
    const had = !!this.stats;
    const items = [];
    this.segs.forEach((seg, i) => {
      if (scope === "seg" && i !== si) return;
      seg.items.forEach(it => { if (it.ch === ch) items.push(it); });
    });
    if (!items.length){ toast("未找到该字"); return; }
    if (status){
      const p = parseStatus(status);
      const ym = this.normYm(p.ym + p.dj);
      if (!this.unitOrder.length) this.buildUnitIndex();
      this.manualStatus[ch] = status;
      if (!this.unitInfo[ym]){
        const info = { yun: p.ym, deng: p.dj, zu: "", she: "", no: 99999,
                       dengOrder: "一二三四".indexOf(p.dj) };
        this.manualYmInfo[ym] = info;
        this.unitOrder.push(ym);
        this.unitInfo[ym] = info;
      }
      items.forEach(it => {
        it.ym = ym; it.yun = p.ym; it.deng = p.dj; it.zu = "";
        it.pos = status; it.mark = "";
      });
      toast("已给「" + ch + "」赋音：" + status);
    } else {
      delete this.manualStatus[ch];
      const cand = this.lookupCands(ch)[0];
      items.forEach(it => {
        it.ym = cand ? cand.ym : "";
        it.yun = cand ? cand.yun : "";
        it.deng = cand ? cand.deng : "";
        it.zu = cand ? cand.zu : "";
        it.pos = cand ? (cand.pos || "") : "";
        it.mark = "";
      });
      toast("已清除「" + ch + "」的手填音");
    }
    this.stats = null;
    this.afterData();
    if (had) this.recompute();
  },

  /* 页1 改了读音：文本来源的页3 按相同韵段整段同步 */
  applyExternalSegments(segs){
    if (this.src === "p1" || !this.segs || !this.segs.length || !segs || !segs.length) return;
    const byText = new Map();
    segs.forEach(seg => byText.set(seg.map(it => it.ch).join(""), seg));
    let n = 0;
    this.segs.forEach(seg => {
      const src = byText.get(seg.items.map(it => it.ch).join(""));
      if (!src) return;
      seg.items.forEach((it, i) => {
        const s = src[i];
        if (!s || s.ch !== it.ch || (!s.pos && !s.val)) return;
        const p = parseStatus(s.pos || "");
        if (p){
          it.ym = this.normYm(p.ym + p.dj); it.yun = p.ym; it.deng = p.dj; it.zu = "";
          it.pos = s.pos;
        }
        it.mark = s.val || (p ? this.sToMark(s.pos) : it.mark || "");
        n++;
      });
    });
    if (!n) return;
    const had = !!this.stats;
    this.stats = null;
    this.renderSegs();
    if (had) this.recompute(); else this.renderMatrix();
    const ta = document.getElementById("p3-paste");
    if (ta){
      ta.value = this.segs.map(seg =>
        seg.items.map(it => it.ch + (it.mark ? "[" + it.mark + "]" : "")).join("")).join("\n");
    }
  },

  /* 页2 改了读音：只同步两边都有的相同韵段 */
  applyExternalReading(texts, ch, s){
    if (this.src === "p1" || !this.segs || !this.segs.length || !texts || !texts.length) return;
    const p = parseStatus(s);
    if (!p) return;
    const mark = this.sToMark(s), ym = this.normYm(p.ym + p.dj), set = new Set(texts);
    let n = 0;
    this.segs.forEach(seg => {
      if (!set.has(seg.items.map(it => it.ch).join(""))) return;
      seg.items.forEach(it => {
        if (it.ch === ch){
          it.ym = ym; it.yun = p.ym; it.deng = p.dj; it.zu = "";
          it.pos = s; it.mark = mark; n++;
        }
      });
    });
    if (!n) return;
    const had = !!this.stats;
    this.stats = null;
    this.renderSegs();
    if (had) this.recompute(); else this.renderMatrix();
    const ta = document.getElementById("p3-paste");
    if (ta){
      ta.value = this.segs.map(seg =>
        seg.items.map(it => it.ch + (it.mark ? "[" + it.mark + "]" : "")).join("")).join("\n");
    }
  },

  applyReadingChange(ch, s, scope, si, pick){
    const mark = this.sToMark(s);
    if (!mark){ toast("读音解析失败"); return; }
    const ym = mark.slice(0, -1);          // 多等韵 ym+dj+tone / 普通 ym+tone
    const era = this.yinEra || "切韵";
    if (pick != null) this.pickStore()[ch + "|" + s + "|" + era] = pick;
    if (this.src === "p1" && typeof P1 !== "undefined" && P1.state.results){
      let n = 0;
      const bi = (scope === "seg" && this.segsMeta && this.segsMeta[si])
        ? this.segsMeta[si].bi : null;
      P1.state.results.forEach(r => r.chars.forEach(c => {
        if (c.ch !== ch || c.status !== "poly") return;
        if (!(bi == null || r.bi === bi)) return;
        /* 只切双读变体（地位没变）不进页1；地位变了才写 polyChoices */
        const eff = P1.state.polyChoices[c.key] || c.chosenKey || "";
        if (eff === s) return;
        P1.state.polyChoices[c.key] = s; n++;
      }));
      if (!n){
        /* 单读字没有可改的地位：只切双读变体，重取即可生效 */
        if (pick != null){
          this.fromP1(true);
          this.syncPickToP2();
          toast("已把「" + ch + "」的" + era + "拟音选为 " +
            (this.yinVariantRaw(ch, s)[pick] || "") + "（页1/页2/页3 同步）");
          return;
        }
        toast("页1 中没有可改的该字读音"); return;
      }
      P1.recompute();          // 页1 重渲染（筛选自动生效）
      this.fromP1(true);       // 页3 重新取数（保留分组与口径）
      if (typeof P2Graph !== "undefined" && (P2Graph.autoDone || (P2Graph.nodes && P2Graph.nodes.length))){
        try{ P2Graph.buildFromP1(); }catch(e){ /* 页2 未挂载时忽略 */ }
      }
      toast("已把「" + ch + "」改为 " + mark + "（页1/页2/页3 同步）");
    } else {
      let n = 0;
      const p = parseStatus(s);
      const texts = [];
      this.segs.forEach((seg, i) => {
        if (scope === "seg" && i !== si) return;
        let hit = false;
        seg.items.forEach(it => {
          if (it.ch === ch){
            it.ym = ym; it.mark = mark; it.pos = s; hit = true;
            if (p){ it.yun = p.ym; it.deng = p.dj; it.zu = ""; }
            n++;
          }
        });
        if (hit) texts.push(seg.items.map(it => it.ch).join(""));
      });
      if (!n){ toast("未找到该字"); return; }
      const had = !!this.stats;
      this.stats = null;
      this.renderSegs();
      if (had) this.recompute(); else this.renderMatrix();
      const ta = document.getElementById("p3-paste");
      if (ta){
        ta.value = this.segs.map(seg =>
          seg.items.map(it => it.ch + (it.mark ? "[" + it.mark + "]" : "")).join("")).join("\n");
      }
      if (typeof P2Graph !== "undefined" && P2Graph.segsData){
        try{ P2Graph.applyExternalReading(texts, ch, s); }catch(e){ /* 页2 未就绪时忽略 */ }
      }
      toast("已把「" + ch + "」改为 " + mark + "（本页粘贴数据，" + n + " 处）");
    }
  },

  /* ---------- 悬浮面板：韵段清单 / 选字改组 ---------- */
  popup(title, bodyHtml, ev){
    const old = document.getElementById("p3-popmenu");
    if (old) old.remove();
    const menu = document.createElement("div");
    menu.id = "p3-popmenu";
    menu.style.cssText = "position:fixed;z-index:60;background:#fffdf6;border:1px solid #d8d2c4;" +
      "border-radius:8px;padding:12px 14px;box-shadow:0 4px 18px rgba(0,0,0,.2);font-size:15px;" +
      "line-height:1.7;max-width:min(560px,90vw);max-height:60vh;overflow:auto";
    menu.innerHTML = '<div style="font-weight:bold;margin-bottom:6px">' + title +
      ' <button id="p3-pop-close" style="float:right;border:none;background:none;cursor:pointer;font-size:16px">✕</button></div>' +
      bodyHtml;
    document.body.appendChild(menu);
    menu.style.left = Math.max(8, Math.min((ev && ev.clientX) || 200,
      window.innerWidth - (menu.offsetWidth + 24))) + "px";
    menu.style.top = Math.max(8, Math.min((ev && ev.clientY) || 120,
      window.innerHeight - (menu.offsetHeight + 24))) + "px";
    menu.querySelector("#p3-pop-close").onclick = () => menu.remove();
    return menu;
  },

  segLine(h){
    return '<div style="margin:3px 0"><b>段' + h.no + "</b>　" +
      esc(h.s.items.map(it => it.ch + (it.mark ? "[" + it.mark + "]" : "")).join("")) + "</div>";
  },

  /* 双击字：看它出现在哪些韵段 */
  showSegsOfChar(ch, ev){
    const hits = [];
    this.segs.forEach((s, i) => {
      if (s.items.some(it => it.ch === ch)) hits.push({ no: i + 1, s });
    });
    if (!hits.length){ toast("没有含「" + ch + "」的韵段"); return; }
    const on = this.highlightCh === ch;
    const menu = this.popup('字「' + esc(ch) + "」所在韵段（" + hits.length + "）",
      hits.map(h => this.segLine(h)).join("") +
      '<div class="btn-row" style="margin-top:8px"><button id="p3-hl-toggle" class="btn-primary">' +
      (on ? "取消高亮" : "把所有韵段中的「" + esc(ch) + "」涂成浅红") + "</button></div>", ev);
    const btn = menu.querySelector("#p3-hl-toggle");
    if (btn) btn.onclick = () => {
      this.highlightCh = on ? "" : ch;
      menu.remove();
      this.renderSegs();
      toast(on ? "已取消高亮" : "已把全部「" + ch + "」涂成浅红");
    };
  },

  /* 右击交点格：看 A 组与 B 组通押的全部韵段 */
  showPairSegs(ri, ci, ev){
    const st = this.stats;
    if (!st) return;
    if (st.manual){ toast("手动输入模式没有韵段数据"); return; }
    const A = st.rows[ri].items;
    const inA = y => A.indexOf(y) >= 0;
    if (ri === ci){
      /* 对角＝自押：韵次口径＝相邻两韵脚都在本组；韵组口径＝段内本组韵脚 ≥2 个 */
      const hits = [];
      this.segs.forEach((s, i) => {
        const ys = s.items.map(it => this.unitOf(it));
        let hit = false;
        if (this.unit === "yunzu"){
          hit = ys.filter(y => y && inA(y)).length >= 2;
        } else {
          for (let j = 0; j < ys.length - 1 && !hit; j++){
            const a = ys[j], b = ys[j + 1];
            if (a && b && inA(a) && inA(b)) hit = true;
          }
        }
        if (hit) hits.push({ no: i + 1, s });
      });
      const name = st.rows[ri].name;
      if (!hits.length){ toast(name + "：没有自押的韵段"); return; }
      this.popup(name + " 自押韵段（" + hits.length + "）",
        hits.map(h => this.segLine(h)).join(""), ev);
      return;
    }
    const B = st.cols[ci].items;
    const inB = y => B.indexOf(y) >= 0;
    const hits = [];
    this.segs.forEach((s, i) => {
      const ys = s.items.map(it => this.unitOf(it));
      let hit = false;
      if (this.unit === "yunzu"){
        hit = ys.some(inA) && ys.some(inB);
      } else {
        for (let j = 0; j < ys.length - 1 && !hit; j++){
          const a = ys[j], b = ys[j + 1];
          if (!a || !b) continue;
          if ((inA(a) && inB(b)) || (inB(a) && inA(b))) hit = true;
        }
      }
      if (hit) hits.push({ no: i + 1, s });
    });
    const name = st.rows[ri].name + " × " + st.cols[ci].name;
    if (!hits.length){ toast(name + "：没有通押的韵段"); return; }
    this.popup(name + " 通押韵段（" + hits.length + "）",
      hits.map(h => this.segLine(h)).join(""), ev);
  },

  /* 右击字：只改「这一个字」的组（字级改组，不动整个韵母） */
  showGroupMenu(ch, ev, si){
    if (this.src === "manual"){ toast("手动输入模式没有韵段，无法按字改组"); return; }
    if (!this.groups.length){ toast("先在「三、计算口径」里建好组（一键分组或添加组）"); return; }
    const item = this.segs.flatMap(s => s.items).find(x => x.ch === ch);
    if (!item){ toast("未找到该字"); return; }
    const y = this.unitOf(item) || "";
    const segItem = (si != null && this.segs[si])
      ? this.segs[si].items.find(x => x.ch === ch) : null;
    const cur = (segItem && segItem.grp) || this.charGrp[ch] || "";
    const gname = y ? this.groups.find(g => g.items.indexOf(y) >= 0) : null;
    const old = document.getElementById("p3-popmenu");
    if (old) old.remove();
    const menu = document.createElement("div");
    menu.id = "p3-popmenu";
    menu.style.cssText = "position:fixed;z-index:60;background:#fffdf6;border:1px solid #d8d2c4;" +
      "border-radius:8px;padding:12px 14px;box-shadow:0 4px 18px rgba(0,0,0,.2);font-size:15px;" +
      "line-height:1.7;max-width:min(520px,90vw);max-height:60vh;overflow:auto";
    /* 双层：先按摄归类，点摄展开再点组（Windows 右键式） */
    const cats = [];
    this.groups.forEach(g => {
      const u0g = g.items[0] ? this.symUnit(g.items[0]) : "";
      const info = (u0g && (this.unitInfo[u0g] || this.ymInfo[g.items[0]])) || {};
      const cname = this.ymMode === "yin" ? "韵部" : (info.she || "其他");
      let box = cats.find(x => x.name === cname);
      if (!box){ box = { name: cname, list: [] }; cats.push(box); }
      box.list.push(g.name);
    });
    if (this.ymMode !== "yin")
      cats.sort((a, b) => p3idx(P3_SHE_ORDER, a.name) - p3idx(P3_SHE_ORDER, b.name));
    const defName = gname ? gname.name : "未分组";
    menu.innerHTML =
      '<div style="font-weight:bold;margin-bottom:6px">字「' + esc(ch) + "」（韵母 " +
      (this.ipaCls(y) ? '<span class="yin">' + esc(y || "未定") + "</span>" : esc(y || "未定")) +
      "）改组" +
      ' <button id="p3-pop-close" style="float:right;border:none;background:none;cursor:pointer;font-size:16px;line-height:1">✕</button></div>' +
      '<div class="mount-note" style="margin:0 0 6px">先点摄 → 再点组；当前：' +
      esc(cur || "按韵母默认（" + defName + "）") + "</div>" +
      cats.map((c, ci) =>
        '<div class="p3-cat">' +
        '<button class="p3-catbtn" data-ci="' + ci + '">▸ ' + esc(c.name) + "</button>" +
        '<div class="p3-catlist" data-ci="' + ci + '" style="display:none">' +
        c.list.map(n => '<button class="p3-gpick" data-g="' + esc(n) + '">' + esc(n) + "</button>").join("") +
        "</div></div>").join("") +
      '<div class="opt-row" style="margin-top:6px">生效范围：' +
      '<label><input type="radio" name="p3-gscope" value="all" checked> 全部韵段中的该字</label>' +
      '<label><input type="radio" name="p3-gscope" value="seg"> 仅本段</label></div>' +
      '<div class="btn-row" style="margin-top:8px"><button id="p3-gok" class="btn-primary">确定修改</button>' +
      '<button id="p3-grst">恢复默认</button><button id="p3-gcancel">取消</button></div>' +
      '<div class="mount-note" style="margin-top:4px">只改本字在统计中的归属（同一韵母的其他字不变）；未定韵母也可先归组，按组参加统计（组内占位）；人工赋音后按读音细化。</div>';
    document.body.appendChild(menu);
    menu.style.left = Math.max(8, Math.min((ev && ev.clientX) || 200,
      window.innerWidth - (menu.offsetWidth + 24))) + "px";
    menu.style.top = Math.max(8, Math.min((ev && ev.clientY) || 120,
      window.innerHeight - (menu.offsetHeight + 24))) + "px";
    let picked = cur;
    menu.querySelectorAll(".p3-catbtn").forEach(b =>
      b.onclick = () => {
        const ci = b.dataset.ci;
        const list = menu.querySelector('.p3-catlist[data-ci="' + ci + '"]');
        const open = list.style.display !== "none";
        menu.querySelectorAll(".p3-catlist").forEach(x => { x.style.display = "none"; });
        menu.querySelectorAll(".p3-catbtn").forEach(x => { x.textContent = x.textContent.replace("▾", "▸"); });
        if (!open){
          list.style.display = "";
          b.textContent = b.textContent.replace("▸", "▾");
        }
      });
    menu.querySelectorAll(".p3-gpick").forEach(b => {
      if (b.dataset.g === cur) b.classList.add("on");
      b.onclick = () => {
        menu.querySelectorAll(".p3-gpick").forEach(x => x.classList.remove("on"));
        b.classList.add("on");
        picked = b.dataset.g;
      };
    });
    menu.querySelector("#p3-pop-close").onclick = () => menu.remove();
    menu.querySelector("#p3-gcancel").onclick = () => menu.remove();
    const gscopeOf = () => {
      const el = menu.querySelector('input[name="p3-gscope"]:checked');
      return el ? el.value : "all";
    };
    menu.querySelector("#p3-gok").onclick = () => {
      const v = picked;
      const scope = gscopeOf();
      menu.remove();
      this.applyGroupChange(ch, v, scope, si);
      toast(v ? "「" + ch + "」已改到组「" + v + "」" + (scope === "seg" ? "（仅本段）" : "（全部韵段）")
              : "「" + ch + "」已恢复默认分组");
    };
    menu.querySelector("#p3-grst").onclick = () => {
      const scope = gscopeOf();
      menu.remove();
      this.applyGroupChange(ch, "", scope, si);
      toast("「" + ch + "」已恢复默认分组");
    };
  },

  /* 字级改组：scope=all 全部韵段中的该字；scope=seg 仅本段那一个字 */
  applyGroupChange(ch, gname, scope, si){
    if (scope === "seg"){
      const seg = this.segs[si];
      if (seg) seg.items.forEach(it => {
        if (it.ch !== ch) return;
        if (gname) it.grp = gname; else delete it.grp;
      });
    } else {
      if (gname) this.charGrp[ch] = gname; else delete this.charGrp[ch];
      this.segs.forEach(s => s.items.forEach(it => {
        if (it.ch === ch) delete it.grp;
      }));
    }
    const had = !!this.stats;
    this.stats = null;
    if (had) this.recompute(); else this.renderMatrix();
  },

  /* 恢复某字的默认读音（页1 来源：清掉该字的多音选择；文本来源：按判定表重新消歧） */
  resetReadingOf(ch, scope, si){
    const hadPick = Object.keys(this.pickStore()).some(k => k.indexOf(ch + "|") === 0);
    this.clearYinPick(ch);
    if (this.src === "p1" && typeof P1 !== "undefined" && P1.state && P1.state.results){
      let n = 0;
      const bi = (scope === "seg" && this.segsMeta && this.segsMeta[si])
        ? this.segsMeta[si].bi : null;
      P1.state.results.forEach(r => r.chars.forEach(c => {
        if (c.ch === ch && P1.state.polyChoices[c.key] !== undefined &&
            (bi == null || r.bi === bi)){
          delete P1.state.polyChoices[c.key]; n++;
        }
      }));
      if (!n){
        if (hadPick){
          this.fromP1(true);
          this.syncPickToP2();
          toast("「" + ch + "」已恢复默认拟音（取前者）");
          return;
        }
        toast("「" + ch + "」没有改过的读音"); return;
      }
      P1.recompute();
      this.fromP1(true);
      if (typeof P2Graph !== "undefined" && (P2Graph.autoDone || (P2Graph.nodes && P2Graph.nodes.length))){
        try{ P2Graph.buildFromP1(); }catch(e){ /* 页2 未挂载时忽略 */ }
      }
      toast("「" + ch + "」已恢复默认读音");
    } else {
      let n = 0;
      this.segs.forEach((s, si2) => {
        if (scope === "seg" && si2 !== si) return;
        const raw = s.items.map(it => ({ ch: it.ch, mark: "" }));
        const res = this.resolveSeg(raw);
        s.items.forEach((it, i) => {
          if (it.ch === ch){
            it.ym = res[i].ym; it.mark = "";
            it.yun = res[i].yun; it.deng = res[i].deng; it.zu = res[i].zu;
            it.pos = res[i].pos || "";
            n++;
          }
        });
      });
      if (!n){ toast("没有找到该字"); return; }
      this.stats = null;
      this.renderSegs();
      this.renderMatrix();
      if (typeof P2Graph !== "undefined" && P2Graph.src !== "p1"){
        const texts = [];
        let st = null;
        this.segs.forEach((s2, i2) => {
          if (scope === "seg" && i2 !== si) return;
          const hit = s2.items.find(it => it.ch === ch);
          if (hit){ texts.push(s2.items.map(it => it.ch).join("")); st = st || hit; }
        });
        if (st && st.pos) P2Graph.applyExternalReading(texts, ch, st.pos);
      }
      toast("「" + ch + "」已恢复默认读音");
    }
  },

  /* 总体一键恢复 */
  resetAllReadings(){
    const pst = this.pickStore();
    Object.keys(pst).forEach(k => { delete pst[k]; });
    if (this.src === "p1" && typeof P1 !== "undefined" && P1.state){
      P1.state.polyChoices = {};
      P1.recompute();
      this.fromP1(true);
      if (typeof P2Graph !== "undefined" && (P2Graph.autoDone || (P2Graph.nodes && P2Graph.nodes.length))){
        try{ P2Graph.buildFromP1(); }catch(e){ /* 页2 未挂载时忽略 */ }
      }
    } else {
      this.segs.forEach(s => {
        const raw = s.items.map(it => ({ ch: it.ch, mark: "" }));
        const res = this.resolveSeg(raw);
        s.items.forEach((it, i) => {
          it.ym = res[i].ym; it.mark = "";
          it.yun = res[i].yun; it.deng = res[i].deng; it.zu = res[i].zu;
          it.pos = res[i].pos || "";
        });
      });
      this.afterData();
    }
    if (this.stats) this.recompute();
    if (this.src !== "p1") this.syncPickToP2();
    toast("已一键恢复默认读音");
  },
  resetAllGroups(){
    this.charGrp = {};
    this.segs.forEach(s => s.items.forEach(it => { delete it.grp; }));
    this.stats = null;
    this.renderMatrix();
    toast("已一键恢复默认分组（字级改组已全部清除）");
  },

  buildYmIndex(){
    const order = [], info = {};
    const d = DataHub.get("中古音韵地位表.csv");
    if (d && d.objects){
      d.objects.forEach(o => {
        const yun = (o["韻"] || "").trim();
        const deng = (o["等"] || "").trim();
        if (!yun) return;
        const ym = this.normYm(yun + deng);
        if (info[ym]) return;
        const no = parseInt(o["小韻號"], 10);
        info[ym] = { yun, deng, she: (o["攝"] || "").trim(),
                     no: isFinite(no) ? no : 9999,
                     dengOrder: "一二三四".indexOf(deng) };
        order.push(ym);
      });
    }
    order.sort((a, b) => {
      const A = info[a], B = info[b];
      if (A.no !== B.no) return A.no - B.no;
      return A.dengOrder - B.dengOrder;
    });
    this.ymOrder = order;
    this.ymInfo = info;
  },

  /* 切换单位粒度已取消（韵部粒度不开放）；改粒度入口一并删除 */

  afterData(){
    if (!this.ymOrder.length) this.buildYmIndex();
    if (!this.unitOrder.length) this.buildUnitIndex();
    const used = this.usedYms();
    this.groups.forEach(g => g.items = g.items.filter(y => used.has(y)));
    this.syncPool();
    this.stats = null;
    this.renderPool();
    this.renderSegs();
    this.renderMatrix();
  },

  /* 重算未分组池：只留「韵段里出现、但没进任何组」的韵母 */
  syncPool(){
    const used = this.usedYms();
    const assigned = new Set();
    this.groups.forEach(g => g.items.forEach(y => assigned.add(y)));
    const order = this.currentUnitOrder();
    this.pool = order.filter(y => used.has(y) && !assigned.has(y));
  },

  /* 组的排序键：先摄（合并组按前者：江宕→江、止蟹→止、梗曾→梗），再等（一二三四），再韵目 */
  groupSheIdx(g){
    if (g.name.indexOf("江宕") === 0) return p3idx(P3_SHE_ORDER, "江");
    if (g.name.indexOf("止蟹") === 0) return p3idx(P3_SHE_ORDER, "止");
    if (g.name.indexOf("梗曾") === 0) return p3idx(P3_SHE_ORDER, "梗");
    const u0g = g.items[0] ? this.symUnit(g.items[0]) : "";
    const info = (u0g && (this.unitInfo[u0g] || this.ymInfo[g.items[0]])) || {};
    return p3idx(P3_SHE_ORDER, info.she);
  },
  sortGroups(){
    if (this.ymMode === "yin"){
      const order = this.currentUnitOrder();
      const idx = new Map(order.map((u, i) => [u, i]));
      const sheIdx = name => {
        if (name.indexOf("江宕") === 0) return p3idx(P3_SHE_ORDER, "江");
        if (name.indexOf("止蟹") === 0) return p3idx(P3_SHE_ORDER, "止");
        if (name.indexOf("梗曾") === 0) return p3idx(P3_SHE_ORDER, "梗");
        return p3idx(P3_SHE_ORDER, name);
      };
      const keyOf = g => {
        const si = sheIdx(g.name || "");
        if (si < 99) return si;                   // 按摄分组：按摄序
        const i = idx.get(g.items[0] || "");
        return 1000 + (i == null ? 9999 : i);     // 按韵母分组：按韵母首见序
      };
      this.groups.sort((a, b) => keyOf(a) - keyOf(b));
      return;
    }
    const keyOf = (g) => {
      const u0g = g.items[0] ? this.symUnit(g.items[0]) : "";
      const info = (u0g && (this.unitInfo[u0g] || this.ymInfo[g.items[0]])) || {};
      const d = "一二三四".indexOf(info.deng);
      return [this.groupSheIdx(g), d < 0 ? 9 : d, p3idx(P3_YUN_ORDER, info.yun)];
    };
    this.groups.sort((a, b) => {
      const ka = keyOf(a), kb = keyOf(b);
      return (ka[0] - kb[0]) || (ka[1] - kb[1]) || (ka[2] - kb[2]);
    });
  },

  /* 只设了组、没有读音的字：用组内占位单元计入字次与连边 */
  missUnit(g){ return String.fromCharCode(0) + "miss" + String.fromCharCode(0) + g; },

  /* 字级改组的“哨兵韵母”：某字的韵母在统计里并入指定组 */
  effUnit(y, ch, it){
    const g = (it && it.grp) || (this.charGrp || {})[ch];
    if (!y) return g ? this.missUnit(g) : "";
    return g ? y + "\u0000" + g : y;
  },
  overrideUnits(gname){
    const out = new Set();
    this.segs.forEach(s => s.items.forEach(it => {
      if (!it.ch || ((it.grp || this.charGrp[it.ch] || "") !== gname)) return;
      const u = this.unitOf(it);
      out.add(u ? u + "\u0000" + gname : this.missUnit(gname));
    }));
    return Array.from(out);
  },
  hasOverrides(gname){
    return this.segs.some(s => s.items.some(it =>
      it.ch && ((it.grp || (this.charGrp[it.ch] || "")) === gname)));
  },

  /* 清空所有字级/段级改组 */
  clearCharGroups(){
    this.charGrp = {};
    this.segs.forEach(s => s.items.forEach(it => { delete it.grp; }));
  },

  /* 组改名后，字级/段级改组里的旧组名跟着改；否则旧覆盖会成为无主哨兵，统计漏字 */
  remapGroupName(oldName, newName){
    if (!oldName || oldName === newName) return;
    Object.keys(this.charGrp || {}).forEach(ch => {
      if (this.charGrp[ch] === oldName) this.charGrp[ch] = newName;
    });
    this.segs.forEach(s => s.items.forEach(it => {
      if (it.grp === oldName) it.grp = newName;
    }));
  },

  /* 组被删除时，清掉落在这个组上的字级/段级改组 */
  dropGroupName(name){
    Object.keys(this.charGrp || {}).forEach(ch => {
      if (this.charGrp[ch] === name) delete this.charGrp[ch];
    });
    this.segs.forEach(s => s.items.forEach(it => {
      if (it.grp === name) delete it.grp;
    }));
  },

  /* 分组结构变化后：有结果就按当前方法重算，否则只重绘 */
  refreshAfterGroups(){
    const had = !!this.stats;
    this.stats = null;
    if (had) this.recompute(); else this.renderMatrix();
  },

  /* ---------- 分组（韵部） ---------- */
  addGroup(){ this.groups.push({ name: "组" + (this.groups.length + 1), items: [] }); this.renderPool(); },
  /* 重置分组：全部组清空、韵母回到未分组；字级改组一并清除 */
  resetGroups(){
    this.groups = [];
    this.clearCharGroups();
    this.syncPool();
    this.stats = null;
    this.renderPool();
    this.renderMatrix();
    toast("已重置分组：全部韵母回到未分组（字级改组已清除）");
  },
  usedYms(){
    const used = new Set();
    this.segs.forEach(s => s.items.forEach(it => {
      const u = this.unitOf(it);
      if (u) used.add(u);
    }));
    return used;
  },

  /* 一键按韵+等分组：每个韵母单元一组（麻二/麻三分开） */
  presetYunGroups(){
    if (!this.unitOrder.length) this.buildUnitIndex();
    const used = this.usedYms();
    if (!used.size){ toast("还没有可分组的韵母：请先取数"); return; }
    if (this.ymMode === "yin" && this.xifen){
      /* 韵母细分：组名仍按韵母，组内是该韵母在用的组合标签 */
      const idx = this.buildYinIndex();
      const ord = (this.YIN_ORD_BY_ERA || {})[this.yinEra || "切韵"] || [];
      const units = ord.concat(Object.keys((idx && idx.unitCombos) || {}))
        .filter((u, i, arr) => arr.indexOf(u) === i)
        .filter(u => ((idx && idx.unitCombos[u]) || []).some(c => used.has(c)));
      this.clearCharGroups();
      this.groups = units.map(u => ({ name: u, items: this.expandYinItems([u]) }));
      this.sortGroups();
      this.syncPool();
      this.renderPool();
      this.refreshAfterGroups();
      return;
    }
    this.clearCharGroups();
    if (this.fhk && this.ymMode !== "yin"){
      const ord = this.unitOrder.length ? this.unitOrder : this.ymOrder;
      const byBase = {};
      used.forEach(u => { const b = this.cqBase(u); (byBase[b] = byBase[b] || []).push(u); });
      this.groups = ord.filter(b => byBase[b])
        .map(b => ({ name: b, items: byBase[b].slice().sort() }));
      this.sortGroups();
      this.syncPool();
      this.renderPool();
      this.refreshAfterGroups();
      return;
    }
    this.groups = this.currentUnitOrder()
      .filter(y => used.has(y)).map(y => ({ name: y, items: [y] }));
    this.sortGroups();
    this.syncPool();
    this.renderPool();
    this.refreshAfterGroups();
  },

  /* 一键按摄+等分组：同一摄内按切韵等再分（组名＝摄+等）；mergeClose 时 江宕/止蟹/梗曾 合并 */
  presetSheDengGroups(mergeClose){
    if (!this.unitOrder.length) this.buildUnitIndex();
    const used = this.usedYms();
    if (!used.size){ toast("还没有可分组的韵母：请先取数"); return; }
    const mergeMap = mergeClose
      ? { 江: "江宕", 宕: "江宕", 止: "止蟹", 蟹: "止蟹", 梗: "梗曾", 曾: "梗曾" } : null;
    const usedBase = new Set();
    used.forEach(u => usedBase.add(this.cqBase(u)));
    const byKey = {};
    this.unitOrder.forEach(y => {
      if (!usedBase.has(y)) return;
      const info = this.unitInfo[y] || {};
      if (!info.she) return;
      const she = (mergeMap && mergeMap[info.she]) || info.she;
      const key = she + (info.deng || "");
      (byKey[key] = byKey[key] || []).push(y);
    });
    this.clearCharGroups();
    this.groups = Object.keys(byKey).map(k => ({ name: k, items: this.expandCqItems(byKey[k]) }));
    this.sortGroups();
    this.syncPool();
    this.renderPool();
    this.refreshAfterGroups();
  },
  /* 拟音口径一键按摄分组：拟音韵母按其主摄归组（不按等再分）；mergeClose 合并江宕/止蟹/梗曾 */
  presetYinSheGroups(mergeClose){
    const idx = this.buildYinIndex();
    if (!idx || !idx.byShe){ toast("拟音数据未就绪"); return; }
    const used = this.usedYms();
    if (!used.size){ toast("还没有可分组的韵母：请先取数"); return; }
    const mergeMap = mergeClose
      ? { 江: "江宕", 宕: "江宕", 止: "止蟹", 蟹: "止蟹", 梗: "梗曾", 曾: "梗曾" } : null;
    const byKey = {};
    used.forEach(v => {
      const she = idx.byShe[this.symUnit(v)];
      if (!she) return;
      const key = (mergeMap && mergeMap[she]) || she;
      (byKey[key] = byKey[key] || []).push(v);
    });
    this.clearCharGroups();
    this.groups = Object.keys(byKey).map(k => ({
      name: k,
      items: this.expandYinItems(byKey[k].sort((a, b) => this.yinOrdCmp(a, b)))
    }));
    this.sortGroups();
    this.syncPool();
    this.renderPool();
    this.refreshAfterGroups();
  },
  moveYm(y, from, to){
    if (from === to) return;
    if (from !== "-1"){
      const g = this.groups[parseInt(from, 10)];
      if (!g) return;
      const i = g.items.indexOf(y);
      if (i < 0) return;
      g.items.splice(i, 1);
    }
    if (to !== "-1"){
      const g = this.groups[parseInt(to, 10)];
      if (g) g.items.push(y);
    }
    this.syncPool();
    this.renderPool();
    this.refreshAfterGroups();
  },

  /* 把某韵母整体移到指定组（-1＝未分组） */
  moveUnitToGroup(y, gi){
    this.groups.forEach(g => {
      const i = g.items.indexOf(y);
      if (i >= 0) g.items.splice(i, 1);
    });
    if (gi >= 0 && this.groups[gi]) this.groups[gi].items.push(y);
    this.syncPool();
    this.renderPool();
    this.refreshAfterGroups();
  },

  /* 按当前方法口径重算：传统法走 compute，msoeg 法走 computeMsoeg */
  recompute(){
    if (this.method === "msoeg") this.computeMsoeg();
    else this.compute();
  },

  /* 拖动组框/行头调整列/行顺序：有结果时重算（矩阵的行列顺序取自计算时的快照） */
  moveGroup(from, to){
    if (this.src === "manual"){ toast("手动模式：请直接在输入表里调整顺序"); return; }
    if (from === to || !this.groups[from] || !this.groups[to]) return;
    const g = this.groups.splice(from, 1)[0];
    this.groups.splice(to, 0, g);
    this.renderPool();
    if (this.stats) this.recompute();
    else this.renderMatrix();
  },

  /* ---------- 统计核心 ---------- */
  /* 返回 { self:{}, mutual:{}, z:{} } —— 韵母层统计 */
  collect(){
    const self = {}, mutual = {}, z = {};
    const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
    this.segs.forEach(s => {
      const ys = s.items.map(it => this.effUnit(this.unitOf(it), it.ch, it));
      const k = ys.length;
      if (this.unit === "yunzu"){
        /* 韵组：段内任意两韵脚互为一次相押；字次按韵组计（每组 2 字次） */
        for (let a = 0; a < k; a++){
          if (!ys[a]) continue;
          for (let b = a + 1; b < k; b++){
            if (!ys[b]) continue;
            if (ys[a] === ys[b]){
              bump(self, ys[a]); z[ys[a]] = (z[ys[a]] || 0) + 2;
            } else{
              const key = ys[a] < ys[b] ? ys[a] + "|" + ys[b] : ys[b] + "|" + ys[a];
              bump(mutual, key);
              z[ys[a]] = (z[ys[a]] || 0) + 1;
              z[ys[b]] = (z[ys[b]] || 0) + 1;
            }
          }
        }
      } else {
        /* 字次：首尾各 1、中间各 2（与 Excel COUNTIF 双窗同口径）；未知韵母的字不计 */
        ys.forEach((y, j) => {
          if (!y) return;
          const w = j === 0 || j === k - 1 ? 1 : 2;
          z[y] = (z[y] || 0) + w;
        });
        /* 韵次：相邻两韵脚相押一次 */
        for (let a = 0; a < k - 1; a++){
          const x = ys[a], y = ys[a + 1];
          if (!x || !y) continue;                    // 未知韵母 → 断开，不跨空相押
          if (x === y) bump(self, x);
          else{
            const key = x < y ? x + "|" + y : y + "|" + x;
            bump(mutual, key);
          }
        }
      }
    });
    return { self, mutual, z };
  },

  /* ---------- M 法重建 · 第一步：段内链接（内部中间结果，不显示） ----------
     每个韵脚取 M法地位（摄+韵系+式组+韵图等+开合唇），相邻模式只连相邻两字，
     韵组模式段内两两相连；链接方向按字序（前|后）。 */
  buildMfaIndex(){
    if (this.mfaByPos) return;
    const pos = DataHub.get("中古音韵地位表.csv");
    const jud = DataHub.get("中古韵字判定表.csv");
    const byNo = {};
    (pos && pos.objects || []).forEach(o => {
      const no = (o["小韻號"] || "").trim();
      const m = (o["M法地位"] || "").trim();
      if (no && m) byNo[no] = m;
    });
    const map = {}, noMap = {}, metaMap = {};
    (jud && jud.objects || []).forEach(o => {
      const no = (o["小韻號"] || "").trim();
      const p = (o["音韻地位"] || "").trim();
      const m = byNo[no];
      if (!p || !m) return;
      if (!map[p]) map[p] = m;
      const n = parseInt(no, 10);
      if (isFinite(n) && (!(m in noMap) || n < noMap[m])) noMap[m] = n;
      if (!metaMap[m]) metaMap[m] = {
        yun: (o["韻"] || "").trim(),
        deng: (o["等"] || "").trim(),
        zu: (o["組"] || "").trim(),
        pos: p,
        ch: (o["字"] || "").trim()
      };
    });
    if (Object.keys(map).length){          // 空表不缓存（数据未就绪）
      this.mfaByPos = map;
      this.mfaNo = noMap;
      this.mfaMeta = metaMap;
    }
  },

  posOfItem(it){
    if (it.pos) return it.pos;
    if (typeof P1 !== "undefined" && it.ch){
      try{
        const j = P1.judgeChar(it.ch);
        const cands = (j && j.candidates || []).filter(c => c.s);
        if (cands.length){
          if (it.mark){
            const hit = cands.find(c => this.sToMark(c.s) === it.mark);
            if (hit) return hit.s;
          }
          if (it.ym){
            const hit = cands.find(c => this.sToMark(c.s).slice(0, -1) === it.ym);
            if (hit) return hit.s;
          }
          return cands[0].s;
        }
      }catch(e){ /* 页1 未加载时按未定处理 */ }
    }
    return "";
  },

  mfaOf(it){
    this.buildMfaIndex();
    const p = this.posOfItem(it);
    if (!p) return "";
    return this.mfaByPos[p] || "";
  },

  /* 一个韵段 → 链接串数组；unit=yunci 相邻，unit=yunzu 两两。
     keys 可传入 mKeyData 产出的临时标签（含 @组名 拆分），不传则用纯 M地位。 */
  mLinks(seg, keys){
    const lab = keys || seg.items.map(it => this.mfaOf(it));
    const out = [];
    if (this.unit === "yunzu"){
      for (let i = 0; i < lab.length; i++)
        for (let j = i + 1; j < lab.length; j++)
          if (lab[i] && lab[j]) out.push(lab[i] + "|" + lab[j]);
    } else {
      for (let i = 0; i + 1 < lab.length; i++)
        if (lab[i] && lab[i + 1]) out.push(lab[i] + "|" + lab[i + 1]);
    }
    return out;
  },

  /* ---------- M 法重建 · 计算准备（照 2.2押韵AQ.xlsx 的 列表/字频/分组） ----------
     列表：M地位 × M地位 的有向计数矩阵，格值＝「行|列」在全部韵段链接中出现的次数。
     字频：按当前统计口径加权——韵次：段首/段尾各 1、中间各 2；
           韵组：段内每字计 (段长−1)。按字逐个累加，再按临时标签归集：
           字次和＝Σ成员字字次；平方和＝Σ成员字 字次²（同一 M地位内逐字平方后相加）。
           全表总计再对各行求和。
     分组：临时标签 × 页3分组 的 0/1 矩阵——组包含该 M地位（M地位 经其韵母落组）记 1。
     拆分：同一 M地位 的不同小韵若被字级改组拖到不同组，运行时把该 M地位拆成
           「M地位@组名」多个临时标签，当作彼此不同的地位；绝不写入 CSV。 */
  mKeyData(){
    this.buildMfaIndex();
    const groups = this.groups || [];
    const rows = this.segs.map(s => s.items.map(it => {
      const L = this.mfaOf(it);
      if (!L) return { L: "", gi: -1, gname: "", key: "" };
      /* M地位落组：按该字本次读音的当前口径单位（韵母/拟音）查所在组；
         该字单位缺失/未入组时，再退回按 M地位代表字查（兼容旧行为）。
         同一 M地位的分处不同组 → 由下面的 byL/split 逻辑自动裂成多个临时标签 */
      const ym = this.unitOf(it);
      let gi = -1;
      if (ym) gi = groups.findIndex(g => g.items.indexOf(ym) >= 0);
      if (gi < 0){
        const meta = this.mfaMeta && this.mfaMeta[L];
        const mYm = meta ? this.metaUnit(meta) : "";
        if (mYm) gi = groups.findIndex(g => g.items.indexOf(mYm) >= 0);
      }
      const ov = it.grp || (this.charGrp || {})[it.ch] || "";
      if (ov){
        const oi = groups.findIndex(g => (g.name || "") === ov);
        if (oi >= 0) gi = oi;
      }
      return { L, gi, gname: gi >= 0 ? (groups[gi].name || "组" + (gi + 1)) : "", key: L };
    }));
    const byL = {};
    rows.forEach(row => row.forEach(o => {
      if (!o.L) return;
      (byL[o.L] = byL[o.L] || new Set()).add(o.gi);
    }));
    const split = {};
    Object.keys(byL).forEach(L => { split[L] = byL[L].size > 1; });
    rows.forEach(row => row.forEach(o => {
      if (!o.L) return;
      o.key = split[o.L]
        ? o.L + "@" + (o.gi >= 0 ? o.gname : "未分组")
        : o.L;
    }));
    const keyGroup = {}, labels = [], seen = new Set();
    rows.forEach(row => row.forEach(o => {
      if (!o.key || seen.has(o.key)) return;
      seen.add(o.key);
      labels.push(o.key);
      keyGroup[o.key] = o.gi;
    }));
    const no = this.mfaNo || {};
    labels.sort((a, b) => {
      const la = a.split("@")[0], lb = b.split("@")[0];
      const na = no[la] == null ? 999999 : no[la];
      const nb = no[lb] == null ? 999999 : no[lb];
      return (na - nb) || (keyGroup[a] - keyGroup[b]) || (a < b ? -1 : a > b ? 1 : 0);
    });
    return { rows, labels, keyGroup, split };
  },

  mLabels(){
    return this.mKeyData().labels;
  },

  mLinksAll(){
    const kd = this.mKeyData();
    return this.segs.map((s, i) => this.mLinks(s, kd.rows[i].map(o => o.key)));
  },

  mList(labels, links){
    if (!labels || !links){
      const kd = this.mKeyData();
      labels = labels || kd.labels;
      links = links || this.segs.map((s, i) => this.mLinks(s, kd.rows[i].map(o => o.key)));
    }
    const idx = new Map(labels.map((l, i) => [l, i]));
    const n = labels.length;
    const matrix = Array.from({ length: n }, () => new Array(n).fill(0));
    let total = 0;
    links.forEach(seg => seg.forEach(s => {
      const k = s.indexOf("|");
      if (k < 0) return;
      const i = idx.get(s.slice(0, k)), j = idx.get(s.slice(k + 1));
      if (i === undefined || j === undefined) return;
      matrix[i][j]++; total++;
    }));
    return { labels, matrix, total };
  },

  mCharFreq(labels, kd){
    if (!labels || !kd){ kd = kd || this.mKeyData(); labels = labels || kd.labels; }
    const count = {}, first = {};
    let seq = 0;
    this.segs.forEach((s, si) => {
      const k = s.items.length;
      s.items.forEach((it, j) => {
        const ch = it.ch;
        if (!ch) return;
        const key = kd.rows[si][j].key;
        if (!key) return;
        const w = this.unit === "yunzu" ? (k - 1) : (j === 0 || j === k - 1 ? 1 : 2);
        const m = count[key] = count[key] || {};
        m[ch] = (m[ch] || 0) + w;
        if (!(ch in first)) first[ch] = seq++;
      });
    });
    return labels.map(L => {
      let sum = 0, sumsq = 0;
      const chars = [];
      const m = count[L] || {};
      Object.keys(m).forEach(ch => {
        const c = m[ch];
        chars.push({ ch, count: c });
        sum += c;
        sumsq += c * c;
      });
      chars.sort((a, b) => b.count - a.count || first[a.ch] - first[b.ch]);
      return { label: L, chars, sum, sumsq };
    });
  },

  mGroupMatrix(labels, kd){
    if (!labels || !kd){ kd = kd || this.mKeyData(); labels = labels || kd.labels; }
    const names = this.groups.map((g, i) => g.name || "组" + (i + 1));
    const matrix = labels.map(L => {
      const gi = kd.keyGroup[L];
      return names.map((_, j) => j === gi ? 1 : 0);
    });
    return { labels, groups: names, matrix };
  },

  mPrepare(){
    const kd = this.mKeyData();
    const labels = kd.labels;
    const links = this.segs.map((s, i) => this.mLinks(s, kd.rows[i].map(o => o.key)));
    const freq = this.mCharFreq(labels, kd);
    return {
      labels, links, keys: kd,
      list: this.mList(labels, links),
      freq,
      freqTotals: {
        sum: freq.reduce((n, r) => n + r.sum, 0),
        sumsq: freq.reduce((n, r) => n + r.sumsq, 0)
      },
      group: this.mGroupMatrix(labels, kd)
    };
  },

  /* ---------- msoeg 法最终量（照 2.2 工作簿 分子/分母/结论；只留结论供矩阵用） ----------
     分子 N = Gᵀ (M + Mᵀ) G：组×组连接数（有向链接先双向化再并组）。
     Z_g = 组内各临时标签 字次和 之和；S_g = 组内各临时标签 平方和 之和
           （标签平方和＝该标签内各字字次² 之和，与 Excel 字频 B 的逐字 SUMSQ 同口径）。
     分母 D_ab = Z_a Z_b (N_aa+N_ab+N_ba+N_bb) / ((Z_a+Z_b)² − S_a − S_b)，分母≤0 取 0。
     结论 R_ab = N_ab / D_ab × 100（D_ab≤0 取 0）。 */
  mFinal(){
    const prep = this.mPrepare();
    const kd = prep.keys;
    const groups = prep.group.groups;
    const n = groups.length;
    const Z = new Array(n).fill(0), S = new Array(n).fill(0);
    prep.labels.forEach((L, i) => {
      const gi = kd.keyGroup[L];
      if (gi < 0) return;
      Z[gi] += prep.freq[i].sum;
      S[gi] += prep.freq[i].sumsq;
    });
    const M = prep.list.matrix, ln = prep.labels.length;
    const N = Array.from({ length: n }, () => new Array(n).fill(0));
    /* N = Gᵀ(M+Mᵀ)G：对 i<j 只取一次 Mij+Mji，并同时写入 N[gi][gj]/N[gj][gi]；
       对角 Mii 的 (M+Mᵀ) 项是 2Mii。不能对全部有序对重复相加。 */
    for (let i = 0; i < ln; i++){
      const gi = kd.keyGroup[prep.labels[i]];
      if (gi < 0) continue;
      N[gi][gi] += 2 * M[i][i];
      for (let j = i + 1; j < ln; j++){
        const gj = kd.keyGroup[prep.labels[j]];
        if (gj < 0) continue;
        const s = M[i][j] + M[j][i];
        if (s){ N[gi][gj] += s; N[gj][gi] += s; }
      }
    }
    const D = Array.from({ length: n }, () => new Array(n).fill(0));
    const R = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let a = 0; a < n; a++){
      for (let b = 0; b < n; b++){
        const za = Z[a], zb = Z[b];
        const base = (za + zb) * (za + zb) - S[a] - S[b];
        let den = 0;
        if (za > 0 && zb > 0 && base > 0){
          const ns = N[a][a] + N[a][b] + N[b][a] + N[b][b];
          den = za * zb * ns / base;
          if (!isFinite(den)) den = 0;
        }
        D[a][b] = den;
        R[a][b] = den > 0 ? N[a][b] / den * 100 : 0;
      }
    }
    return { groups, Z, S, num: N, den: D, index: R, prep };
  },

  /* 把 msoeg 结论写回传统矩阵：只替换各对组（不含对角）的指数 I。
     右上三角显示 I，左下三角用 I 着色但显示韵次；对角、字次列、
     行/列顺序与三种导出都保持传统法原样。 */
  computeMsoeg(){
    if (!this.segs.length){ toast("没有韵段可算：先取数"); return; }
    if (!this.groups.length){ toast("先在「三、计算口径」里建组，把韵母拖进去"); return; }
    if (!this.groups.some(g => g.items.length || this.hasOverrides(g.name))){
      toast("分组里还没有韵母：先把韵母拖进组"); return;
    }
    this.rowMode = "group";
    this.compute();                     // 先搭传统矩阵（行/列/左下韵次/字次）
    if (!this.stats) return;
    const fin = this.mFinal();
    const gi = new Map(fin.groups.map((n, i) => [n, i]));
    const cols = this.stats.cols;
    this.stats.rows.forEach((r, ri) => {
      const ia = gi.get(r.name);
      if (ia === undefined) return;
      r.cells.forEach((cell, ci) => {
        if (ci === ri) return;          // 对角保持传统（自押韵次、蓝底）
        const c = cols[ci];
        const ib = c ? gi.get(c.name) : undefined;
        if (ib !== undefined) cell.I = fin.index[ia][ib];
      });
    });
    this.msoegFinal = fin;
    this.renderMatrix();
  },

  /* ---------- 手动输入模式：直接填韵部名与字次（互押/自押次数） ---------- */
  cnNum(n){
    const d = "零一二三四五六七八九";
    if (n < 10) return d[n] || String(n);
    if (n === 10) return "十";
    if (n < 20) return "十" + d[n - 10];
    if (n < 100) return d[Math.floor(n / 10)] + "十" + (n % 10 ? d[n % 10] : "");
    return String(n);
  },

  ensureManual(){
    if (!this.manual){
      this.manual = { groups: [] };
      for (let i = 0; i < 3; i++){
        this.manual.groups.push({
          name: this.cnNum(i + 1), z: 0, zManual: false,
          cells: new Array(i + 1).fill(0)
        });
      }
    }
    return this.manual;
  },

  /* 手动 M 法的 M式地位表：编号用阿拉伯数字，归组用上方中文韵部名 */
  ensureManualUnits(){
    const m = this.ensureManual();
    if (!Array.isArray(m.units)){
      m.units = m.groups.map((g, i) => ({ gi: i, sum: 0, sumsq: 0 }));
    }
    return m.units;
  },

  /* 手动输表模式：隐藏取数/韵段明细/统计与分组口径，只留 方法口径 + 输入表 + 结果 */
  applyManualMode(){
    const on = !!this.manualMode;
    const mm = document.getElementById("p3-manual-mode");
    if (mm) mm.checked = on;
    const src = document.getElementById("p3-srcpanel");
    const seg = document.getElementById("p3-segpanel");
    if (src) src.style.display = on ? "none" : "";
    if (seg) seg.style.display = on ? "none" : "";
    const mnote = document.getElementById("p3-method-note");
    if (mnote) mnote.textContent = on ? "手动模式用 msoeg 法时，需填写下方M式地位字次表" : "";
    const calc = document.getElementById("p3-calcpanel");
    if (calc) calc.classList.toggle("p3-manual-on", on);
    const box = document.getElementById("p3-manualbox");
    if (box){
      box.style.display = on ? "" : "none";
      if (on) this.renderManual();
    }
    if (on){
      if (this.stats && !this.stats.manual){ this.stats = null; this.renderMatrix(); }
      if (calc && calc.scrollIntoView)
        calc.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (this.stats && this.stats.manual){
      this.stats = null;
      this.renderMatrix();
    }
  },

  renderManual(){
    const host = document.getElementById("p3-manualbox");
    if (!host) return;
    const gs = this.ensureManual().groups;
    const units = this.ensureManualUnits();
    const n = gs.length;
    const num = x => Math.max(0, Number(x) || 0);
    const zOf = (g, i) => {
      if (g.zManual) return num(g.z);
      let s = 2 * num(g.cells[i]);
      for (let j = 0; j < i; j++) s += num(g.cells[j]);
      for (let r = i + 1; r < n; r++) s += num(gs[r].cells[i]);
      return s;
    };
    let html = '<div class="mount-note" style="margin:0 0 6px">' +
      "手动输入：每行一个韵部（默认名可改，默认一二三…）；左下格＝与对应韵部的互押韵次，对角格＝自押韵次；" +
      "<b>「字次」</b>默认＝本行和＋本列和（对角自押在行、列各计一次），可直接改。</div>" +
      '<div style="overflow:auto;max-height:60vh"><table class="p3-mt p3-manual"><thead><tr>' +
      "<th>韵部</th><th>字次（可改）</th>" +
      gs.map((g, j) => '<th class="p3-mhead" data-j="' + j + '">' +
        esc(g.name || this.cnNum(j + 1)) + "</th>").join("") +
      "<th></th></tr></thead><tbody>";
    gs.forEach((g, i) => {
      html += '<tr><th><input class="p3-mname" data-i="' + i + '" value="' + esc(g.name) + '"></th>' +
        '<th><input class="p3-mzinput" data-z="' + i + '" type="number" min="0" step="1" value="' +
        zOf(g, i) + '" title="字次：默认按行+列合计（对角自押计两次），可直接改"></th>';
      for (let j = 0; j < n; j++){
        if (j <= i){
          const tip = j === i ? "自押韵次"
            : "与「" + esc(gs[j].name || this.cnNum(j + 1)) + "」的互押韵次";
          html += '<td><input class="p3-mcell' + (j === i ? " p3-mdiag" : "") +
            '" data-i="' + i + '" data-j="' + j + '" type="number" min="0" step="1" value="' +
            num(g.cells[j]) + '" title="' + tip + '"></td>';
        } else {
          html += '<td class="p3-mblank"></td>';
        }
      }
      html += '<th><button class="p3-mdel" data-i="' + i + '" title="删除该韵部">✕</button></th></tr>';
    });
    html += "</tbody></table></div>";
    if (this.method === "msoeg"){
      html +=
        '<h4 class="p3-subhead" style="margin:12px 0 4px">M式地位字次（M 法用）</h4>' +
        '<div class="mount-note" style="margin:0 0 6px">' +
        "M式地位默认编号为阿拉伯数字 1、2、3…；每个M式地位要选“所属韵部分组”（同上方韵部名）。" +
        "msoeg法按M式地位的字次和、字次平方和汇总到韵部分组才可进行计算。" +
        "</div>" +
        '<div style="overflow:auto;max-height:40vh"><table class="p3-mt p3-manual p3-manual-units">' +
        "<thead><tr><th>M式地位</th><th>所属韵部分组</th><th>字次和</th><th title=\"同一M式地位内各字次数²之和\">字次平方和</th><th></th></tr></thead><tbody>" +
        units.map((u, ui) => {
          const gi = Math.max(0, Math.min(n - 1, parseInt(u.gi, 10) || 0));
          return '<tr><th>' + (ui + 1) + "</th>" +
            '<td><select class="p3-ugrp" data-ui="' + ui + '">' +
            gs.map((g, j) => '<option value="' + j + '"' +
              (j === gi ? " selected" : "") + ">" +
              esc(g.name || this.cnNum(j + 1)) + "</option>").join("") +
            "</select></td>" +
            '<td><input class="p3-usum" data-ui="' + ui + '" type="number" min="0" step="1" value="' +
            num(u.sum) + '"></td>' +
            '<td><input class="p3-usq" data-ui="' + ui + '" type="number" min="0" step="1" value="' +
            num(u.sumsq) + '"></td>' +
            '<td><button class="p3-udel" data-ui="' + ui + '" title="删除该M式地位">✕</button></td></tr>';
        }).join("") +
        "</tbody></table></div>";
    }
    html += '<div class="btn-row" style="margin-top:8px"><button id="p3-m-add">添加韵部</button>';
    if (this.method === "msoeg"){
      html += '<button id="p3-m-add-unit">添加M式地位</button>' +
        '<button id="p3-m-example-m">载入 M 法示例</button>';
    } else {
      html += '<button id="p3-m-example-t">载入传统法示例</button>';
    }
    html += '<span class="mount-note" style="margin:0" id="p3-m-total">总字次＝' +
      gs.reduce((s, g, i) => s + zOf(g, i), 0) + "</span></div>";
    host.innerHTML = html;

    const refreshZ = () => {
      gs.forEach((g, i) => {
        if (g.zManual) return;
        const cell = host.querySelector('.p3-mzinput[data-z="' + i + '"]');
        if (cell) cell.value = zOf(g, i);
      });
      const tot = host.querySelector("#p3-m-total");
      if (tot) tot.textContent = "总字次＝" + gs.reduce((s, g, i) => s + zOf(g, i), 0);
    };
    host.querySelectorAll(".p3-mname").forEach(inp =>
      inp.addEventListener("input", () => {
        const i = parseInt(inp.dataset.i, 10);
        gs[i].name = inp.value;
        const th = host.querySelector('.p3-mhead[data-j="' + i + '"]');
        if (th) th.textContent = inp.value || P3.cnNum(i + 1);
      }));
    host.querySelectorAll(".p3-mcell").forEach(inp =>
      inp.addEventListener("input", () => {
        const i = parseInt(inp.dataset.i, 10), j = parseInt(inp.dataset.j, 10);
        gs[i].cells[j] = Math.max(0, Math.floor(Number(inp.value) || 0));
        refreshZ();
      }));
    host.querySelectorAll(".p3-mzinput").forEach(inp =>
      inp.addEventListener("input", () => {
        const g = gs[parseInt(inp.dataset.z, 10)];
        g.z = Math.max(0, Number(inp.value) || 0);
        g.zManual = true;
        const tot = host.querySelector("#p3-m-total");
        if (tot) tot.textContent = "总字次＝" + gs.reduce((s, x, k) => s + zOf(x, k), 0);
      }));
    host.querySelectorAll(".p3-ugrp").forEach(sel =>
      sel.addEventListener("change", () => {
        const u = units[parseInt(sel.dataset.ui, 10)];
        if (u) u.gi = parseInt(sel.value, 10) || 0;
      }));
    host.querySelectorAll(".p3-usum").forEach(inp =>
      inp.addEventListener("input", () => {
        const u = units[parseInt(inp.dataset.ui, 10)];
        if (u) u.sum = Math.max(0, Number(inp.value) || 0);
      }));
    host.querySelectorAll(".p3-usq").forEach(inp =>
      inp.addEventListener("input", () => {
        const u = units[parseInt(inp.dataset.ui, 10)];
        if (u) u.sumsq = Math.max(0, Number(inp.value) || 0);
      }));
    host.querySelectorAll(".p3-udel").forEach(b =>
      b.addEventListener("click", () => {
        units.splice(parseInt(b.dataset.ui, 10), 1);
        P3.renderManual();
      }));
    const addUnit = host.querySelector("#p3-m-add-unit");
    if (addUnit) addUnit.addEventListener("click", () => {
      units.push({ gi: 0, sum: 0, sumsq: 0 });
      P3.renderManual();
    });
    const exampleT = host.querySelector("#p3-m-example-t");
    if (exampleT) exampleT.addEventListener("click", () => P3.loadManualExample(false));
    const exampleM = host.querySelector("#p3-m-example-m");
    if (exampleM) exampleM.addEventListener("click", () => P3.loadManualExample(true));
    host.querySelector("#p3-m-add").addEventListener("click", () => {
      const k = gs.length;
      gs.push({ name: P3.cnNum(k + 1), z: 0, zManual: false,
                cells: new Array(k + 1).fill(0) });
      units.push({ gi: k, sum: 0, sumsq: 0 });
      P3.renderManual();
    });
    host.querySelectorAll(".p3-mdel").forEach(b =>
      b.addEventListener("click", () => {
        const i = parseInt(b.dataset.i, 10);
        if (gs.length <= 1){ toast("至少保留一个韵部"); return; }
        gs.splice(i, 1);
        gs.forEach((g, k) => { if (k > i) g.cells.splice(i, 1); });
        P3.manual.units = P3.ensureManualUnits()
          .filter(u => u.gi !== i)
          .map(u => ({ ...u, gi: u.gi > i ? u.gi - 1 : u.gi }));
        P3.renderManual();
      }));
  },

  /* 手动表 → 与韵段模式同一套传统法公式：字次＝行合计 */
  computeManual(){
    const gs = this.ensureManual().groups;
    const n = gs.length;
    if (!n){ toast("先添加韵部"); return; }
    const num = x => Math.max(0, Number(x) || 0);
    const nm = i => (gs[i].name || "").trim() || this.cnNum(i + 1);
    const z = gs.map((g, i) => {
      if (g.zManual) return num(g.z);
      let s = 2 * num(g.cells[i]);
      for (let j = 0; j < i; j++) s += num(g.cells[j]);
      for (let r = i + 1; r < n; r++) s += num(gs[r].cells[i]);
      return s;
    });
    const self = gs.map((g, i) => num(g.cells[i]));
    const rows = [];
    for (let i = 0; i < n; i++){
      const st = { name: nm(i), items: [], z: z[i], selfCnt: self[i], cells: [] };
      for (let j = 0; j < n; j++){
        const same = i === j;
        /* 手动表只存左下三角：j>i 时互押次数在 gs[j].cells[i] */
        const O = same ? 0 : (j < i ? num(gs[i].cells[j]) : num(gs[j].cells[i]));
        const selfCell = same ? self[i] : 0;
        const sa = self[i], sc = self[j];
        const L = sa + sc + O;
        const M = z[i], N = z[j];
        const Osam = same ? 2 * selfCell : O;
        const Lsam = same ? sa + sc + Osam : L;
        const fourSam = 2 * Lsam;
        let I = 0, numr = same ? Osam : O, den = 0;
        if (same){
          I = (M > 0 && selfCell > 0) ? (2 * M - 1) / M * 100 : 0;
        } else if (M > 0 && N > 0 && Lsam > 0 && Osam > 0){
          I = (M + N) * (M + N - 1) * Osam / (2 * M * N * Lsam) * 100;
        }
        st.cells.push({ same, value: same ? selfCell : O, I, num: numr, den, O, L, M, N });
      }
      rows.push(st);
    }
    const cols = gs.map((g, j) => ({ name: nm(j), items: [] }));
    this.rowMode = "group";
    this.src = "manual";
    this.stats = { rows, cols, unit: "yunci",
                   segCount: 0, manual: true,
                   totalZ: z.reduce((s, v) => s + v, 0) };
    this.renderMatrix();
    if (this.method !== "msoeg") toast("已按手动输入计算（传统法）");
  },

  /* 手动 M 法：大表提供组间韵次 N，M式地位表提供各组 Z/S，再套 msoeg 的
     N/D/R 公式；与韵段版一样只覆盖非对角指数。 */
  computeManualMsoeg(){
    const gs = this.ensureManual().groups;
    const units = this.ensureManualUnits();
    const n = gs.length;
    if (!n){ toast("先添加韵部"); return; }
    if (!units.length){ toast("msoeg 法需要先在下方填写M式地位字次表"); return; }
    const num = x => Math.max(0, Number(x) || 0);
    const nm = i => (gs[i].name || "").trim() || this.cnNum(i + 1);
    this.computeManual();                 // 先搭传统矩阵（行/列/韵次/字次）
    if (!this.stats || !this.stats.manual) return;
    const Z = new Array(n).fill(0), S = new Array(n).fill(0);
    units.forEach(u => {
      const gi = Math.max(0, Math.min(n - 1, parseInt(u.gi, 10) || 0));
      Z[gi] += num(u.sum);
      S[gi] += num(u.sumsq);
    });
    const N = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let a = 0; a < n; a++){
      for (let b = 0; b < n; b++){
        N[a][b] = a === b
          ? 2 * num(gs[a].cells[a])
          : num(gs[Math.max(a, b)].cells[Math.min(a, b)]);
      }
    }
    const R = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let a = 0; a < n; a++){
      for (let b = 0; b < n; b++){
        if (a === b) continue;
        const za = Z[a], zb = Z[b];
        const base = (za + zb) * (za + zb) - S[a] - S[b];
        if (za <= 0 || zb <= 0 || base <= 0) continue;
        const ns = N[a][a] + N[a][b] + N[b][a] + N[b][b];
        const den = za * zb * ns / base;
        if (isFinite(den) && den > 0) R[a][b] = N[a][b] / den * 100;
      }
    }
    this.stats.rows.forEach((r, ri) => r.cells.forEach((cell, ci) => {
      if (ci !== ri) cell.I = R[ri][ci];
    }));
    this.msoegFinal = { groups: gs.map((_, i) => nm(i)), Z, S, N, index: R, manual: true };
    this.renderMatrix();
    toast("已按手动输入计算（msoeg 法）");
  },

  /* 诗文库字频表（生僻字表：字 → 诗文库字频），相对字频用 */
  charFreqMap(){
    if (this._charFreq) return this._charFreq;
    const d = DataHub.get("生僻字表.csv");
    const m = new Map();
    ((d && d.objects) || []).forEach(o => {
      const ch = (o["字"] || "").trim();
      if (!ch) return;
      const w = parseInt(o["诗文库字频"] || o["字频"], 10) || 0;
      m.set(ch, w);
    });
    this._charFreq = m;
    return m;
  },
  /* 相对字频：行字次 ÷ 该行组内各字诗文库字频之和（按唯一字求和）；
     再把各行最大值归一为 100.0，其余按比例 */
  addRelFreq(rowUnits, rows){
    const fm = this.charFreqMap();
    const byName = new Map();
    rowUnits.forEach((u, i) => byName.set(u.name, i));
    const unitToRow = new Map();
    rowUnits.forEach((u, i) => u.items.forEach(x => {
      if (String(x).indexOf("\u0000") < 0 && !unitToRow.has(x)) unitToRow.set(x, i);
    }));
    const sets = rowUnits.map(() => new Set());
    const overridden = new Set();
    Object.keys(this.charGrp || {}).forEach(ch => {
      const ri = byName.get(this.charGrp[ch]);
      if (ri !== undefined){ sets[ri].add(ch); overridden.add(ch); }
    });
    /* 全量：判定表里整个符合该组韵母的所有字（不只是韵段里出现的） */
    const jd = DataHub.get("中古韵字判定表.csv");
    const era = this.yinEra || "切韵";
    const idx = this.ymMode === "yin" ? this.buildYinIndex() : null;
    ((jd && jd.objects) || []).forEach(o => {
      const ch = (o["字"] || "").trim();
      if (!ch || overridden.has(ch)) return;
      let u = "";
      if (this.ymMode === "yin" && idx){
        const st = o["音韻地位"] || "";
        const pick = this.pickStore()[ch + "|" + st + "|" + era];
        u = pick != null ? (this.yinPickValue(ch, st, pick) || "") : (idx.byPos[ch + "|" + st] || "");
      } else {
        u = this.unitKey((o["韻"] || "").trim(), (o["等"] || "").trim(), (o["組"] || "").trim());
      }
      if (u && unitToRow.has(u)) sets[unitToRow.get(u)].add(ch);
    });
    /* 表外/手填地位的字也按韵段实际单位补入 */
    this.segs.forEach(s => s.items.forEach(it => {
      if (!it.ch || overridden.has(it.ch)) return;
      const ov = it.grp || "";
      if (ov && byName.get(ov) !== undefined){ sets[byName.get(ov)].add(it.ch); return; }
      const y = this.unitOf(it);
      if (y && unitToRow.has(y)) sets[unitToRow.get(y)].add(it.ch);
    }));
    rows.forEach((r, i) => {
      let sum = 0;
      sets[i].forEach(ch => { sum += fm.get(ch) || 0; });
      r.relN = sets[i].size;
      r.relSum = sum;
      r.relRaw = sum > 0 ? r.z / sum : 0;
    });
    const max = rows.reduce((m, r) => Math.max(m, r.relRaw), 0);
    rows.forEach(r => { r.rel = max > 0 ? r.relRaw / max * 100 : 0; });
    return max;
  },
  /* 相对字频按需计算（勾选「显示相对字频」或导出时调用） */
  ensureRel(){
    const st = this.stats;
    if (!st || st.manual || !st.rows || !st.rows.length) return;
    if (st.rows.every(r => r.rel != null)) return;
    st.relMax = this.addRelFreq(st.rows, st.rows);
  },
  /* 右击相对字频格：展示 字次 ÷ 组内全部字诗文库字频和 的计算式，便于核验 */
  showRelPopup(ri, ev){
    const st = this.stats;
    if (!st || !st.rows || !st.rows[ri]) return;
    const r = st.rows[ri];
    const fmt = n => Number(n || 0).toLocaleString("en-US");
    const maxRaw = st.relMax || 0;
    const rawTxt = r.relSum > 0 ? (r.z / r.relSum).toExponential(3) : "0";
    const body =
      '<div class="mount-note" style="margin:0 0 6px">相对字频＝字次 ÷ 该组韵母对应的<b>全部字</b>' +
      "（判定表全量，不只韵段中出现的字）诗文库字频之和；再把全部组的原值以最大者为 100.0 归一。</div>" +
      '<div style="margin:4px 0;font-weight:600">' + esc(r.name) + "</div>" +
      "<div>字次：<b>" + r.z + "</b></div>" +
      "<div>该组韵母在判定表中的字：<b>" + (r.relN || 0) + "</b> 个</div>" +
      "<div>诗文库字频合计：<b>" + fmt(r.relSum) + "</b></div>" +
      "<div>原值 = " + r.z + " ÷ " + fmt(r.relSum) + " = <b>" +
        (r.relSum > 0 ? rawTxt : "0（字频和为 0，按 0 计）") + "</b></div>" +
      "<div>归一：最大原值 " + (maxRaw > 0 ? maxRaw.toExponential(3) : "0") +
        " → 100.0；本组 <b>" + (r.rel != null ? r.rel.toFixed(1) : "") + "</b></div>";
    this.popup("相对字频核验：" + r.name, body, ev);
  },

  compute(){
    const segs = this.segs.filter(s => s.items.some(it => this.effUnit(this.unitOf(it), it.ch, it)));
    if (!segs.length){ toast("没有可用的韵段（韵脚字都没查到韵母）"); return; }
    const { self, mutual, z } = this.collect();

    const cols = this.groups
      .filter(g => g.items.length || this.hasOverrides(g.name))
      .map(g => ({ name: g.name, items: g.items.concat(this.overrideUnits(g.name)) }));
    if (!cols.length){ toast("请先在下方分组面板把韵母拖进组（每组即矩阵的一列）"); return; }

    const rowUnits = this.rowMode === "group" ? cols
      : cols.flatMap(g => g.items).concat(this.pool)
          .filter((y, i, arr) => arr.indexOf(y) === i)
          .map(y => ({ name: y, items: [y] }));

    const mutualOf = (a, b) => {
      if (a === b) return 0;
      const key = a < b ? a + "|" + b : b + "|" + a;
      return mutual[key] || 0;
    };
    /* 自押韵次：同韵母自押（self）+ 组内不同韵母互押（韵部内部通押也属自押） */
    const selfOf = (members) => {
      let s = 0;
      for (const x of members) s += (self[x] || 0);
      for (let i = 0; i < members.length; i++)
        for (let j = i + 1; j < members.length; j++){
          const a = members[i], b = members[j];
          s += mutual[a < b ? a + "|" + b : b + "|" + a] || 0;
        }
      return s;
    };
    const zOf = (members) => members.reduce((s, y) => s + (z[y] || 0), 0);
    const mutualU = (U, V) => {
      let n = 0;
      U.items.forEach(a => V.items.forEach(b => { if (a !== b) n += mutualOf(a, b); }));
      return n;
    };

    const rows = rowUnits.map(u => {
      const st = { name: u.name, items: u.items,
                   z: zOf(u.items), selfCnt: selfOf(u.items), cells: [] };
      cols.forEach(c => {
        const overlap = u.items.filter(m => c.items.indexOf(m) >= 0);
        const same = overlap.length > 0;
        const O = same ? 0 : mutualU(u, c);
        const selfCell = same ? selfOf(overlap) : 0;
        const sa = st.selfCnt, sc = selfOf(c.items);
        const L = sa + sc + O;               // 朱晓农口径 L＝两韵自押韵次之和＋互押韵次
        const four = 2 * L;                  // Excel 分子四项和 n_aa+n_ab+n_ba+n_bb
        const M = st.z, N = zOf(c.items);
        /* 对角格：传统法按朱晓农「自合指数」上限 (2M−1)/M */
        const Osam = same ? 2 * selfCell : O;
        const Lsam = same ? sa + sc + Osam : L;
        let I = 0, num = same ? Osam : O, den = 0;
        if (same){
          I = (M > 0 && selfCell > 0) ? (2 * M - 1) / M * 100 : 0;
        } else if (M > 0 && N > 0 && Lsam > 0 && Osam > 0){
          I = (M + N) * (M + N - 1) * Osam / (2 * M * N * Lsam) * 100;
        }
        st.cells.push({ same, value: same ? selfCell : O, I, num, den, O, L, M, N });
      });
      return st;
    });

    let relMax = 0;
    if (this.showRel === true) relMax = this.addRelFreq(rowUnits, rows);
    this.stats = { rows, cols, unit: this.unit, relMax,
                   segCount: segs.length, self, mutual };
    this.renderMatrix();
  },

  /* ---------- 着色 ---------- */
  /* 50–90 过渡：浅红（不押）→ 浅紫 → 浅蓝（押），紫色段更明显 */
  colorOf(I){
    if (I == null || isNaN(I)) return "";
    if (I <= 50) return "background:rgb(253,233,233);color:#8c2f22";
    if (I >= 90) return "background:rgb(238,255,255);color:#1c3f80";
    const RED = [253, 233, 233], PURPLE = [238, 238, 255], BLUE = [238, 255, 255];
    const t = (I - 50) / 40;
    let c;
    if (t < 0.5){
      const u = t * 2;
      c = RED.map((v, i) => Math.round(v + (PURPLE[i] - v) * u));
    } else {
      const u = (t - 0.5) * 2;
      c = PURPLE.map((v, i) => Math.round(v + (BLUE[i] - v) * u));
    }
    return "background:rgb(" + c.join(",") + ");color:#2c2a25";
  },

  /* 同一套三段色，返回不带 # 的 hex（供 Excel 单元格底色） */
  colorHex(I){
    if (I == null || isNaN(I)) return "";
    if (I <= 50) return "fde9e9";
    if (I >= 90) return "eeffff";
    const R = [253, 233, 233], P = [238, 238, 255], B = [238, 255, 255];
    const t = (I - 50) / 40;
    let c;
    if (t < 0.5){
      const u = t * 2;
      c = R.map((v, i) => Math.round(v + (P[i] - v) * u));
    } else {
      const u = (t - 0.5) * 2;
      c = P.map((v, i) => Math.round(v + (B[i] - v) * u));
    }
    return c.map(v => v.toString(16).padStart(2, "0")).join("");
  },

  /* ---------- 渲染 ---------- */
  renderPool(){
    const host = document.getElementById("p3-groups");
    const pool = document.getElementById("p3-pool");
    if (!host || !pool) return;
    const chip = (y, from) =>
      '<span class="chip' + this.ipaCls(y) + '" draggable="true" data-y="' + esc(y) +
      '" data-from="' + from + '">' + esc(y) + "</span>";
    host.innerHTML = this.groups.map((g, gi) =>
      '<div class="gbox" data-g="' + gi + '" draggable="true">' +
      '<div class="ghead"><input class="gname' + this.ipaCls(g.name) + '" data-gi="' + gi +
      '" value="' + esc(g.name) + '">' +
      '<button class="gdel" data-gi="' + gi + '" title="删除该组">✕</button></div>' +
      '<div class="gitems">' + g.items.map(y => chip(y, String(gi))).join("") +
      "</div></div>").join("");
    pool.innerHTML = '<div class="gbox pool" data-g="-1">' +
      '<div class="ghead">' + (this.ymMode === "yin" ? "未分组拟音韵母" : "未分组韵母") +
      "（" + this.pool.length + '）</div>' +
      '<div class="gitems">' + this.pool.map(y => chip(y, "-1")).join("") +
      "</div></div>";
  },

  /* 普通页（非手动输表）的 msoeg 中间过程：逐字归属 + 按字次数汇总 */
  mProcessHtml(){
    if (this.manualMode || !this.segs.length) return "";
    const kd = this.mKeyData();
    const freq = this.mCharFreq(kd.labels, kd);
    const gname = gi => (gi >= 0 && this.groups[gi])
      ? this.groups[gi].name : "未分组";
    const rows = [];
    this.segs.forEach((seg, si) => {
      const k = seg.items.length;
      seg.items.forEach((it, j) => {
        const o = kd.rows[si] && kd.rows[si][j];
        if (!o || !o.key) return;
        const w = this.unit === "yunzu" ? (k - 1) : (j === 0 || j === k - 1 ? 1 : 2);
        rows.push({ seg: si + 1, ch: it.ch, w, key: o.key, g: gname(o.gi) });
      });
    });
    if (!rows.length) return "";
    const sums = new Map();
    freq.forEach(f => {
      const gi = kd.keyGroup[f.label];
      sums.set(f.label, { g: gname(gi), sum: f.sum, sumsq: f.sumsq,
                          chars: f.chars.map(c => c.ch + "×" + c.count).join("、") });
    });
    return '<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:bold">' +
      "查看 M式地位中间过程（" + rows.length + " 字；权重：段首/尾 1，中间 2；平方和＝Σ各字次数²）" +
      '</summary><div style="overflow:auto;max-height:42vh;margin-top:6px">' +
      '<table class="p3-mt p3-manual-units"><thead><tr><th>段</th><th>字</th><th>权重</th><th>M式地位</th><th>组</th></tr></thead><tbody>' +
      rows.map(r => "<tr><td>" + r.seg + "</td><td>" + esc(r.ch) + "</td><td>" +
        r.w + "</td><td>" + esc(r.key) + "</td><td" +
        (this.ipaCls(r.g).trim() ? ' class="yin"' : "") + ">" + esc(r.g) + "</td></tr>").join("") +
      "</tbody></table>" +
      '<div class="mount-note" style="margin:8px 0 4px">按 M式地位汇总（小表的字次和/平方和来源）：</div>' +
      '<table class="p3-mt p3-manual-units"><thead><tr><th>M式地位</th><th>组</th><th>字次和</th><th>平方和</th><th>字（次数）</th></tr></thead><tbody>' +
      Array.from(sums.entries()).map(([label, v]) => "<tr><td>" + esc(label) + "</td><td" +
        (this.ipaCls(v.g).trim() ? ' class="yin"' : "") + ">" +
        esc(v.g) + "</td><td>" + v.sum + "</td><td>" + v.sumsq + "</td><td>" +
        esc(v.chars) + "</td></tr>").join("") +
      "</tbody></table></div></details>";
  },

  renderMatrix(){
    const host = document.getElementById("p3-matrix");
    if (!host) return;
    const st = this.stats;
    if (!st){
      host.innerHTML = '<div class="mount-note">尚未计算。先取数 → 分组 → 点「计算离合指数」。</div>';
      return;
    }
    const tri = this.rowMode === "group";
    let html = '<div class="stats-line">' + (st.manual
      ? "手动输入 · " + st.cols.length + " 韵部 · 总字次 " + st.totalZ +
        " · 左下＝韵次 · 右上＝离合指数"
      : "韵段 " + st.segCount +
        " 段 · 行列=韵部组 · 左下＝韵次 · 右上＝离合指数") + "</div>";

    /* 主表：阶梯形双曲线（左下=韵次，右上=离合指数） */
    this.rowLines = this.rowLines || new Set();
    html += '<div class="mount-note" style="margin:0 0 6px">' + (st.manual
      ? "手动输入模式：改输入表后点「计算」更新；右键行头＝加/去该行（及对应列）的细黑分隔线；调序请回输入表。"
      : "拖动行头「≡」上下交换韵步顺序（列随行同步）；右键行头＝加/去该行（及对应列）的细黑分隔线；右键数据格＝看该两韵通押的韵段。") + "</div>";
    const v = this.view;
    const wrapStyle = "overflow:auto;" +
      (v.width ? " max-width:" + v.width + "px;" : "") +
      (v.height ? " max-height:" + v.height + "px;" : " max-height:none;");
    const relOn = this.showRel === true && !st.manual;
    html += '<div id="p3-mtwrap" style="' + wrapStyle + '">' +
      '<table class="p3-mt' + (relOn ? " p3-relon" : "") + '" style="--p3-fs:' + v.fs + "px;--p3-pad:" + v.padY + "px " + v.padX +
      "px;--p3-cell-min:" + v.cellW + 'px"><thead><tr>' +
      "<th>韵部</th><th>字次</th>" +
      (relOn ? '<th class="p3-relcol" title="字次 ÷ 该组所有字的诗文库字频之和；右击任一格看计算式">相对字频</th>' : "") +
      st.cols.map((c, ci) => {
        const cls = [(this.rowLines.has(ci) ? "p3-line-left" : ""),
                     this.ipaCls(c.name).trim()].filter(Boolean).join(" ");
        return "<th" + (cls ? ' class="' + cls + '"' : "") +
          ">" + esc(c.name) + "</th>";
      }).join("") +
      "</tr></thead><tbody>";
    st.rows.forEach((r, ri) => {
      const lt = this.rowLines.has(ri) ? " p3-line-top" : "";
      html += '<tr><th class="p3-rh' + lt + (this.ipaCls(r.name).trim() ? " yin" : "") +
        '" data-g="' + ri +
        '" title="' + (isTouchDevice()
          ? "点一下行头选中，再点另一行＝换顺序；长按＝加/去细黑分隔线"
          : "按住 ≡ 上下拖动调顺序；右击＝加/去细黑分隔线") + '">' +
        '<span class="p3-handle">≡</span>' + esc(r.name) + '</th>' +
        '<td class="p3-z' + lt + '">' + r.z + "</td>" +
        (relOn ? '<td class="p3-z' + lt + ' p3-relcol" data-ri="' + ri +
          '" title="右击查看 字次÷字频和 的计算式">' +
          (r.rel != null ? r.rel.toFixed(1) : "") + "</td>" : "");
      r.cells.forEach((cell, ci) => {
        let cls = "p3-cell", style = "", text;
        if (this.rowLines.has(ri)) cls += " p3-line-top";
        if (this.rowLines.has(ci)) cls += " p3-line-left";
        if (tri && ci > ri){
          /* 右上三角：指数区。有数据按 50/90 三档；无互押＝红底空白（同 I<50 红） */
          cls += " p3-i" + (ci === ri + 1 ? " p3-edge" : "");
          if (cell.O){ text = cell.I.toFixed(1); style = this.colorOf(cell.I); }
          else { text = ""; style = "background:rgb(253,233,233);color:#8c2f22"; }
        } else if (tri && ci === ri){
          /* 对角：蓝（同 I>90 蓝，阶梯线在此折行） */
          cls += " p3-diag" + (ri > 0 ? " p3-diagtop" : "");
          text = cell.value || "";
        } else if (tri){
          /* 左下三角：与右上以对角为轴对称（同色底，显示韵次） */
          cls += " p3-n";
          text = cell.value || "";
          style = cell.O ? this.colorOf(cell.I) : "background:rgb(253,233,233)";
        } else {
          text = cell.value || "";
          style = this.colorOf(cell.I);
        }
        html += '<td class="' + cls + '" data-ri="' + ri + '" data-ci="' + ci + '"' +
          (style ? ' style="' + style + '"' : "") + ">" + text + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table></div>" +
      '<div class="btn-row" id="p3-viewctl" style="margin-top:8px;align-items:center">' +
      (!st.manual
        ? '<label style="margin-right:10px"><input type="checkbox" id="p3-rel-toggle"' +
          (this.showRel === true ? " checked" : "") + "> 显示相对字频</label>"
        : "") +
      '<button data-p3v="fs+">字号＋</button><button data-p3v="fs-">字号−</button>' +
      '<button data-p3v="rh+">行高＋</button><button data-p3v="rh-">行高−</button>' +
      '<button data-p3v="cw+">列宽＋</button><button data-p3v="cw-">列宽−</button>' +
      '<label>画布宽 <input id="p3-vw" type="number" min="200" step="20" placeholder="自动" style="width:86px" value="' +
      (v.width || "") + '"></label>' +
      '<label>画布高 <input id="p3-vh" type="number" min="100" step="20" placeholder="自动" style="width:86px" value="' +
      (v.height || "") + '"></label>' +
      '<span class="mount-note" style="margin:0">留空＝自动</span></div>';
    if (!st.manual && this.method === "msoeg" && this.segs.length){
      html += this.mProcessHtml();
    }

    host.innerHTML = html;
    host.querySelectorAll("[data-p3v]").forEach(b =>
      b.addEventListener("click", () => {
        const k = b.dataset.p3v;
        if (k === "fs+") v.fs = Math.min(24, v.fs + 1);
        if (k === "fs-") v.fs = Math.max(9, v.fs - 1);
        if (k === "rh+") v.padY = Math.min(14, v.padY + 1);
        if (k === "rh-") v.padY = Math.max(1, v.padY - 1);
        if (k === "cw+") v.cellW = Math.min(140, v.cellW + 4);
        if (k === "cw-") v.cellW = Math.max(30, v.cellW - 4);
        this.renderMatrix();
      }));
    const vw = host.querySelector("#p3-vw");
    const relT = host.querySelector("#p3-rel-toggle");
    if (relT) relT.addEventListener("change", () => {
      this.showRel = relT.checked;
      if (this.showRel) this.ensureRel();
      this.renderMatrix();
    });
    host.querySelectorAll("td.p3-relcol").forEach(td =>
      td.addEventListener("contextmenu", ev => {
        ev.preventDefault();
        this.showRelPopup(parseInt(td.dataset.ri, 10), ev);
      }));
    if (vw) vw.addEventListener("change", () => {
      v.width = Math.max(0, parseInt(vw.value, 10) || 0);
      this.renderMatrix();
    });
    const vh = host.querySelector("#p3-vh");
    if (vh) vh.addEventListener("change", () => {
      v.height = Math.max(0, parseInt(vh.value, 10) || 0);
      this.renderMatrix();
    });
  },

  /* ---------- 导出 ---------- */
  exportXlsx(){
    const st = this.stats;
    if (!st){ toast("先计算"); return; }
    const tri = this.rowMode === "group";
    const relOn = this.showRel === true && !st.manual;
    if (relOn) this.ensureRel();
    const statLast = relOn ? 2 : 1;      // 最后一个统计列（字次 / 相对字频）
    const rows = [];
    const rl = this.rowLines || new Set();
    /* 黑框与屏显一致：表头下、统计列右为固定线；右键行头 → 该行上 / 该列左 */
    const bdFor = (ri, col) => {
      const bd = {};
      if (ri < 0) bd.b = 1;
      if (col === statLast) bd.r = 1;
      if (ri >= 0 && rl.has(ri)) bd.t = 1;
      if (col > statLast && rl.has(col - statLast - 1)) bd.l = 1;
      return Object.keys(bd).length ? bd : null;
    };
    rows.push(["韵离合指数表"]);
    rows.push([{ v: "韵部", bd: bdFor(-1, 0) }, { v: "字次", bd: bdFor(-1, 1) }]
      .concat(relOn ? [{ v: "相对字频", bd: bdFor(-1, 2) }] : [])
      .concat(st.cols.map((c, ci) => ({ v: c.name, bd: bdFor(-1, ci + 1 + statLast) }))));
    st.rows.forEach((r, ri) => {
      const line = [{ v: r.name, bd: bdFor(ri, 0) }, { v: r.z, bd: bdFor(ri, 1) }];
      if (relOn)
        line.push({ v: r.rel != null ? Math.round(r.rel * 10) / 10 : "", bd: bdFor(ri, 2) });
      r.cells.forEach((cell, ci) => {
        const bd = bdFor(ri, ci + 1 + statLast);
        if (tri && ci > ri)
          line.push(cell.O
            ? { v: Math.round(cell.I * 10) / 10, bg: this.colorHex(cell.I), bd }
            : { v: "", bg: "fde9e9", bd });
        else if (tri && ci === ri)
          line.push({ v: cell.value || "", bg: "eeffff", bd });
        else if (tri)
          line.push({ v: cell.value || 0, bg: cell.O ? this.colorHex(cell.I) : "fde9e9", bd });
        else
          line.push({ v: cell.value || 0, bg: this.colorHex(cell.I), bd });
      });
      rows.push(line);
    });
    const rows2 = [["韵A", "韵B", "互押韵次", "字次A", "字次B", "L", "分子", "分母", "离合指数I"]];
    st.rows.forEach((r, ri) => r.cells.forEach((cell, ci) => {
      if (ci <= ri) return;
      rows2.push([st.rows[ri].name, st.cols[ci].name, cell.O, cell.M, cell.N, cell.L,
                  cell.num, Math.round((cell.den || 0) * 10000) / 10000,
                  Math.round(cell.I * 100) / 100]);
    }));
    const blob = makeXlsx([
      { name: "离合指数表", rows },
      { name: "两两离合指数", rows: rows2 }
    ]);
    downloadFile("押韵分析_" + stamp() + ".xlsx", blob,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  },

  exportTxt(){
    const st = this.stats;
    if (!st){ toast("先计算"); return; }
    const relOn = this.showRel === true && !st.manual;
    if (relOn) this.ensureRel();
    const lines = [];
    lines.push("韵离合指数表");
    lines.push("韵部\t字次\t" + (relOn ? "相对字频\t" : "") +
      st.cols.map(c => c.name).join("\t"));
    st.rows.forEach(r => {
      const line = [r.name, r.z];
      if (relOn) line.push(r.rel != null ? r.rel.toFixed(1) : "");
      r.cells.forEach(cell => line.push(String(cell.value || "")));
      lines.push(line.join("\t"));
    });
    lines.push("");
    lines.push("韵A\t韵B\t互押韵次\t离合指数I\t判定");
    st.rows.forEach((r, ri) => r.cells.forEach((cell, ci) => {
      if (ci <= ri || !cell.O) return;
      const judge = cell.I >= 90 ? "可合" : (cell.I >= 50 ? "待检验" : "分用");
      lines.push([st.rows[ri].name, st.cols[ci].name, cell.O,
                  cell.I.toFixed(1), judge].join("\t"));
    }));
    downloadFile("押韵分析_" + stamp() + ".txt", lines.join("\r\n"), "text/plain;charset=utf-8");
  },

  /* ---------- 导出图片（canvas 手绘，版式同页面：青底韵次 / 粉底指数 / 阶梯线） ---------- */
  exportPNG(){
    const st = this.stats;
    if (!st){ toast("先计算再导出"); return; }
    const rows = st.rows, cols = st.cols, n = cols.length;
    if (!n){ toast("没有可导出的列"); return; }
    const relOn = this.showRel === true && !st.manual;
    if (relOn) this.ensureRel();
    const labelW = 96, zW = 88, relW = relOn ? 84 : 0, cellW = 96, rowH = 48, headH = 56, pad = 24, titleH = 46;
    const W = pad * 2 + labelW + zW + relW + n * cellW;
    const H = pad * 2 + titleH + headH + rows.length * rowH;
    const c = document.createElement("canvas");
    const scale = 2;
    c.width = W * scale; c.height = H * scale;
    const g = c.getContext("2d");
    g.scale(scale, scale);
    g.fillStyle = "#fffdf6"; g.fillRect(0, 0, W, H);
    g.textBaseline = "middle"; g.textAlign = "center";

    
    g.fillStyle = "#2c2a25"; g.font = "600 22px serif";
    g.fillText("韵离合指数表", W / 2, pad + 12);

    const x0 = pad, y0 = pad + titleH;
    const yStart = y0 + headH;
    const cellX = (j) => x0 + labelW + zW + relW + j * cellW;

    /* 表头 */
    g.fillStyle = "#f1ede3";
    g.fillRect(x0, y0, labelW + zW + relW + n * cellW, headH);
    g.fillStyle = "#2c2a25"; g.font = "600 18px serif";
    g.fillText("韵部", x0 + labelW / 2, y0 + headH / 2);
    g.fillText("字次", x0 + labelW + zW / 2, y0 + headH / 2);
    if (relOn) g.fillText("相对字频", x0 + labelW + zW + relW / 2, y0 + headH / 2);
    cols.forEach((cl, j) => g.fillText(cl.name, cellX(j) + cellW / 2, y0 + headH / 2));

    /* 单元格 */
    const cssColor = (I) => {
      if (I == null || isNaN(I)) return null;
      if (I <= 50) return "rgb(253,233,233)";
      if (I >= 90) return "rgb(238,255,255)";
      const R = [253, 233, 233], P = [238, 238, 255], B = [238, 255, 255];
      const t = (I - 50) / 40;
      let c;
      if (t < 0.5){
        const u = t * 2;
        c = R.map((v, i) => Math.round(v + (P[i] - v) * u));
      } else {
        const u = (t - 0.5) * 2;
        c = P.map((v, i) => Math.round(v + (B[i] - v) * u));
      }
      return "rgb(" + c.join(",") + ")";
    };
    rows.forEach((r, ri) => {
      const y = yStart + ri * rowH;
      g.fillStyle = "#f1ede3"; g.fillRect(x0, y, labelW, rowH);
      g.fillStyle = "#2c2a25"; g.font = "600 18px serif"; g.textAlign = "right";
      g.fillText(r.name, x0 + labelW - 10, y + rowH / 2);
      g.textAlign = "center"; g.fillStyle = "#8a857a"; g.font = "17px serif";
      g.fillText(String(r.z), x0 + labelW + zW / 2, y + rowH / 2);
      if (relOn && r.rel != null) g.fillText(r.rel.toFixed(1), x0 + labelW + zW + relW / 2, y + rowH / 2);
      r.cells.forEach((cell, ci) => {
        const x = cellX(ci);
        let bg, text, fg = "#2c2a25";
        if (ci > ri){
          bg = cell.O ? cssColor(cell.I) : "rgb(253,233,233)";
          text = cell.O ? cell.I.toFixed(1) : "";
          if (!cell.O) fg = "#8c2f22";
        } else if (ci === ri){
          bg = "rgb(238,255,255)"; text = cell.value || ""; fg = "#1c3f80";
        } else {
          bg = cell.O ? cssColor(cell.I) : "rgb(253,233,233)";
          text = cell.value || "";
          if (!cell.O) fg = "#8c2f22";
        }
        if (bg){ g.fillStyle = bg; g.fillRect(x, y, cellW, rowH); }
        g.fillStyle = fg; g.font = "18px serif";
        if (text) g.fillText(text, x + cellW / 2, y + rowH / 2);
      });
    });

    /* 网格 */
    g.strokeStyle = "#d8d2c4"; g.lineWidth = 1;
    for (let j = 0; j <= n; j++){
      const x = cellX(j);
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x, yStart + rows.length * rowH); g.stroke();
    }
    if (relOn){
      const xr = x0 + labelW + zW;
      g.beginPath(); g.moveTo(xr, y0); g.lineTo(xr, yStart + rows.length * rowH); g.stroke();
    }
    for (let i = 0; i <= rows.length; i++){
      const y = yStart + i * rowH;
      g.beginPath(); g.moveTo(x0, y); g.lineTo(cellX(n), y); g.stroke();
    }
    g.strokeRect(x0, y0, labelW + zW + relW + n * cellW, headH + rows.length * rowH);

    /* 阶梯线（对角分界） */
    g.strokeStyle = "#3f3a32"; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cellX(1), yStart);
    for (let i = 0; i < n - 1; i++){
      g.lineTo(cellX(i + 1), yStart + (i + 1) * rowH);
      g.lineTo(cellX(i + 2), yStart + (i + 1) * rowH);
    }
    g.lineTo(cellX(n), yStart + n * rowH);
    g.stroke();

    /* 黑线：固定（表头下、字次列右）＋ 右键行头加的分隔线（该行上、该列左），与屏显一致 */
    g.strokeStyle = "#3f3a32"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x0, yStart); g.lineTo(cellX(n), yStart); g.stroke();
    const xz = x0 + labelW + zW + relW;
    g.beginPath(); g.moveTo(xz, y0); g.lineTo(xz, yStart + rows.length * rowH); g.stroke();
    (this.rowLines || new Set()).forEach(i => {
      if (i >= 0 && i < rows.length){
        const y = yStart + i * rowH;
        g.beginPath(); g.moveTo(x0, y); g.lineTo(cellX(n), y); g.stroke();
      }
      if (i >= 0 && i < n){
        const x = cellX(i);
        g.beginPath(); g.moveTo(x, y0); g.lineTo(x, yStart + rows.length * rowH); g.stroke();
      }
    });

    if (c.toBlob){
      c.toBlob(b => downloadFile("韵离合指数表_" + stamp() + ".png", b, "image/png"), "image/png");
    } else {
      downloadFile("韵离合指数表_" + stamp() + ".png", c.toDataURL("image/png"), "image/png");
    }
  },
};

/* ============ 页面注册：③ 押韵分析（不超切） ============ */
registerPage({
  id: "p3",
  nav: "③ 押韵分析（不超切）",
  title: "押韵分析（切韵体系）",
  tag: { text: "已开发", cls: "tag-ok" },
  desc: "统计各韵之间的通押 / 分用情况，计算并展示两两离合指数。<br>" +
    "1. 提供两种方法：① <b>传统法</b>（朱晓农《北宋中原韵辙考》）；② <b>msoeg 法</b>（参见其知乎文章），均不进行卡方检验。<br>" +
    "2. 表格阶梯形双曲线左下＝各韵自押/相押韵次，右上＝各韵之间的离合指数；着色：I&lt;50 红、50–90 渐变、I&gt;90 蓝。<br>" +
    "3. 下方拖拽面板把韵母并成韵组，每组即矩阵的一列，组内视为押韵；韵部分组口径可选「按切韵韵母组」（默认）或「按拟音」（切韵/盛唐/韵图/北宋/金蒙五套，韵母换成所选时代拟音、照样拖拽分组；一键按摄：前三时代按十六摄，北宋/金蒙为江宕、止蟹、梗曾合并版）。",
  deps: ["中古韵字判定表.csv", "中古音韵地位表.csv", "中古拟音表.csv", "生僻字表.csv",
         "异体字表.csv", "简繁词组.csv", "广韵释义表.csv"],

  mount(el){
    el.innerHTML = "";
    el.appendChild(buildHead(this));

    const modebar = document.createElement("div");
    modebar.className = "p3-modebar";
    modebar.innerHTML = '<label><input type="checkbox" id="p3-manual-mode"> 手动输表模式</label>';
    el.appendChild(modebar);

    const src = document.createElement("div");
    src.className = "panel";
    src.id = "p3-srcpanel";
    src.innerHTML =
      "<h3>一、取数</h3>" +
      '<div class="opt-row">' +
      '<button id="p3-fromp1" class="btn-primary">用页1结果生成</button>' +
      '<button id="p3-example">载入示例韵段</button>' +
      '<button id="p3-pastebtn">粘贴韵段…</button>' +
      '<button id="p3-import">导入 TXT</button>' +
      '<input type="file" id="p3-file" accept=".txt,text/plain" class="hidden">' +
      "</div>" +
      '<textarea id="p3-paste" class="input-box" style="min-height:110px;display:none" ' +
      'placeholder="每行一个韵段（自动提取汉字；支持「字[韻+等+聲]」「字(音韻地位)」「字[音韻地位]」；也可直接粘贴页1「复制结果」的内容）"></textarea>' +
      '<div class="btn-row" id="p3-paste-actions" style="display:none">' +
      '<button id="p3-build" class="btn-primary">取数</button>' +
      "</div>" +
      '<div class="mount-note">输入请用<b>繁体</b>；若是简体，请先到页1「转换」模式转换。' +
      "页1 结果含多音字读音，优先用「用页1结果生成」；" +
      "预先选音支持：字[韻+等+聲]（如 思[之平]）、字(音韻地位)（如 去(溪開三C魚上)）、字[音韻地位]（同）；无标识时按段内同类韵打分选音。未定读音字在第二部分中显示浅红，单击可人工赋音。</div>";
    el.appendChild(src);

    const segp = document.createElement("details");
    segp.className = "panel";
    segp.id = "p3-segpanel";
    segp.innerHTML =
      '<summary>二、韵段明细 <span class="tag tag-plan">多音字点字改读音，页1/页2/页3 同步</span></summary>' +
      '<div id="p3-seglist"></div>' +
      '<div class="btn-row" style="margin-top:8px">' +
      '<button id="p3-reset-read">一键恢复默认（读音）</button>' +
      '<button id="p3-reset-grp">一键恢复默认（分组）</button>' +
      "</div>";
    el.appendChild(segp);

    const calc = document.createElement("div");
    calc.className = "panel";
    calc.id = "p3-calcpanel";
    calc.innerHTML =
      "<h3>三、计算口径</h3>" +
      '<div class="opt-row">' +
      "<span>方法口径：</span>" +
      '<label><input type="radio" name="p3-method" value="trad" checked> 传统法（朱晓农）</label>' +
      '<label title="msoeg 法：手动模式需填M式地位字次表"><input type="radio" name="p3-method" value="msoeg"> msoeg 法</label>' +
      '<span id="p3-method-note" class="mount-note" style="margin:0 0 0 8px"></span>' +
      "</div>" +
      '<div id="p3-manualbox" style="display:none"></div>' +
      '<div class="opt-row p3-only-seg" style="margin-top:8px">' +
      "<span>统计口径：</span>" +
      '<label><input type="radio" name="p3-unit" value="yunci" checked> 仅相邻两韵脚相押</label>' +
      '<label><input type="radio" name="p3-unit" value="yunzu"> 段内任意两韵脚相押</label>' +
      "</div>" +
      '<div class="opt-row p3-only-seg" style="margin-top:8px">' +
      "<span>韵部分组口径：</span>" +
      '<label><input type="radio" name="p3-gmode" value="cq" checked> 按切韵韵母组分组</label>' +
      '<label><input type="radio" name="p3-gmode" value="yin"> 按拟音韵母分组</label>' +
      "</div>" +
      '<div id="p3-groupbox" class="p3-only-seg">' +
      '<div class="opt-row" id="p3-yinera-row" style="display:none;margin-top:8px">' +
      "<span>拟音时代：</span>" +
      ["切韵", "盛唐", "韵图", "北宋", "金蒙"].map(e =>
        '<label><input type="radio" name="p3-yinera" value="' + e + '"' +
        ((P3.yinEra || "切韵") === e ? " checked" : "") + "> " + e + "</label>").join("") +
      '<label style="margin-left:12px" title="最小标签按介音+韵母拆开（Ca、C̙aˤn 这种）">' +
      '<input type="checkbox" id="p3-xifen"' + (P3.xifen ? " checked" : "") + "> 韵母细分</label>" +
      "</div>" +
      '<div class="ds-head" style="margin-top:12px">韵部分组 <span class="tag tag-plan">拖动韵母到分组框；拖动组框可调顺序；每组＝矩阵的一列</span></div>' +
      '<div class="btn-row">' +
      '<button id="p3-g-add">添加组</button>' +
      '<button id="p3-g-reset">重置分组</button>' +
      '<button id="p3-g-yun">一键按韵+等分组</button>' +
      '<button id="p3-g-shed">一键按摄+等分组</button>' +
      '<button id="p3-g-shed2">一键按摄+等分组（江宕/止蟹/梗曾合并）</button>' +
      '<button id="p3-g-split" style="display:none">一键细分</button>' +
      '<span class="mount-note" style="margin:0">未分组的韵母不参与统计</span>' +
      "</div>" +
      '<div class="yg-wrap" id="p3-groups"></div>' +
      '<div class="ds-head" id="p3-poolhead" style="margin-top:14px">韵母池（拖入上方分组框）</div>' +
      '<div class="yg-wrap" id="p3-pool"></div>' +
      '<div class="opt-row" id="p3-zhuangrow" style="margin-top:10px">' +
      '<label><input type="checkbox" id="p3-zhuang"> 庄组一律归二等（勾选后可能出现「陽二」这类韵）</label>' +
      '<label style="margin-left:16px" title="切韵小标签按开/合拆开（寒开、寒合、麻二开、麻二合）">' +
      '<input type="checkbox" id="p3-fhk"' + (P3.fhk ? " checked" : "") + "> 分开合口</label>" +
      "</div>" +
      "</div>" +
      '<div class="btn-row" style="margin-top:12px">' +
      '<button id="p3-calc" class="btn-primary">计算离合指数</button>' +
      "</div>";
    el.appendChild(calc);

    const out = document.createElement("div");
    out.className = "panel";
    out.innerHTML = "<h3>四、结果</h3>" +
      '<div id="p3-matrix"></div>' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button id="p3-exp">导出 Excel</button>' +
      '<button id="p3-extxt">导出 TXT</button>' +
      '<button id="p3-expimg">导出图片</button>' +
      "</div>";
    el.appendChild(out);

    const grp = calc;   // 分组控件已并入「计算口径」面板

    /* ---------- 交互 ---------- */
    const setPasteUI = () => {
      const open = document.getElementById("p3-paste").style.display !== "none";
      document.getElementById("p3-paste").style.display = open ? "none" : "";
      document.getElementById("p3-paste-actions").style.display = open ? "none" : "";
    };
    src.querySelector("#p3-fromp1").addEventListener("click", () => {
      if (P3.fromP1()) toast("已取页1结果：" + P3.segs.length + " 段");
    });
    src.querySelector("#p3-example").addEventListener("click", () => P3.loadExample(true));
    src.querySelector("#p3-pastebtn").addEventListener("click", setPasteUI);
    src.querySelector("#p3-import").addEventListener("click", () =>
      document.getElementById("p3-file").click());
    src.querySelector("#p3-file").addEventListener("change", async ev => {
      const f = ev.target.files && ev.target.files[0];
      if (f){
        const t = await f.text();
        if (P3.fromText(t)) toast("已导入：" + P3.segs.length + " 段");
      }
      ev.target.value = "";
    });
    src.querySelector("#p3-build").addEventListener("click", () => {
      const t = document.getElementById("p3-paste").value;
      if (!t.trim()){ toast("请先粘贴韵段"); return; }
      if (P3.fromText(t)) toast("已取数：" + P3.segs.length + " 段");
    });
    document.getElementById("p3-manual-mode").addEventListener("change", () => {
      P3.manualMode = document.getElementById("p3-manual-mode").checked;
      P3.applyManualMode();
    });

    calc.querySelectorAll('input[name="p3-unit"]').forEach(r =>
      r.addEventListener("change", ev => {
        P3.unit = ev.target.value;
        if (P3.stats && P3.stats.manual){
          toast("手动输入按韵次口径，不受此选项影响");
          return;
        }
        if (P3.method === "msoeg"){ P3.computeMsoeg(); return; }
        if (P3.stats) P3.compute(); else P3.renderMatrix();
      }));
    calc.querySelector("#p3-calc").addEventListener("click", () => {
      if (P3.manualMode){
        if (P3.method === "msoeg") P3.computeManualMsoeg();
        else P3.computeManual();
        return;
      }
      if (P3.method === "msoeg") P3.computeMsoeg();
      else P3.compute();
    });
    calc.querySelectorAll('input[name="p3-method"]').forEach(r =>
      r.addEventListener("change", ev => {
        P3.method = ev.target.value;
        if (P3.manualMode){
          P3.renderManual();
          if (P3.stats && P3.stats.manual){
            if (P3.method === "msoeg") P3.computeManualMsoeg();
            else P3.computeManual();
          }
          return;
        }
        if (!P3.segs.length) return;
        if (P3.method === "msoeg") P3.computeMsoeg();
        else P3.compute();
      }));
    const syncGmodeUI = () => {
      const yin = P3.ymMode === "yin";
      const era = P3.yinEra || "切韵";
      const mergeOnly = yin && (era === "北宋" || era === "金蒙");
      const eraRow = document.getElementById("p3-yinera-row");
      if (eraRow) eraRow.style.display = yin ? "" : "none";
      const bShe = document.getElementById("p3-g-shed");
      const bShe2 = document.getElementById("p3-g-shed2");
      if (bShe){
        bShe.style.display = (!yin || !mergeOnly) ? "" : "none";
        bShe.textContent = yin ? "一键按摄分组" : "一键按摄+等分组";
      }
      if (bShe2){
        bShe2.style.display = (!yin || mergeOnly) ? "" : "none";
        bShe2.textContent = yin
          ? "一键按摄分组（不分江宕、止蟹、梗曾）"
          : "一键按摄+等分组（江宕/止蟹/梗曾合并）";
      }
      const zrow = document.getElementById("p3-zhuangrow");
      if (zrow) zrow.style.display = yin ? "none" : "";
      const yunBtn = document.getElementById("p3-g-yun");
      if (yunBtn) yunBtn.textContent = yin ? "一键按拟音韵母分组" : "一键按韵+等分组";
      const bSplit = document.getElementById("p3-g-split");
      if (bSplit) bSplit.style.display = (yin && P3.xifen) ? "" : "none";
      const ph = document.getElementById("p3-poolhead");
      if (ph) ph.textContent = (yin ? "拟音韵母池（" + (P3.yinEra || "切韵") + "）" : "韵母池") +
        "（拖入上方分组框）";
    };
    calc.querySelectorAll('input[name="p3-gmode"]').forEach(r =>
      r.addEventListener("change", ev => {
        if (!ev.target.checked) return;
        P3.setYmMode(ev.target.value);
        syncGmodeUI();
      }));
    calc.querySelectorAll('input[name="p3-yinera"]').forEach(r =>
      r.addEventListener("change", ev => {
        if (!ev.target.checked) return;
        P3.setYinEra(ev.target.value);
        syncGmodeUI();
      }));
    calc.querySelectorAll("#p3-xifen").forEach(cb =>
      cb.addEventListener("change", ev => { P3.setXifen(ev.target.checked); syncGmodeUI(); }));
    const gsplit = grp.querySelector("#p3-g-split");
    if (gsplit) gsplit.addEventListener("click", () => P3.splitYinGroups());
    calc.querySelector("#p3-fhk").addEventListener("change", ev => P3.setFhk(ev.target.checked));
    calc.querySelector("#p3-zhuang").addEventListener("change", ev => {
      P3.zhuangToEr = ev.target.checked;
      P3.reunit();
      toast("庄组一律归二等：" + (P3.zhuangToEr ? "已开" : "已关") + "（韵母已重算，请检查分组）");
    });
    out.querySelector("#p3-exp").addEventListener("click", () => P3.exportXlsx());
    out.querySelector("#p3-extxt").addEventListener("click", () => P3.exportTxt());
    out.querySelector("#p3-expimg").addEventListener("click", () => P3.exportPNG());
    segp.querySelector("#p3-reset-read").addEventListener("click", () => P3.resetAllReadings());
    segp.querySelector("#p3-reset-grp").addEventListener("click", () => P3.resetAllGroups());

    grp.querySelector("#p3-g-add").addEventListener("click", () => P3.addGroup());
    grp.querySelector("#p3-g-reset").addEventListener("click", () => P3.resetGroups());
    grp.querySelector("#p3-g-yun").addEventListener("click", () => P3.presetYunGroups());
    grp.querySelector("#p3-g-shed").addEventListener("click", () => {
      if (P3.ymMode === "yin") P3.presetYinSheGroups(false);
      else P3.presetSheDengGroups(false);
    });
    grp.querySelector("#p3-g-shed2").addEventListener("click", () => {
      if (P3.ymMode === "yin") P3.presetYinSheGroups(true);
      else P3.presetSheDengGroups(true);
    });
    grp.addEventListener("change", ev => {
      if (ev.target.classList.contains("gname")){
        const gi = parseInt(ev.target.dataset.gi, 10);
        const g = P3.groups[gi];
        if (g){
          const oldName = g.name;
          g.name = ev.target.value;
          P3.remapGroupName(oldName, g.name);
        }
        P3.refreshAfterGroups();
      }
    });
    grp.addEventListener("click", ev => {
      if (ev.target.classList.contains("gdel")){
        const gi = parseInt(ev.target.dataset.gi, 10);
        const g = P3.groups[gi];
        if (!g) return;
        const oldName = g.name;
        P3.groups.splice(gi, 1);
        P3.dropGroupName(oldName);
        P3.syncPool();
        P3.renderPool();
        P3.refreshAfterGroups();
      }
    });
    const host = grp.querySelector("#p3-groups"), pool = grp.querySelector("#p3-pool");
    grp.addEventListener("dragstart", ev => {
      const c = ev.target.closest(".chip");
      if (c){
        ev.dataTransfer.setData("text/plain", c.dataset.y);
        ev.dataTransfer.effectAllowed = "move";
        P3._dragFrom = c.dataset.from;
        return;
      }
      const box = ev.target.closest(".gbox");
      if (box && box.dataset.g && box.dataset.g !== "-1"){
        ev.dataTransfer.setData("text/plain", "G:" + box.dataset.g);
        ev.dataTransfer.effectAllowed = "move";
      }
    });
    [host, pool].forEach(box => {
      box.addEventListener("dragover", ev => {
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
      });
      box.addEventListener("drop", ev => {
        ev.preventDefault();
        const data = ev.dataTransfer.getData("text/plain");
        const gbox = ev.target.closest(".gbox");
        if (data.indexOf("G:") === 0){
          if (gbox && gbox.dataset.g !== "-1")
            P3.moveGroup(parseInt(data.slice(2), 10), parseInt(gbox.dataset.g, 10));
          return;
        }
        if (data && gbox && P3._dragFrom !== undefined)
          P3.moveYm(data, P3._dragFrom, gbox.dataset.g);
        P3._dragFrom = undefined;
      });
    });

    /* 触屏：拖放不可用 → 点韵母选中再点组＝移入；无选中韵母时点组头＝选中组，再点另一组＝换序 */
    grp.addEventListener("click", ev => {
      if (!isTouchDevice()) return;
      const chip = ev.target.closest(".chip");
      if (chip){
        const same = P3._pickY === chip.dataset.y;
        clearPickClasses(grp);
        P3._pickY = same ? null : chip.dataset.y;
        P3._pickFrom = same ? null : chip.dataset.from;
        P3._pickG = null;
        if (!same){
          chip.classList.add("chip-pick");
          toast("已选「" + chip.dataset.y + "」：再点目标组（含未分组池）即移入；再点它自己＝取消");
        }
        return;
      }
      if (ev.target.closest("input,button,select")) return;
      const box = ev.target.closest(".gbox");
      if (!box) return;
      if (P3._pickY){
        P3.moveYm(P3._pickY, P3._pickFrom, box.dataset.g);
        P3._pickY = null; P3._pickFrom = null;
        return;
      }
      const gi = parseInt(box.dataset.g, 10);
      if (!isFinite(gi) || gi < 0){ P3._pickG = null; return; }
      clearPickClasses(grp);
      if (P3._pickG === gi){ P3._pickG = null; return; }
      if (typeof P3._pickG === "number"){
        const from = P3._pickG;
        P3._pickG = null;
        P3.moveGroup(from, gi);
        toast("已把第 " + (from + 1) + " 组移到第 " + (gi + 1) + " 组位置");
        return;
      }
      P3._pickG = gi;
      box.classList.add("gbox-pick");
      const nm = box.querySelector(".gname");
      toast("已选「" + ((nm && nm.value) || ("第" + (gi + 1) + "组")) + "」：再点另一组＝交换位置；再点它自己＝取消");
    });

    /* 韵段明细：单击＝改读音 · 双击＝看所在韵段 · 右键＝韵母移组 */
    let p3clickTimer = null;
    const seglist = segp.querySelector("#p3-seglist");
    seglist.addEventListener("click", ev => {
      const c = ev.target.closest(".chip");
      if (!c) return;
      if (p3clickTimer) return;
      const x = ev.clientX, y = ev.clientY, ch = c.dataset.ch;
      const si = parseInt(c.dataset.si, 10);
      p3clickTimer = setTimeout(() => {
        p3clickTimer = null;
        P3.showReadMenu(ch, { clientX: x, clientY: y }, isFinite(si) ? si : null);
      }, 240);
    });
    seglist.addEventListener("dblclick", ev => {
      const c = ev.target.closest(".chip");
      if (!c) return;
      if (p3clickTimer){ clearTimeout(p3clickTimer); p3clickTimer = null; }
      P3.showSegsOfChar(c.dataset.ch, ev);
    });
    seglist.addEventListener("contextmenu", ev => {
      const c = ev.target.closest(".chip");
      if (!c) return;
      ev.preventDefault();
      const si = parseInt(c.dataset.si, 10);
      P3.showGroupMenu(c.dataset.ch, ev, isFinite(si) ? si : null);
    });

    /* 结果表：右击交点格＝看通押韵段；拖动行头＝调整行列顺序（列随行同步） */
    const matrixHost = document.getElementById("p3-matrix");
    if (matrixHost){
      matrixHost.addEventListener("contextmenu", ev => {
        const th = ev.target.closest("th.p3-rh");
        if (th){
          ev.preventDefault();
          const ri = parseInt(th.dataset.g, 10);
          P3.rowLines = P3.rowLines || new Set();
          if (P3.rowLines.has(ri)) P3.rowLines.delete(ri); else P3.rowLines.add(ri);
          P3.renderMatrix();
          toast(P3.rowLines.has(ri)
            ? "已给第 " + (ri + 1) + " 行（含对应列）加细黑分隔线"
            : "已移除第 " + (ri + 1) + " 行的分隔线");
          return;
        }
        const td = ev.target.closest("td.p3-cell");
        if (!td || td.dataset.ri === undefined) return;
        ev.preventDefault();
        P3.showPairSegs(parseInt(td.dataset.ri, 10), parseInt(td.dataset.ci, 10), ev);
      });
      /* 行拖动：按住「韵部」列的行头，拖到目标行松开即可（HTML5 dnd 在表格上不稳，改走指针） */
      let dragFromIdx = -1;
      matrixHost.addEventListener("mousedown", ev => {
        const th = ev.target.closest("th[data-g]");
        if (!th || ev.button !== 0) return;
        dragFromIdx = parseInt(th.dataset.g, 10);
        th.classList.add("p3-dragging");
        document.body.style.cursor = "grabbing";
        ev.preventDefault();
      });
      window.addEventListener("mouseup", ev => {
        if (dragFromIdx < 0) return;
        const from = dragFromIdx;
        dragFromIdx = -1;
        document.body.style.cursor = "";
        matrixHost.querySelectorAll("th.p3-dragging").forEach(x => x.classList.remove("p3-dragging"));
        const el = document.elementFromPoint(ev.clientX, ev.clientY);
        let target = el && el.closest ? el.closest("th[data-g]") : null;
        if (!target && el && el.closest){
          const tr = el.closest("tr");
          const th2 = tr ? tr.querySelector("th[data-g]") : null;
          if (th2) target = th2;
        }
        if (target){
          const to = parseInt(target.dataset.g, 10);
          if (isFinite(to) && to !== from) P3.moveGroup(from, to);
        }
      });
      /* 触屏：点行头选中，再点另一行＝换序（等价于鼠标按住 ≡ 拖动） */
      matrixHost.addEventListener("click", ev => {
        if (!isTouchDevice()) return;
        const th = ev.target.closest("th[data-g]");
        if (!th) return;
        const ri = parseInt(th.dataset.g, 10);
        if (!isFinite(ri)) return;
        const cur = (typeof P3._pickRow === "number") ? P3._pickRow : null;
        matrixHost.querySelectorAll("th.p3-row-pick").forEach(x => x.classList.remove("p3-row-pick"));
        if (cur === ri){ P3._pickRow = null; return; }
        if (cur !== null){
          P3._pickRow = null;
          P3.moveGroup(cur, ri);
          toast("已把第 " + (cur + 1) + " 行移到第 " + (ri + 1) + " 行位置（列随行同步）");
          return;
        }
        P3._pickRow = ri;
        th.classList.add("p3-row-pick");
        toast("已选行头「" + (th.textContent || "").replace(/≡/g, "").trim() + "」：再点另一行＝交换顺序");
      });
    }

    P3.renderPool();
    P3.renderSegs();
    P3.renderMatrix();
    P3.applyManualMode();
  },

  render(){
    /* 依赖表未全部就绪时不自动载入 */
    const ready = this.deps.every(n => {
      const d = (typeof DataHub !== "undefined") && DataHub.get(n);
      return d && d.objects && d.objects.length;
    });
    if (!ready) return;
    if (!P3.ymOrder.length) P3.buildYmIndex();
    const has = typeof P1 !== "undefined" && P1.state &&
                P1.state.results && P1.state.results.length;
    if (P3.autoDone){
      /* 回到本页时：来源是页1 就按最新页1 结果刷新（页1/页2 改读音后同步） */
      if (P3.src === "p1" && has) P3.fromP1(true);
      return;
    }
    P3.autoDone = true;
    if (has) P3.fromP1();
    else { P3.renderSegs(); P3.renderMatrix(); }
  }
});
