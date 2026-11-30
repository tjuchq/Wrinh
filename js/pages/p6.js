"use strict";
/* ================================================================
 * js/pages/p6.js —— 页6 · 押韵助手（v0.13 雏形版）
 *
 * 定位：拟音与「邻韵默认表」尚未录入/设置，本页先给接口与雏形。
 *
 * 输入：一个韵脚字（只允许一个字；多输时取第一个）。
 * 时代：切韵 / 盛唐 / 韵图 / 北宋 / 金蒙 / 中原 / 上古 / 战汉 / 东汉 /
 *       魏晋 / 东晋 / 明清（拟音未录入，时代目前只作标记）。
 * 三档：
 *   同韵（严格）：与韵脚选定读音的韵母相同（判定口径：韵目，多等韵带等）；
 *   邻韵（时代默认）：每个时代的默认邻韵表尚未设置 —— 占位接口；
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
    era: "切韵",
    baseIdx: 0,     // 韵脚多音时选第几个读音作基准
    sel: {},        // 自选习惯：韵母 → bool
    rows: null,
    toneMode: "strict",  // strict=不同声调不同押 | shangqu=仅上去同押 | shu=平上去通押
    showRare: false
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
    const map = this.judge();
    const s = new Set();
    map.forEach(rows => rows.forEach(o => { const y = this.ymOf(o); if (y) s.add(y); }));
    return [...s].sort((a, b) => a.localeCompare(b, "zh"));
  },

  /* 生僻字表（同页5） */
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

  /* 声调通押：strict 同调 | shangqu 上去同押 | shu 平上去通押（入声独立） */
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

  collectByYm(ym, skipCh, toneCk){
    const map = this.judge();
    const out = [];
    map.forEach((rows, ch) => {
      if (skipCh && ch === skipCh) return;
      rows.forEach(o => {
        if (this.ymOf(o) === ym && (!toneCk || toneCk(o))) out.push({ ch, mark: this.markOf(o) });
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

  run(){
    const q = (this.state.query || "").trim();
    const chs = Array.from(q).filter(ch => /[\u3400-\u9fff\uf900-\ufaff]/.test(ch));
    if (!chs.length){ toast("请输入一个韵脚字"); return; }
    if (chs.length > 1) toast("只取第一个字作韵脚");
    const ch = chs[0];
    const readings = this.readingsOf(ch);
    const base = readings[this.state.baseIdx] || readings[0] || null;
    const baseYm = base ? this.ymOf(base) : "";
    const baseTone = base ? (base["聲"] || "") : "";
    const same = baseYm ? this.collectByYm(baseYm, ch, o => this.toneOk(o["聲"], baseTone)) : [];
    /* 自选习惯：勾选的韵母 → 字 */
    const custom = [];
    const map = this.judge();
    Object.keys(this.state.sel).forEach(ym => {
      if (!this.state.sel[ym]) return;
      map.forEach((rows, c2) => rows.forEach(o => {
        if (this.ymOf(o) === ym && this.toneOk(o["聲"], baseTone))
          custom.push({ ch: c2, ym, mark: this.markOf(o) });
      }));
    });
    const seen = new Set();
    const customU = custom.filter(x => {
      const k = x.ym + "|" + x.ch + "|" + x.mark;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    this.state.rows = { ch, readings, base, baseYm, same, custom: customU };
  },

  exportTxt(){
    const r = this.state.rows;
    if (!r){ toast("先计算再导出"); return; }
    const L = [];
    L.push("韵脚	" + r.ch + "	基准读音	" + (r.base ? this.markOf(r.base) : "") +
      "	韵母	" + r.baseYm + "	时代	" + this.state.era);
    L.push("");
    L.push("【同韵（严格）】");
    L.push("字	读音标识");
    if (!r.same.length) L.push("（无）");
    r.same.forEach(x => L.push(x.ch + "	" + (x.mark || "")));
    L.push("");
    L.push("【邻韵（时代默认）】");
    L.push("（「" + this.state.era + "」的默认邻韵表尚未设置）");
    L.push("");
    L.push("【自选习惯】");
    L.push("字	读音标识	韵母");
    if (!r.custom.length) L.push("（无）");
    r.custom.forEach(x => L.push(x.ch + "	" + (x.mark || "") + "	" + x.ym));
    downloadFile("押韵助手_" + stamp() + ".txt", L.join("\r\n"), "text/plain;charset=utf-8");
  },

  chipList(list){
    const show = list.filter(x => this.state.showRare || !this.isRare(x.ch));
    if (!show.length) return '<div class="mount-note">（无）</div>';
    return '<div class="yg-wrap">' + show.map(x =>
      '<span class="chip">' + esc(x.ch) + "</span>").join("") + "</div>" +
      (show.length < list.length
        ? '<div class="mount-note">已隐藏生僻字 ' + (list.length - show.length) + " 字</div>" : "");
  },

  render(el){
    const out = document.getElementById("p6-out");
    if (!out) return;
    const r = this.state.rows;
    const curGroup = this.ERA_GROUPS.find(g => g.eras.includes(this.state.era)) || this.ERA_GROUPS[1];
    const groupOpts = this.ERA_GROUPS.map(g =>
      '<option value="' + esc(g.name) + '"' + (g.name === curGroup.name ? " selected" : "") + ">" +
      esc(g.name) + "</option>").join("");
    const eraOpts = curGroup.eras.length
      ? curGroup.eras.map(e => '<option value="' + esc(e) + '"' +
          (this.state.era === e ? " selected" : "") + ">" + esc(e) +
          (e === "切韵" ? "" : "（拟音未录入）") + "</option>").join("")
      : '<option value="">（暂未展开）</option>';
    let readOpts = "";
    if (r && r.readings.length > 1){
      readOpts = '<label>基准读音：<select id="p6-base">' +
        r.readings.map((o, i) => '<option value="' + i + '"' +
          (i === this.state.baseIdx ? " selected" : "") + ">" +
          esc(this.markOf(o)) + "（" + esc(o["音韻地位"] || "") + "）</option>").join("") +
        "</select></label>";
    }

    const yms = this.allYms();
    const sel = this.state.sel;

    let ctrl = '<div class="stats-line">拟音与「邻韵默认表」尚未录入/设置，本页为接口雏形：同韵可算，邻韵占位，自选习惯可用。</div>' +
      '<div class="opt-row" style="flex-wrap:wrap;gap:10px">' +
      '<label>韵脚：<input id="p6-ch" type="text" maxlength="4" style="width:70px;text-align:center" value="' + esc(this.state.query) + '"></label>' +
      '<label>时代大类：<select id="p6-eragroup">' + groupOpts + "</select></label>" +
      '<label>拟音时代：<select id="p6-era"' + (curGroup.eras.length ? "" : " disabled") + ">" + eraOpts + "</select></label>" +
      '<span style="margin-left:auto"></span>' +
      '<label>声调：<select id="p6-tone">' +
      '<option value="strict"' + (this.state.toneMode === "strict" ? " selected" : "") + ">不同声调不同押</option>" +
      '<option value="shangqu"' + (this.state.toneMode === "shangqu" ? " selected" : "") + ">仅上去同押</option>" +
      '<option value="shu"' + (this.state.toneMode === "shu" ? " selected" : "") + ">平上去通押</option>" +
      "</select></label>" +
      '<label><input type="checkbox" id="p6-showrare"' +
      (this.state.showRare ? " checked" : "") + "> 显示生僻字</label>" +
      readOpts +
      '<button id="p6-run" class="btn-primary">计算</button>' +
      '<button id="p6-txt">导出 TXT</button>' +
      "</div>";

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
      body =
        '<div class="stats-line">韵脚「' + esc(r.ch) + "」" +
        (r.base ? "（基准读音 " + esc(this.markOf(r.base)) + "，韵母 " + esc(r.baseYm) + "）" : "") +
        "　·　同韵 " + r.same.length + " 字　·　自选习惯 " + r.custom.length + " 条</div>" +
        "<h3>同韵（严格）</h3>" + this.chipList(r.same) +
        "<h3 style=\"margin-top:14px\">邻韵（时代默认）</h3>" +
        '<div class="mount-note">「' + esc(this.state.era) + "」的默认邻韵表尚未设置——这是接口占位，设置后在此列出邻韵字。</div>" +
        "<h3 style=\"margin-top:14px\">自选习惯（勾选韵母）</h3>" +
        '<div class="opt-row" style="flex-wrap:wrap;gap:2px">' +
        yms.map(y => '<label style="margin-right:8px"><input type="checkbox" data-p6-ym="' + esc(y) + '"' +
          (sel[y] ? " checked" : "") + "> " + esc(y) + "</label>").join("") +
        "</div>" + this.chipList(r.custom);
    }
    res.innerHTML = body;

    /* 事件 */
    const run = () => {
      P6.state.query = document.getElementById("p6-ch").value;
      P6.state.era = document.getElementById("p6-era").value;
      const bs = document.getElementById("p6-base");
      if (bs) P6.state.baseIdx = parseInt(bs.value, 10) || 0;
      P6.run();
      P6.render(el);
    };
    document.getElementById("p6-run").addEventListener("click", run);
    document.getElementById("p6-txt").addEventListener("click", () => P6.exportTxt());
    const ch = document.getElementById("p6-ch");
    ch.addEventListener("keydown", e => { if (e.key === "Enter") run(); });
    const era = document.getElementById("p6-era");
    era.addEventListener("change", () => { P6.state.era = era.value; P6.state.rows = null; P6.render(el); });
    const eg = document.getElementById("p6-eragroup");
    eg.addEventListener("change", () => {
      const g = P6.ERA_GROUPS.find(x => x.name === eg.value);
      P6.state.era = g && g.eras.length ? g.eras[0] : "";
      P6.state.rows = null;
      P6.render(el);
    });
    const bs = document.getElementById("p6-base");
    if (bs) bs.addEventListener("change", () => {
      P6.state.baseIdx = parseInt(bs.value, 10) || 0;
      P6.run();
      P6.render(el);
    });
    const tm = document.getElementById("p6-tone");
    tm.addEventListener("change", () => {
      P6.state.toneMode = tm.value;
      P6.state.rows = null;
      P6.render(el);
    });
    const sr = document.getElementById("p6-showrare");
    sr.addEventListener("change", () => {
      P6.state.showRare = sr.checked;
      P6.render(el);
    });
    ctrlEl.querySelectorAll("[data-p6-ym]").forEach(cb =>
      cb.addEventListener("change", () => {
        P6.state.sel[cb.dataset.p6Ym] = cb.checked;
        if (P6.state.rows){ P6.run(); P6.render(el); }
      }));
  }
};

/* ============ 页面注册：⑥ 押韵助手 ============ */
registerPage({
  id: "p6",
  nav: "⑥ 押韵助手",
  title: "押韵助手",
  tag: { text: "雏形 v0.13", cls: "tag-plan" },
  desc: "给出<b>一个韵脚字</b>（只允许一个字；内置简→繁，简体自动转正字），选择拟音时代，列出与它可押韵的字，分三档：" +
    "① <b>同韵（严格）</b>：韵母相同（韵目，多等韵带切韵等）；" +
    "② <b>邻韵（时代默认）</b>：每个时代的默认邻韵表尚未设置——接口占位；" +
    "③ <b>自选习惯</b>：从韵母清单里勾选若干韵母，列出这些韵母的全部字。" +
    "声调可选：不同声调不同押（默认）/ 仅上去同押 / 平上去通押（入声独立）；生僻字默认隐藏。" +
    "<br>拟音数据尚未录入，时代目前只作标记。结果可导出 TXT。本页只读数据，不写入任何数据文件。",
  deps: ["中古韵字判定表.csv", "中古音韵地位表.csv", "异体字表.csv", "简繁词组.csv",
         "生僻字表.csv"],

  mount(el){
    el.innerHTML = "";
    el.appendChild(buildHead(this));
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = '<div class="mount-note">拟音与邻韵默认表尚未录入，本页先给接口与雏形。</div>';
    el.appendChild(panel);
    const out = document.createElement("div");
    out.id = "p6-out";
    el.appendChild(out);
    P6.buildJudge();
    P6.render(el);
  },

  render(el){ P6.render(el); }
});