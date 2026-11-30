"use strict";
/* ================================================================
 * js/pages/p5.js —— 页5 · 辅助查询（v0.13 重做）
 *
 * 三种模式：
 *   A. 单字查询：最多 20 个字（空格可有可无，自动取汉字），逐条列出
 *      该字在判定表里的全部读音；两种子模式：列地位 / 列拟音（拟音数据
 *      尚未录入，先留接口）。展示字段可勾选（判定值/读音标识/韵母默认关）。
 *      多音字一次列全；判定表未收录时给出简体正字与异体借音候选。
 *   B. 反查：按地位字段（音韻地位类各字段）组合筛选，全部用下拉选框，
 *      列出库中所有符合条件的字与读音。
 *   C. 批量注音：粘贴 ≤3000 字文本，输出每字韵母与拟音（拟音列未录入，
 *      先留接口，输出空值占位）。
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
  章: "之之", 昌: "昌昌", 常: "食食", 書: "式式", 船: "時時", 日: "而而", 以: "以以"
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
    ["表達式", "表達式", 0]
  ],

  /* 六元组：六项全选联动 */
  SEXT: ["母", "呼", "等", "類", "韻系", "聲"],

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

  /* 手动输入自动简→繁（借页1 简繁表取第一候选） */
  toTrad(s){
    let out = "";
    if (typeof P1 !== "undefined" && (!P1.charMap || !P1.charMap.size) && P1.buildS2T) P1.buildS2T();
    for (const ch of String(s || "")){
      const cands = (typeof P1 !== "undefined" && P1.charMap) ? P1.charMap.get(ch) : null;
      out += cands && cands.length ? cands[0] : ch;
    }
    return out;
  },

  /* 反查下拉字段＝单字查询全部字段（同序；单字查询有的反查都有，没有的都没有） */
  FILTER_FIELDS: ["音韻地位", "母", "呼", "等", "類", "韻系", "聲", "聲類", "組", "五音",
                  "清濁", "韻目", "韻圖等", "攝", "反切", "表達式"],

  state: {
    tab: "one",      // one | filter | batch
    sub: "deng",     // deng=列地位 | yin=列拟音
    query: "",
    result: null,
    flt: {},         // 反查：字段 → 值
    hits: null,
    batch: "",
    batchRows: null,
    fields: null,
    chosen: {},    // 多音字：选中的读音下标
    expanded: {},  // 多音字：是否展开其余读音
    showRare: false,   // 反查是否显示生僻字
    hiddenRare: 0      // 上次反查隐藏的生僻字数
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

  /* 判定索引：为空则重建（防止挂载早于数据就绪） */
  judge(){
    if (!this.judgeMap || !this.judgeMap.size) this.buildJudge();
    return this.judgeMap;
  },

  /* ---------- 口径 ---------- */
  markOf(o){
    const ym = o["韻"] || "", dj = o["等"] || "", tone = o["聲"] || "";
    if (!ym || !tone) return "";
    return this.NORM_YM_DENG[ym] ? ym + dj + tone : ym + tone;
  },
  ymOf(o){
    const ym = o["韻"] || "", dj = o["等"] || "";
    if (!ym) return "";
    return this.NORM_YM_DENG[ym] ? ym + dj : ym;
  },

  /* ---------- 字段勾选 ---------- */
  fields(){
    if (!this.state.fields){
      this.state.fields = {};
      this.FIELDS.forEach(f => { this.state.fields[f[0]] = !!f[2]; });
    }
    return this.state.fields;
  },
  selectedCols(){
    const f = this.fields();
    return this.FIELDS.filter(x => f[x[0]]).map(x => x[0]);
  },
  colLabel(key){
    const it = this.FIELDS.find(x => x[0] === key);
    return it ? it[1] : key;
  },
  colVal(o, key){
    if (key === "韻系") return o["韻"] || "";
    if (key === "聲類") return this.shengLeiOf(o);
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
  splitQuery(s){
    const raw = (s || "").replace(/[\s,，、;；]+/g, "");
    const out = [], seen = new Set();
    for (const ch of raw){
      if (!/[\u3400-\u9fff\uf900-\ufaff]/.test(ch)) continue;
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
    const chars = this.splitQuery(this.state.query);
    if (!chars.length){ this.state.result = null; return; }
    if (chars.length > 20) toast("单字查询最多 20 个字，已取前 20 个");
    const res = chars.slice(0, 20).map(ch => {
      const r = this.lookup(ch);
      const hits = r.hits.slice().sort((a, b) => {
        const va = this.VALS.indexOf(a["判定值"]), vb = this.VALS.indexOf(b["判定值"]);
        if (va !== vb) return (va < 0 ? 9 : va) - (vb < 0 ? 9 : vb);
        return (a["音韻地位"] || "").localeCompare(b["音韻地位"] || "", "zh");
      });
      return { ch, hits, note: r.note };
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
        out.push(Object.assign({ "查得字": ch }, o, { "生僻": this.isRare(ch) ? 1 : 0 }));
      });
    });
    out.sort((a, b) => (a["韻"] || "").localeCompare(b["韻"] || "", "zh") ||
      (a["查得字"] || "").localeCompare(b["查得字"] || "", "zh"));
    this.state.hiddenRare = this.state.showRare ? 0 : out.filter(x => x["生僻"]).length;
    this.state.hits = this.state.showRare ? out : out.filter(x => !x["生僻"]);
  },

  /* 生僻字表（tools/build_char_stats.py 生成）：字 → {rare, freq} */
  buildRare(){
    const d = DataHub.get("生僻字表.csv");
    const m = new Map();
    ((d && d.objects) || []).forEach(o => {
      const ch = (o["字"] || "").trim();
      if (ch) m.set(ch, { rare: (o["生僻"] || "").trim() === "1",
                          freq: parseInt(o["字频"], 10) || 0 });
    });
    this.rareMap = m;
    return m;
  },
  isRare(ch){
    const m = (this.rareMap && this.rareMap.size) ? this.rareMap : this.buildRare();
    const it = m.get(ch);
    return !!(it && it.rare);
  },

  /* ---------- C. 批量注音（拟音接口预留） ---------- */
  runBatch(){
    const text = this.state.batch || "";
    const chars = Array.from(text).filter(ch => /[\u3400-\u9fff\uf900-\ufaff]/.test(ch));
    if (!chars.length){ this.state.batchRows = null; toast("请先粘贴文本"); return; }
    if (chars.length > 3000){ toast("批量注音最多 3000 字（当前 " + chars.length + "）"); return; }
    const map = this.judge();
    this.state.batchRows = chars.map(ch => {
      let rows = map.get(ch) || [];
      if (!rows.length){
        for (const t of this.s2tCands(ch)){
          const rr = map.get(t);
          if (rr && rr.length){ rows = rr; break; }
        }
      }
      const o = rows[0];
      return { ch,
        ym: o ? this.ymOf(o) : "",
        mark: o ? this.markOf(o) : "",
        yin: o ? (o["中古拟音"] || "") : "",
        note: o ? "" : "未收录" };
    });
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
        rows.push([r.ch].concat(cols.map(c => this.colVal(o, c))))));
      return { name: "单字查询", rows };
    }
    if (this.state.tab === "filter" && this.state.hits){
      const cols = this.selectedCols();
      const rows = [["查得字"].concat(cols)];
      this.state.hits.forEach(o =>
        rows.push([o["查得字"]].concat(cols.map(c => this.colVal(o, c)))));
      return { name: "反查结果", rows };
    }
    if (this.state.tab === "batch" && this.state.batchRows){
      const rows = [["字", "韵母", "读音标识", "中古拟音", "上古拟音"]];
      this.state.batchRows.forEach(r => rows.push([r.ch, r.ym, r.mark, r.yin, ""]));
      return { name: "批量注音", rows };
    }
    return null;
  },

  exportXlsx(){
    const sheet = this.buildExportSheet();
    if (!sheet){ toast("没有可导出的结果"); return; }
    downloadFile("辅助查询_" + stamp() + ".xlsx", makeXlsx([sheet]),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  },

  exportTxt(){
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
    if (n <= 1) return "";
    const chosen = Math.min(Math.max(this.state.chosen[c.ch] || 0, 0), n - 1);
    const expanded = !!this.state.expanded[c.ch];
    return '<tr class="p5-ctrl p5-char-end"><td colspan="' + span + '">共 ' + n + " 条读音：" +
      '<select data-p5-pick="' + esc(c.ch) + '">' +
      c.hits.map((o, i) => '<option value="' + i + '"' + (i === chosen ? " selected" : "") + ">" +
        esc(this.markOf(o)) + "（" + esc(o["音韻地位"] || "") + "）</option>").join("") +
      "</select> " +
      '<button data-p5-tog="' + esc(c.ch) + '">' +
      (expanded ? "折叠其余" : "展开其余 " + (n - 1) + " 条") + "</button></td></tr>";
  },

  renderOne(){
    const r = this.state.result;
    if (!r) return '<div class="ds-empty">输入字（可直接连写，最多 20 个）后点「查询」。</div>';
    if (this.state.sub === "yin"){
      let html = '<div class="mount-note">拟音数据尚未录入判定表（中古拟音 / 上古拟音两列为空），此处仅列出韵母；数据到位后自动带出。</div>' +
        '<table><thead><tr><th>字</th><th>韵母</th><th>中古拟音</th><th>上古拟音</th></tr></thead><tbody>';
      r.chars.forEach(c => {
        if (!c.hits.length){
          html += '<tr class="p5-char-end"><td>' + esc(c.ch) + '</td><td colspan="3" class="ds-err">' + esc(c.note) + "</td></tr>";
          return;
        }
        const idxs = this.shownIdx(c);
        idxs.forEach((i, k) => {
          const o = c.hits[i];
          const end = (c.hits.length === 1 && k === idxs.length - 1) ? ' class="p5-char-end"' : "";
          html += "<tr" + end + "><td>" + esc(c.ch) + "</td><td>" + esc(this.ymOf(o)) +
            "</td><td>" + esc(o["中古拟音"] || "") + "</td><td>" + esc(o["上古拟音"] || "") + "</tr>";
        });
        html += this.ctrlRow(c, 4);
      });
      return html + "</tbody></table>";
    }
    const cols = this.selectedCols();
    let html = "<table><thead><tr><th>字</th>" +
      cols.map(c => "<th>" + esc(this.colLabel(c)) + "</th>").join("") + "</tr></thead><tbody>";
    r.chars.forEach(c => {
      if (!c.hits.length){
        html += '<tr class="p5-char-end"><td>' + esc(c.ch) + '</td><td colspan="' + cols.length +
          '" class="ds-err">' + esc(c.note) + "</td></tr>";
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
          cols.map(kk => "<td>" + esc(this.colVal(o, kk)) + "</td>").join("") + "</tr>";
        if (i === 0 && c.note)
          html += '<tr class="row-mixed' + (singleWithNote ? " p5-char-end" : "") + '"><td colspan="' +
            (cols.length + 1) + '">↳ ' + esc(c.ch) + "：" + esc(c.note) + "</td></tr>";
      });
      html += this.ctrlRow(c, cols.length + 1);
    });
    return html + "</tbody></table>";
  },

  renderFilter(){
    if (!this.state.hits) return '<div class="ds-empty">选好条件后点「筛选」。</div>';
    const cols = this.selectedCols();
    let html = "<table><thead><tr><th>查得字</th>" +
      cols.map(c => "<th>" + esc(this.colLabel(c)) + "</th>").join("") + "</tr></thead><tbody>";
    this.state.hits.forEach(o => {
      html += "<tr><td>" + esc(o["查得字"]) + "</td>" +
        cols.map(k => "<td>" + esc(this.colVal(o, k)) + "</td>").join("") + "</tr>";
    });
    return html + "</tbody></table>";
  },

  renderBatch(){
    const r = this.state.batchRows;
    if (!r) return '<div class="ds-empty">粘贴文本（≤3000 字）后点「批量注音」。</div>';
    let html = '<div class="mount-note">拟音尚未录入，先出韵母与读音标识；拟音列留空，数据到位后自动补。</div>' +
      '<table><thead><tr><th>字</th><th>韵母</th><th>读音标识</th><th>中古拟音</th></tr></thead><tbody>';
    r.forEach(x => {
      html += "<tr><td>" + esc(x.ch) + "</td><td>" + esc(x.ym) + "</td><td>" +
        esc(x.mark) + "</td><td>" + esc(x.yin) + "</td></tr>";
    });
    return html + "</tbody></table>";
  },

  render(el){
    const out = document.getElementById("p5-out");
    if (!out) return;
    const tabRow =
      '<div class="opt-row">' +
      '<label><input type="radio" name="p5-tab" value="one"' + (this.state.tab === "one" ? " checked" : "") + "> 单字查询</label>" +
      '<label><input type="radio" name="p5-tab" value="filter"' + (this.state.tab === "filter" ? " checked" : "") + "> 反查</label>" +
      '<label><input type="radio" name="p5-tab" value="batch"' + (this.state.tab === "batch" ? " checked" : "") + "> 批量注音</label>" +
      "</div>";

    let ctrlHtml = tabRow;
    if (this.state.tab === "one"){
      ctrlHtml +=
        '<div class="opt-row" style="margin-top:6px">' +
        '<label><input type="radio" name="p5-sub" value="deng"' + (this.state.sub === "deng" ? " checked" : "") + "> 列地位</label>" +
        '<label><input type="radio" name="p5-sub" value="yin"' + (this.state.sub === "yin" ? " checked" : "") + "> 列拟音（数据未录入）</label>" +
        "</div>" +
        '<div class="fmt-box"><input id="p5-q" type="text" style="width:100%;padding:8px;' +
        'border:1px solid var(--line);border-radius:8px;font-size:17px" ' +
        'placeholder="输入要查的字（最多 20 个，空格可有可无）" value="' + esc(this.state.query) + '"></div>' +
        (this.state.sub === "deng" ? this.fieldsHtml() : "") +
        '<div class="btn-row">' +
        '<button id="p5-run" class="btn-primary">查询</button>' +
        '<button id="p5-txt">导出 TXT</button>' +
        '<button id="p5-xlsx">导出 Excel</button>' +
        "</div>";
    } else if (this.state.tab === "filter"){
      ctrlHtml += this.filterHtml() + this.fieldsHtml() +
        '<div class="btn-row"><button id="p5-runf" class="btn-primary">筛选</button>' +
        '<button id="p5-txt">导出 TXT</button>' +
        '<button id="p5-xlsx">导出 Excel</button></div>';
    } else {
      ctrlHtml +=
        '<div class="fmt-box"><textarea id="p5-batch" class="input-box" style="min-height:120px" ' +
        'placeholder="粘贴文本（最多 3000 字）">' + esc(this.state.batch) + "</textarea></div>" +
        '<div class="btn-row"><button id="p5-runb" class="btn-primary">批量注音</button>' +
        '<button id="p5-txt">导出 TXT</button></div>';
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
    if (this.state.tab === "filter" && this.state.hits)
      stats.push("命中 " + this.state.hits.length + " 条" +
        (this.state.hiddenRare ? "（已隐藏生僻字 " + this.state.hiddenRare + " 条）" : ""));
    if (this.state.tab === "batch" && this.state.batchRows)
      stats.push("共 " + this.state.batchRows.length + " 字");
    res.innerHTML = (stats.length ? '<div class="stats-line">' + esc(stats.join("　·　")) + "</div>" : "") +
      (this.state.tab === "one" ? this.renderOne()
        : this.state.tab === "filter" ? this.renderFilter() : this.renderBatch());

    /* ---------- 事件 ---------- */
    ctrl.querySelectorAll('input[name="p5-tab"]').forEach(r =>
      r.addEventListener("change", () => { this.state.tab = r.value; this.render(el); }));
    ctrl.querySelectorAll('input[name="p5-sub"]').forEach(r =>
      r.addEventListener("change", () => { this.state.sub = r.value; this.render(el); }));
    ctrl.querySelectorAll("[data-p5-field]").forEach(cb =>
      cb.addEventListener("change", () => {
        this.fields()[cb.dataset.p5Field] = cb.checked;
        this.render(el);
      }));
    const sext = document.getElementById("p5-sext");
    if (sext) sext.addEventListener("change", () => {
      this.SEXT.forEach(k => { this.fields()[k] = sext.checked; });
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
    const sr = document.getElementById("p5-showrare");
    if (sr) sr.addEventListener("change", () => {
      this.state.showRare = sr.checked;
      this.runFilter();
      this.render(el);
    });
    const rb = document.getElementById("p5-runb");
    if (rb) rb.addEventListener("click", () => {
      this.state.batch = document.getElementById("p5-batch").value;
      this.runBatch();
      this.render(el);
    });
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

  fieldsHtml(){
    const f = this.fields();
    const sextAll = this.SEXT.every(k => f[k]);
    const cb = (k, label) => '<label><input type="checkbox" data-p5-field="' + esc(k) + '"' +
      (f[k] ? " checked" : "") + "> " + esc(label) + "</label>";
    return '<div class="opt-row" style="margin-top:6px;flex-wrap:wrap">显示字段：' +
      cb("音韻地位", "音韻地位") + "</div>" +
      '<div class="opt-row" style="margin-top:4px;flex-wrap:wrap">基本信息：' +
      this.SEXT.map(k => cb(k, k)).join("") +
      '<label><input type="checkbox" id="p5-sext"' + (sextAll ? " checked" : "") + "> 六项全选</label>" +
      "</div>" +
      '<div class="opt-row" style="margin-top:4px;flex-wrap:wrap">更多：' +
      ["聲類", "組", "五音", "清濁", "韻目", "韻圖等", "攝", "反切", "表達式"]
        .map(k => cb(k, k)).join("") +
      "</div>";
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
    const rowBig = this.BIG_FIELDS.map(k => {
      const cur = this.state.flt[k] || "";
      return '<label>' + esc(k) + '：<input type="text" data-p5-flt="' + esc(k) +
        '" value="' + esc(cur) + '" placeholder="输入关键字（自动简转繁）" style="width:160px"></label>';
    }).join("");
    return '<div class="opt-row" style="flex-wrap:wrap">' + rowMain + "</div>" +
      '<div class="opt-row" style="flex-wrap:wrap;margin-top:4px">' + rowBig +
      '<label><input type="checkbox" id="p5-showrare"' +
      (this.state.showRare ? " checked" : "") + "> 显示生僻字</label></div>";
  }
};

/* ============ 页面注册：⑤ 辅助查询 ============ */
registerPage({
  id: "p5",
  nav: "⑤ 辅助查询",
  title: "辅助查询",
  tag: { text: "已开发 v0.13", cls: "tag-ok" },
  desc: "三种模式：<br>" +
    "1. <b>单字查询</b>：最多 20 个字（内置简→繁），列出地位或拟音；多音字可选出想要的读音，并将其它折叠；未收录时给简体正字与异体借音候选。<br>" +
    "2. <b>反查</b>：按音韵地位字段组合筛选，列出库中所有符合条件的字与读音。<br>" +
    "3. <b>批量注音</b>：粘贴 ≤3000 字文本，输出拟音。<br>" +
    "结果可导出 Excel / TXT。本页只读数据，不写入任何数据文件。",
  deps: ["中古韵字判定表.csv", "中古音韵地位表.csv", "中古多音字表.csv",
         "异体字表.csv", "简繁词组.csv", "生僻字表.csv"],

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