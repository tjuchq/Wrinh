"use strict";
/* ================================================================
 * js/pages/p5.js —— 页5 · 辅助查询（v14）
 *
 * 三种模式：
 *   A. 单字查询：最多 100 个字（空格可有可无，自动取汉字），逐条列出
 *      该字在判定表里的全部读音；两种子模式：列地位 / 列拟音（拟音五套已接入）。
 *      展示字段可勾选（判定值/读音标识/韵母默认关）。
 *      多音字一次列全；判定表未收录时给出简体正字与异体借音候选。
 *   B. 反查：按地位字段（音韻地位类各字段）组合筛选，全部用下拉选框，
 *      列出库中所有符合条件的字与读音。
 *   C. 批量注音：粘贴 ≤10000 字文本，输出每字韵母与拟音（拟音五套已接入）。
 *
 * 结果可导出 Excel（表格）或 TXT（制表符分隔），列 = 当前勾选的字段。本页只读数据，不写入数据文件。
 * ================================================================ */

/* 聲母 → 五十一聲類（照 TshetUinh）：[三等用字, 非三等用字] */
const P5_SHENGLEI = {
  幫: "方博", 滂: "芳普", 並: "符蒲", 明: "武莫",
  端: "都都", 透: "他他", 定: "徒徒", 泥: "奴奴",
  來: "力盧", 見: "居古", 溪: "去苦", 羣: "渠渠", 疑: "魚五",
  影: "於烏", 曉: "許呼", 匣: "胡胡", 云: "于于",
  精: "子作", 清: "七倉", 從: "疾昨", 心: "息蘇", 邪: "徐徐",
  知: "陟陟", 徹: "丑丑", 澄: "直直", 孃: "女女",
  莊: "側側", 初: "初初", 崇: "士士", 生: "所所", 俟: "俟俟",
  章: "之之", 昌: "昌昌", 常: "時時", 書: "式式", 船: "食食", 日: "而而", 以: "以以"
};

const P5 = {

  NORM_YM_DENG: { 東: "一三", 庚: "二三", 麻: "二三", 歌: "一三" },
  VALS: ["N", "NQ", "A", "AQ", "Q"],

  /* 可选展示字段：[键, 表头, 默认勾选]，分三行：
     第一行 音韻地位；第二行 基本信息＝六元组（母呼等類韻系聲）+ 六项全选；
     第三行 更多（默认全不选）：聲類/組/五音/清濁/韻目/韻圖等/攝/反切/表達式（表達式最后） */
  FIELDS: [
    ["音韻地位", "音韻地位", 1],
    ["母", "母", 1], ["呼", "呼", 1], ["等", "等", 1], ["類", "類", 1],
    ["韻系", "韻系", 1], ["聲", "聲", 1],
    ["聲類", "聲類", 0], ["組", "組", 0], ["五音", "五音", 0], ["清濁", "清濁", 0],
    ["韻目", "韻目", 0], ["韻圖等", "韻圖等", 0], ["攝", "攝", 0], ["反切", "反切", 0],
    ["表達式", "表達式", 0], ["释义", "释义", 0]
  ],

  /* 六元组：六项全选联动 */
  SEXT: ["母", "呼", "等", "類", "韻系", "聲"],

  /* 更多行：全选联动 */
  MORE: ["聲類", "組", "五音", "清濁", "韻目", "韻圖等", "攝", "反切", "表達式"],

  /* 列拟音：中古拟音五项（第一行地位、最后一行释义） */
  YIN_ERAS: ["切韵拟音", "盛唐拟音", "韵图拟音", "北宋拟音", "金蒙拟音"],
  /* 批量注音默认范例（仅作占位，不预填、可留空直接跑） */
  BATCH_SAMPLE: "鷓鴣天 元夕有所夢\n肥水東流無盡期。當初不合種相思。\n夢中未比丹青見，暗裏忽驚山鳥啼。\n春未綠，鬢先絲。人閒別久不成悲。\n誰教歲歲紅蓮夜，兩處沉吟各自知。",

  /* 反查「大字段」：内容太多，只手动输入（不做下拉） */
  BIG_FIELDS: ["音韻地位", "反切", "表達式"],

  /* 各字段固定排列顺序 */
  TONE_ORDER: ["平", "上", "去", "入"],
  DENG_ORDER: ["一", "二", "三", "四"],
  HU_ORDER: ["開", "開合", "合"],
  QZ_ORDER: ["全清", "次清", "次濁", "全濁"],
  WUYIN_ORDER: ["脣", "舌", "齒", "牙", "喉"],
  ZU_ORDER: ["幫", "端", "知", "精", "莊", "章", "見", "影"],
  MU_ORDER: ["幫", "滂", "並", "明", "端", "透", "定", "泥", "知", "徹", "澄", "孃",
    "精", "清", "從", "心", "邪", "莊", "初", "崇", "生", "俟", "章", "昌", "常", "書", "船", "日",
    "見", "溪", "羣", "疑", "曉", "匣", "影", "云", "以", "來"],
  LEI_ORDER: ["A", "B", "C"],
  SHE_ORDER: ["通", "江", "止", "遇", "蟹", "臻", "山", "效", "果", "假", "宕", "梗", "曾", "流", "深", "咸"],
  YUN_ORDER: ["東", "冬", "鍾", "江", "支", "脂", "之", "微", "魚", "虞", "模", "齊", "佳", "皆", "灰", "咍",
    "祭", "泰", "夬", "廢", "真", "臻", "文", "殷", "元", "魂", "痕", "寒", "刪", "山", "先", "仙",
    "蕭", "宵", "肴", "豪", "歌", "麻", "陽", "唐", "庚", "耕", "清", "青", "蒸", "登",
    "尤", "侯", "幽", "侵", "覃", "談", "鹽", "添", "咸", "銜", "嚴", "凡"],
  ZIMU_ORDER: ["幫", "滂", "並", "明", "非", "敷", "奉", "微", "端", "透", "定", "泥",
    "知", "徹", "澄", "孃", "精", "清", "從", "心", "邪", "莊", "初", "崇", "生", "俟",
    "章", "昌", "常", "書", "船", "日", "見", "溪", "羣", "疑", "曉", "匣", "影", "云", "以", "來"],
  YUNMU_ORDER: ("東董送屋 冬腫宋沃 鍾腫用燭 江講絳覺 支紙寘 脂旨至 之止志 微尾未 魚語御 虞麌遇 模姥暮 "
    + "齊薺霽 祭 泰 佳蟹卦 皆駭怪 夬 灰賄隊 咍海代 廢 真軫震質 臻隱震櫛 文吻問物 殷隱焮迄 "
    + "元阮願月 魂混慁沒 痕佷恨沒 寒旱翰末 刪潸諫鎋 山產襇黠 先銑霰屑 仙獮線薛 "
    + "蕭篠嘯 宵小笑 肴巧效 豪晧号 歌哿箇 麻馬禡 陽養漾藥 唐蕩宕鐸 庚梗敬陌 耕耿諍麥 "
    + "清靜勁昔 青迥徑錫 蒸拯證職 登等嶝德 尤有宥 侯厚候 幽黝幼 侵寑沁緝 覃感勘合 "
    + "談敢闞盍 鹽琰豔葉 添忝㮇怗 咸豏陷洽 銜檻鑑狎 嚴范梵業 凡范梵乏").split(""),

  orderOf(k){
    const M = {
      "韻系": this.YUN_ORDER, "呼": this.HU_ORDER, "等": this.DENG_ORDER,
      "類": this.LEI_ORDER, "聲": this.TONE_ORDER, "組": this.ZU_ORDER,
      "五音": this.WUYIN_ORDER, "清濁": this.QZ_ORDER, "韻目": this.YUNMU_ORDER,
      "韻圖等": this.DENG_ORDER, "攝": this.SHE_ORDER, "字母": this.ZIMU_ORDER,
      "母": this.MU_ORDER
    };
    if (k === "聲類"){
      if (!this._slOrder){
        const out = [];
        this.MU_ORDER.forEach(m => { (P5_SHENGLEI[m] || "").split("").forEach(c => out.push(c)); });
        this._slOrder = out;
      }
      return this._slOrder;
    }
    return M[k] || null;
  },

  sortByOrder(list, order){
    if (!order) return list.sort((a, b) => String(a).localeCompare(String(b), "zh"));
    return list.sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 9999 : ia) - (ib < 0 ? 9999 : ib);
      return String(a).localeCompare(String(b), "zh");
    });
  },

  /* 手动输入自动简→繁：已在判定表中的字保持原样（避免「合→閤」这类误转） */
  toTrad(s){
    let out = "";
    if (typeof P1 !== "undefined" && (!P1.charMap || !P1.charMap.size) && P1.buildS2T) P1.buildS2T();
    const map = this.judge();
    for (const ch of String(s || "")){
      if (map.has(ch)){ out += ch; continue; }
      const cands = (typeof P1 !== "undefined" && P1.charMap) ? P1.charMap.get(ch) : null;
      out += cands && cands.length ? (P1.commonGlyph ? P1.commonGlyph(cands) : cands[0]) : ch;
    }
    return out;
  },

  /* 反查下拉字段＝单字查询全部字段（同序）；反切/表達式不进筛选器，只在显示字段里可选 */
  FILTER_FIELDS: ["音韻地位", "母", "呼", "等", "類", "韻系", "聲", "聲類", "組", "五音",
                  "清濁", "韻目", "韻圖等", "攝"],

  /* 反查·字频分级与排序（2026-11-30 新增；2026-12-01 并入古籍库后按用户口径校准）
   分级标准：命中＝诗文库字频 ≥ x **且** 总字频 ≥ y（二者同时满足）
   当前命中数：极常用 3,547｜较常用 7,521｜一般 11,595（全部 27,098；2026-12-17 按生僻字表重核） */
  FREQ_CLASSES: [
    { key: "very", name: "极常用", x: 5000, y: 10000 },
    { key: "more", name: "较常用", x: 500, y: 1000 },
    { key: "normal", name: "一般", x: 50, y: 100 },
    { key: "all", name: "全部", x: 0, y: 0 }
  ],
  SORTS: [
    ["w", "按诗文库字频"],
    ["total", "按总字频"],
    ["mu_total", "按声母+总字频"],
    ["ym_total", "按韵母+总字频"],
    ["mu_ym", "按声母+韵母"],
    ["ym_mu", "按韵母+声母"]
  ],

  state: {
    tab: "one",      // one | filter | batch
    sub: "deng",     // deng=列地位 | yin=列拟音
    query: "",     // 留空＝默认查「人」（见 runQuery）
    result: null,
    flt: {},         // 反查：字段 → 值
    hits: null,
    hitsAll: null,   // 反查：不分级、未排序的全集
    freqClass: "very",   // 默认极常用
    sortMode: "w",
    charsOnly: false,  // 反查：仅显示查的字（铺开排列，不显示字段；只可导出 TXT）
    batch: "",
    batchRows: null,
    batchEra: "切韵拟音", batchFmt: "yin", batchTone: "sym", batchTokens: null,
    fields: null,
    yinFields: null,   // 列拟音：显示字段（音韻地位 + 五项 + 释义）
    fltYin: null,      // 反查：中古拟音五项勾选
    chosen: {},    // 多音字：选中的读音下标
    expanded: {},  // 多音字：是否展开其余读音
    varPick: {}    // 正查：输入字 → 选定的繁体/异体字形
  },

  /* ---------- 索引 ---------- */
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

  buildSimp(){
    const m = new Map();
    const d = DataHub.get("异体字表.csv");
    ((d && d.objects) || []).forEach(o => {
      const c = o["#字"], s = o["簡體"];
      if (!c || !s) return;
      for (const ch of s){
        if (!m.has(ch)) m.set(ch, []);
        if (!m.get(ch).includes(c)) m.get(ch).push(c);
      }
    });
    this.simpMap = m;
    return m;
  },

  /* 内置简→繁：借页1 的简繁表（OpenCC ST），输入简体自动转正字再查 */
  s2tCands(ch){
    if (typeof P1 === "undefined") return [];
    try{
      if (!P1.charMap || !P1.charMap.size) P1.buildS2T();
      return P1.charMap.get(ch) || [];
    }catch(e){ return []; }
  },

  /* 释义表是否有这个字头 / 有几条（2b：只在释义表收的异体字） */
  glossHas(ch){ return typeof glossRowsOf === "function" && glossRowsOf(ch).length > 0; },
  glossN(ch){ return typeof glossRowsOf === "function" ? glossRowsOf(ch).length : 0; },
  /* 广韵行数 / 总条数：给“广韵字形优先”打分 */
  glossWeight(ch){
    const rows = glossRowsOf(ch);
    let gy = 0;
    rows.forEach(o => {
      if (!(o["小韻號"] || "").trim()) return;
      const c = (o["字頭"] || "").trim();
      const mm = c.match(/^([^〈]+)〈([^〉]+)〉$/);
      const base = mm ? mm[1].trim() : c;
      if (base === ch) gy++;
    });
    return { gy, n: rows.length };
  },
  /* 反切显示：广韵主切在前，括号内补副切与王三反切（“芳未（芳味）”“仕叱（崱瑟 仕乙）”） */
  fanqieDisplay(ch, fq){
    const raw = String(fq || "").trim();
    if (!raw) return "";
    const m = raw.match(/^(.*?)[（(](.*?)[）)]\s*$/);
    const main = m ? m[1].trim() : raw;
    let alts = m ? m[2].split(/[\s、,，]+/).map(x => x.trim()).filter(Boolean) : [];
    const rows = glossRowsOf(ch);
    const keys = fqKeys(main);
    const row = rows.find(o => fqKeys(o["反切或直音"]).some(x => keys.indexOf(x) >= 0));
    if (row){
      (row["王三反切"] || "").split("；").map(x => x.trim()).filter(Boolean).forEach(x => {
        if (x !== main && alts.indexOf(x) < 0) alts.push(x);
      });
    }
    const pos = row ? (row["切韻音系描述"] || "") : "";
    const wsRow = rows.find(o => !(o["小韻號"] || "").trim() && (o["王三釋義"] || "").trim() &&
      (!pos || (o["切韻音系描述"] || "") === pos));
    if (wsRow){
      const wsFq = (wsRow["王三反切"] || "").trim() || (wsRow["反切或直音"] || "").trim();
      wsFq.split("；").map(x => x.trim()).filter(Boolean).forEach(x => {
        if (x !== main && alts.indexOf(x) < 0) alts.push(x);
      });
    }
    alts = alts.filter(x => x && x !== main);
    return alts.length ? main + "（" + alts.join(" ") + "）" : main;
  },
  /* 广韵同音同释文首字索引：2b 字头没有异体关系时，用“同地位 + 同释文”找正体
     （2026-12-17 用户复核：215 个挂回；同小韵首字不算——如 楤 的首字是 悤，正体应是同释文的 樬） */
  buildGlossHeads(){
    const byDescGl = new Map(), glAll = new Map();
    /* 释文里的 [A/B] 是校注异文：两种都生成，便于对上广韵的正体 */
    const glKeys = s => {
      const t = String(s || "").replace(/〈[^〉]*〉/g, "").replace(/[（）()]/g, "");
      const out = new Set();
      const walk = (x, d) => {
        const m = x.match(/\[([^\]]*)\]/);
        if (!m || d > 6){ out.add(x.replace(/\s/g, "")); return; }
        const pre = x.slice(0, m.index), post = x.slice(m.index + m[0].length);
        m[1].split("/").forEach(o => walk(pre + o + post, d + 1));
      };
      /* 合并后的释文用「；」拼了多条：每条都作为独立键 */
      t.split("；").forEach(seg => walk(seg, 0));
      return [...out].filter(Boolean);
    };
    const d = DataHub.get("广韵释义表.csv");
    ((d && d.objects) || []).forEach(o => {
      if (!(o["小韻號"] || "").trim()) return;
      const c = (o["字頭"] || "").trim();
      if (!c) return;
      const base = c.replace(/〈.*?〉/g, "").trim() || c;
      const desc = (o["切韻音系描述"] || "").trim();
      glKeys(o["釋義"]).forEach(gl => {
        if (desc){
          const k = desc + "|" + gl;
          if (!byDescGl.has(k)) byDescGl.set(k, []);
          if (byDescGl.get(k).indexOf(base) < 0) byDescGl.get(k).push(base);
        }
        if (!glAll.has(gl)) glAll.set(gl, []);
        if (glAll.get(gl).indexOf(base) < 0) glAll.get(gl).push(base);
      });
    });
    this.glossHeads = { byDescGl, glAll, glKeys };
  },
  gyHeadOf(ch){
    if (!this.glossHeads) this.buildGlossHeads();
    const H = this.glossHeads;
    const rows = glossRowsOf(ch);
    for (const o of rows){
      const c = (o["字頭"] || "").trim();
      /* 字头本身是“正体〈异体〉”（如 爼〈俎〉），ch 在括号里 → 正体是前半 */
      const mm = c.match(/^([^〈]+)〈([^〉]+)〉$/);
      if (mm && (o["小韻號"] || "").trim() && mm[2].indexOf(ch) >= 0){
        const base = mm[1].trim();
        if (base && base !== ch) return base;
      }
      if ((o["小韻號"] || "").trim()) continue;
      const desc = (o["切韻音系描述"] || "").trim();
      const heads = new Set();
      H.glKeys(o["釋義"]).forEach(gl => {
        if (desc){
          const a = H.byDescGl.get(desc + "|" + gl) || [];
          if (a.length === 1) heads.add(a[0]);
        } else {
          const a = H.glAll.get(gl) || [];
          if (a.length === 1) heads.add(a[0]);
        }
      });
      heads.delete(ch);
      if (heads.size === 1) return [...heads][0];
    }
    return "";
  },

  /* 字头写成“正体〈异体〉”（如 爼〈俎〉、𪔝〈𪔜〉）时，括号里的字以正体为准 */
  compoundBaseOf(ch){
    for (const o of glossRowsOf(ch)){
      const c = (o["字頭"] || "").trim();
      const mm = c.match(/^([^〈]+)〈([^〉]+)〉$/);
      if (mm && (o["小韻號"] || "").trim() && mm[2].indexOf(ch) >= 0){
        const base = mm[1].trim();
        if (base && base !== ch) return base;
      }
    }
    return "";
  },

  /* 异体字表直查：把 全等/語義交疊/簡體/繁體/其他異體 五列都算上
     （异体图不连简繁；这里补上，仍避开 P1 的 EXCLUDED 对） */
  buildYitiIdx(){
    const rows = new Map(), rev = new Map();
    const d = DataHub.get("异体字表.csv");
    ((d && d.objects) || []).forEach(o => {
      const e = (o["#字"] || "").trim();
      if (!e) return;
      rows.set(e, o);
      ["全等", "語義交疊", "簡體", "繁體", "其他異體"].forEach(k => {
        Array.from(o[k] || "").forEach(c => {
          if (!c) return;
          if (!rev.has(c)) rev.set(c, new Set());
          rev.get(c).add(e);
        });
      });
    });
    this.yitiRows = rows; this.yitiRev = rev;
  },
  yitiNear(ch){
    if (!this.yitiRev) this.buildYitiIdx();
    const out = new Set();
    const addRow = o => {
      if (!o) return;
      ["全等", "語義交疊", "簡體", "繁體", "其他異體"].forEach(k =>
        Array.from(o[k] || "").forEach(c => out.add(c)));
    };
    addRow(this.yitiRows.get(ch));
    (this.yitiRev.get(ch) || []).forEach(e => { out.add(e); addRow(this.yitiRows.get(e)); });
    out.delete(ch);
    const exC = (typeof P1 !== "undefined" && P1.EXCLUDED_CHARS) ? P1.EXCLUDED_CHARS : new Set();
    const exP = (typeof P1 !== "undefined" && P1.EXCLUDED_EQUIV) ? P1.EXCLUDED_EQUIV : new Set();
    return [...out].filter(c => c && !exC.has(c) && !exP.has(ch + "|" + c) && !exP.has(c + "|" + ch));
  },

  /* 正查用字形候选：判定表可查的 + 只在释义表收录的异体（2026-12-17）
     例：众 → 眾 / 衆，騘 → 驄，潨 → 潀 */
  variantsOf(ch){
    const jm = this.judge();
    const set = new Set([ch]);
    const add = v => { if (v) set.add(v); };
    if (typeof P1 !== "undefined"){
      const cands = P1.charCands ? P1.charCands(ch) : null;
      (cands || []).forEach(add);
      if (P1.buildYitizi && (!P1.yitiziGraph || !P1.yitiziGraph.size)) P1.buildYitizi();
      const g = P1.yitiziGraph;
      if (g){
        (g.get(ch) || []).forEach(add);
        [...set].forEach(v => (g.get(v) || []).forEach(add));
      }
      if (P1.buildS2T && (!P1.charMap || !P1.charMap.size)) P1.buildS2T();
      if (P1.charMap) (P1.charMap.get(ch) || []).forEach(add);
      if (P1.charRev) (P1.charRev.get(ch) || []).forEach(add);
    }
    this.yitiNear(ch).forEach(add);
    add(this.gyHeadOf(ch));
    add(this.compoundBaseOf(ch));
    return [...set].filter(v => jm.has(v) || this.glossHas(v));
  },

  /* 判定索引：为空则重建（防止挂载早于数据就绪） */
  judge(){
    if (!this.judgeMap || !this.judgeMap.size) this.buildJudge();
    return this.judgeMap;
  },

  /* ---------- 口径 ---------- */
  markOf(o){
    const ym = o["韻"] || "", dj = o["等"] || "", tone = o["聲"] || "";
    if (!ym || !tone) return "";
    const d = (ym === "麻" && dj === "四") ? "三" : dj;   // 爹的麻四视同麻三
    return this.NORM_YM_DENG[ym] ? ym + d + tone : ym + tone;
  },
  ymOf(o){
    const ym = o["韻"] || "", dj = o["等"] || "";
    if (!ym) return "";
    const d = (ym === "麻" && dj === "四") ? "三" : dj;
    return this.NORM_YM_DENG[ym] ? ym + d : ym;
  },

  /* ---------- 字段勾选 ---------- */
  fields(){
    if (!this.state.fields){
      this.state.fields = {};
      this.FIELDS.forEach(f => { this.state.fields[f[0]] = !!f[2]; });
    }
    return this.state.fields;
  },
  yinFields(){
    if (!this.state.yinFields){
      this.state.yinFields = { "音韻地位": true, "释义": false };
      this.YIN_ERAS.forEach(k => { this.state.yinFields[k] = true; });
    }
    return this.state.yinFields;
  },
  buildYin(){
    const map = new Map();
    const d = DataHub.get("中古拟音表.csv");
    ((d && d.objects) || []).forEach(o => map.set(o["字"] + "|" + o["音韻地位"], o));
    this.yinMap = map;
    return map;
  },
  yinOf(ch, o){
    const m = (this.yinMap && this.yinMap.size) ? this.yinMap : this.buildYin();
    return m.get(ch + "|" + o["音韻地位"]) || null;
  },
  yinVal(ch, o, key){
    if (key === "音韻地位") return o["音韻地位"] || this.markOf(o);
    if (key === "释义") return ch ? (glossForReading(ch, o["反切"]) || "—") : "—";
    const y = this.yinOf(ch, o);
    return (y && y[key]) || "—";
  },
  fltYinFields(){
    if (!this.state.fltYin){
      this.state.fltYin = {};
      this.YIN_ERAS.forEach(k => { this.state.fltYin[k] = false; });
    }
    return this.state.fltYin;
  },
  fieldsHtmlYin(){
    const f = this.yinFields();
    const all = this.YIN_ERAS.every(k => f[k]);
    const cb = (k, label) => '<label><input type="checkbox" data-p5-yfield="' + esc(k) + '"' +
      (f[k] ? " checked" : "") + "> " + esc(label) + "</label>";
    return '<div class="opt-row" style="margin-top:6px;flex-wrap:wrap">显示字段：' +
      cb("音韻地位", "音韻地位") + "</div>" +
      '<div class="opt-row" style="margin-top:4px;flex-wrap:wrap">中古拟音：' +
      this.YIN_ERAS.map(k => cb(k, k)).join("") +
      '<label><input type="checkbox" id="p5-yinxt"' + (all ? " checked" : "") + "> 五项全选</label>" +
      "</div>" +
      '<div class="opt-row" style="margin-top:4px;flex-wrap:wrap">释义：' +
      cb("释义", "释义") + "</div>";
  },
  selectedCols(){
    const f = this.fields();
    return this.FIELDS.filter(x => f[x[0]]).map(x => x[0]);
  },
  colLabel(key){
    const it = this.FIELDS.find(x => x[0] === key);
    return it ? it[1] : key;
  },
  colVal(o, key, ch){
    if (this.YIN_ERAS && this.YIN_ERAS.indexOf(key) >= 0) return this.yinVal(ch, o, key);
    if (key === "韻系") return o["韻"] || "";
    if (key === "聲類") return this.shengLeiOf(o);
    if (key === "释义") return ch ? (glossForReading(ch, o["反切"]) || "—") : "—";
    if (key === "反切") return ch ? this.fanqieDisplay(ch, o["反切"]) : (o["反切"] || "");
    return o[key] || "";
  },

  /* 聲類（照 TshetUinh：五十一聲類；三等取前字，其余取后字） */
  shengLeiOf(o){
    const M = P5_SHENGLEI;
    const t = (M[o["母"] || ""] || "").trim();
    if (!t) return "";
    return o["等"] === "三" ? t[0] : t[t.length - 1];
  },

  /* ---------- A. 单字查询 ---------- */
  /* 多音字集合（判定表同字多读音）；数据未就绪不缓存 */
  isPoly(ch){
    if (!this._polySet || !this._polySet.size){
      const map = this.judge();
      if (!map.size) return false;
      const s = new Set();
      map.forEach((rows, c) => { if (rows.length > 1) s.add(c); });
      this._polySet = s;
    }
    return this._polySet.has(ch);
  },

  /* 右击 / 移动端长按：展示该字全部读音，并直接带《廣韻》释义 */
  async showReadings(ch, ev){
    await ensureGlossLoaded();
    const old = document.getElementById("p5-readpop");
    if (old) old.remove();
    const r = this.lookup(ch);
    const rows = (r.hits || []).slice();
    if (!rows.length){ toast("判定表未收录「" + ch + "」"); return; }
    const pop = document.createElement("div");
    pop.id = "p5-readpop";
    pop.style.cssText = "position:fixed;z-index:60;background:#fffdf6;border:1px solid #d8d2c4;" +
      "border-radius:8px;padding:10px 12px;box-shadow:0 4px 18px rgba(0,0,0,.2);font-size:15px;" +
      "line-height:1.7;max-width:min(560px,92vw);max-height:60vh;overflow:auto";
    pop.innerHTML =
      '<div style="font-weight:bold;margin-bottom:4px">字「' + esc(ch) + "」" +
      (rows.length > 1 ? "有 " + rows.length + " 个读音" : "只有 1 个读音") +
      ' <button id="p5-readpop-close" style="float:right;border:none;background:none;cursor:pointer;font-size:16px;line-height:1">✕</button></div>' +
      rows.map(o => {
        const g = glossForReading(ch, o["反切"]);
        const fqShow = this.fanqieDisplay(ch, o["反切"]);
        return '<div class="gloss-row"><div class="gloss-rh">' + esc(this.markOf(o)) +
          "（" + esc(o["音韻地位"] || "") + "）" +
          (fqShow ? "　反切 " + esc(fqShow) : "") + "</div>" +
          (g ? '<div class="gloss-tx">' + esc(g) + "</div>" : "") + "</div>";
      }).join("") +
      (r.note ? '<div class="mount-note" style="margin:2px 0 0">' + esc(r.note) + "</div>" : "") +
      '<div class="mount-note" style="margin:4px 0 0">请人工核验读音是否为你需要的音。</div>';
    document.body.appendChild(pop);
    pop.style.left = Math.max(8, Math.min((ev && ev.clientX) || 200,
      window.innerWidth - (pop.offsetWidth + 24))) + "px";
    pop.style.top = Math.max(8, Math.min((ev && ev.clientY) || 120,
      window.innerHeight - (pop.offsetHeight + 24))) + "px";
    pop.querySelector("#p5-readpop-close").onclick = () => pop.remove();
    setTimeout(() => document.addEventListener("click", function close(){
      pop.remove();
      document.removeEventListener("click", close);
    }), 0);
  },

  splitQuery(s){
    const raw = (s || "").replace(/[\s,，、;；]+/g, "");
    const out = [], seen = new Set();
    for (const ch of raw){
      if (!CJK_ONE_RE.test(ch)) continue;
      if (seen.has(ch)) continue;
      seen.add(ch); out.push(ch);
    }
    return out;
  },

  lookup(ch){
    const map = this.judge();
    const direct = map.get(ch) || [];
    if (direct.length) return { hits: direct, note: "" };
    /* 内置简→繁：简体先转成繁体正字再查 */
    const s2t = this.s2tCands(ch);
    const viaS2T = [];
    s2t.forEach(t => (map.get(t) || []).forEach(o => {
      if (!viaS2T.some(x => x["音韻地位"] === o["音韻地位"])) viaS2T.push(o);
    }));
    if (viaS2T.length)
      return { hits: viaS2T, note: "简体，已转繁体「" + s2t.join("、") + "」" };
    const simp = (this.simpMap || this.buildSimp()).get(ch) || [];
    const viaSimp = [];
    simp.forEach(t => (map.get(t) || []).forEach(o => {
      if (!viaSimp.some(x => x["音韻地位"] === o["音韻地位"])) viaSimp.push(o);
    }));
    if (viaSimp.length)
      return { hits: viaSimp, note: "简体，判定表收正字「" + simp.join("、") + "」" };
    if (typeof P1 !== "undefined" && P1.buildYitizi){
      if (!P1.yitiziGraph || !P1.yitiziGraph.size) P1.buildYitizi();
      const via = [];
      (P1.yitiziGraph.get(ch) || []).forEach(v => {
        (map.get(v) || []).forEach(o => {
          if (!via.some(x => x["音韻地位"] === o["音韻地位"]))
            via.push(Object.assign({}, o, { "備註借音": "读同" + v }));
        });
      });
      if (via.length) return { hits: via, note: "异体借音（判定表未见此字形）" };
    }
    return { hits: [], note: "判定表未收录" };
  },

  runQuery(){
    let q = String(this.state.query || "");
    if (!q.trim()) q = "人";   // 留空时用默认字，不写回输入框
    const chars = this.splitQuery(q);
    if (!chars.length){ this.state.result = null; return; }
    if (chars.length > 100) toast("单字查询最多 100 个字，已取前 100 个");
    const res = chars.slice(0, 100).map(ch => {
      const variants = this.variantsOf(ch);
      if (!variants.length) variants.push(ch);
      const pick = this.state.varPick[ch];
      let use;
      if (pick && variants.indexOf(pick) >= 0) use = pick;
      /* 默认：输入本身是广韵字形（有 小韻號 行）就保留；否则按「判定表可查 → 广韵行数 → 释义条数」排序取第一 */
      else if (variants.indexOf(ch) >= 0 && this.glossWeight(ch).gy > 0) use = ch;
      else {
        const score = v => { const w = this.glossWeight(v); return [this.judge().has(v) ? 1 : 0, w.gy, w.n]; };
        use = variants.slice().sort((a, b) => {
          const A = score(a), B = score(b);
          return (B[0] - A[0]) || (B[1] - A[1]) || (B[2] - A[2]);
        })[0];
      }
      let r = this.lookup(use);
      let glossOnly = false, glossN = 0;
      if (!this.judge().has(use) && this.glossHas(use)){
        glossN = this.glossN(use);
        r = { hits: [], note: "判定表未收录；《广韵》释义表有 " + glossN + " 条，点「释义」查看" };
        glossOnly = true;
      }
      const common = commonReadingOf(use);
      const hits = r.hits.slice().sort((a, b) => {
        const ca = a["音韻地位"] === common, cb = b["音韻地位"] === common;
        if (ca !== cb) return ca ? -1 : 1;
        const ga = a["小韻號"] ? 0 : 1, gb = b["小韻號"] ? 0 : 1;
        if (ga !== gb) return ga - gb;   // 廣韻行优先于王三补充行
        const va = this.VALS.indexOf(a["判定值"]), vb = this.VALS.indexOf(b["判定值"]);
        if (va !== vb) return (va < 0 ? 9 : va) - (vb < 0 ? 9 : vb);
        return (a["音韻地位"] || "").localeCompare(b["音韻地位"] || "", "zh");
      });
      return { srcCh: ch, ch: use, variants, hits, note: r.note, glossOnly, glossN };
    });
    this.state.result = { chars: res, total: res.reduce((n, r) => n + r.hits.length, 0) };
  },

  /* ---------- B. 反查 ---------- */
  facets(){
    const map = this.judge();
    const pick = this.FILTER_FIELDS.filter(k => this.BIG_FIELDS.indexOf(k) < 0);
    const fac = {};
    pick.forEach(k => { fac[k] = new Set(); });
    map.forEach(rows => rows.forEach(o => {
      pick.forEach(k => { const v = this.colVal(o, k); if (v) fac[k].add(v); });
    }));
    const out = {};
    pick.forEach(k => { out[k] = this.sortByOrder([...fac[k]], this.orderOf(k)); });
    return out;
  },

  runFilter(){
    const map = this.judge();
    const f = this.state.flt;
    const out = [];
    map.forEach((rows, ch) => {
      rows.forEach(o => {
        for (const k of this.FILTER_FIELDS){
          if (f[k] && String(this.colVal(o, k)).indexOf(f[k]) < 0) return;
        }
        out.push(Object.assign({ "查得字": ch }, o));
      });
    });
    this.state.hitsAll = out;
    this.applyFilterView();
  },

  /* ---------- 反查：字频分级 + 排序 ---------- */
  buildFreq(){
    const d = DataHub.get("生僻字表.csv");
    const m = new Map();
    ((d && d.objects) || []).forEach(o => {
      const ch = (o["字"] || "").trim();
      if (!ch) return;
      const w = parseInt(o["诗文库字频"] || o["字频"], 10) || 0;
      const t = parseInt(o["总字频"] || o["诗文库字频"] || o["字频"], 10) || 0;
      m.set(ch, { w, t });
    });
    this.freqMap = m;
    return m;
  },
  freqClassOf(){
    return this.FREQ_CLASSES.find(c => c.key === this.state.freqClass) ||
      this.FREQ_CLASSES[this.FREQ_CLASSES.length - 1];
  },
  applySort(){
    const fm = (this.freqMap && this.freqMap.size) ? this.freqMap : this.buildFreq();
    const fw = ch => { const x = fm.get(ch); return x ? x.w : 0; };
    const ft = ch => { const x = fm.get(ch); return x ? x.t : 0; };
    const MU = this.MU_ORDER, YUN = this.YUN_ORDER, DENG = this.DENG_ORDER;
    const muIdx = v => { const i = MU.indexOf(v); return i < 0 ? 9999 : i; };
    const ymCmp = (a, b) => {
      const ia = YUN.indexOf(a["韻"]), ib = YUN.indexOf(b["韻"]);
      const ra = ia < 0 ? 9999 : ia, rb = ib < 0 ? 9999 : ib;
      if (ra !== rb) return ra - rb;
      const da = DENG.indexOf(a["等"]), db = DENG.indexOf(b["等"]);
      return (da < 0 ? 9999 : da) - (db < 0 ? 9999 : db);
    };
    const tie = (a, b) => String(a["查得字"]).localeCompare(String(b["查得字"]), "zh");
    const cmpW = (a, b) => fw(b["查得字"]) - fw(a["查得字"]);
    const cmpT = (a, b) => ft(b["查得字"]) - ft(a["查得字"]);
    const cmpMu = (a, b) => muIdx(a["母"]) - muIdx(b["母"]);
    const C = {
      /* 字频相同时用另一种字频兜底：按诗文库→总字频；按总字频→诗文库 */
      w: (a, b) => cmpW(a, b) || cmpT(a, b) || tie(a, b),
      total: (a, b) => cmpT(a, b) || cmpW(a, b) || tie(a, b),
      mu_total: (a, b) => cmpMu(a, b) || cmpT(a, b) || cmpW(a, b) || tie(a, b),
      ym_total: (a, b) => ymCmp(a, b) || cmpT(a, b) || cmpW(a, b) || tie(a, b),
      mu_ym: (a, b) => cmpMu(a, b) || ymCmp(a, b) || tie(a, b),
      ym_mu: (a, b) => ymCmp(a, b) || cmpMu(a, b) || tie(a, b)
    };
    this.state.hits = (this.state.hits || []).slice()
      .sort(C[this.state.sortMode] || C.w);
  },
  applyFilterView(){
    const all = this.state.hitsAll || [];
    const cls = this.freqClassOf();
    const fm = (this.freqMap && this.freqMap.size) ? this.freqMap : this.buildFreq();
    let out = all;
    if (cls.key !== "all"){
      out = all.filter(o => {
        const f = fm.get(o["查得字"]);
        return !!f && f.w >= cls.x && f.t >= cls.y;
      });
    }
    this.state.hits = out.slice();
    this.applySort();
  },

  /* 反查命中的不同字（按当前排序，去重） */
  uniqueChars(){
    const seen = new Set(), out = [];
    (this.state.hits || []).forEach(o => {
      const ch = o["查得字"];
      if (ch && !seen.has(ch)){ seen.add(ch); out.push(ch); }
    });
    return out;
  },

  /* ---------- C. 批量注音 ---------- */
  batchSortHits(hits, ch){
    const common = commonReadingOf(ch);
    return hits.slice().sort((a, b) => {
      const ca = a["音韻地位"] === common, cb = b["音韻地位"] === common;
      if (ca !== cb) return ca ? -1 : 1;
      const ga = a["小韻號"] ? 0 : 1, gb = b["小韻號"] ? 0 : 1;
      if (ga !== gb) return ga - gb;   // 廣韻行优先于王三补充行
      const va = this.VALS.indexOf(a["判定值"]), vb = this.VALS.indexOf(b["判定值"]);
      if (va !== vb) return (va < 0 ? 9 : va) - (vb < 0 ? 9 : vb);
      return (a["音韻地位"] || "").localeCompare(b["音韻地位"] || "", "zh");
    });
  },
  runBatch(){
    let text = String(this.state.batch || "");
    if (!text.trim()) text = this.BATCH_SAMPLE;
    const chars = Array.from(text);
    let n = 0;
    const toks = [];
    chars.forEach((ch, i) => {
      if (!CJK_ONE_RE.test(ch)){ toks.push({ t: "raw", s: ch }); return; }
      if (n >= 10000){ toks.push({ t: "raw", s: ch }); return; }
      n++;
      const cands = (typeof P1 !== "undefined" && P1.charCands) ? P1.charCands(ch) : null;
      let variants = (cands && cands.length) ? cands.slice() : [ch];
      let use = (typeof P1 !== "undefined" && P1.commonGlyph) ? P1.commonGlyph(variants) : variants[0];
      const map = this.judge();
      if (!map.has(use)){
        const t = this.s2tCands(use).find(x => map.has(x)) ||
          ((this.simpMap || this.buildSimp()).get(use) || []).find(x => map.has(x));
        if (t){ use = t; if (variants.indexOf(t) < 0) variants = [t].concat(variants); }
      }
      const r = this.lookup(use);
      if (!r.hits.length){ toks.push({ t: "raw", s: ch }); return; }
      const hits = this.batchSortHits(r.hits, use);
      toks.push({ t: "ch", i, raw: ch, ch: use, variants, hits, chosen: { j: 0, k: 0 } });
    });
    if (n > 10000) toast("最多 10000 字，超出部分原样保留");
    this.state.batchTokens = toks;
  },
  batchYin(ch, o, era){ const y = this.yinOf(ch, o); return y ? (y[era] || "") : ""; },
  batchToneYin(y, o, era){
    if (era === "切韵拟音") return y;   // 切韵用 ʔ/h，不参与
    const mode = this.state.batchTone || "sym";
    if (mode === "sym") return y;
    const m = y.match(/[˥˦˧˨˩]+/);
    const base = y.replace(/[˥˦˧˨˩]+/g, "");
    if (mode === "none") return base;
    const d = { "平": "¹", "上": "²", "去": "³", "入": "⁴" }[o["聲"]] || "";
    if (!m) return base + d;
    return y.slice(0, m.index) + d + y.slice(m.index + m[0].length);
  },
  batchText(){
    const toks = this.state.batchTokens;
    if (!toks) return "";
    const era = this.state.batchEra || "切韵拟音";
    const fmt = this.state.batchFmt || "yin";
    const yinOf = tk => {
      const o = tk.hits[tk.chosen.j] || tk.hits[0];
      const ys = ((this.yinOf(tk.ch, o) || {})[era] || "").split(" / ");
      const raw = (ys[tk.chosen.k] || ys[0] || "").replace(/（([^）]*)）/g, " $1").trim();
      return this.batchToneYin(raw, o, era);
    };
    if (fmt !== "both"){
      /* 仅音：逐字出音，字间（音之间）加英文空格；标点/空行原样 */
      let out = "", prevCh = false;
      toks.forEach(tk => {
        if (tk.t === "raw"){ out += tk.s; prevCh = false; return; }
        if (prevCh) out += " ";
        out += yinOf(tk); prevCh = true;
      });
      return out;
    }
    /* 字+音：每行「字」不加空格，后接括号内该行音（音间空格、标点照录） */
    let out = "", lineChars = "", lineYins = "";
    const PUNCT = /[，。、；：！？,.;:!?）)」』”’…—]$/;
    const addYin = y => {
      if (lineYins && !PUNCT.test(lineYins)) lineYins += " ";
      lineYins += y;
    };
    const flush = nl => {
      out += lineYins ? lineChars + " (" + lineYins + ")" : lineChars;
      out += nl;
      lineChars = ""; lineYins = "";
    };
    toks.forEach(tk => {
      if (tk.t === "raw"){
        if (tk.s === "\n"){ flush("\n"); return; }
        lineChars += tk.s;
        lineYins += tk.s;
        return;
      }
      lineChars += tk.ch;
      addYin(yinOf(tk));
    });
    flush("");
    return out;
  },

  showBatchGloss(ch, o, ev){
    document.querySelectorAll(".p5-gpop").forEach(x => x.remove());
    const era = this.state.batchEra || "切韵拟音";
    const y = ((this.yinOf(ch, o) || {})[era] || "");
    const g = glossForReading(ch, o["反切"]) || "（无释文）";
    const pop = document.createElement("div");
    pop.className = "p5-gpop";
    pop.innerHTML = (y ? '<div class="p5-gpop-yin yin">' + esc(y) + "</div>" : "") +
      "<div>" + esc(g) + "</div>";
    document.body.appendChild(pop);
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let x = ev.clientX + 8, yy = ev.clientY + 8;
    if (x + w > window.innerWidth - 8) x = Math.max(8, window.innerWidth - w - 8);
    if (yy + h > window.innerHeight - 8) yy = Math.max(8, window.innerHeight - h - 8);
    pop.style.left = x + "px"; pop.style.top = yy + "px";
    setTimeout(() => {
      const close = e2 => {
        if (!pop.contains(e2.target)){ pop.remove(); document.removeEventListener("click", close); }
      };
      document.addEventListener("click", close);
    }, 0);
  },

  /* ---------- 导出：Excel（表格形态，优先）/ TXT（制表符分隔） ---------- */
  buildExportSheet(){
    if (this.state.tab === "one" && this.state.result){
      if (this.state.sub === "yin"){
        const rows = [["字", "韵母", "中古拟音", "上古拟音"]];
        this.state.result.chars.forEach(r => r.hits.forEach(o =>
          rows.push([r.ch, this.ymOf(o), o["中古拟音"] || "", o["上古拟音"] || ""])));
        return { name: "单字拟音", rows };
      }
      const cols = this.selectedCols();
      const rows = [["字"].concat(cols)];
      this.state.result.chars.forEach(r => r.hits.forEach(o =>
        rows.push([r.ch].concat(cols.map(c => this.colVal(o, c, r.ch))))));
      return { name: "正查", rows };
    }
    if (this.state.tab === "filter" && this.state.hits){
      if (this.state.charsOnly)
        return { name: "查得字", rows: [this.uniqueChars()] };
      const cols = this.selectedCols();
      const rows = [["查得字"].concat(cols)];
      this.state.hits.forEach(o =>
        rows.push([o["查得字"]].concat(cols.map(c => this.colVal(o, c, o["查得字"])))));
      return { name: "反查结果", rows };
    }
    if (this.state.tab === "batch" && this.state.batchTokens){
      const rows = [["字", "韵母", "读音标识", "中古拟音", "上古拟音"]];
      this.state.batchRows.forEach(r => rows.push([r.ch, r.ym, r.mark, r.yin, ""]));
      return { name: "批量注音", rows };
    }
    return null;
  },

  exportXlsx(){
    if (this.state.tab === "filter" && this.state.charsOnly){
      toast("「仅显示查的字」模式只能导出 TXT");
      return;
    }
    const sheet = this.buildExportSheet();
    if (!sheet){ toast("没有可导出的结果"); return; }
    downloadFile("辅助查询_" + stamp() + ".xlsx", makeXlsx([sheet]),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  },

  exportTxt(){
    if (this.state.tab === "batch"){
      const t = this.batchText();
      if (!t){ toast("没有可导出的结果"); return; }
      downloadFile("批量注音_" + stamp() + ".txt", t, "text/plain;charset=utf-8");
      return;
    }
    if (this.state.tab === "filter" && this.state.charsOnly){
      const chars = this.uniqueChars();
      if (!chars.length){ toast("没有可导出的结果"); return; }
      downloadFile("查得字_" + stamp() + ".txt", chars.join(" "), "text/plain;charset=utf-8");
      return;
    }
    const sheet = this.buildExportSheet();
    if (!sheet){ toast("没有可导出的结果"); return; }
    const text = sheet.rows.map(row => row.join("\t")).join("\r\n");
    downloadFile("辅助查询_" + stamp() + ".txt", text, "text/plain;charset=utf-8");
  },

  /* ---------- 渲染 ---------- */
  /* 某字当前显示哪些读音行（多音字默认只显选中的一条，可展开全部） */
  shownIdx(c){
    const n = c.hits.length;
    if (n <= 1) return [0];
    const chosen = Math.min(Math.max(this.state.chosen[c.ch] || 0, 0), n - 1);
    if (this.state.expanded[c.ch]) return c.hits.map((_, i) => i);
    return [chosen];
  },
  ctrlRow(c, span){
    const n = c.hits.length;
    let varSel = "";
    if (c.variants && c.variants.length > 1){
      varSel = '<label class="mount-note" style="margin:0 8px 0 0">异体：<select data-p5-var="' +
        esc(c.srcCh) + '">' +
        c.variants.map(v => '<option value="' + esc(v) + '"' +
          (v === c.ch ? " selected" : "") + ">" + esc(v) + "</option>").join("") +
        "</select></label>";
    }
    let inner = "";
    if (n > 1){
      const chosen = Math.min(Math.max(this.state.chosen[c.ch] || 0, 0), n - 1);
      const expanded = !!this.state.expanded[c.ch];
      inner = "共 " + n + " 条读音：" +
        '<select data-p5-pick="' + esc(c.ch) + '">' +
        c.hits.map((o, i) => '<option value="' + i + '"' + (i === chosen ? " selected" : "") + ">" +
          esc(o["音韻地位"] || this.markOf(o)) + "</option>").join("") +
        "</select> " +
        '<button data-p5-tog="' + esc(c.ch) + '">' +
        (expanded ? "折叠其余" : "展开其余 " + (n - 1) + " 条") + "</button> " +
        '<button data-p5-gloss="' + esc(c.ch) + '">释义</button>';
    }
    if (!inner && c.glossOnly){
      inner = '<button data-p5-gloss="' + esc(c.ch) + '">释义（' + (c.glossN || 0) + ' 条）</button>';
    }
    if (!inner && !varSel) return "";
    return '<tr class="p5-ctrl p5-char-end"><td colspan="' + span + '">' + varSel + inner + "</td></tr>";
  },

  renderOne(){
    const r = this.state.result;
    if (!r) return '<div class="ds-empty">输入字（可直接连写，最多 100 个）后点「查询」。</div>';
    if (this.state.sub === "yin"){
      const f = this.yinFields();
      const cols = ["音韻地位"].concat(this.YIN_ERAS, ["释义"]).filter(k => f[k]);
      let html = "<div class=\"tbl-wrap\"><table><thead><tr><th>字</th>" +
        cols.map(k => "<th>" + esc(k) + "</th>").join("") + "</tr></thead><tbody>";
      r.chars.forEach(c => {
        if (!c.hits.length){
          html += '<tr class="p5-char-end"><td>' + esc(c.ch) + '</td><td colspan="' + cols.length +
            '" class="ds-err">' + esc(c.note) + "</td></tr>";
          html += this.ctrlRow(c, cols.length + 1);
          return;
        }
        const idxs = this.shownIdx(c);
        idxs.forEach((i, k) => {
          const o = c.hits[i];
          const end = (c.hits.length === 1 && k === idxs.length - 1) ? ' class="p5-char-end"' : "";
          html += "<tr" + end + "><td>" + esc(c.ch) + "</td>" +
            cols.map(kk => "<td" + (kk === "释义" ? ' class="p5-gloss"' : (this.YIN_ERAS.indexOf(kk) >= 0 ? ' class="yin"' : "")) + ">" +
              esc(this.yinVal(c.ch, o, kk)) + "</td>").join("") + "</tr>";
        });
        html += this.ctrlRow(c, cols.length + 1);
      });
      return html + "</tbody></table></div>";
    }
    const cols = this.selectedCols();
    let html = "<div class=\"tbl-wrap\"><table><thead><tr><th>字</th>" +
      cols.map(c => "<th>" + esc(this.colLabel(c)) + "</th>").join("") + "</tr></thead><tbody>";
    r.chars.forEach(c => {
      if (!c.hits.length){
        html += '<tr class="p5-char-end"><td>' + esc(c.ch) + '</td><td colspan="' + cols.length +
          '" class="ds-err">' + esc(c.note) + "</td></tr>";
        html += this.ctrlRow(c, cols.length + 1);
        return;
      }
      const idxs = this.shownIdx(c);
      idxs.forEach((i, k) => {
        const o = c.hits[i];
        const singleWithNote = c.hits.length === 1 && c.note;
        const cls = [];
        if (i === 0 && c.note) cls.push("row-mixed");
        if (c.hits.length === 1 && k === idxs.length - 1 && !singleWithNote) cls.push("p5-char-end");
        html += "<tr" + (cls.length ? ' class="' + cls.join(" ") + '"' : "") + "><td>" + esc(c.ch) + "</td>" +
          cols.map(kk => {
            const v = this.colVal(o, kk, c.ch);
            return "<td" + (kk === "释义" ? ' class="p5-gloss"' : "") + ">" + esc(v) + "</td>";
          }).join("") + "</tr>";
        if (i === 0 && c.note)
          html += '<tr class="row-mixed' + (singleWithNote ? " p5-char-end" : "") + '"><td colspan="' +
            (cols.length + 1) + '">↳ ' + esc(c.ch) + "：" + esc(c.note) + "</td></tr>";
      });
      html += this.ctrlRow(c, cols.length + 1);
    });
    return html + "</tbody></table></div>";
  },

  renderFilter(){
    if (!this.state.hits) return '<div class="ds-empty">选好条件后点「筛选」。</div>';
    if (this.state.charsOnly){
      const chars = this.uniqueChars();
      if (!chars.length) return '<div class="ds-empty">没有命中。</div>';
      return '<div class="btn-row" style="margin:2px 0 6px">' +
        '<button id="p5-copychars">复制这些字</button>' +
        '<span class="mount-note" style="margin:0">也可直接框选字块复制；右击看多音</span></div>' +
        '<div class="yg-wrap p5-chars">' +
        chars.map(ch => {
          const poly = this.isPoly(ch);
          return '<span class="chip' + (poly ? " poly-dot" : "") + '" data-p5-ch="' + esc(ch) + '"' +
            (poly ? ' title="多音"' : "") + ">" + esc(ch) + "</span>";
        }).join("") + "</div>";
    }
    const cols = this.selectedCols().concat(this.YIN_ERAS.filter(k => this.fltYinFields()[k]));
    let html = "<div class=\"tbl-wrap\"><table><thead><tr><th>查得字</th>" +
      cols.map(c => "<th>" + esc(this.colLabel(c)) + "</th>").join("") + "</tr></thead><tbody>";
    this.state.hits.forEach(o => {
      html += "<tr><td>" + esc(o["查得字"]) + "</td>" +
        cols.map(k => {
          const v = this.colVal(o, k, o["查得字"]);
          return "<td" + (k === "释义" ? ' class="p5-gloss"' : (this.YIN_ERAS.indexOf(k) >= 0 ? ' class="yin"' : "")) + ">" + esc(v) + "</td>";
        }).join("") + "</tr>";
    });
    return html + "</tbody></table></div>";
  },

  renderBatch(){
    const toks = this.state.batchTokens;
    if (!toks) return '<div class="ds-empty">粘贴文本（≤10000 字）后点「批量注音」。</div>';
    const era = this.state.batchEra || "切韵拟音";
    const cell = tk => {
      if (tk.t === "raw")
        return '<span class="p5-bcell p5-bpunct"><span class="p5-btop"></span>' +
          '<span class="p5-bch">' + esc(tk.s) + '</span><span class="p5-bbot"></span></span>';
      const opts = [];
      tk.hits.forEach((o, j) => {
        const ys = ((this.yinOf(tk.ch, o) || {})[era] || "—").split(" / ");
        ys.forEach((y, k) => {
          const yy = this.batchToneYin(y.replace(/（([^）]*)）/g, " $1").trim(), o, era);
          opts.push({ o, j, k, yin: yy });
        });
      });
      const cur = opts.find(x => x.j === tk.chosen.j && x.k === tk.chosen.k) || opts[0];
      let top = "";
      if (opts.length > 1){
        const menu = opts.map(x => {
          return '<span class="p5-bropt' + (x === cur ? " on" : "") + '" data-p5-bpick="' + tk.i + "|" + x.j + "|" + x.k + '">' +
            '<span class="p5-bpos">' + esc(x.o["音韻地位"]) + '</span>' +
            '<span class="p5-bropt-yin yin" data-p5-bgloss="' + tk.i + "|" + x.j + '">' + esc(x.yin) + '</span></span>';
        }).join("");
        top = '<span class="p5-brd" data-p5-bropen="' + tk.i + '">' +
          '<span class="p5-bpos p5-bposbox">' + esc(cur.o["音韻地位"]) + '</span>' +
          '<span class="p5-byin yin">' + esc(cur.yin) + '</span>' +
          '<span class="p5-bmenu">' + menu + "</span></span>";
      } else {
        top = '<span class="p5-brd"><span class="p5-bpos">&nbsp;</span>' +
          '<span class="p5-byin yin">' + esc(cur ? cur.yin : "—") + "</span></span>";
      }
      let bot = "";
      if (tk.variants.length > 1)
        bot = '<select class="p5-bvs" data-p5-bvar="' + tk.i + '">' +
          tk.variants.map(v => "<option" + (v === tk.ch ? " selected" : "") + ">" + esc(v) + "</option>").join("") + "</select>";
      return '<span class="p5-bcell"><span class="p5-btop">' + top + "</span>" +
        '<span class="p5-bch">' + esc(tk.ch) + "</span>" +
        '<span class="p5-bbot">' + bot + "</span></span>";
    };
    let html = "", line = [];
    toks.forEach(tk => {
      if (tk.t === "raw" && tk.s === "\n"){
        html += '<div class="p5-bline">' + line.join("") + "</div>";
        line = [];
        return;
      }
      line.push(cell(tk));
    });
    html += '<div class="p5-bline">' + line.join("") + "</div>";
    return '<div class="p5-batchbox">' + html + "</div>";
  },

  render(el){
    const out = document.getElementById("p5-out");
    if (!out) return;
    const TABS = [["one", "正查"], ["filter", "反查"], ["batch", "批量注音"]];
    const tabRow = '<div class="p5-tabs">' + TABS.map(t =>
      '<button class="p5-tab' + (this.state.tab === t[0] ? " on" : "") +
      '" data-p5-tab="' + t[0] + '">' + t[1] + "</button>").join("") + "</div>";

    let ctrlHtml = tabRow;
    if (this.state.tab === "one"){
      ctrlHtml +=
        '<div class="opt-row" style="margin-top:6px">' +
        '<label><input type="radio" name="p5-sub" value="deng"' + (this.state.sub === "deng" ? " checked" : "") + "> 列地位</label>" +
        '<label><input type="radio" name="p5-sub" value="yin"' + (this.state.sub === "yin" ? " checked" : "") + "> 列拟音</label>" +
        "</div>" +
        '<div class="fmt-box"><input id="p5-q" type="text" enterkeyhint="search" style="width:100%;padding:8px;' +
        'border:1px solid var(--line);border-radius:8px;font-size:17px" ' +
        'placeholder="默认字：人（留空即查此字；最多 100 个字）" value="' + esc(this.state.query) + '"></div>' +
        (this.state.sub === "deng" ? this.fieldsHtml() : this.fieldsHtmlYin()) +
        '<div class="btn-row">' +
        '<button id="p5-run" class="btn-primary">查询</button>' +
        '<button id="p5-txt">导出 TXT</button>' +
        '<button id="p5-xlsx">导出 Excel</button>' +
        "</div>";
    } else if (this.state.tab === "filter"){
      ctrlHtml +=
        '<div class="p5-sec"><div class="p5-sec-h">一、筛选器</div>' + this.filterHtml() + "</div>" +
        '<div class="p5-sec"><div class="p5-sec-h">二、字段控制</div>' +
        '<div id="p5-fieldsbox"' + (this.state.charsOnly ? ' style="display:none"' : "") + ">" +
        this.fieldsHtml(true) + "</div></div>" +
        '<div class="p5-sec"><div class="p5-sec-h">三、结果控制</div>' +
        '<label class="p5-charonly"><input type="checkbox" id="p5-charonly"' +
        (this.state.charsOnly ? " checked" : "") +
        "> 仅显示查的字（铺开排列，不显示其他字段）</label>" +
        this.sortHtml() + "</div>" +
        '<div class="btn-row"><button id="p5-runf" class="btn-primary">筛选</button>' +
        '<button id="p5-txt">导出 TXT</button>' +
        (this.state.charsOnly ? "" : '<button id="p5-xlsx">导出 Excel</button>') + "</div>";
    } else {
      ctrlHtml +=
        '<div class="opt-row" style="margin-top:6px;flex-wrap:wrap">拟音时代：' +
        this.YIN_ERAS.map(k => '<label><input type="radio" name="p5-era" value="' + esc(k) + '"' +
          ((this.state.batchEra || "切韵拟音") === k ? " checked" : "") + "> " + esc(k.replace("拟音", "")) + "</label>").join("") +
        "</div>" +
        ((this.state.batchEra && this.state.batchEra !== "切韵拟音") ?
          '<div class="opt-row" style="margin-top:4px;flex-wrap:wrap">声调显示：' +
          '<select id="p5-btone">' +
          '<option value="sym"' + ((this.state.batchTone || "sym") === "sym" ? " selected" : "") + ">默认五度标记</option>" +
          '<option value="none"' + (this.state.batchTone === "none" ? " selected" : "") + ">不带标记</option>" +
          '<option value="digit"' + (this.state.batchTone === "digit" ? " selected" : "") + ">标数字</option>" +
          "</select>" +
          ((this.state.batchTone === "digit") ? '<span class="mount-note" style="margin:0 0 0 10px">平1上2去3入4（数字为右上角角标）</span>' : "") +
          "</div>" : "") +
        '<div class="fmt-box"><textarea id="p5-batch" class="input-box" style="min-height:170px" ' +
        'placeholder="' + esc(this.BATCH_SAMPLE) + '">' + esc(this.state.batch) + "</textarea></div>" +
        '<div class="btn-row"><button id="p5-runb" class="btn-primary">批量注音</button>' +
        '<label class="mount-note" style="margin:0 0 0 14px">导出格式：</label>' +
        '<label><input type="radio" name="p5-bfmt" value="yin"' + ((this.state.batchFmt || "yin") === "yin" ? " checked" : "") + "> 仅音（默认）</label>" +
        '<label><input type="radio" name="p5-bfmt" value="both"' + (this.state.batchFmt === "both" ? " checked" : "") + "> 字+音</label>" +
        '<button id="p5-copyb">复制</button>' +
        '<button id="p5-txt">导出 TXT</button></div>' +
        '<div class="mount-note" style="margin:6px 0 0">上面的是选音，下面的是选异体，点击「音」能看到释义。' +
        '切换格式只影响复制/导出。</div>';
    }

    let ctrl = document.getElementById("p5-controls");
    if (!ctrl){
      ctrl = document.createElement("div");
      ctrl.id = "p5-controls";
      ctrl.className = "panel";
      out.appendChild(ctrl);
    }
    ctrl.innerHTML = ctrlHtml;

    let res = document.getElementById("p5-result");
    if (!res){
      res = document.createElement("div");
      res.id = "p5-result";
      out.appendChild(res);
    }
    const stats = [];
    if (this.state.tab === "one" && this.state.result)
      stats.push("查询 " + this.state.result.chars.length + " 字，命中 " + this.state.result.total + " 条读音");
    if (this.state.tab === "filter" && this.state.hits){
      let line = "命中 " + this.state.hits.length + " 条";
      if (this.state.charsOnly) line += " · 不同字 " + this.uniqueChars().length;
      stats.push(line);
    }
    if (this.state.tab === "batch" && this.state.batchTokens)
      stats.push("共 " + this.state.batchTokens.filter(t => t.t === "ch").length + " 字");
    res.innerHTML = (stats.length ? '<div class="stats-line">' + esc(stats.join("　·　")) + "</div>" : "") +
      (this.state.tab === "one" ? this.renderOne()
        : this.state.tab === "filter" ? this.renderFilter() : this.renderBatch());
    res.querySelectorAll(".p5-chars .chip[data-p5-ch]").forEach(ch =>
      ch.addEventListener("contextmenu", ev => {
        ev.preventDefault();
        this.showReadings(ch.dataset.p5Ch, ev);
      }));
    res.querySelectorAll("[data-p5-gloss]").forEach(b =>
      b.addEventListener("click", ev => showGlossPopup(b.dataset.p5Gloss, ev)));

    /* ---------- 事件 ---------- */
    ctrl.querySelectorAll(".p5-tab").forEach(b =>
      b.addEventListener("click", () => {
        this.state.tab = b.dataset.p5Tab;
        this.render(el);
      }));
    ctrl.querySelectorAll('input[name="p5-sub"]').forEach(r =>
      r.addEventListener("change", () => { this.state.sub = r.value; this.render(el); }));
    ctrl.querySelectorAll("[data-p5-field]").forEach(cb =>
      cb.addEventListener("change", () => {
        this.fields()[cb.dataset.p5Field] = cb.checked;
        this.render(el);
      }));
    ctrl.querySelectorAll("[data-p5-yfield]").forEach(cb =>
      cb.addEventListener("change", () => {
        this.yinFields()[cb.dataset.p5Yfield] = cb.checked;
        this.render(el);
      }));
    ctrl.querySelectorAll("[data-p5-fyin]").forEach(cb =>
      cb.addEventListener("change", () => {
        this.fltYinFields()[cb.dataset.p5Fyin] = cb.checked;
        this.render(el);
      }));
    const fyext = document.getElementById("p5-fyinxt");
    if (fyext) fyext.addEventListener("change", () => {
      this.YIN_ERAS.forEach(k => { this.fltYinFields()[k] = fyext.checked; });
      this.render(el);
    });
    const yext = document.getElementById("p5-yinxt");
    if (yext) yext.addEventListener("change", () => {
      this.YIN_ERAS.forEach(k => { this.yinFields()[k] = yext.checked; });
      this.render(el);
    });
    const sext = document.getElementById("p5-sext");
    if (sext) sext.addEventListener("change", () => {
      this.SEXT.forEach(k => { this.fields()[k] = sext.checked; });
      this.render(el);
    });
    const mext = document.getElementById("p5-morext");
    if (mext) mext.addEventListener("change", () => {
      this.MORE.forEach(k => { this.fields()[k] = mext.checked; });
      this.render(el);
    });
    const q = document.getElementById("p5-q");
    if (q){
      const go = () => { this.state.query = q.value; this.runQuery(); this.render(el); };
      q.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
      document.getElementById("p5-run").addEventListener("click", go);
    }
    const rf = document.getElementById("p5-runf");
    if (rf) rf.addEventListener("click", () => {
      ctrl.querySelectorAll("[data-p5-flt]").forEach(inp => {
        const v = this.toTrad((inp.value || "").trim());
        this.state.flt[inp.dataset.p5Flt] = v;
        if (inp.value !== v) inp.value = v;   // 回显繁体
      });
      this.runFilter();
      this.render(el);
    });
    const fcs = document.getElementById("p5-freqclass");
    if (fcs) fcs.addEventListener("change", () => {
      this.state.freqClass = fcs.value;
      this.applyFilterView();
      this.render(el);
    });
    const smo = document.getElementById("p5-sortmode");
    if (smo) smo.addEventListener("change", () => {
      this.state.sortMode = smo.value;
      this.applySort();
      this.render(el);
    });
    const co = document.getElementById("p5-charonly");
    if (co) co.addEventListener("change", () => {
      this.state.charsOnly = co.checked;
      this.render(el);
    });
    const cc = res.querySelector("#p5-copychars");
    if (cc) cc.addEventListener("click", () => {
      const chars = this.uniqueChars();
      if (!chars.length){ toast("没有可复制的字"); return; }
      copyText(chars.join(" "));
      toast("已复制 " + chars.length + " 字");
    });
    ctrl.querySelectorAll('input[name="p5-era"]').forEach(r =>
      r.addEventListener("change", () => { this.state.batchEra = r.value; this.render(el); }));
    const bt = document.getElementById("p5-btone");
    if (bt) bt.addEventListener("change", () => { this.state.batchTone = bt.value; this.render(el); });
    ctrl.querySelectorAll('input[name="p5-bfmt"]').forEach(r =>
      r.addEventListener("change", () => { this.state.batchFmt = r.value; }));
    const cpb = document.getElementById("p5-copyb");
    if (cpb) cpb.addEventListener("click", () => {
      const t = this.batchText();
      if (!t){ toast("没有可复制的结果"); return; }
      copyText(t); toast("已复制");
    });
    res.querySelectorAll("[data-p5-bropen]").forEach(box =>
      box.addEventListener("click", ev => {
        if (ev.target.closest("[data-p5-bpick]")) return;
        ev.stopPropagation();
        const open = box.classList.contains("open");
        res.querySelectorAll(".p5-brd.open").forEach(x => x.classList.remove("open"));
        if (!open) box.classList.add("open");
      }));
    res.querySelectorAll("[data-p5-bgloss]").forEach(el =>
      el.addEventListener("click", ev => {
        ev.stopPropagation();
        const parts = el.dataset.p5Bgloss.split("|").map(Number);
        const tk = this.state.batchTokens[parts[0]];
        const o = tk && tk.hits[parts[1]];
        if (o) this.showBatchGloss(tk.ch, o, ev);
      }));
    res.querySelectorAll("[data-p5-bpick]").forEach(op =>
      op.addEventListener("click", ev => {
        ev.stopPropagation();
        const parts = op.dataset.p5Bpick.split("|").map(Number);
        const tk = this.state.batchTokens[parts[0]];
        if (tk) tk.chosen = { j: parts[1], k: parts[2] };
        this.render(el);
      }));
    res.querySelectorAll("[data-p5-bread]").forEach(sel =>
      sel.addEventListener("change", () => {
        const tk = this.state.batchTokens[parseInt(sel.dataset.p5Bread, 10)];
        const o = tk && tk.hits.find(x => x["音韻地位"] === sel.value);
        if (o) tk.chosen = o;
      }));
    res.querySelectorAll("[data-p5-bvar]").forEach(sel =>
      sel.addEventListener("change", () => {
        const i = parseInt(sel.dataset.p5Bvar, 10);
        const tk = this.state.batchTokens[i];
        tk.ch = sel.value;
        const r = this.lookup(tk.ch);
        if (r.hits.length){
          tk.hits = this.batchSortHits(r.hits, tk.ch);
          tk.chosen = { j: 0, k: 0 };
        }
        this.render(el);
      }));
    const rb = document.getElementById("p5-runb");
    if (rb) rb.addEventListener("click", () => {
      this.state.batch = document.getElementById("p5-batch").value;
      this.runBatch();
      this.render(el);
    });
    res.querySelectorAll("[data-p5-var]").forEach(sel =>
      sel.addEventListener("change", () => {
        this.state.varPick[sel.dataset.p5Var] = sel.value;
        this.runQuery();
        this.render(el);
      }));
    res.querySelectorAll("[data-p5-pick]").forEach(sel =>
      sel.addEventListener("change", () => {
        this.state.chosen[sel.dataset.p5Pick] = parseInt(sel.value, 10) || 0;
        this.render(el);
      }));
    res.querySelectorAll("[data-p5-tog]").forEach(b =>
      b.addEventListener("click", () => {
        const ch = b.dataset.p5Tog;
        this.state.expanded[ch] = !this.state.expanded[ch];
        this.render(el);
      }));
    const xb = document.getElementById("p5-txt");
    if (xb) xb.addEventListener("click", () => this.exportTxt());
    const xl = document.getElementById("p5-xlsx");
    if (xl) xl.addEventListener("click", () => this.exportXlsx());
  },

  fieldsHtml(withYin){
    const f = this.fields();
    const sextAll = this.SEXT.every(k => f[k]);
    const moreAll = this.MORE.every(k => f[k]);
    const cb = (k, label) => '<label><input type="checkbox" data-p5-field="' + esc(k) + '"' +
      (f[k] ? " checked" : "") + "> " + esc(label) + "</label>";
    let yinRow = "";
    if (withYin){
      const yf = this.fltYinFields();
      const yAll = this.YIN_ERAS.every(k => yf[k]);
      yinRow = '<div class="opt-row" style="margin-top:4px;flex-wrap:wrap">中古拟音：' +
        this.YIN_ERAS.map(k => '<label><input type="checkbox" data-p5-fyin="' + esc(k) + '"' +
          (yf[k] ? " checked" : "") + "> " + esc(k) + "</label>").join("") +
        '<label><input type="checkbox" id="p5-fyinxt"' + (yAll ? " checked" : "") + "> 五项全选</label>" +
        "</div>";
    }
    return '<div class="opt-row" style="margin-top:6px;flex-wrap:wrap">显示字段：' +
      cb("音韻地位", "音韻地位") + "</div>" +
      '<div class="opt-row" style="margin-top:4px;flex-wrap:wrap">基本信息：' +
      this.SEXT.map(k => cb(k, k)).join("") +
      '<label><input type="checkbox" id="p5-sext"' + (sextAll ? " checked" : "") + "> 六项全选</label>" +
      "</div>" +
      '<div class="opt-row" style="margin-top:4px;flex-wrap:wrap">更多：' +
      this.MORE.map(k => cb(k, k)).join("") +
      '<label><input type="checkbox" id="p5-morext"' + (moreAll ? " checked" : "") + "> 九项全选</label>" +
      "</div>" + yinRow +
      '<div class="opt-row" style="margin-top:4px;flex-wrap:wrap">释义：' +
      cb("释义", "释义") + "</div>";
  },

  filterHtml(){
    const fac = this.facets();
    const normals = this.FILTER_FIELDS.filter(k => this.BIG_FIELDS.indexOf(k) < 0);
    const rowMain = normals.map(k => {
      const cur = this.state.flt[k] || "";
      return '<label>' + esc(k) + '：<input list="p5-dl-' + esc(k) + '" data-p5-flt="' + esc(k) +
        '" value="' + esc(cur) + '" placeholder="（全部）" style="width:104px">' +
        '<datalist id="p5-dl-' + esc(k) + '">' +
        (fac[k] || []).map(v => '<option value="' + esc(v) + '">').join("") +
        "</datalist></label>";
    }).join("");
    const rowBig = this.FILTER_FIELDS
      .filter(k => this.BIG_FIELDS.indexOf(k) >= 0)
      .map(k => {
        const cur = this.state.flt[k] || "";
        return '<label>' + esc(k) + '：<input type="text" data-p5-flt="' + esc(k) +
          '" value="' + esc(cur) + '" placeholder="输入关键字（自动简转繁）" style="width:160px"></label>';
      }).join("");
    return '<div class="opt-row" style="flex-wrap:wrap">' + rowMain + "</div>" +
      '<div class="opt-row" style="flex-wrap:wrap;margin-top:4px">' + rowBig + "</div>";
  },

  sortHtml(){
    const fc = this.FREQ_CLASSES.map(c =>
      '<option value="' + c.key + '"' + (this.state.freqClass === c.key ? " selected" : "") +
      ">" + esc(c.name) + "</option>").join("");
    const so = this.SORTS.map(s =>
      '<option value="' + s[0] + '"' + (this.state.sortMode === s[0] ? " selected" : "") +
      ">" + esc(s[1]) + "</option>").join("");
    const note = this.FREQ_CLASSES.filter(c => c.key !== "all")
      .map(c => c.name + "：诗文库字频 ≥ " + c.x + " 且 总字频 ≥ " + c.y)
      .join("；");
    return '<div class="opt-row" style="flex-wrap:wrap">' +
      '<label>字频：<select id="p5-freqclass">' + fc + "</select></label>" +
      '<label style="margin-left:16px">排序方式：<select id="p5-sortmode">' + so + "</select></label>" +
      "</div>" +
      '<div class="mount-note" style="margin:4px 0 0">分级标准（暂定，古籍库并入后校准）：' +
      note + "；全部＝不限。排序中「+」前者为第一标准，相同时按后者。</div>";
  }
};

/* ============ 页面注册：⑤ 辅助查询 ============ */
registerPage({
  id: "p5",
  nav: "⑤ 辅助查询",
  title: "辅助查询",
  tag: { text: "已开发", cls: "tag-ok" },
  desc: "三种模式：<br>" +
    "1. <b>正查</b>：最多 100 个字（内置简→繁），列出地位或拟音；多音字可选出想要的读音，并将其它折叠；未收录时给简体正字与异体借音候选。<br>" +
    "2. <b>反查</b>：按音韵地位字段组合筛选，列出库中所有符合条件的字与读音。<br>" +
    "3. <b>批量注音</b>：粘贴 ≤10000 字文本，输出拟音。<br>" +
    "结果可导出 Excel / TXT。本页只读数据，不写入任何数据文件。",
  deps: ["中古韵字判定表.csv", "中古音韵地位表.csv", "中古多音字表.csv", "中古拟音表.csv",
         "异体字表.csv", "简繁词组.csv", "生僻字表.csv", "广韵释义表.csv"],

  mount(el){
    el.innerHTML = "";
    el.appendChild(buildHead(this));
    const out = document.createElement("div");
    out.id = "p5-out";
    el.appendChild(out);
    P5.buildJudge();
    P5.buildSimp();
    P5.render(el);
  },

  render(el){ P5.render(el); }
});