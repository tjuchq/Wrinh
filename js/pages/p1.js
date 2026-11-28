"use strict";
/* ================================================================
 * js/pages/p1.js —— 页1 · 韵段提取（v0.8）
 * ----------------------------------------------------------------
 * 管线：按空行拆段 → 行尾标点前取韵脚（源字）→ 字形处理（简→繁转换、
 *      异体借音；输入字形优先，候选下拉按需给出）→ 查判定表
 *      → 多音字按首消歧（默认值倾向整段不混）→ 段内判定值一致性检测
 *      （「混」的段可人为指定判定值）→ 直接输出（复制/TXT/Excel），不落盘
 * v0.7：① 数据层整体迁移——切韵数据来自 TshetUinh.js@0.15.4（判定表
 *          收录库全部属性：母/呼/等/類/韻/聲/攝/韻別/組/五音/清濁/字母/
 *          韻圖等/簡略描述/表達式）；简繁异体来自 yitizi 包（异体字表 +
 *          OpenCC TS 繁→简反转，旧数据按新格式保留）。
 *       ② 字形规则：输入字判定表可查（已是繁体字形）→ 默认用输入字形，
 *          转换候选只要存在仍在下拉给出；查不到（简体/异体）→ 默认取第一
 *          候选；判定表查不到时向异体字借音，输出仍用输入字形（读同某字）。
 *       ③ 韵母细化到「韻+等」：东一/东三、庚二/庚三、麻二/麻三视为不同
 *          韵母；读音标识改「字[韻+等+聲]」（如 思[之三平]）。
 *       ④ 筛选合一（显示=导出，v0.6 沿袭）：上面筛出什么，导出就只出什么。
 * 判定表：判定值,字,音韻地位,簡略描述,母,呼,等,類,韻,聲,攝,韻別,組,五音,
 *      清濁,字母,韻圖等,反切,小韻號,韻目,表達式,中古拟音,上古拟音,其他读音,备注
 * ================================================================ */

/* ---- 音韻地位字符串解析与紧凑标注 ---- */
/* 例：云合三B支平 → {sm:云, kh:合, dj:三, cls:B, ym:支, tone:平} */
function parseStatus(raw){
  if (!raw || raw.length < 3) return null;
  const DENG = "一二三四", TONES = "平上去入";
  const sm = raw[0];
  let i = 1, kh = "", dj = "", cls = "", ym = "", tone = "";
  if (raw[i] === "開" || raw[i] === "合"){ kh = raw[i]; i++; }
  if (DENG.indexOf(raw[i]) >= 0){ dj = raw[i]; i++; } else return null;
  if (raw[i] === "A" || raw[i] === "B" || raw[i] === "C"){ cls = raw[i]; i++; }
  if (i !== raw.length - 2) return null;
  ym = raw[i];
  tone = raw[raw.length - 1];
  if (TONES.indexOf(tone) < 0) return null;
  return { sm, kh, dj, cls, ym, tone };
}

/* 紧凑式：母+韻+韻圖等+呼+聲（如 定蕭四開去）；中立呼（東冬鍾江模尤侯）
   不强加开合，省略该段 */
function compactStatus(p){
  return p.sm + p.ym + (p.ydtu || "") + (p.kh || "") + p.tone;
}

const P1 = {
  PUNCTS: "。，、；？！：",
  EXAMPLE: "示例/姜白石词.txt",
  CAT_ORDER: ["A", "AQ", "N", "NQ", "Q"],
  NOSETAIL: new Set([..."東冬鍾江真臻文殷元魂痕寒刪山先仙陽唐庚耕清青蒸登侵覃談鹽添咸銜嚴凡"]),
  state: {
    srcText: "", results: null, stats: null,
    s2tPos: {},          // "s2t:段:行" -> 选定繁体（逐位，会话内有效）
    polyChoices: {},     // "段:行:字" -> 选定判定值（会话内有效）
    segChoices: {},      // 段号 -> 人为指定的判定值（混/未判定段用）
    manualStatus: {},    // v0.7 字 -> 手动填写的音韻地位（判定表未收录的字用）
    viewFilter: "all",   // 分类筛选（全部 | 判定值 | 混 | 未判定）
    vf: { cat: "all", vals: {}, shes: {}, search: "" },   // v0.9 筛选（判定值/摄多选联动 + 搜字）
    hiddenSegs: {},      // v0.9 人为隐藏的韵段（bi -> true）
    forcedSegs: {},      // v0.9 人为强制显示的韵段（bi -> true）
    outMode: "rhyme",    // rhyme=只输出韵段（默认） | all=全部信息
    markPoly: true       // 多音字附加读音标识（复制/导出时字后带[韻+等+聲]）
  },

  /* 手填音韻地位 → 判定表行式候选（判定值按规则推；韵母=韻+等） */
  judgeOfStatus(desc){
    const norm = (desc || "").replace(/\s+/g, "");
    const p = parseStatus(norm);
    if (!p) return null;
    const v = p.tone === "入" ? "Q"
      : (p.tone === "平" ? (this.NOSETAIL.has(p.ym) ? "N" : "A")
                         : (this.NOSETAIL.has(p.ym) ? "NQ" : "AQ"));
    return { v, s: norm,
      sm: p.sm, kh: p.kh, dj: p.dj, cls: p.cls, ym: p.ym, tone: p.tone,
      she: (this.statusShe && this.statusShe[norm]) || "",
      ydtu: (this.statusYdtu && this.statusYdtu[norm]) || "",
      yunmu: p.ym + p.dj, manual: true };
  },

  /* ---- 简→繁：转换表（异体字表.csv 的 簡體/繁體 列反转使用）+ 词组 ----
     v0.7：简繁转换已并入异体字表（yitizi 包数据 + 旧 ST 反转保留，
     EXCLUDED_OPENCC 修正已在数据层应用）。页面反转成 简→繁候选，
     列内顺序即优先序。 */
  buildS2T(){
    const charMap = new Map();   // 简 -> [繁候选]（反转；行序=优先序）
    const d1 = DataHub.get("异体字表.csv");
    ((d1 && d1.objects) || []).forEach(o => {
      const ch = o["#字"], tards = o["繁體"] || "";
      if (!ch || !tards) return;
      for (const t of tards){
        if (t === ch) continue;   // 恒等对无转换意义
        if (!charMap.has(ch)) charMap.set(ch, []);
        if (!charMap.get(ch).includes(t)) charMap.get(ch).push(t);
      }
    });
    /* 词组：简 -> [[简词组, 繁词组]]（反转；同简词组多候选按行序取先） */
    const phraseIndex = new Map();
    const d2 = DataHub.get("简繁词组.csv");
    ((d2 && d2.objects) || []).forEach(o => {
      const trad = o["繁"], simp = o["簡"];
      if (!trad || !simp || simp === trad) return;
      if (!phraseIndex.has(simp[0])) phraseIndex.set(simp[0], []);
      phraseIndex.get(simp[0]).push([simp, trad]);
    });
    phraseIndex.forEach(list => list.sort((a, b) => b[0].length - a[0].length));
    this.charMap = charMap;
    /* 繁→简反向索引（v0.9 搜字繁简互认用） */
    const rev = new Map();
    charMap.forEach((tards, s) => tards.forEach(t => {
      if (!rev.has(t)) rev.set(t, []);
      if (!rev.get(t).includes(s)) rev.get(t).push(s);
    }));
    this.charRev = rev;
    this.phraseIndex = phraseIndex;
  },

  /* ---- 异体字图（yitizi 语义）：字 -> Set(异体字) ----
     展开规则照搬 yitizi 包 build_lib：
     - 全等列：并查集成组，组内两两连边；
     - 語義交疊 + 其他異體：交叠组，组内各字的全等组展开后两两连边；
     - EXCLUDED_CHARS 不收其任何异体关系；EXCLUDED_EQUIVALENT_PAIRS 剔除。 */
  EXCLUDED_CHARS: new Set(["苎", "蒙", "懞", "矇", "朦", "芸", "弁", "皝", "徠", "倈", "艫", "舻", "舮"]),
  EXCLUDED_EQUIV: new Set(["瀋|沉", "干|乾", "榦|乾", "搋|弌", "坯|壊", "坯|壞"]),
  buildYitizi(){
    const parent = new Map();
    const find = x => {
      if (!parent.has(x)) parent.set(x, x);
      while (parent.get(x) !== x){ parent.set(x, parent.get(parent.get(x))); x = parent.get(x); }
      return x;
    };
    const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
    const groups = [];   // 交叠组（字符连写串）
    const d = DataHub.get("异体字表.csv");
    ((d && d.objects) || []).forEach(o => {
      const entry = o["#字"];
      if (!entry) return;
      const exPair = (a, b) =>
        this.EXCLUDED_EQUIV.has(a + "|" + b) || this.EXCLUDED_EQUIV.has(b + "|" + a);
      /* 全等 */
      let equiv = (o["全等"] || "").split("").filter(c =>
        !this.EXCLUDED_CHARS.has(c) && !exPair(entry, c));
      if (equiv.length && !this.EXCLUDED_CHARS.has(entry)){
        union(entry, equiv[0]);
        equiv.forEach(c => union(entry, c));
      }
      /* 交叠（含其他異體） */
      const inter = (o["語義交疊"] || "") + (o["其他異體"] || "");
      if (inter){
        const mems = [...new Set((entry + inter).split(""))]
          .filter(c => !this.EXCLUDED_CHARS.has(c));
        if (mems.length > 1) groups.push(mems);
      }
      /* 简繁对应不进异体图（那是转换表职责） */
    });
    /* 图：全等组内两两连 + 交叠组（按全等组展开）两两连 */
    const g = new Map();
    const connect = (a, b) => {
      if (a === b) return;
      if (!g.has(a)) g.set(a, new Set());
      if (!g.has(b)) g.set(b, new Set());
      g.get(a).add(b);
      g.get(b).add(a);
    };
    const members = new Map();   // 根 -> [组员]（全等组）
    parent.forEach((_, x) => {
      const r = find(x);
      if (!members.has(r)) members.set(r, []);
      members.get(r).push(x);
    });
    const grpOf = x => members.get(find(x)) || [x];
    members.forEach(list => {
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++) connect(list[i], list[j]);
    });
    groups.forEach(mems => {
      const gs = mems.map(grpOf);
      for (let i = 0; i < gs.length; i++)
        for (let j = i + 1; j < gs.length; j++)
          gs[i].forEach(a => gs[j].forEach(b => connect(a, b)));
    });
    this.yitiziGraph = g;
    return g;
  },

  /* 整句转换（题名用）：词组优先，字级取建议项或已选值 */
  convert(text){
    if (!this.charMap) this.buildS2T();
    let out = "";
    let i = 0;
    while (i < text.length){
      const ch = text[i];
      const cands = this.phraseIndex.get(ch);
      let hit = null;
      if (cands){
        for (const p of cands){
          if (text.startsWith(p[0], i)){ hit = p; break; }
        }
      }
      if (hit){ out += hit[1]; i += hit[0].length; continue; }
      const cc = this.charMap.get(ch);
      out += (cc && cc.length) ? cc[0] : ch;   // 题名取建议项
      i++;
    }
    return out;
  },

  /* 字形候选（v0.7）：输入字形优先——判定表可查时默认用输入字形；
     简繁转换/异体候选只要存在仍在下拉给出。返回 null=无候选交互。 */
  charCands(srcCh){
    if (!this.judgeMap) this.buildJudge();
    if (!this.charMap) this.buildS2T();
    if (!this.yitiziGraph) this.buildYitizi();
    /* v0.10：候选一律收敛到判定表收录的字形（候选未收时用其异体邻居中
       判定表可查的字形替代），保证后续判定零跳转 */
    const conv = t => {
      if (this.judgeMap.has(t)) return t;
      return [...(this.yitiziGraph.get(t) || [])]
        .find(v => this.judgeMap.has(v)) || null;
    };
    const s2tOK = [];
    (this.charMap.get(srcCh) || []).forEach(t => {
      const c = conv(t);
      if (c && c !== srcCh && !s2tOK.includes(c)) s2tOK.push(c);
    });
    const ytz = [];
    (this.yitiziGraph.get(srcCh) || []).forEach(v => {
      if (this.judgeMap.has(v) && v !== srcCh && !s2tOK.includes(v)) ytz.push(v);
    });
    const others = s2tOK.concat(ytz);
    if (this.judgeMap.has(srcCh)){
      /* 输入字形默认；有其他字形候选才出下拉 */
      return others.length ? [srcCh].concat(others) : null;
    }
    /* 判定表查不到（简体等）：默认=第一候选；无候选则维持原字（判 missing） */
    return others.length ? others : null;
  },

  /* 字形匹配集（v0.9，搜字/统计用）：字本身 + 简繁转换双向 + 异体字 */
  matchChars(ch){
    if (!this.charMap) this.buildS2T();
    const set = new Set([ch]);
    (this.charMap.get(ch) || []).forEach(t => set.add(t));
    (this.charRev.get(ch) || []).forEach(s => set.add(s));
    if (!this.yitiziGraph) this.buildYitizi();
    (this.yitiziGraph.get(ch) || []).forEach(v => set.add(v));
    return set;
  },

  /* ---- 韵段可见性（v0.9：分类 AND 判定值多选 AND 摄多选 AND 搜字，
     另受人为隐藏/强制显示控制；显示 = 导出） ----
     判定值/摄/搜字为「同字联动」：段内存在一个字同时满足已勾条件即匹配 */
  segVisible(r){
    const st = this.state;
    if (st.forcedSegs[r.bi]) return true;
    if (st.hiddenSegs[r.bi]) return false;
    const vf = st.vf;
    const cat = this.segCat(r.chars, r.bi);
    if (vf.cat !== "all" && cat !== vf.cat) return false;
    const wantVals = Object.keys(vf.vals).filter(k => vf.vals[k]);
    const wantShes = Object.keys(vf.shes).filter(k => vf.shes[k]);
    const search = (vf.search || "").trim();
    const chars = [...new Set(search.split(""))];
    if (!wantVals.length && !wantShes.length && !chars.length) return true;
    return r.chars.some(c => {
      if (wantVals.length && !wantVals.includes(c.chosen)) return false;
      if (wantShes.length){
        const she = (c.candidates.find(x => x.s === c.chosenKey) || {}).she || "";
        if (!wantShes.includes(she)) return false;
      }
      if (chars.length){
        const set = this.matchChars(c.ch);
        if (!chars.some(sc => set.has(sc))) return false;
      }
      return true;
    });
  },

  /* ---- 输入解析：空行分段；行等于当前标题 = 换韵新段 ---- */
  parseInput(text){
    const blocks = [];
    let cur = null;
    const push = () => { if (cur){ blocks.push(cur); cur = null; } };
    for (const raw of text.split(/\r\n|\r|\n/)){
      const line = raw.trim();
      if (!line){ push(); continue; }
      if (!cur) cur = { title: line, lines: [] };
      else if (line === cur.title){ push(); cur = { title: line, lines: [] }; }
      else cur.lines.push(line);
    }
    push();
    return blocks;
  },

  /* ---- 韵脚提取：行尾标点（。，、；？！：）前一字（源字） ---- */
  rhymeSrcOf(line){
    if (!line) return null;
    const last = line[line.length - 1];
    if (this.PUNCTS.indexOf(last) < 0) return null;   // 行尾无标点：非韵脚行
    const cand = line.length >= 2 ? line[line.length - 2] : "";
    if (!cand || !/[\u3400-\u9fff\uf900-\ufaff]/.test(cand)) return { bad: cand };
    return { ch: cand };
  },

  /* ---- 判定表索引：字 -> 行对象（v0.7 全字段直读，列名=TshetUinh 原生） ---- */
  buildJudge(){
    const map = new Map();
    const d = DataHub.get("中古韵字判定表.csv");
    ((d && d.objects) || []).forEach(o => {
      const ch = o["字"];
      if (!ch) return;
      if (!map.has(ch)) map.set(ch, []);
      map.get(ch).push({
        v: o["判定值"] || "", s: o["音韻地位"] || "",
        sm: o["母"] || "", kh: o["呼"] || "", dj: o["等"] || "",
        cls: o["類"] || "", ym: o["韻"] || "", tone: o["聲"] || "",
        she: o["攝"] || "", ydtu: o["韻圖等"] || "",
        yunmu: (o["韻"] || "") + (o["等"] || "")   // 韻+等（東一/之三，页2韵母用）
      });
    });
    this.judgeMap = map;
    return map;
  },

  judgeChar(ch){
    const entries = (this.judgeMap || this.buildJudge()).get(ch) || [];
    /* v0.9：全部读音都是候选（不再按判定值去重）——野/趣/否这类同判定值
       多音字也可选；音韻地位串 s 作读音唯一键 */
    const seen = new Set();
    const cands = [];
    entries.forEach(e => {
      if (e.s && !seen.has(e.s)){ seen.add(e.s); cands.push({ ...e }); }
    });
    if (cands.length){
      return {
        status: cands.length > 1 ? "poly" : "ok",
        candidates: cands,
        via: null
      };
    }
    /* 手填音韻地位（v0.7）：判定表未收录时用户手动填写，优先于异体借音 */
    if (this.state.manualStatus[ch]){
      const m = this.judgeOfStatus(this.state.manualStatus[ch]);
      if (m) return { status: "ok", candidates: [m], via: null };
    }
    /* 异体借音（v0.7）：输入字形优先——读音取判定表可查的异体字，字形保持输入 */
    if (!this.yitiziGraph) this.buildYitizi();
    const cands2 = [];
    const seen2 = new Set();
    (this.yitiziGraph.get(ch) || []).forEach(v => {
      (this.judgeMap.get(v) || []).forEach(e => {
        if (e.s && !seen2.has(e.s)){ seen2.add(e.s); cands2.push({ ...e, via: v }); }
      });
    });
    if (cands2.length)
      return { status: cands2.length > 1 ? "poly" : "ok", candidates: cands2, via: true };
    return { status: "missing", candidates: [{ v: "", y: "", s: "" }] };
  },

  /* 音韻地位表（中古音韵地位表.csv v0.7 全字段版）：描述 → 各字段（韵图等兜底用） */
  buildStatus(){
    const d = DataHub.get("中古音韵地位表.csv");
    const ydtu = {}, she = {};
    ((d && d.objects) || []).forEach(o => {
      const raw = (o["音韻地位"] || "").replace(/\s+/g, "");
      if (!raw) return;
      if (o["韻圖等"]) ydtu[raw] = o["韻圖等"];
      if (o["攝"]) she[raw] = o["攝"];
    });
    this.statusYdtu = ydtu;
    this.statusShe = she;
  },

  /* 音韻地位 → 紧凑式（含韵图等）：心之四开平 */
  statusCompact(raw){
    const norm = (raw || "").replace(/\s+/g, "");
    const p = parseStatus(norm);
    if (!p) return null;
    p.ydtu = (this.statusYdtu && this.statusYdtu[norm]) || "";
    return compactStatus(p);
  },

  /* 多音字选项标签：判定值（音韻地位紧凑式），如 AQ（定蕭四開去）；
     异体借音时标注「读同某字」 */
  polyOptionLabel(cd){
    let inner;
    if (cd.ym)
      inner = (cd.sm || "") + cd.ym + (cd.ydtu || "") + (cd.kh || "") + (cd.tone || "");
    else
      inner = this.statusCompact(cd.s) || "";
    if (cd.via) inner += "，读同" + cd.via;
    return inner ? cd.v + "（" + inner + "）" : cd.v + "（音韵地位待填）";
  },

  /* v0.9 标识规则：仅多等韵 東/庚/麻/歌 标识带切韵等（[韻+等+聲]），
     其余只 [韻+聲]——与页2 韵母归一规则一致 */
  NORM_YM_DENG: { 東: "一三", 庚: "二三", 麻: "二三", 歌: "一三" },

  /* v0.10 互认摄（多音字默认值打分用）：候选摄在段内无支持时，
     用互认摄的支持数加成——江宕/梗曾 ×2，止蟹/遇流效/果假 ×1 */
  SHE_ALLY: {
    江: { 宕: 2 }, 宕: { 江: 2 },
    梗: { 曾: 2 }, 曾: { 梗: 2 },
    止: { 蟹: 1 }, 蟹: { 止: 1 },
    遇: { 流: 1, 效: 1 }, 流: { 遇: 1, 效: 1 }, 效: { 遇: 1, 流: 1 },
    果: { 假: 1 }, 假: { 果: 1 },
  },

  /* 读音标识（v0.9）：选定读音的「[韻+聲]」（多等韵 東/庚/麻/歌 为 [韻+等+聲]）；
     拆列字段缺失时解析音韻地位串兜底 */
  markOf(c){
    const cd = (c.candidates || []).find(x => x.s === c.chosenKey);
    if (cd){
      let ym, dj, tone;
      if (cd.ym && cd.tone){
        ym = cd.ym; tone = cd.tone;
        dj = cd.dj || (parseStatus(cd.s || "") || {}).dj || "";
      } else {
        const p = parseStatus(cd.s || "");
        if (!p) return c.chosen || "";
        ym = p.ym; dj = p.dj; tone = p.tone;
      }
      return this.NORM_YM_DENG[ym] ? ym + dj + tone : ym + tone;
    }
    return c.chosen || "";
  },

  /* ---- 段内判定值一致性（v0.8）：忽略未定值字，按其余字判段 ----
     人为指定 > 全部一致 > 混中占比最多 >70% 直接按多数（仍标红，保留修改框）
     > 混 > 全段无值 = 「未判定」（仅提示，不给修改框） */
  segCat(chars, bi){
    const manual = this.state.segChoices[bi];
    if (manual) return manual;
    if (!chars.length) return "—";
    const valued = chars.filter(c => c.chosen);
    if (!valued.length) return "未判定";
    const cnt = {};
    valued.forEach(c => { cnt[c.chosen] = (cnt[c.chosen] || 0) + 1; });
    const vals = Object.keys(cnt);
    if (vals.length === 1) return vals[0];
    const sorted = vals.sort((a, b) => cnt[b] - cnt[a]);
    if (sorted.length && cnt[sorted[0]] / valued.length > 0.7) return sorted[0];
    return "混";
  },

  /* 段是否需要标红/给修改框（v0.8）：
     有不一致（无论是否已按多数判定）→ 标红+修改框；全段无值 → 标红无框 */
  segWarn(chars){
    if (!chars.length) return { red: false, editable: false, majority: false };
    const valued = chars.filter(c => c.chosen);
    if (!valued.length) return { red: true, editable: false, majority: false };
    const cnt = {};
    valued.forEach(c => { cnt[c.chosen] = (cnt[c.chosen] || 0) + 1; });
    const vals = Object.keys(cnt);
    const majority = vals.length > 1 && cnt[vals.sort((a, b) => cnt[b] - cnt[a])[0]] /
      valued.length > 0.7;
    return { red: vals.length > 1, editable: vals.length > 1, majority };
  },

  /* ---- 主流程 ---- */
  run(){
    const src = document.getElementById("p1-input").value;
    if (!src.trim()){ toast("请先输入或导入韵文文本"); return; }
    const jd = DataHub.get("中古韵字判定表.csv");
    if (jd && jd.error){ toast("判定表加载失败：" + jd.error); return; }
    this.buildS2T();
    this.buildJudge();
    this.buildStatus();
    this.state.srcText = src;
    this.recompute();
  },

  /* 每次选择（简繁逐位 / 多音字读音 / 段判定值）变化后都从这里重算 */
  recompute(){
    const st = this.state;
    const blocks = this.parseInput(st.srcText);
    const results = [];
    const stats = { segs: 0, rhymes: 0, poly: 0, missing: 0, s2t: 0,
                    skippedLines: 0, badLines: 0 };
    blocks.forEach((b, bi) => {
      const title = this.convert(b.title);   // 题名取建议项
      const chars = [];
      b.lines.forEach((line, li) => {
        const r = this.rhymeSrcOf(line);
        if (r === null){ stats.skippedLines++; return; }
        if (r.bad !== undefined){ stats.badLines++; return; }
        const srcCh = r.ch;
        const sKey = "s2t:" + bi + ":" + li;
        const s2tCands = this.charCands(srcCh);
        let ch = srcCh;
        if (s2tCands){
          stats.s2t++;
          ch = st.s2tPos[sKey] || s2tCands[0];   // 建议项 = 第一候选
        }
        const j = this.judgeChar(ch);
        let chosenKey = null, chosen = null;
        if (j.candidates.length && j.status !== "missing"){
          chosenKey = j.candidates[0].s;          // 音韻地位串 = 读音唯一键
          chosen = j.candidates[0].v;
          if (j.status === "poly") stats.poly++;
        } else stats.missing++;
        const key = bi + ":" + li + ":" + ch;
        if (j.status === "poly" && st.polyChoices[key] &&
            j.candidates.some(c => c.s === st.polyChoices[key])){
          chosenKey = st.polyChoices[key];
          chosen = j.candidates.find(c => c.s === chosenKey).v;
        }
        chars.push({ srcCh, s2tCands, s2tKey: s2tCands ? sKey : null,
                     ch, status: j.status, candidates: j.candidates,
                     chosen, chosenKey, key, li });   // li=行下标（页2 改读音回写用）
      });
      stats.segs++;
      stats.rhymes += chars.length;
      results.push({ no: results.length + 1, bi, title, chars });
    });

    /* v0.9c：先算各字初始韵母/摄（默认第一候选）——供多音字打分比较 */
    results.forEach(r => r.chars.forEach(c => {
      const cd = c.candidates.find(x => x.s === c.chosenKey) || c.candidates[0] || null;
      c.yunmu = cd ? (cd.yunmu || cd.ym || "") : "";
      c.she = cd ? (cd.she || "") : "";
    }));

    /* 多音字默认值倾向（v0.9b，针对所有多音字）：
       主分 = 候选判定值的段内支持数（×100）
       + 候选韵母的段内支持数（×5）
       + 候选所摄的段内支持数（×3）——三级全部按支持数加权。 */
    results.forEach(r => {
      r.chars.forEach(c => {
        if (c.status !== "poly") return;
        if (st.polyChoices[c.key] &&
            c.candidates.some(x => x.s === st.polyChoices[c.key])){
          c.chosenKey = st.polyChoices[c.key];
          c.chosen = c.candidates.find(x => x.s === c.chosenKey).v;
          return;
        }
        const others = r.chars.filter(x => x !== c && x.chosen);
        const cnt = {};
        others.forEach(x => { cnt[x.chosen] = (cnt[x.chosen] || 0) + 1; });
        const rcnt = {};
        others.forEach(x => { if (x.yunmu) rcnt[x.yunmu] = (rcnt[x.yunmu] || 0) + 1; });
        const scnt = {};
        others.forEach(x => { if (x.she) scnt[x.she] = (scnt[x.she] || 0) + 1; });
        let best = null, bs = -1;
        c.candidates.forEach(cd => {
          /* v0.10：互认摄支持数——江宕/梗曾 ×2，止蟹/遇流效/果假 ×1 */
          const ally = this.SHE_ALLY[cd.she] || {};
          let aScore = 0;
          Object.keys(ally).forEach(k => { aScore += (scnt[k] || 0) * ally[k]; });
          const s = (cnt[cd.v] || 0) * 100 +
            (rcnt[cd.yunmu] || 0) * 5 +
            (scnt[cd.she] || 0) * 3 + aScore;
          if (s > bs){ bs = s; best = cd; }
        });
        if (best){ c.chosenKey = best.s; c.chosen = best.v; }
      });
    });

    /* 终值：选定读音的韵母（韻+等）与借音来源 */
    results.forEach(r => r.chars.forEach(c => {
      const cd = c.candidates.find(x => x.s === c.chosenKey) || null;
      c.yunmu = cd ? (cd.yunmu || cd.ym || "") : "";
      c.via = (cd && cd.via) || "";
    }));

    st.results = results;
    st.stats = stats;
    this.renderResults();
  },

  renderResults(){
    const st = this.state;
    const out = document.getElementById("p1-out");
    if (!st.results){ out.innerHTML = ""; return; }
    out.innerHTML = "";

    /* ① 统计行（v0.9：筛选功能整体移到下方筛选面板） */
    const mixedCount = st.results.filter(r => this.segWarn(r.chars).red).length;
    const s = st.stats;
    const stat = document.createElement("div");
    stat.className = "stats-line";
    stat.innerHTML = "共 " + s.segs + " 段 · " + s.rhymes + " 个韵脚字 · 多音字 " +
      s.poly + " 处（待确认） · 未定值 " + s.missing + " 字 · 判定不一致段 " +
      mixedCount + " · 跳过无标点行 " + s.skippedLines + " · 异常行 " + s.badLines;
    out.appendChild(stat);

    /* ①b 筛选面板（v0.9：分类 + 判定值多选 + 摄多选（同字联动）+ 搜字） */
    const SHE_LIST = ["通","江","止","遇","蟹","臻","山","效","果","假",
                      "宕","梗","曾","流","深","咸"];
    const fsel = document.createElement("div");
    fsel.className = "panel";
    const vfChk = (kind, val, label) =>
      '<label style="margin-right:' + (kind === "shes" ? "3px" : "10px") +
      ';white-space:nowrap"><input type="checkbox"' +
      ' data-fkind="' + kind + '" data-fval="' + esc(val) + '"' +
      (st.vf[kind][val] ? " checked" : "") + '> ' + esc(label) + "</label>";
    fsel.innerHTML =
      "<h3>筛选（显示 = 导出）</h3>" +
      '<div class="opt-row">分类：<select id="p1-vf-cat">' +
      '<option value="all"' + (st.vf.cat === "all" ? " selected" : "") + '>全部韵段</option>' +
      this.CAT_ORDER.map(c => '<option value="' + esc(c) + '"' +
        (st.vf.cat === c ? " selected" : "") + '>仅 ' + esc(c) + '</option>').join("") +
      '<option value="混"' + (st.vf.cat === "混" ? " selected" : "") + '>仅 混</option>' +
      '<option value="未判定"' + (st.vf.cat === "未判定" ? " selected" : "") + '>仅 未判定</option>' +
      "</select>" +
      '　<span class="mount-note">判定值 / 摄 / 搜字为同字联动：段内存在同时满足已勾条件的字即入选（如勾「山咸」+「N、NQ」= 含山咸摄平上去字的段）</span></div>' +
      '<div class="opt-row">判定值（可多选，不勾=不限）：' +
      this.CAT_ORDER.map(c => vfChk("vals", c, c)).join("") + "</div>" +
      '<div class="opt-row">摄（可多选，不勾=不限）：' +
      SHE_LIST.map(sh => vfChk("shes", sh, sh)).join("") + "</div>" +
      '<div class="opt-row">搜字（≤10 字，含其繁简/异体形，段内含任一字即入选；不填=不限）：' +
      '<input id="p1-vf-srch" value="' + esc(st.vf.search || "") +
      '" maxlength="10" style="width:180px" placeholder="如：野否趣">' +
      '　<button id="p1-vf-clear">重置筛选</button>' +
      '<span class="mount-note" style="margin:0">每个韵段行尾的「隐藏」可人为删去该段；被隐藏/筛除的段见下方折叠区，可随时恢复</span></div>';
    out.appendChild(fsel);
    fsel.querySelector("#p1-vf-cat").addEventListener("change", ev => {
      st.vf.cat = ev.target.value;
      this.renderResults();
    });
    fsel.querySelectorAll("input[data-fkind]").forEach(cb =>
      cb.addEventListener("change", ev => {
        st.vf[ev.target.dataset.fkind][ev.target.dataset.fval] = ev.target.checked;
        this.renderResults();
      }));
    fsel.querySelector("#p1-vf-srch").addEventListener("change", ev => {
      st.vf.search = ev.target.value.slice(0, 10);
      ev.target.value = st.vf.search;
      this.renderResults();
    });
    fsel.querySelector("#p1-vf-clear").addEventListener("click", () => {
      st.vf = { cat: "all", vals: {}, shes: {}, search: "" };
      this.renderResults();
    });

    /* ② 结果表（v0.9：segVisible 统一判定；行尾「隐藏」按钮） */
    const table = document.createElement("div");
    table.className = "panel";
    let html = '<table><thead><tr><th style="width:52px">编号</th>' +
      '<th style="width:96px">分类</th><th style="width:230px">题名' +
      '</th><th>韵段（逐字 · 判定值）</th><th style="width:56px">操作</th></tr></thead><tbody>';
    st.results.forEach(r => {
      const cat = this.segCat(r.chars, r.bi);
      const w = this.segWarn(r.chars);
      if (!this.segVisible(r)) return;
      html += '<tr' + (w.red && !st.segChoices[r.bi] ? ' class="row-mixed"' : "") +
        '><td>' + r.no + '</td><td>';
      if (w.editable){
        /* 不一致段：给人为指定判定值的下拉框（>70% 已自动按多数，仍可改） */
        const auto = st.segChoices[r.bi] ? "自动" :
          (w.majority ? "自动（已按多数）" : "自动（不一致）");
        html += '<select class="poly-sel" data-seg="' + r.bi + '">' +
          '<option value=""' + (st.segChoices[r.bi] ? "" : " selected") + '>' +
          esc(auto) + '</option>' +
          this.CAT_ORDER.map(c => '<option value="' + esc(c) + '"' +
            (st.segChoices[r.bi] === c ? " selected" : "") + '>' + esc(c) + '</option>').join("") +
          '</select>';
      } else {
        html += '<b>' + esc(cat) + '</b>' +
          (cat === "未判定" ? '<span class="mount-note">（全段无判定值）</span>' : "");
      }
      html += '</td><td>' + esc(r.title) + '</td><td class="jseg">';
      r.chars.forEach(c => {
        if (c.s2tCands){
          /* 简→繁逐位选择（主框内联，同字不同段可不同繁体） */
          html += '<span class="jch poly"><select class="poly-sel" data-skey="' +
            esc(c.s2tKey) + '">' +
            c.s2tCands.map(t => '<option value="' + esc(t) + '"' +
              (t === c.ch ? " selected" : "") + '>' + esc(t) + '</option>').join("") +
            '</select></span>';
        }
        if (c.status === "poly"){
          html += '<span class="jch poly"><span class="jchar">' + esc(c.ch) +
            '</span><select class="poly-sel" data-key="' + esc(c.key) + '">' +
            c.candidates.map(cd => {
              const label = this.polyOptionLabel(cd);
              return '<option value="' + esc(cd.s) + '"' +
                (cd.s === c.chosenKey ? " selected" : "") +
                ' title="' + esc(cd.s) + '">' + esc(label) + '</option>';
            }).join("") + '</select></span>';
        } else if (c.status === "missing"){
          /* v0.7：未定值 → 用户手动填写音韻地位（如 端一東平），判定值自动推 */
          html += '<span class="jch miss"><span class="jchar">' + esc(c.ch) +
            '</span><input class="manual-status" data-mch="' + esc(c.ch) +
            '" value="' + esc(st.manualStatus[c.ch] || "") +
            '" placeholder="音韵地位" style="width:96px">' +
            '<span class="jval miss">未定值</span></span>';
        } else {
          const cd = c.candidates[0];
          let tip = "";
          if (cd.s){ const p = parseStatus(cd.s); if (p) tip = compactStatus(p); }
          if (cd.via) tip = (tip ? tip + "，" : "") + "读同" + cd.via;
          if (cd.manual){
            /* 手填音韻地位：可继续修改/清空 */
            html += '<span class="jch"><span class="jchar">' + esc(c.ch) +
              '</span><input class="manual-status" data-mch="' + esc(c.ch) +
              '" value="' + esc(st.manualStatus[c.ch] || "") +
              '" placeholder="音韵地位" style="width:96px" title="' + esc(tip) + '">' +
              '<span class="jval">' + esc(cd.v) + '</span></span>';
          } else {
            html += '<span class="jch"><span class="jchar">' + esc(c.ch) +
              '</span><span class="jval" title="' + esc(tip) + '">' +
              esc(cd.v) + (cd.via ? '<span class="mount-note">同' + esc(cd.via) + '</span>' : "") +
              '</span></span>';
          }
        }
      });
      html += '</td><td><button class="seg-hide" data-hb="' + r.bi +
        '" title="' + (st.forcedSegs[r.bi] ? "取消强制显示（恢复按筛选判定）"
                                           : "从显示与导出中删去该段（可随时恢复）") + '">' +
        (st.forcedSegs[r.bi] ? "取消强制" : "隐藏") + '</button></td></tr>';
    });
    html += '</tbody></table>';
    table.innerHTML = html;
    out.appendChild(table);

    /* ②b 已隐藏/被筛除的韵段（折叠区，可人为恢复显示） */
    const invis = st.results.filter(r => !this.segVisible(r));
    if (invis.length){
      const hd = document.createElement("div");
      hd.innerHTML = '<details class="panel"><summary>已隐藏 / 被筛除的韵段（' +
        invis.length + '）—— 点「显示」可恢复</summary><table><tbody>' +
        invis.map(r => '<tr><td style="width:52px">' + r.no + '</td>' +
          '<td style="width:230px">' + esc(r.title) + '</td>' +
          '<td>' + esc(r.chars.map(c => c.ch).join("")) + '</td>' +
          '<td style="width:56px"><button class="seg-show" data-sb="' + r.bi +
          '">显示</button></td></tr>').join("") +
        '</tbody></table></details>';
      out.appendChild(hd);
    }

    /* ③ 输出形式与导出（v0.9：筛选只保留上方统计行一处（显示=导出），
          两种输出形式都遵循它；结果不落盘） */
    const cats = [...new Set(st.results.map(r => this.segCat(r.chars, r.bi)))]
      .filter(c => c !== "—");
    cats.sort((a, b) => {
      const order = this.CAT_ORDER.concat(["混", "未判定"]);
      const ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    });
    const catLabel = c => (c === "混" || c === "未判定") ? "仅 " + c : "仅判定值 " + c;
    const opt = document.createElement("div");
    opt.className = "panel";
    opt.innerHTML =
      '<h3>输出形式</h3>' +
      '<div class="opt-row">' +
      '<label><input type="radio" name="p1-om" value="rhyme"' +
        (st.outMode === "rhyme" ? " checked" : "") + '> 只输出韵段</label>' +
      '<label><input type="radio" name="p1-om" value="all"' +
        (st.outMode === "all" ? " checked" : "") + '> 全部信息（编号/分类/题名/韵段）</label>' +
      '<span class="mount-note" style="margin:0">导出范围 = 上方「筛选」当前所选</span>' +
      '</div>' +
      '<div class="opt-row" style="margin-top:10px">' +
      '<label><input type="checkbox" id="p1-markpoly"' +
        (st.markPoly ? " checked" : "") + '> 多音字附加读音标识</label>' +
      '<span class="mount-note" style="margin:0">勾选后所有多音字（含同一判定值的不同读音，如 野/趣/否）附加读音标识：多等韵 东/庚/麻/歌 为「字[韵+等+声]」（如 野[麻三上]），其余为「字[韵+声]」（如 思[之平]）；页2 按读音分字</span>' +
      "</div>" +
      '<div class="btn-row">' +
      '<button id="p1-copy">复制结果</button>' +
      '<button id="p1-txt">导出 TXT</button>' +
      '<button id="p1-xls">导出 Excel</button>' +
      '<span class="mount-note" id="p1-export-hint"></span>' +
      '</div>';
    out.appendChild(opt);

    opt.querySelectorAll('input[name="p1-om"]').forEach(r =>
      r.addEventListener("change", ev => {
        st.outMode = ev.target.value;
        this.renderResults();
      }));
    opt.querySelector("#p1-markpoly").addEventListener("change", ev => {
      st.markPoly = ev.target.checked;
      this.updateHint();
    });
    opt.querySelector("#p1-copy").addEventListener("click", () => this.copyOut());
    opt.querySelector("#p1-txt").addEventListener("click", () => this.exportTxt());
    opt.querySelector("#p1-xls").addEventListener("click", () => this.exportXls());
    this.updateHint();

    /* ④ 选择交互：改动 → 重算 → 下方自动变化 */
    out.querySelectorAll("select[data-skey]").forEach(sel =>
      sel.addEventListener("change", ev => {
        st.s2tPos[ev.target.dataset.skey] = ev.target.value;
        this.recompute();
      }));
    out.querySelectorAll("select.poly-sel[data-key]").forEach(sel =>
      sel.addEventListener("change", ev => {
        st.polyChoices[ev.target.dataset.key] = ev.target.value;
        this.recompute();
      }));
    out.querySelectorAll("select[data-seg]").forEach(sel =>
      sel.addEventListener("change", ev => {
        st.segChoices[ev.target.dataset.seg] = ev.target.value;
        this.recompute();
      }));
    /* v0.7：手动填写音韵地位（未定值字），按字生效（同字跨段共享） */
    out.querySelectorAll("input.manual-status").forEach(inp =>
      inp.addEventListener("change", ev => {
        const ch = ev.target.dataset.mch;
        const v = ev.target.value.trim();
        if (v) st.manualStatus[ch] = v;
        else delete st.manualStatus[ch];
        this.recompute();
    }));
    /* v0.9：人为隐藏 / 恢复显示韵段 */
    out.querySelectorAll("button.seg-hide").forEach(btn =>
      btn.addEventListener("click", ev => {
        const bi = ev.target.dataset.hb;
        if (st.forcedSegs[bi]) delete st.forcedSegs[bi];   // 取消强制
        else st.hiddenSegs[bi] = true;                     // 人为隐藏
        this.renderResults();
      }));
    out.querySelectorAll("button.seg-show").forEach(btn =>
      btn.addEventListener("click", ev => {
        const bi = ev.target.dataset.sb;
        delete st.hiddenSegs[bi];
        delete st.forcedSegs[bi];
        st.forcedSegs[bi] = true;
        this.renderResults();
      }));
  },

  /* ---- 导出 ----
     v0.6/v0.7：筛选只有 viewFilter 一个（显示=导出），outMode 只决定行格式；
     多音字标识 = 「字[韻+等+聲]」（如 思[之三平]） */
  exportRows(){
    const st = this.state;
    let rows = st.results.filter(r => this.segVisible(r)).map(r => ({
      no: r.no, cat: this.segCat(r.chars, r.bi), title: r.title,
      str: r.chars.map(c => c.ch +
        (st.markPoly && c.status === "poly" ? "[" + this.markOf(c) + "]" : "")).join("")
    }));
    return rows;
  },

  /* 页2「用页1结果生成」取数口：遵循当前筛选，逐段带选定读音的韵母（韻+等）
     与读音标识（val=韻+等+聲，页2 按读音分字）；每字带 li（行下标），
     供页2 改读音后回写 polyChoices */
  exportSegs(){
    const allow = new Set(this.exportRows().map(r => r.no));
    return this.state.results.filter(r => allow.has(r.no))
      .map(r => r.chars.map(c => ({
        ch: c.ch, val: c.status === "poly" ? this.markOf(c) : "",
        ym: c.yunmu || "", li: c.li })));
  },

  /* 段元数据（与 exportSegs 段序一致）：bi=results 下标、no=段号（页2 回写定位） */
  exportSegsMeta(){
    const allow = new Set(this.exportRows().map(r => r.no));
    return this.state.results.filter(r => allow.has(r.no))
      .map(r => ({ bi: r.bi, no: r.no }));
  },

  buildTsv(){
    const rows = this.exportRows();
    if (this.state.outMode === "all"){
      return ["编号\t分类\t题名\t韵段"].concat(
        rows.map(r => [r.no, r.cat, r.title, r.str].join("\t"))).join("\r\n");
    }
    return rows.map(r => r.str).join("\r\n");
  },

  updateHint(){
    const el = document.getElementById("p1-export-hint");
    if (!el) return;
    const st = this.state;
    const rows = this.exportRows();
    const vf = st.vf;
    const extra = [];
    if (vf.cat !== "all") extra.push(vf.cat);
    Object.keys(vf.vals).filter(k => vf.vals[k]).forEach(k => extra.push(k));
    Object.keys(vf.shes).filter(k => vf.shes[k]).forEach(k => extra.push(k + "摄"));
    if (vf.search) extra.push("含「" + vf.search + "」");
    if (Object.keys(st.hiddenSegs).length)
      extra.push("人为隐藏 " + Object.keys(st.hiddenSegs).length + " 段");
    el.textContent = "当前导出：" +
      (st.outMode === "all" ? "全部信息" : "只输出韵段") +
      (extra.length ? " · " + extra.join("、") : " · 全部") +
      " · " + rows.length + " 行";
  },

  async copyOut(){
    const tsv = this.buildTsv();
    try{
      await navigator.clipboard.writeText(tsv);
      toast("已复制 " + this.exportRows().length + " 行到剪贴板");
    }catch(e){
      const ta = document.createElement("textarea");
      ta.value = tsv;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      toast("已复制（兼容模式）");
    }
  },

  exportTxt(){
    downloadFile("韵段提取结果_" + stamp() + ".txt",
      "\uFEFF" + this.buildTsv(), "text/plain;charset=utf-8");
    toast("已导出 TXT");
  },

  /* Excel 导出（v0.8：真 .xlsx，零依赖自写 zip+OOXML） */
  exportXls(){
    const rows = this.exportRows();
    const data = rows.map(r => this.state.outMode === "all"
      ? [r.no, r.cat, r.title, r.str]
      : [r.str]);
    const head = this.state.outMode === "all" ? [["编号", "分类", "题名", "韵段"]] : [];
    downloadFile("韵段提取结果_" + stamp() + ".xlsx",
      makeXlsx([{ name: "韵段提取", rows: head.concat(data) }]));
    toast("已导出 Excel（.xlsx）");
  },

  /* ---- TXT 导入（UTF-8 优先，GBK 兜底） ---- */
  async importFile(file){
    const buf = await file.arrayBuffer();
    let text, enc = "UTF-8";
    try{
      text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    }catch(e){
      text = new TextDecoder("gbk").decode(buf);
      enc = "GBK";
    }
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    document.getElementById("p1-input").value = text;
    toast("已导入 " + file.name + "（" + enc + "）");
  },

  /* ---- 示例：载入 / 下载（示例/姜白石词.txt，含换韵实例） ---- */
  async loadExample(){
    try{
      const res = await fetch(this.EXAMPLE, { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      document.getElementById("p1-input").value = await res.text();
      toast("已载入示例：姜白石词（含换韵）");
    }catch(e){
      toast("示例载入失败：" + humanFetchError(e));
    }
  },

  async downloadExample(){
    try{
      const res = await fetch(this.EXAMPLE, { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      downloadFile("姜白石词示例.txt", await res.text(),
        "text/plain;charset=utf-8");
      toast("已下载示例文件");
    }catch(e){
      toast("示例下载失败：" + humanFetchError(e));
    }
  }
};

/* ============ 页面注册：① 韵段提取 ============ */
registerPage({
  id: "p1",
  nav: "① 韵段提取",
  title: "韵段提取",
  tag: { text: "已开发", cls: "tag-ok" },
  desc: "1. 输入预处理好的韵文文本（格式见下），可自动处理字形（简繁转换、异体转换，输入字形优先，候选下拉给出其它字形）、拆段、提取韵脚字并查判定表；<br>2. 多音字逐位选择（默认值倾向整段同声同摄），「混合」的段可人为指定判定值；<br>3. 筛选结果显示 = 导出范围，导出时多音字可附加读音标识（字[韵+声]，如 思[之平]），可复制 / 导出 TXT / 导出 Excel，不写入任何数据文件。",
  deps: ["中古韵字判定表.csv", "中古多音字表.csv", "异体字表.csv",
         "简繁词组.csv", "中古音韵地位表.csv"],

  mount(el){
    el.innerHTML = "";
    el.appendChild(buildHead(this));

    const fmt = document.createElement("div");
    fmt.className = "panel";
    fmt.innerHTML =
      '<h3>输入格式（与原 Excel 工作流一致）</h3>' +
      '<div class="fmt-box">' +
      '<ol class="step-list">' +
      '<li>每个<b>韵脚处断行</b>：韵脚字位于行尾标点（。，、；？！：）之前；</li>' +
      '<li><b>韵段之间空一行</b>；</li>' +
      '<li><b>换韵处把标题行再写一遍</b>（题名加序号区分）；</li>' +
      '<li>每段<b>首行为标题</b>（词牌 + 题名）；允许输入简体，系统先转繁体再处理，输出为繁体。</li>' +
      '</ol>' +
      '<pre>虞美人 春花秋月何时了1      ← 标题行（词牌 + 题名，换韵加序号）\n' +
      '春花秋月何时了，\n' +
      '往事知多少。              ← 韵脚「了」「少」在行尾标点之前\n' +
      '                          ← 空行 = 韵段分隔（本词仄韵转平韵）\n' +
      '虞美人 春花秋月何时了2      ← 换韵处：标题再写一遍\n' +
      '小楼昨夜又东风，\n' +
      '故国不堪回首月明中。      ← 新韵段：韵脚「风」「中」</pre>' +
      '</div>';
    el.appendChild(fmt);

    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML =
      '<textarea id="p1-input" class="input-box" ' +
      'placeholder="在此粘贴按上述格式整理好的韵文文本……"></textarea>' +
      '<div class="btn-row">' +
      '<button id="p1-import">导入 TXT</button>' +
      '<button id="p1-example">载入示例</button>' +
      '<button id="p1-example-dl">下载示例</button>' +
      '<button id="p1-run" class="btn-primary">开始处理</button>' +
      '<button id="p1-clear">清空</button>' +
      '<input type="file" id="p1-file" accept=".txt,text/plain" class="hidden">' +
      '</div>' +
      '<div class="mount-note">示例为姜白石词（含换韵实例）。' +
      '判定表 / 简繁表等数据更新后会自动重新载入，重新点击「开始处理」即按最新数据计算；' +
      '处理结果不写入任何数据文件。</div>';
    el.appendChild(panel);

    const out = document.createElement("div");
    out.id = "p1-out";
    el.appendChild(out);

    panel.querySelector("#p1-run").addEventListener("click", () => P1.run());
    panel.querySelector("#p1-clear").addEventListener("click", () => {
      document.getElementById("p1-input").value = "";
      document.getElementById("p1-out").innerHTML = "";
      P1.state.results = null;
      P1.state.s2tPos = {};
      P1.state.polyChoices = {};
      P1.state.segChoices = {};
      P1.state.manualStatus = {};
    });
    panel.querySelector("#p1-import").addEventListener("click", () =>
      document.getElementById("p1-file").click());
    panel.querySelector("#p1-file").addEventListener("change", ev => {
      const f = ev.target.files && ev.target.files[0];
      if (f) P1.importFile(f);
      ev.target.value = "";
    });
    panel.querySelector("#p1-example").addEventListener("click", () =>
      P1.loadExample());
    panel.querySelector("#p1-example-dl").addEventListener("click", () =>
      P1.downloadExample());
  },

  render(){ /* 数据源不展示；数据更新后重新「开始处理」即可 */ }
});
