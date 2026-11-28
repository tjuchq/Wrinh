"use strict";
/* ================================================================
 * js/pages/p6.js —— 页6 · 押韵助手（v0.11 新增）
 *
 * 做什么：给出一个韵脚字（可来自手输 / 页1 结果 / 粘贴韵文），
 * 列出与它「可押韵」的字，并按宽严分三档：
 *
 *   同韵（严格）  韵母相同。韵母口径两选：
 *                   · 判定口径（默认）：韵目；只有多等韵 東/庚/麻/歌 带切韵等
 *                   · 页2 口径：韻+等（東一 / 東三 分开）
 *   同摄          摄相同、韵母不同 —— 近体诗的邻韵通押
 *   同判定值      只按判定值相同 —— 鼻尾平 N / 上去 NQ、非鼻尾平 A / 上去 AQ、入声 Q
 *
 * 口径统一由页5（P5）提供，页1 / 页2 / 页5 / 页6 用同一套读音标识与韵母规则。
 *
 * 本页只读数据，不写入任何数据文件。
 * ================================================================ */

const P6 = {

  MODES: [
    { id: "same", name: "同韵（严格）" },
    { id: "she",  name: "同摄（邻韵通押）" },
    { id: "val",  name: "同判定值（最宽）" }
  ],

  state: {
    query: "",            // 手输的韵脚字
    mode: "same",         // 当前展示的档
    ymFine: false,        // 韵母是否用页2 口径（韵+等）
    feet: [],             // [{ch, mark}] 韵脚（mark = 页1 指定的读音标识，可空）
    rows: null,           // 计算结果
    focus: 0,             // 明细区当前展开的韵脚下标
    src: "手动输入"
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

  /* 韵母：判定口径 / 页2 口径 */
  ymOf(o){
    if (this.state.ymFine) return (o["韻"] || "") + (o["等"] || "");
    return (typeof P5 !== "undefined") ? P5.ymOf(o) : (o["韻"] || "");
  },

  markOf(o){
    return (typeof P5 !== "undefined") ? P5.markOf(o) : (o["韻"] || "") + (o["聲"] || "");
  },

  /* ---------- 取韵脚 ---------- */

  splitQuery(s){
    const out = [], seen = new Set();
    (s || "").split(/[\s,，、;；]+/).forEach(t => {
      if (!t) return;
      if (!seen.has(t)){ seen.add(t); out.push(t); }
    });
    return out;
  },

  /* 粘贴韵文：每行取行尾标点之前的最后一个汉字 */
  feetFromText(text){
    const out = [];
    (text || "").split(/\r\n|\r|\n/).forEach(line => {
      /* 末个汉字 + 其后全是标点/空白 → 该汉字即行尾韵脚 */
      const m = line.match(/([㐀-鿿])[^㐀-鿿]*$/);
      if (m) out.push({ ch: m[1], mark: "" });
    });
    return out;
  },

  /* 页1 结果：每段取最后一个字（韵脚）；多音字带页1 选定的读音标识 */
  feetFromP1(){
    if (typeof P1 === "undefined" || !P1.state || !P1.state.results){
      toast("页1还没有处理结果：请先到页1「开始处理」");
      return null;
    }
    let segs;
    try { segs = P1.exportSegs(); }
    catch(e){ toast("页1导出失败：" + e); return null; }
    if (!segs || !segs.length){ toast("页1当前筛选下没有韵段"); return null; }
    const out = [];
    segs.forEach(sg => {
      if (!sg || !sg.length) return;
      const last = sg[sg.length - 1];
      out.push({ ch: last.ch, mark: last.val || "" });
    });
    return out;
  },

  /* ---------- 计算 ---------- */

  /* 一个韵脚字 -> 它在判定表里的全部读音（页1 指定了读音时优先该读音） */
  readingsOf(foot){
    const map = this.judgeMap || this.buildJudge();
    const rows = (map.get(foot.ch) || []).slice();
    if (!rows.length) return [];
    if (foot.mark){
      const hit = rows.filter(o => this.markOf(o) === foot.mark);
      if (hit.length) return hit;
    }
    return rows;
  },

  /* 按当前模式取出与基准读音「可押」的所有行（去重同一字） */
  rhymeOf(base, mode){
    const map = this.judgeMap || this.buildJudge();
    const out = [];
    map.forEach((rows, ch) => {
      if (ch === base["字"]) return;
      rows.forEach(o => {
        let ok = false;
        if (mode === "same") ok = (this.ymOf(o) === this.ymOf(base));
        else if (mode === "she") ok = (!!o["攝"] && o["攝"] === base["攝"] &&
                                     this.ymOf(o) !== this.ymOf(base));
        else if (mode === "val") ok = (!!o["判定值"] && o["判定值"] === base["判定值"] &&
                                      this.ymOf(o) !== this.ymOf(base));
        if (ok) out.push(Object.assign({ "查得字": ch }, o));
      });
    });
    out.sort((a, b) => {
      if (a["韻"] !== b["韻"]) return (a["韻"] || "").localeCompare(b["韻"] || "", "zh");
      if (a["判定值"] !== b["判定值"]) return (a["判定值"] || "").localeCompare(b["判定值"] || "");
      return (a["查得字"] || "").localeCompare(b["查得字"] || "", "zh");
    });
    /* 同一字在同一模式里可能多读音都合格，去重到「字」级但保留首个 */
    const seen = new Set(), dedup = [];
    out.forEach(o => {
      if (seen.has(o["查得字"])) return;
      seen.add(o["查得字"]);
      dedup.push(o);
    });
    return dedup;
  },

  run(){
    const feet = this.state.feet;
    if (!feet.length){ this.state.rows = null; return; }
    const rows = [];
    feet.forEach(f => {
      const readings = this.readingsOf(f);
      if (!readings.length){
        rows.push({ foot: f, base: null, same: [], she: [], val: [] });
        return;
      }
      readings.forEach(base => {
        rows.push({
          foot: f, base: base,
          same: this.rhymeOf(base, "same"),
          she:  this.rhymeOf(base, "she"),
          val:  this.rhymeOf(base, "val")
        });
      });
    });
    this.state.rows = rows;
    this.state.focus = 0;
  },

  /* ---------- 导出 ---------- */

  toXlsx(){
    if (!this.state.rows || !this.state.rows.length){ toast("没有可导出的结果"); return; }
    const sheets = [];
    const head = ["韵脚字", "读音标识", "判定值", "韵母", "韻", "等", "聲", "攝",
                  "同韵字数", "同摄字数", "同判定值字数"];
    const rows = [head];
    this.state.rows.forEach(r => {
      if (!r.base){
        rows.push([r.foot.ch, "（判定表未收录）", "", "", "", "", "", "", 0, 0, 0]);
        return;
      }
      rows.push([r.foot.ch, this.markOf(r.base), r.base["判定值"], this.ymOf(r.base),
                 r.base["韻"], r.base["等"], r.base["聲"], r.base["攝"],
                 r.same.length, r.she.length, r.val.length]);
    });
    sheets.push({ name: "押韵概览", rows: rows });

    /* 明细：每个韵脚读音一张表（按韵目分组） */
    const cur = this.state.mode;
    const dHead = ["韵脚字", "韵目", "判定值", "字"];
    const dRows = [dHead];
    this.state.rows.forEach(r => {
      if (!r.base) return;
      const list = r[cur] || [];
      const byYun = new Map();
      list.forEach(o => {
        const k = (o["韻"] || "?") + "｜" + (o["判定值"] || "");
        if (!byYun.has(k)) byYun.set(k, []);
        byYun.get(k).push(o["查得字"]);
      });
      byYun.forEach((chars, k) => {
        const p = k.split("｜");
        dRows.push([r.foot.ch, p[0], p[1], chars.join("　")]);
      });
    });
    sheets.push({ name: "押韵明细-" + cur, rows: dRows });

    downloadFile("押韵助手_" + stamp() + ".xlsx", makeXlsx(sheets),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  },

  /* ---------- 渲染 ---------- */

  charsOf(list, limit){
    if (!list.length) return "—";
    const s = list.map(o => o["查得字"]).join(" ");
    return list.length > limit ? s.slice(0, 80) + " …（共 " + list.length + " 字）" : s;
  },

  renderOverview(){
    const rows = this.state.rows;
    if (!rows || !rows.length)
      return '<div class="ds-empty">输入韵脚字，或从页1 / 粘贴韵文取韵脚。</div>';
    let html = "<table><thead><tr>" +
      ["韵脚", "读音标识", "判定值", "韵母", "攝", "同韵（严格）", "同摄", "同判定值"]
        .map(h => "<th>" + h + "</th>").join("") + "</tr></thead><tbody>";
    rows.forEach((r, i) => {
      if (!r.base){
        html += '<tr class="row-mixed"><td>' + esc(r.foot.ch) +
                "</td><td colspan=\"7\">判定表未收录</td></tr>";
        return;
      }
      const mk = (list) => list.length
        ? '<b>' + list.length + '</b> 字：' + esc(this.charsOf(list, 40))
        : "—";
      html += "<tr" + (i === this.state.focus ? ' class="row-mixed"' : "") +
              ' data-p6-i="' + i + '" style="cursor:pointer">' +
              "<td>" + esc(r.foot.ch) + "</td>" +
              "<td>" + esc(this.markOf(r.base)) + "</td>" +
              "<td>" + esc(r.base["判定值"]) + "</td>" +
              "<td>" + esc(this.ymOf(r.base)) + "</td>" +
              "<td>" + esc(r.base["攝"]) + "</td>" +
              "<td>" + mk(r.same) + "</td>" +
              "<td>" + mk(r.she) + "</td>" +
              "<td>" + mk(r.val) + "</td>" + "</tr>";
    });
    html += "</tbody></table>";
    return html;
  },

  renderDetail(){
    const rows = this.state.rows;
    if (!rows || !rows.length) return "";
    const r = rows[this.state.focus];
    if (!r || !r.base) return "";
    const cur = this.state.mode;
    const list = r[cur] || [];
    if (!list.length) return '<div class="ds-empty">该档下没有可押的字。</div>';
    const byYun = new Map();
    list.forEach(o => {
      const k = (o["韻"] || "?") + "｜" + (o["判定值"] || "");
      if (!byYun.has(k)) byYun.set(k, []);
      byYun.get(k).push(o["查得字"]);
    });
    let html = '<div class="stats-line">韵脚「' + esc(r.foot.ch) + "」·" +
      esc(this.markOf(r.base)) + " · 判定值 " + esc(r.base["判定值"]) +
      " · 韵母 " + esc(this.ymOf(r.base)) + " · 摄 " + esc(r.base["攝"]) +
      "　→　" + esc(this.MODES.find(m => m.id === cur).name) +
      "，共 " + list.length + " 字</div>";
    html += "<table><thead><tr><th>韵目</th><th>判定值</th><th>字</th></tr></thead><tbody>";
    byYun.forEach((chars, k) => {
      const p = k.split("｜");
      html += "<tr><td>" + esc(p[0]) + "</td><td>" + esc(p[1]) + "</td><td>" +
              esc(chars.join("　")) + "</td></tr>";
    });
    html += "</tbody></table>";
    return html;
  },

  render(el){
    const out = document.getElementById("p6-out");
    if (!out) return;

    const modeOpts = this.MODES.map(m =>
      '<option value="' + m.id + '"' + (this.state.mode === m.id ? " selected" : "") +
      ">" + m.name + "</option>").join("");

    const ctrl = document.createElement("div");
    ctrl.className = "panel";
    ctrl.id = "p6-controls";
    ctrl.innerHTML =
      '<div class="opt-row">' +
      '<button id="p6-fromp1" class="btn-primary">用页1结果取韵脚</button>' +
      '<button id="p6-pastebtn">粘贴韵文取韵脚…</button>' +
      "</div>" +
      '<textarea id="p6-paste" class="input-box" style="min-height:100px;display:none" ' +
      'placeholder="粘贴韵文，每行取行尾标点之前的最后一个汉字作韵脚"></textarea>' +
      '<div class="btn-row" id="p6-paste-actions" style="display:none">' +
      '<button id="p6-take" class="btn-primary">取韵脚</button></div>' +
      '<div class="fmt-box" style="margin-top:12px">' +
      '<input id="p6-q" type="text" style="width:100%;padding:8px;border:1px solid var(--line);' +
      'border-radius:8px;font-size:17px" placeholder="输入韵脚字，空格分隔。例：风 中" value="' +
      esc(this.state.query) + '"></div>' +
      '<div class="btn-row">' +
      '<button id="p6-run" class="btn-primary">查可押韵</button>' +
      '<button id="p6-xlsx">导出 Excel</button>' +
      '<button id="p6-clear">清空</button>' +
      "</div>" +
      '<div class="opt-row" style="margin-top:12px">' +
      '<label>档位：<select id="p6-mode">' + modeOpts + "</select></label>" +
      '<label><input type="checkbox" id="p6-fine"' +
      (this.state.ymFine ? " checked" : "") + "> 韵母用页2口径（韻+等）</label>" +
      "</div>" +
      '<div class="mount-note">来源：' + esc(this.state.src) +
      "　韵脚 " + this.state.feet.length + " 个。档位只影响下方明细区，概览表三档并列。</div>";

    const old = document.getElementById("p6-controls");
    if (old) old.replaceWith(ctrl); else out.parentNode.insertBefore(ctrl, out);

    const res = document.createElement("div");
    res.id = "p6-result";
    res.innerHTML = this.renderOverview() + this.renderDetail();
    const oldr = document.getElementById("p6-result");
    if (oldr) oldr.replaceWith(res); else out.replaceWith(res);

    /* 事件 */
    const q = document.getElementById("p6-q");
    q.addEventListener("keydown", e => {
      if (e.key === "Enter"){
        this.state.query = q.value;
        this.state.feet = this.splitQuery(q.value).map(c => ({ ch: c, mark: "" }));
        this.state.src = "手动输入";
        this.run(); this.render(el);
      }
    });
    document.getElementById("p6-run").addEventListener("click", () => {
      this.state.query = q.value;
      this.state.feet = this.splitQuery(q.value).map(c => ({ ch: c, mark: "" }));
      this.state.src = "手动输入";
      this.run(); this.render(el);
    });
    document.getElementById("p6-fromp1").addEventListener("click", () => {
      const feet = this.feetFromP1();
      if (!feet) return;
      this.state.feet = feet;
      this.state.src = "页1 结果";
      this.run(); this.render(el);
    });
    const pb = document.getElementById("p6-pastebtn");
    pb.addEventListener("click", () => {
      const t = document.getElementById("p6-paste");
      const a = document.getElementById("p6-paste-actions");
      t.style.display = t.style.display === "none" ? "block" : "none";
      a.style.display = t.style.display === "none" ? "none" : "flex";
    });
    document.getElementById("p6-take").addEventListener("click", () => {
      const t = document.getElementById("p6-paste").value;
      this.state.feet = this.feetFromText(t);
      this.state.src = "粘贴韵文";
      this.run(); this.render(el);
    });
    document.getElementById("p6-mode").addEventListener("change", e => {
      this.state.mode = e.target.value; this.render(el);
    });
    document.getElementById("p6-fine").addEventListener("change", e => {
      this.state.ymFine = e.target.checked; this.run(); this.render(el);
    });
    document.getElementById("p6-xlsx").addEventListener("click", () => this.toXlsx());
    document.getElementById("p6-clear").addEventListener("click", () => {
      this.state.feet = []; this.state.rows = null; this.state.query = ""; this.render(el);
    });
    res.querySelectorAll("tr[data-p6-i]").forEach(tr =>
      tr.addEventListener("click", () => {
        this.state.focus = Number(tr.dataset.p6I);
        this.render(el);
      }));
  }
};

/* ============ 页面注册：⑥ 押韵助手 ============ */
registerPage({
  id: "p6",
  nav: "⑥ 押韵助手",
  title: "押韵助手",
  tag: { text: "已开发 v0.11", cls: "tag-ok" },
  desc: "1. 给出韵脚字，列出与它可押韵的字，分三档：<b>同韵（严格）</b>／<b>同摄</b>（近体诗邻韵通押）／<b>同判定值</b>（最宽）；<br>2. 韵脚可来自手输、从页1 结果取（每段末字，多音字沿用页1 选定的读音）、或粘贴韵文自动取行尾韵脚；<br>3. 概览表三档并列，点任一行看明细（按韵目分组）；结果可导出 Excel。韵母口径两选：判定口径（韵目，多等韵 東/庚/麻/歌 带切韵等）与页2 口径（韻+等）。本页只读数据，不写入任何数据文件。",
  deps: ["中古韵字判定表.csv"],

  mount(el){
    el.innerHTML = "";
    el.appendChild(buildHead(this));
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = '<div class="mount-note">判定值口径：鼻尾平 N、上去 NQ；' +
      '非鼻尾平 A、上去 AQ；入声 Q。「同判定值」档最宽，可能给出跨摄的字，' +
      '是否可用需自行判断；拟音列全空，本页不给音值。</div>';
    el.appendChild(panel);
    const out = document.createElement("div");
    out.id = "p6-out";
    el.appendChild(out);
    P6.buildJudge();
    P6.render(el);
  },

  render(el){ P6.render(el); }
});
