"use strict";
/* ================================================================
 * js/pages/p5.js —— 页5 · 辅助查询（v0.11 新增）
 *
 * 两个功能：
 *   A. 单字查询：输入若干字，逐条列出该字在判定表里的全部读音
 *      —— 判定值 / 读音标识 / 音韻地位 / 母呼等類韻聲攝韻別組 /
 *      五音清濁 / 字母韻圖等 / 反切 / 小韻號 / 韻目 / 表達式；
 *      多音字一次列全；判定表查不到时给异体与简体候选。
 *   B. 反查：按 判定值 + 韻目 + 攝 组合筛选，列出库里所有符合条件的字。
 *
 * 口径（与页1 / 页2 同一套，不另立规矩）：
 *   - 读音标识：多等韵（東/庚/麻/歌）作「韻+等+聲」，其余作「韻+聲」；
 *   - 韵母：韵目；只有上述四个多等韵带切韵等（東一 / 東三 分开）；
 *   - 判定值：鼻尾平 N、上去 NQ；非鼻尾平 A、上去 AQ；入声 Q。
 *
 * 本页只读数据，不写入任何数据文件。
 * ================================================================ */

const P5 = {

  /* 多等韵（这四个韵的「等」要并进韵母，其余韵只用韵目） */
  NORM_YM_DENG: { 東: "一三", 庚: "二三", 麻: "二三", 歌: "一三" },

  /* 判定值顺序：查询结果与反查筛选都按这个顺序排 */
  VALS: ["N", "NQ", "A", "AQ", "Q"],

  state: {
    tab: "one",          // one=单字查询  filter=反查
    query: "",           // 单字查询输入
    result: null,        // {chars:[{ch, hits:[row], note}], total}
    flt: { vals: {}, yun: "", she: "" },   // 反查筛选
    hits: null,          // 反查结果
    detail: false        // 是否显示全部字段
  },

  /* ---------- 索引 ---------- */

  /* 判定表全字段索引：字 -> [行对象]（一字多读音，各占一行） */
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

  /* 简体 -> 正字（异体字表的「簡體」列指向本行的 #字） */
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

  /* ---------- 口径 ---------- */

  /* 读音标识：多等韵带切韵等 */
  markOf(o){
    const ym = o["韻"] || "", dj = o["等"] || "", tone = o["聲"] || "";
    if (!ym || !tone) return "";
    return this.NORM_YM_DENG[ym] ? ym + dj + tone : ym + tone;
  },

  /* 韵母（判定口径）：韵目；只有四个多等韵带切韵等 */
  ymOf(o){
    const ym = o["韻"] || "", dj = o["等"] || "";
    if (!ym) return "";
    return this.NORM_YM_DENG[ym] ? ym + dj : ym;
  },

  /* 韵母（页2 口径）：韻+等 */
  ymFineOf(o){
    return (o["韻"] || "") + (o["等"] || "");
  },

  /* ---------- A. 单字查询 ---------- */

  /* 拆输入：空格 / 逗号 / 顿号 / 换行 分隔，去重保序 */
  splitQuery(s){
    const out = [], seen = new Set();
    (s || "").split(/[\s,，、;；]+/).forEach(t => {
      if (!t) return;
      if (!seen.has(t)){ seen.add(t); out.push(t); }
    });
    return out;
  },

  lookup(ch){
    const map = this.judgeMap || this.buildJudge();
    const direct = map.get(ch) || [];
    if (direct.length) return { hits: direct, note: "" };

    /* 简体 → 正字（判定表收正字） */
    const simp = (this.simpMap || this.buildSimp()).get(ch) || [];
    const viaSimp = [];
    simp.forEach(t => (map.get(t) || []).forEach(o => {
      if (!viaSimp.some(x => x["音韻地位"] === o["音韻地位"])) viaSimp.push(o);
    }));
    if (viaSimp.length)
      return { hits: viaSimp, note: "简体，判定表收正字「" + simp.join("、") + "」" };

    /* 异体借音：沿用页1 的异体图（同一套排除规则） */
    if (typeof P1 !== "undefined" && P1.buildYitizi){
      if (!P1.yitiziGraph) P1.buildYitizi();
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
    const res = chars.map(ch => {
      const r = this.lookup(ch);
      const hits = r.hits.slice().sort((a, b) => {
        const va = this.VALS.indexOf(a["判定值"]), vb = this.VALS.indexOf(b["判定值"]);
        if (va !== vb) return (va < 0 ? 9 : va) - (vb < 0 ? 9 : vb);
        return (a["音韻地位"] || "").localeCompare(b["音韻地位"] || "", "zh");
      });
      return { ch: ch, hits: hits, note: r.note };
    });
    this.state.result = { chars: res, total: res.reduce((n, r) => n + r.hits.length, 0) };
  },

  /* ---------- B. 反查 ---------- */

  /* 从判定表取全部韵目与摄（做下拉选项） */
  facets(){
    const map = this.judgeMap || this.buildJudge();
    const yun = new Set(), she = new Set();
    map.forEach(rows => rows.forEach(o => {
      if (o["韻"]) yun.add(o["韻"]);
      if (o["攝"]) she.add(o["攝"]);
    }));
    return { yun: [...yun].sort((a, b) => a.localeCompare(b, "zh")),
             she: [...she].sort((a, b) => a.localeCompare(b, "zh")) };
  },

  runFilter(){
    const map = this.judgeMap || this.buildJudge();
    const f = this.state.flt;
    const vals = new Set(this.VALS.filter(v => f.vals[v]));
    const out = [];
    map.forEach((rows, ch) => {
      rows.forEach(o => {
        if (vals.size && !vals.has(o["判定值"])) return;
        if (f.yun && o["韻"] !== f.yun) return;
        if (f.she && o["攝"] !== f.she) return;
        out.push(Object.assign({ "查得字": ch }, o));
      });
    });
    out.sort((a, b) => {
      const va = this.VALS.indexOf(a["判定值"]), vb = this.VALS.indexOf(b["判定值"]);
      if (va !== vb) return (va < 0 ? 9 : va) - (vb < 0 ? 9 : vb);
      if (a["韻"] !== b["韻"]) return (a["韻"] || "").localeCompare(b["韻"] || "", "zh");
      return (a["查得字"] || "").localeCompare(b["查得字"] || "", "zh");
    });
    this.state.hits = out;
  },

  /* ---------- 导出 ---------- */

  toXlsx(){
    const sheets = [];
    if (this.state.tab === "one" && this.state.result){
      const rows = [["字", "判定值", "读音标识", "音韻地位", "韵母", "韵目", "等", "聲",
                     "攝", "韻別", "組", "母", "呼", "五音", "清濁", "字母", "韻圖等",
                     "反切", "小韻號", "表達式", "备注"]];
      this.state.result.chars.forEach(r => r.hits.forEach(o => rows.push([
        r.ch, o["判定值"], this.markOf(o), o["音韻地位"], this.ymOf(o), o["韻"], o["等"],
        o["聲"], o["攝"], o["韻別"], o["組"], o["母"], o["呼"], o["五音"], o["清濁"],
        o["字母"], o["韻圖等"], o["反切"], o["小韻號"], o["表達式"],
        [o["備註借音"] || "", o["备注"] || ""].filter(Boolean).join("；")
      ])));
      sheets.push({ name: "单字查询", rows: rows });
    }
    if (this.state.tab === "filter" && this.state.hits){
      const cols = ["查得字", "判定值", "音韻地位", "韻", "等", "聲", "攝", "韻別", "組",
                    "母", "呼", "韻圖等", "反切", "小韻號", "韻目", "表達式"];
      const rows = [cols];
      this.state.hits.forEach(o => rows.push(cols.map(c => o[c] || "")));
      sheets.push({ name: "反查结果", rows: rows });
    }
    if (!sheets.length){ toast("没有可导出的结果"); return; }
    downloadFile("辅助查询_" + stamp() + ".xlsx", makeXlsx(sheets),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  },

  /* ---------- 渲染 ---------- */

  cell(o, ch){
    return '<td>' + esc(ch) + "</td>";
  },

  renderOne(){
    const r = this.state.result;
    if (!r) return '<div class="ds-empty">输入字（空格分隔）后点「查询」。' +
                   '例：东　麻　江　先　东　（多音字会一次列全）</div>';
    const detail = this.state.detail;
    const head = detail
      ? ["字", "判定值", "读音标识", "音韻地位", "韵母", "韵目", "等", "聲", "攝",
         "韻別", "組", "母", "呼", "五音", "清濁", "字母", "韻圖等", "反切", "小韻號", "表達式"]
      : ["字", "判定值", "读音标识", "音韻地位", "韵母", "攝", "韵目", "反切"];
    let html = "<table><thead><tr>" + head.map(h => "<th>" + h + "</th>").join("") +
               "</tr></thead><tbody>";
    r.chars.forEach(c => {
      if (!c.hits.length){
        html += "<tr><td>" + esc(c.ch) + "</td><td colspan=\"" + (head.length - 1) +
                "\" class=\"ds-err\">" + esc(c.note) + "</td></tr>";
        return;
      }
      c.hits.forEach((o, i) => {
        const vals = detail
          ? [c.ch, o["判定值"], this.markOf(o), o["音韻地位"], this.ymOf(o), o["韻"],
             o["等"], o["聲"], o["攝"], o["韻別"], o["組"], o["母"], o["呼"], o["五音"],
             o["清濁"], o["字母"], o["韻圖等"], o["反切"], o["小韻號"], o["表達式"]]
          : [c.ch, o["判定值"], this.markOf(o), o["音韻地位"], this.ymOf(o), o["攝"],
             o["韻"], o["反切"]];
        html += "<tr" + (i === 0 && c.note ? ' class="row-mixed"' : "") + ">" +
                vals.map(v => "<td>" + esc(v) + "</td>").join("") + "</tr>";
        if (i === 0 && c.note){
          const extra = detail ? 19 : 7;
          html += '<tr class="row-mixed"><td colspan="' + extra +
                  '">↳ ' + esc(c.ch) + "：" + esc(c.note) + "</td></tr>";
        }
      });
    });
    html += "</tbody></table>";
    return html;
  },

  renderFilterUI(){
    const f = this.state.flt;
    const fac = this.facets();
    const vals = this.VALS.map(v =>
      '<label><input type="checkbox" data-p5-val="' + v + '"' +
      (f.vals[v] ? " checked" : "") + "> " + v + "</label>").join("");
    const yunOpts = ['<option value="">（全部）</option>'].concat(
      fac.yun.map(y => '<option value="' + esc(y) + '"' +
        (f.yun === y ? " selected" : "") + ">" + esc(y) + "</option>")).join("");
    const sheOpts = ['<option value="">（全部）</option>'].concat(
      fac.she.map(s => '<option value="' + esc(s) + '"' +
        (f.she === s ? " selected" : "") + ">" + esc(s) + "</option>")).join("");
    return '<div class="opt-row">' + vals +
      '<label>韵目：<select id="p5-yun">' + yunOpts + "</select></label>" +
      '<label>摄：<select id="p5-she">' + sheOpts + "</select></label>" +
      '<button id="p5-runf" class="btn-primary">筛选</button>' +
      '<label><input type="checkbox" id="p5-detail"' +
      (this.state.detail ? " checked" : "") + "> 显示全部字段</label>" +
      "</div>";
  },

  renderFilter(){
    if (!this.state.hits) return '<div class="ds-empty">选好条件后点「筛选」。</div>';
    const head = this.state.detail
      ? ["查得字", "判定值", "音韻地位", "韻", "等", "聲", "攝", "韻別", "組", "母",
         "呼", "韻圖等", "反切", "小韻號", "韻目", "表達式"]
      : ["查得字", "判定值", "读音标识", "韵母", "攝", "韵目", "反切"];
    let html = "<table><thead><tr>" + head.map(h => "<th>" + h + "</th>").join("") +
               "</tr></thead><tbody>";
    this.state.hits.forEach(o => {
      const vals = this.state.detail
        ? [o["查得字"], o["判定值"], o["音韻地位"], o["韻"], o["等"], o["聲"], o["攝"],
           o["韻別"], o["組"], o["母"], o["呼"], o["韻圖等"], o["反切"], o["小韻號"],
           o["韻目"], o["表達式"]]
        : [o["查得字"], o["判定值"], this.markOf(o), this.ymOf(o), o["攝"], o["韻"],
           o["反切"]];
      html += "<tr>" + vals.map(v => "<td>" + esc(v) + "</td>").join("") + "</tr>";
    });
    html += "</tbody></table>";
    return html;
  },

  render(el){
    const out = document.getElementById("p5-out");
    if (!out) return;
    const head = this.state.tab === "one"
      ? '<div class="opt-row">' +
        '<label><input type="radio" name="p5-tab" value="one" checked> 单字查询</label>' +
        '<label><input type="radio" name="p5-tab" value="filter"> 反查（按韵目/摄/判定值）</label>' +
        "</div>" +
        '<div class="fmt-box"><input id="p5-q" type="text" style="width:100%;padding:8px;' +
        'border:1px solid var(--line);border-radius:8px;font-size:17px" ' +
        'placeholder="输入要查的字，空格分隔。例：东 麻 江 先" value="' +
        esc(this.state.query) + '"></div>' +
        '<div class="btn-row">' +
        '<button id="p5-run" class="btn-primary">查询</button>' +
        '<button id="p5-xlsx">导出 Excel</button>' +
        '<button id="p5-clear">清空</button>' +
        "</div>"
      : this.renderFilterUI() +
        '<div class="btn-row">' +
        '<button id="p5-xlsx">导出 Excel</button>' +
        '<button id="p5-clear">清空结果</button>' +
        "</div>";

    const old = document.getElementById("p5-controls");
    const ctrl = document.createElement("div");
    ctrl.id = "p5-controls";
    ctrl.className = "panel";
    ctrl.innerHTML = head;
    if (old) old.replaceWith(ctrl); else out.parentNode.insertBefore(ctrl, out);

    const res = document.createElement("div");
    res.id = "p5-result";
    const stats = [];
    if (this.state.tab === "one" && this.state.result){
      stats.push("查询 " + this.state.result.chars.length + " 字，命中 " +
                 this.state.result.total + " 条读音");
    }
    if (this.state.tab === "filter" && this.state.hits){
      stats.push("命中 " + this.state.hits.length + " 条");
    }
    res.innerHTML = (stats.length ? '<div class="stats-line">' + esc(stats.join("　·　")) +
                      "</div>" : "") +
                    (this.state.tab === "one" ? this.renderOne() : this.renderFilter());
    const oldr = document.getElementById("p5-result");
    if (oldr) oldr.replaceWith(res); else out.replaceWith(res);

    /* 事件绑定 */
    ctrl.querySelectorAll('input[name="p5-tab"]').forEach(r =>
      r.addEventListener("change", () => {
        this.state.tab = r.value;
        this.render(el);
      }));
    const q = document.getElementById("p5-q");
    if (q){
      q.addEventListener("keydown", e => {
        if (e.key === "Enter"){ this.state.query = q.value; this.runQuery(); this.render(el); }
      });
      document.getElementById("p5-run").addEventListener("click", () => {
        this.state.query = q.value;
        this.runQuery();
        this.render(el);
      });
    }
    ctrl.querySelectorAll("[data-p5-val]").forEach(cb =>
      cb.addEventListener("change", () => {
        this.state.flt.vals[cb.dataset.p5Val] = cb.checked;
        this.runFilter();
        this.render(el);
      }));
    const y = document.getElementById("p5-yun"), s = document.getElementById("p5-she");
    if (y) y.addEventListener("change", () => {
      this.state.flt.yun = y.value; this.runFilter(); this.render(el);
    });
    if (s) s.addEventListener("change", () => {
      this.state.flt.she = s.value; this.runFilter(); this.render(el);
    });
    const dt = document.getElementById("p5-detail");
    if (dt) dt.addEventListener("change", () => {
      this.state.detail = dt.checked; this.render(el);
    });
    const xb = document.getElementById("p5-xlsx");
    if (xb) xb.addEventListener("click", () => this.toXlsx());
    const cb = document.getElementById("p5-clear");
    if (cb) cb.addEventListener("click", () => {
      if (this.state.tab === "one"){ this.state.query = ""; this.state.result = null; }
      else this.state.hits = null;
      this.render(el);
    });
  }
};

/* ============ 页面注册：⑤ 辅助查询 ============ */
registerPage({
  id: "p5",
  nav: "⑤ 辅助查询",
  title: "辅助查询",
  tag: { text: "已开发 v0.11", cls: "tag-ok" },
  desc: "1. 单字查询：输入若干字（空格分隔），逐条列出该字在判定表里的全部读音——判定值、读音标识、音韻地位、韵母、韵目、等、聲、攝、韻別、組、母、呼、五音、清濁、字母、韻圖等、反切、小韻號、表達式；多音字一次列全；判定表未收录时给出简体正字与异体借音候选。<br>2. 反查：按判定值（N/NQ/A/AQ/Q）+ 韵目 + 摄 组合筛选，列出库中所有符合条件的字与读音。<br>3. 结果可导出 Excel。口径与页1、页2 同一套（多等韵 東/庚/麻/歌 的标识与韵母带切韵等；判定值：鼻尾平 N、上去 NQ，非鼻尾平 A、上去 AQ，入声 Q）。本页只读数据，不写入任何数据文件。",
  deps: ["中古韵字判定表.csv", "中古音韵地位表.csv", "中古多音字表.csv", "异体字表.csv"],

  mount(el){
    el.innerHTML = "";
    el.appendChild(buildHead(this));
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = '<div class="mount-note">查的是<b>中古</b>音韵地位（切韵体系）。' +
      '拟音列（中古拟音 / 上古拟音 / 其他读音）目前全空，不提供音值。</div>';
    el.appendChild(panel);
    const out = document.createElement("div");
    out.id = "p5-out";
    el.appendChild(out);
    P5.buildJudge();
    P5.buildSimp();
    P5.render(el);
  },

  render(el){ P5.render(el); }
});
