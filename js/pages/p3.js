"use strict";
/* ================================================================
 * js/pages/p3.js —— 页3 · 押韵分析（切韵体系，不超切）
 *
 * 两种算法（两种都实装，可在页内切换对照）：
 *
 * ① 传统法（朱晓农《北宋中原韵辙考》一系）
 *    韵次：相邻两韵脚相押一次为一韵次；字次 = 2×韵次（韵段首尾各 1、中间各 2）
 *    韵离合指数  I = (M+N)(M+N−1)·O / (2·M·N·L) × 100
 *        M/N = 两韵字次，O = 两韵互押韵次
 *        L   = 两韵自押韵次之和 + 互押韵次
 *    判读：I ≥ 90 两韵可合；I < 50 两韵分用；50 ≤ I < 90 关系密切、需检验
 *          （本页按你的要求不做卡方检验，只按这三档着色）
 *
 * ② msoeg 法（照 词韵\1姜白石\*.xlsx 的「分子/分母/结论」三段公式实现，韵次口径）
 *    字次：每个韵脚计 1、韵段首尾各 1、中间各 2（与①同口径）
 *    Z（每组）：组内每个字的字次平方和 Σ(字次_c)²（Excel「字频」表的 SUMSQ 列）
 *    n_aa / n_ab / n_ba / n_bb = 四个相邻对计数（a、b 为两韵类）
 *    分母 = Z_a·Z_b·(n_aa+n_ab+n_ba+n_bb) / ((Z_a+Z_b)² − Z_a − Z_b)
 *    分子 = n_ab + n_ba（= 互押韵次 O）
 *    结论 I = 分子 / 分母 × 100
 *    （两法口径不同、数值不保证相等，但同为 50/90 判读档；只做韵次口径——
 *      Excel 的「连接」表就是相邻对，故 msoeg 不支持「韵组」单位）
 *
 * 表格版式照朱晓农书中的「韵离合指数表」：
 *   第一列＝各韵字次；阶梯形双曲线左下＝各韵的自押/相押韵次，右上＝各韵之间的离合指数。
 *
 * 韵部层级：与页2 同口径（韵母＝韵＋等）；下方拖拽面板可把韵母并成「韵部」
 *   （对应朱晓农的分辙），每组即矩阵的一列（同时也是一行）。
 * ================================================================ */

/* 16 摄 → 韵目（与页2 P2Graph.YUNMU2SHE 同源，用于「一键按摄分组」）
   韵母 = 韻+等，取韻目首字匹配；照 p2 的 normYm 只有 東/庚/麻/歌 多等需要带等，
   其余韻目按整串匹配即可，故此处沿用 p2 的 16 摄正典映射。 */
const P3_YUNMU2SHE = {
  通: "東冬鍾", 江: "江", 止: "支脂之微", 遇: "魚虞模",
  蟹: "齊佳皆灰咍祭泰夬廢", 臻: "真臻文殷魂痕", 山: "元寒刪山先仙",
  效: "蕭宵肴豪", 果: "歌", 假: "麻", 宕: "陽唐", 梗: "庚耕清青",
  曾: "蒸登", 流: "尤侯幽", 深: "侵", 咸: "覃談鹽添咸銜嚴凡",
};

/* 多等韵名单（与页2 NORM_YM_DENG 同）：只有 東/庚/麻/歌 的韵母带切韵等 */
const P3_NORM_YM_DENG = { 東: "一三", 庚: "二三", 麻: "二三", 歌: "一三" };

const P3 = {
  method: "trad",        // trad | msoeg
  unit: "yunci",         // yunci（韵次：相邻相押）| yunzu（韵组：段内任意两韵脚）
  rowMode: "group",      // group（行=韵部）| yunmu（行=韵母）
  gran: "deng",          // deng（韵+等）| zhuang（韵+等，莊/知/照再细分）| yun（韵目）
  src: "",               // 数据来源：p1 | text
  segs: [],              // [{title, items:[{ch, ym}]}]
  groups: [],            // [{name, items:[韵母]}]
  pool: [],              // 未分组韵母（有序）
  stats: null,
  ymOrder: [],
  ymInfo: {},
  unitOrder: [],
  unitInfo: {},
  charMap: null,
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
    this.segs = segs.map((items, i) => ({
      title: "段" + (i + 1),
      items: items.map(it => ({
        ch: it.ch,
        ym: it.ym ? this.normYm(it.ym) : this.ymFromMark(it.val),
        mark: it.val || ""
      }))
    }));
    this.src = "p1";
    this.afterData();
    return true;
  },

  /* 解析韵段文本：支持「字[韻+等+聲]」标识（页1 导出格式），否则按判定表取第一个候选 */
  fromText(text){
    const segs = [];
    for (const raw of text.split(/\r\n|\r|\n/)){
      /* 去掉圆括号内的注音/说明（保留方括号读音标识） */
      const line = raw.replace(/[（(][^）)]*[）)]/g, "").trim();
      if (!line) continue;
      const items = [];
      const re = /([\u3400-\u9fff\uf900-\ufaff])(?:\[([^\[\]]*)\])?/g;
      let m;
      const rawItems = [];
      while ((m = re.exec(line))){
        rawItems.push({ ch: m[1], mark: (m[2] || "").trim() });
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
    const allow = P3_NORM_YM_DENG[ym[0]];
    return allow ? ym : ym[0];
  },

  lookupYm(ch){
    const l = this.lookupCands(ch);
    if (!l.length) return "";
    const c = l[0];
    return this.unitKey(c.yun, c.deng, c.zu);
  },

  /* 段内读音消歧：同一韵段的韵脚应属同一韵部。
     先取「本段支持数」最高的单位（有多少个字的候选读音落在该单位），
     落在该单位的字一律取该读音；不在其中的字取自己的第一候选。 */
  resolveSeg(raw){
    const cands = raw.map(it => {
      if (it.mark && it.mark.length >= 2)
        return [{ ym: this.normYm(it.mark.slice(0, -1)), yun: "", deng: "", zu: "" }];
      return this.lookupCands(it.ch).map(c => ({
        ym: this.unitKey(c.yun, c.deng, c.zu),
        yun: c.yun, deng: c.deng, zu: c.zu }));
    });
    const cnt = {};
    cands.forEach(list => {
      const set = new Set(list.map(c => c.ym));
      set.forEach(u => { cnt[u] = (cnt[u] || 0) + 1; });
    });
    let top = "";
    Object.keys(cnt).forEach(u => { if (!top || cnt[u] > cnt[top]) top = u; });
    return raw.map((it, i) => {
      const list = cands[i];
      if (!list.length) return { ch: it.ch, ym: "" };
      let best = list.find(c => c.ym === top) || list[0];
      return { ch: it.ch, ym: best.ym, yun: best.yun, deng: best.deng, zu: best.zu };
    });
  },

  /* 候选读音：本字 → 繁体候选 → 异体候选
     注意：判定表同时收了简体形（少数简体字另有一条罕用读音，如「圣」→魂韻），
     故简体字优先取其繁体形的读音，本字读音保留在后面（供改音菜单切换）。 */
  lookupCands(ch){
    if (!this.charMap) this.buildCharMap();
    const own = this.charMap[ch];
    let s2t = [];
    if (typeof P1 !== "undefined"){
      try{
        if (!P1.charMap) P1.buildS2T();
        s2t = P1.charMap.get(ch) || [];
      }catch(e){ /* 数据未就绪时只按字面匹配 */ }
    }
    if (own && !s2t.length) return own;
    const out = [];
    const push = list => (list || []).forEach(c => out.push(c));
    s2t.forEach(t => push(this.charMap[t]));
    if (!out.length) this.altChars(ch).forEach(t => push(this.charMap[t]));
    push(own);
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
        if (!P1.charMap) P1.buildS2T();
        (P1.charMap.get(ch) || []).forEach(t => out.push(t));
        P1.charMap.forEach((tards, s) => { if (tards.includes(ch)) out.push(s); });
        if (!P1.yitiziGraph) P1.buildYitizi();
        (P1.yitiziGraph.get(ch) || []).forEach(t => out.push(t));
      }catch(e){ /* 数据未就绪时只按字面匹配 */ }
    }
    return out;
  },

  sheOfYm(ym){
    if (!this.ymOrder.length) this.buildYmIndex();
    const info = this.ymInfo[ym];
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
          list.push({ ym, yun, deng, zu,
                      she: (o["攝"] || "").trim(),
                      pan: (o["判定值"] || "").trim() });
        }
      });
    }
    this.charMap = map;
  },

  /* 单位口径：韵母单元名
     deng  ：韵+等（页2 同口径，多等韵才带等）
     zhuang：韵+等，且声母组为莊/知/照者再细分（可分出「庚莊」这类沈约式韵部）
     yun   ：只按韵目 */
  unitKey(yun, deng, zu){
    if (!yun) return "";
    if (this.gran === "yun") return yun;
    const base = this.normYm(yun + deng);
    if (this.gran === "zhuang" && zu && "莊知照".indexOf(zu) >= 0)
      return base + "·" + zu;
    return base;
  },

  /* 单位索引（按当前粒度）：顺序照 小韻號 + 等序 */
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
        info[u] = { yun, deng, zu, she: (o["攝"] || "").trim(),
                    no: isFinite(no) ? no : 9999,
                    dengOrder: "一二三四".indexOf(deng) };
        order.push(u);
      });
    }
    order.sort((a, b) => {
      const A = info[a], B = info[b];
      if (A.no !== B.no) return A.no - B.no;
      return A.dengOrder - B.dengOrder;
    });
    this.unitOrder = order;
    this.unitInfo = info;
  },

  /* ---------- 示例 / 多音字改读音 ---------- */
  /* 示例韵段：与页2 同法——先填进粘贴框（便于手动再生成），再取数 */
  async loadExample(build){
    try{
      const res = await fetch("示例/力导向韵段.txt", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const text = await res.text();
      const ta = document.getElementById("p3-paste");
      if (ta) ta.value = text;
      if (build && this.fromText(text)) toast("已载入示例：" + this.segs.length + " 段");
    }catch(e){ if (build) toast("示例载入失败：" + humanFetchError(e)); }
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
      '<div class="mount-note" style="margin:0 0 6px">点任意字：金色边框＝多音字，可改读音（页1/页2/页3 同步）；其余字点开显示读音。</div>' +
      this.segs.map((s, si) =>
      '<div class="p3-seg-line"><span class="p3-segno">' + (si + 1) + "</span>" +
      s.items.map(it => {
        const poly = this.isPolyChar(it.ch);
        return '<span class="chip p3-ch' + (poly ? " p3-poly" : "") + '" data-si="' + si +
          '" data-ch="' + esc(it.ch) + '" title="' +
          esc(it.ch + "：" + (it.mark || it.ym || "未定")) + '">' +
          esc(it.ch) + (it.mark ? '<i class="p3-mk">' + esc(it.mark) + "</i>" : "") + "</span>";
      }).join("") + "</div>").join("");
  },

  /* 音韻地位串 → 读音标识（与页1/页2 同规则：多等韵带等） */
  sToMark(s){
    const p = parseStatus(s || "");
    if (!p) return "";
    const allow = (typeof P1 !== "undefined" && P1.NORM_YM_DENG) ? P1.NORM_YM_DENG[p.ym] : null;
    return allow ? p.ym + p.dj + p.tone : p.ym + p.tone;
  },

  showReadMenu(ch, ev){
    if (typeof P1 === "undefined"){ toast("页1脚本未加载"); return; }
    const j = P1.judgeChar(ch);
    const cands = (j.candidates || []).filter(c => c.s);
    if (!cands.length){ toast("判定表未收录「" + ch + "」，无法改读音"); return; }
    if (cands.length === 1 && j.status !== "poly"){
      toast("「" + ch + "」只有一种读音：" + P1.polyOptionLabel(cands[0]));
      return;
    }
    const item = this.segs.flatMap(s => s.items).find(x => x.ch === ch);
    const curMark = item ? (item.mark || item.ym || "") : "";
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
      (curMark ? ' <span class="mount-note">当前：' + esc(curMark) + "</span>" : "") + "</div>" +
      '修改为：<select id="p3-ctx-read" style="min-width:220px">' +
      cands.map(c => '<option value="' + esc(c.s) + '"' +
        (this.sToMark(c.s) === curMark ? " selected" : "") + ">" +
        esc(P1.polyOptionLabel(c)) + "</option>").join("") + "</select>" +
      '<div class="btn-row" style="margin-top:8px"><button id="p3-ctx-ok">确定修改</button>' +
      '<button id="p3-ctx-cancel">取消</button></div>' +
      '<div class="mount-note" style="margin-top:4px">生效范围＝全部韵段；' +
      (this.src === "p1" ? "回写页1 多音字选择，页1/页2/页3 同步" : "仅改本页粘贴数据") + "</div>";
    menu.querySelector("#p3-ctx-cancel").onclick = () => menu.remove();
    menu.querySelector("#p3-ctx-ok").onclick = () => {
      const s = menu.querySelector("#p3-ctx-read").value;
      menu.remove();
      this.applyReadingChange(ch, s);
    };
  },

  applyReadingChange(ch, s){
    const mark = this.sToMark(s);
    if (!mark){ toast("读音解析失败"); return; }
    const ym = mark.slice(0, -1);          // 多等韵 ym+dj+tone / 普通 ym+tone
    if (this.src === "p1" && typeof P1 !== "undefined" && P1.state.results){
      let n = 0;
      P1.state.results.forEach(r => r.chars.forEach(c => {
        if (c.ch === ch && c.status === "poly"){ P1.state.polyChoices[c.key] = s; n++; }
      }));
      if (!n){ toast("页1 中没有可改的该字读音"); return; }
      P1.recompute();          // 页1 重渲染（筛选自动生效）
      this.fromP1(true);       // 页3 重新取数（保留分组与口径）
      if (typeof P2Graph !== "undefined" && P2Graph.autoDone){
        try{ P2Graph.buildFromP1(); }catch(e){ /* 页2 未挂载时忽略 */ }
      }
      toast("已把「" + ch + "」改为 " + mark + "（页1/页2/页3 同步）");
    } else {
      let n = 0;
      this.segs.forEach(seg => seg.items.forEach(it => {
        if (it.ch === ch){ it.ym = ym; it.mark = mark; n++; }
      }));
      if (!n){ toast("未找到该字"); return; }
      this.stats = null;
      this.renderSegs();
      this.renderMatrix();
      const ta = document.getElementById("p3-paste");
      if (ta){
        ta.value = this.segs.map(seg =>
          seg.items.map(it => it.ch + (it.mark ? "[" + it.mark + "]" : "")).join("")).join("\n");
      }
      toast("已把「" + ch + "」改为 " + mark + "（本页粘贴数据，" + n + " 处）");
    }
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

  /* 切换单位粒度：文本来源可按新粒度重算各字读音的韵母；页1 来源只有
     已归一的韵母，改粒度对已有数据不生效（需重新取数） */
  applyGran(){
    if (this.src === "text"){
      this.segs.forEach(s => s.items.forEach(it => {
        if (it.yun) it.ym = this.unitKey(it.yun, it.deng, it.zu);
      }));
    }
    this.unitOrder = [];
    this.buildUnitIndex();
    this.afterData();
    if (this.stats) this.compute();
  },

  afterData(){
    if (!this.ymOrder.length) this.buildYmIndex();
    if (!this.unitOrder.length) this.buildUnitIndex();
    const used = new Set();
    this.segs.forEach(s => s.items.forEach(it => { if (it.ym) used.add(it.ym); }));
    this.groups.forEach(g => g.items = g.items.filter(y => used.has(y)));
    const assigned = new Set();
    this.groups.forEach(g => g.items.forEach(y => assigned.add(y)));
    const order = this.unitOrder.length ? this.unitOrder : this.ymOrder;
    this.pool = order.filter(y => used.has(y) && !assigned.has(y));
    this.stats = null;
    this.renderPool();
    this.renderSegs();
    this.renderMatrix();
  },

  /* ---------- 分组（韵部） ---------- */
  addGroup(){ this.groups.push({ name: "组" + (this.groups.length + 1), items: [] }); this.renderPool(); },
  delLastGroup(){ this.groups.pop(); this.renderPool(); },
  usedYms(){
    const used = new Set();
    this.segs.forEach(s => s.items.forEach(it => { if (it.ym) used.add(it.ym); }));
    return used;
  },

  /* 一键按韵分组：每个韵目（韻）一组 */
  presetYunGroups(){
    if (!this.ymOrder.length) this.buildYmIndex();
    const used = this.usedYms(), byKey = {};
    this.ymOrder.forEach(y => {
      if (!used.has(y)) return;
      const key = (this.ymInfo[y] || {}).yun || y[0];
      (byKey[key] = byKey[key] || []).push(y);
    });
    this.groups = Object.keys(byKey).map(k => ({ name: k, items: byKey[k] }));
    this.renderPool();
    this.renderMatrix();
  },

  /* 一键按摄分组：16 摄；mergeClose 时 江宕/止蟹/梗曾 合并 */
  presetSheGroups(mergeClose){
    if (!this.ymOrder.length) this.buildYmIndex();
    const used = this.usedYms();
    const mergeMap = mergeClose
      ? { 江: "江宕", 宕: "江宕", 止: "止蟹", 蟹: "止蟹", 梗: "梗曾", 曾: "梗曾" } : null;
    const byKey = {};
    this.ymOrder.forEach(y => {
      if (!used.has(y)) return;
      let she = this.ymInfo[y] ? this.ymInfo[y].she : "";
      if (!she) return;
      if (mergeMap && mergeMap[she]) she = mergeMap[she];
      (byKey[she] = byKey[she] || []).push(y);
    });
    this.groups = Object.keys(byKey).map(k => ({ name: k, items: byKey[k] }));
    this.renderPool();
    this.renderMatrix();
  },

  /* 一键按摄等分组：同一摄内按切韵等再分（组名＝摄+等）；mergeClose 同上合并 */
  presetSheDengGroups(mergeClose){
    if (!this.ymOrder.length) this.buildYmIndex();
    const used = this.usedYms();
    const mergeMap = mergeClose
      ? { 江: "江宕", 宕: "江宕", 止: "止蟹", 蟹: "止蟹", 梗: "梗曾", 曾: "梗曾" } : null;
    const byKey = {};
    this.ymOrder.forEach(y => {
      if (!used.has(y)) return;
      const info = this.ymInfo[y];
      if (!info || !info.she) return;
      const she = (mergeMap && mergeMap[info.she]) || info.she;
      const key = she + (info.deng || "");
      (byKey[key] = byKey[key] || []).push(y);
    });
    this.groups = Object.keys(byKey).map(k => ({ name: k, items: byKey[k] }));
    this.renderPool();
    this.renderMatrix();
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
    this.renderPool();
    this.renderMatrix();
  },

  /* ---------- 统计核心 ---------- */
  /* 返回 { self:{}, mutual:{}, z:{}, csq:{} } —— 韵母层统计
     csq[韵母] = Σ(该韵母下每个字的字次)²（Excel「字频」表 SUMSQ 列口径，msoeg 法用） */
  collect(){
    const self = {}, mutual = {}, z = {}, cz = {};
    const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
    this.segs.forEach(s => {
      const ys = s.items.map(it => it.ym || "");
      const k = ys.length;
      if (this.unit === "yunzu"){
        /* 韵组：段内任意两韵脚互为一次相押；字次按韵组计（每组 2 字次） */
        for (let a = 0; a < k; a++){
          if (!ys[a]) continue;
          for (let b = a + 1; b < k; b++){
            if (!ys[b]) continue;
            if (ys[a] === ys[b]){
              bump(self, ys[a]); z[ys[a]] = (z[ys[a]] || 0) + 2;
              const m = cz[ys[a]] = cz[ys[a]] || {};
              const ca = s.items[a].ch, cb = s.items[b].ch;
              m[ca] = (m[ca] || 0) + 1; m[cb] = (m[cb] || 0) + 1;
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
          const m = cz[y] = cz[y] || {};
          const ch = s.items[j].ch;
          m[ch] = (m[ch] || 0) + w;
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
    const csq = {};
    Object.keys(cz).forEach(y => {
      const m = cz[y];
      csq[y] = Object.keys(m).reduce((s2, ch) => s2 + m[ch] * m[ch], 0);
    });
    return { self, mutual, z, csq };
  },

  compute(){
    if (this.method === "msoeg" && this.unit !== "yunci"){
      this.unit = "yunci";
      const r = (typeof document.querySelector === "function")
        ? document.querySelector('input[name="p3-unit"][value="yunci"]') : null;
      if (r) r.checked = true;
      toast("msoeg 法照 Excel 只有韵次口径，已按「韵次」计算");
    }
    const segs = this.segs.filter(s => s.items.some(it => it.ym));
    if (!segs.length){ toast("没有可用的韵段（韵脚字都没查到韵母）"); return; }
    const { self, mutual, z, csq } = this.collect();

    const cols = this.groups.filter(g => g.items.length);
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
    const csqOf = (members) => members.reduce((s, y) => s + (csq[y] || 0), 0);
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
        /* 对角格：传统法按朱晓农「自合指数」上限 (2M−1)/M；msoeg 法照 Excel 公式，
           对角时互押韵次 O 取 2×自押韵次（分子[a][a] = 2·Σ列表[x][y]） */
        const Osam = same ? 2 * selfCell : O;
        const Lsam = same ? sa + sc + Osam : L;
        const fourSam = 2 * Lsam;
        let I = 0, num = same ? Osam : O, den = 0;
        if (same && this.method === "trad"){
          I = (M > 0 && selfCell > 0) ? (2 * M - 1) / M * 100 : 0;
        } else if (M > 0 && N > 0 && Lsam > 0 && Osam > 0){
          if (this.method === "msoeg"){
            /* Excel 原式（已对 词韵\1姜白石\2.1押韵A-原始.xlsx 逐格复核 14400/14400）：
               分子 = 互押韵次 O
               分母 = Z_a·Z_b·four / ((Z_a+Z_b)² − S_a − S_b)
                     Z = 字次（SUM 口径）  S = 平方和（字频!B，SUMSQ）
               结论 = 分子 / 分母 */
            const Sa = csqOf(u.items), Sb = csqOf(c.items);
            const base = (M + N) * (M + N) - Sa - Sb;
            den = (base > 0) ? (M * N * fourSam) / base : 0;
            I = (den > 0 && isFinite(den)) ? (num / den) * 100 : 0;
          } else {
            I = (M + N) * (M + N - 1) * Osam / (2 * M * N * Lsam) * 100;
          }
        }
        st.cells.push({ same, value: same ? selfCell : O, I, num, den, O, L, M, N });
      });
      return st;
    });

    this.stats = { rows, cols, method: this.method, unit: this.unit,
                   segCount: segs.length, self, mutual };
    this.renderMatrix();
  },

  /* ---------- 着色 ---------- */
  colorOf(I){
    if (I == null || isNaN(I)) return "";
    if (I < 50) return "background:hsl(0,72%,90%);color:#8c2f22";
    if (I > 90) return "background:hsl(220,68%,87%);color:#1c3f80";
    const t = (I - 50) / 40;
    const hue = Math.round(t * 220);
    return "background:hsl(" + hue + ",68%," + (93 - Math.round(t * 3)) + "%);color:#2c2a25";
  },

  /* ---------- 渲染 ---------- */
  renderPool(){
    const host = document.getElementById("p3-groups");
    const pool = document.getElementById("p3-pool");
    if (!host || !pool) return;
    const chip = (y, from) =>
      '<span class="chip" draggable="true" data-y="' + esc(y) +
      '" data-from="' + from + '">' + esc(y) + "</span>";
    host.innerHTML = this.groups.map((g, gi) =>
      '<div class="gbox" data-g="' + gi + '">' +
      '<div class="ghead"><input class="gname" data-gi="' + gi +
      '" value="' + esc(g.name) + '">' +
      '<button class="gdel" data-gi="' + gi + '" title="删除该组">✕</button></div>' +
      '<div class="gitems">' + g.items.map(y => chip(y, String(gi))).join("") +
      "</div></div>").join("");
    pool.innerHTML = '<div class="gbox pool" data-g="-1">' +
      '<div class="ghead">未分组韵母（' + this.pool.length + '）</div>' +
      '<div class="gitems">' + this.pool.map(y => chip(y, "-1")).join("") +
      "</div></div>";
  },

  renderMatrix(){
    const host = document.getElementById("p3-matrix");
    if (!host) return;
    const st = this.stats;
    if (!st){
      host.innerHTML = '<div class="mount-note">尚未计算。先取数 → 分组 → 点「计算离合指数」。</div>';
      return;
    }
    const mName = this.method === "trad" ? "传统法（朱晓农）" : "msoeg 法（Excel 原式）";
    const uName = this.unit === "yunci" ? "韵次（相邻两韵脚相押）" : "韵组（段内任意两韵脚）";
    const tri = this.rowMode === "group";
    let html = '<div class="stats-line">韵段 ' + st.segCount + " 段 · " + mName +
      " · 统计单位：" + uName +
      " · 行=" + (tri ? "韵部" : "韵母") + " · 列=韵部（组）" +
      (tri ? "　左下青底＝自押/相押韵次，右上粉底＝离合指数（阶梯线为界）" : "") +
      (this.method === "msoeg" ? "　Z＝每字字次平方和（Excel 口径）" : "") +
      "　<span class=\"jch\"><span class=\"jchar\" style=\"color:#c0392b\">■</span>I&lt;50 红</span>" +
      "<span class=\"jch\"><span class=\"jchar\" style=\"color:#c8a02e\">■</span>50–90 渐变</span>" +
      "<span class=\"jch\"><span class=\"jchar\" style=\"color:#2f5fbf\">■</span>I&gt;90 蓝</span></div>";

    /* 主表：阶梯形双曲线（左下=韵次，右上=离合指数） */
    html += '<div style="overflow:auto;max-height:68vh"><table class="p3-mt"><thead><tr>' +
      "<th>韵部</th><th>字次</th>" +
      st.cols.map(c => "<th>" + esc(c.name) + "</th>").join("") +
      "</tr></thead><tbody>";
    st.rows.forEach((r, ri) => {
      html += "<tr><th>" + esc(r.name) + '</th><td class="p3-z">' + r.z + "</td>";
      r.cells.forEach((cell, ci) => {
        let cls = "p3-cell", style = "", text;
        if (tri && ci > ri){
          /* 右上三角：整片粉底＝指数区；只有 50–90 渐变、>90 蓝 */
          cls += " p3-i" + (ci === ri + 1 ? " p3-edge" : "");
          text = cell.O ? cell.I.toFixed(1) : "—";
          style = cell.O ? this.colorOf(cell.I) : "background:#fbecec;color:var(--muted)";
        } else if (tri && ci === ri){
          /* 对角：自押韵次（阶梯线在此折行） */
          cls += " p3-n p3-diag" + (ri > 0 ? " p3-diagtop" : "");
          text = cell.value || "";
        } else if (tri){
          /* 左下三角：韵次，青底 */
          cls += " p3-n";
          text = cell.value || "";
        } else {
          text = cell.value || "";
          style = this.colorOf(cell.I);
        }
        html += '<td class="' + cls + '"' + (style ? ' style="' + style + '"' : "") + ">" +
          text + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table></div>";

    host.innerHTML = html;
  },

  /* ---------- 导出 ---------- */
  exportXlsx(){
    const st = this.stats;
    if (!st){ toast("先计算"); return; }
    const mName = this.method === "trad" ? "传统法(朱晓农)" : "msoeg法";
    const tri = this.rowMode === "group";
    const rows = [];
    rows.push([mName + " · 韵离合指数表（" +
      (this.unit === "yunci" ? "韵次：相邻两韵脚相押" : "韵组：段内任意两韵脚") +
      (tri ? "；左下＝自押/相押韵次，右上＝离合指数" : "") + "）"]);
    rows.push(["韵部", "字次"].concat(st.cols.map(c => c.name)));
    st.rows.forEach((r, ri) => {
      const line = [r.name, r.z];
      r.cells.forEach((cell, ci) => {
        if (tri && ci > ri) line.push(cell.O ? Math.round(cell.I * 10) / 10 : "");
        else line.push(cell.value || 0);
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
    downloadFile("押韵分析_" + mName + "_" + stamp() + ".xlsx", blob,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  },

  exportTxt(){
    const st = this.stats;
    if (!st){ toast("先计算"); return; }
    const lines = [];
    lines.push("韵离合指数表（" +
      (this.method === "trad" ? "传统法·朱晓农" : "msoeg法") + "）");
    lines.push("韵部\t字次\t" + st.cols.map(c => c.name).join("\t"));
    st.rows.forEach(r => {
      const line = [r.name, r.z];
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
    const labelW = 96, zW = 88, cellW = 96, rowH = 48, headH = 56, pad = 24, titleH = 46;
    const W = pad * 2 + labelW + zW + n * cellW;
    const H = pad * 2 + titleH + headH + rows.length * rowH;
    const c = document.createElement("canvas");
    const scale = 2;
    c.width = W * scale; c.height = H * scale;
    const g = c.getContext("2d");
    g.scale(scale, scale);
    g.fillStyle = "#fffdf6"; g.fillRect(0, 0, W, H);
    g.textBaseline = "middle"; g.textAlign = "center";

    const mName = this.method === "trad" ? "传统法（朱晓农）" : "msoeg 法（Excel 原式）";
    g.fillStyle = "#2c2a25"; g.font = "600 22px serif";
    g.fillText("韵离合指数表（" + mName + "）", W / 2, pad + 12);

    const x0 = pad, y0 = pad + titleH;
    const yStart = y0 + headH;
    const cellX = (j) => x0 + labelW + zW + j * cellW;

    /* 表头 */
    g.fillStyle = "#f1ede3";
    g.fillRect(x0, y0, labelW + zW + n * cellW, headH);
    g.fillStyle = "#2c2a25"; g.font = "600 18px serif";
    g.fillText("韵部", x0 + labelW / 2, y0 + headH / 2);
    g.fillText("字次", x0 + labelW + zW / 2, y0 + headH / 2);
    cols.forEach((cl, j) => g.fillText(cl.name, cellX(j) + cellW / 2, y0 + headH / 2));

    /* 单元格 */
    const cssColor = (I) => {
      if (I == null || isNaN(I)) return null;
      if (I < 50) return "hsl(0,72%,90%)";
      if (I > 90) return "hsl(220,68%,87%)";
      const t = (I - 50) / 40;
      return "hsl(" + Math.round(t * 220) + ",68%," + (93 - Math.round(t * 3)) + "%)";
    };
    rows.forEach((r, ri) => {
      const y = yStart + ri * rowH;
      g.fillStyle = "#f1ede3"; g.fillRect(x0, y, labelW, rowH);
      g.fillStyle = "#2c2a25"; g.font = "600 18px serif"; g.textAlign = "right";
      g.fillText(r.name, x0 + labelW - 10, y + rowH / 2);
      g.textAlign = "center"; g.fillStyle = "#8a857a"; g.font = "17px serif";
      g.fillText(String(r.z), x0 + labelW + zW / 2, y + rowH / 2);
      r.cells.forEach((cell, ci) => {
        const x = cellX(ci);
        let bg, text, fg = "#2c2a25";
        if (ci > ri){
          bg = cell.O ? cssColor(cell.I) : "#fbecec";
          text = cell.O ? cell.I.toFixed(1) : "—";
          if (!cell.O) fg = "#b7a9a0";
        } else {
          bg = "#e2f4f6";
          text = cell.value || "";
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
    for (let i = 0; i <= rows.length; i++){
      const y = yStart + i * rowH;
      g.beginPath(); g.moveTo(x0, y); g.lineTo(cellX(n), y); g.stroke();
    }
    g.strokeRect(x0, y0, labelW + zW + n * cellW, headH + rows.length * rowH);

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
    "3. 下方拖拽面板把韵母并成韵组，每组即矩阵的一列，组内视为押韵。",
  deps: [],

  mount(el){
    el.innerHTML = "";
    el.appendChild(buildHead(this));

    const src = document.createElement("div");
    src.className = "panel";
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
      'placeholder="每行一个韵段（自动提取汉字；「字[韻+等+聲]」标识会被识别；也可直接粘贴页1「复制结果」的内容）"></textarea>' +
      '<div class="btn-row" id="p3-paste-actions" style="display:none">' +
      '<button id="p3-build" class="btn-primary">取数</button>' +
      "</div>" +
      '<div class="mount-note">页1 结果含多音字读音，优先用「用页1结果生成」；' +
      "粘贴文本时，「字[韻+等+聲]」按标识取韵母，否则按判定表取该字第一个候选读音。</div>";
    el.appendChild(src);

    const segp = document.createElement("details");
    segp.className = "panel";
    segp.innerHTML =
      '<summary>二、韵段明细 <span class="tag tag-plan">多音字点字改读音，页1/页2/页3 同步</span></summary>' +
      '<div id="p3-seglist"></div>';
    el.appendChild(segp);

    const calc = document.createElement("div");
    calc.className = "panel";
    calc.innerHTML =
      "<h3>三、计算口径</h3>" +
      '<div class="opt-row">' +
      "<span>方法：</span>" +
      '<label><input type="radio" name="p3-method" value="trad" checked> 传统法（朱晓农）</label>' +
      '<label><input type="radio" name="p3-method" value="msoeg"> msoeg 法（照 Excel 三段公式）</label>' +
      "</div>" +
      '<div class="opt-row" style="margin-top:8px">' +
      "<span>统计单位：</span>" +
      '<label><input type="radio" name="p3-unit" value="yunci" checked> 相邻两韵脚相押</label>' +
      '<label><input type="radio" name="p3-unit" value="yunzu"> 段内任意两韵脚</label>' +
      "</div>" +
      '<div class="opt-row" style="margin-top:8px">' +
      "<span>韵部粒度：</span>" +
      '<label><input type="radio" name="p3-gran" value="deng" checked> 韵+等</label>' +
      '<label><input type="radio" name="p3-gran" value="zhuang"> 韵+等，莊/知/照细分（可分出「庚莊」）</label>' +
      '<label><input type="radio" name="p3-gran" value="yun"> 只按韵目</label>' +
      '<span class="mount-note" style="margin:0">改粒度会重算各字读音的韵母（页1 数据需重新取数）</span>' +
      "</div>" +
      '<div class="btn-row">' +
      '<button id="p3-calc" class="btn-primary">计算离合指数</button>' +
      '<button id="p3-exp">导出 Excel</button>' +
      '<button id="p3-extxt">导出 TXT</button>' +
      '<button id="p3-expimg">导出图片</button>' +
      "</div>";
    el.appendChild(calc);

    const out = document.createElement("div");
    out.className = "panel";
    out.innerHTML = "<h3>四、结果</h3><div id=\"p3-matrix\"></div>";
    el.appendChild(out);

    const grp = document.createElement("div");
    grp.className = "panel";
    grp.innerHTML =
      "<h3>五、韵部分组 <span class=\"tag tag-plan\">拖动韵母到分组框；每组＝矩阵的一列</span></h3>" +
      '<div class="btn-row">' +
      '<button id="p3-g-add">添加组</button>' +
      '<button id="p3-g-del">删除末组</button>' +
      '<button id="p3-g-yun">一键按韵分组</button>' +
      '<button id="p3-g-she">一键按摄分组</button>' +
      '<button id="p3-g-shed">一键按摄等分组</button>' +
      '<button id="p3-g-shed2">一键按摄等分组（江宕/止蟹/梗曾合并）</button>' +
      '<span class="mount-note" style="margin:0">未分组的韵母不参与统计</span>' +
      "</div>" +
      '<div class="yg-wrap" id="p3-groups"></div>' +
      '<div class="ds-head" style="margin-top:14px">韵母池（拖入上方分组框）</div>' +
      '<div class="yg-wrap" id="p3-pool"></div>';
    el.appendChild(grp);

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

    calc.querySelectorAll('input[name="p3-method"]').forEach(r =>
      r.addEventListener("change", ev => {
        P3.method = ev.target.value;
        if (P3.stats) P3.compute(); else P3.renderMatrix();
      }));
    calc.querySelectorAll('input[name="p3-unit"]').forEach(r =>
      r.addEventListener("change", ev => {
        P3.unit = ev.target.value;
        if (P3.stats) P3.compute(); else P3.renderMatrix();
      }));
    calc.querySelectorAll('input[name="p3-gran"]').forEach(r =>
      r.addEventListener("change", ev => {
        P3.gran = ev.target.value;
        P3.applyGran();
        toast("韵部粒度已切为：" + r.parentNode.textContent.trim());
      }));
    calc.querySelector("#p3-calc").addEventListener("click", () => P3.compute());
    calc.querySelector("#p3-exp").addEventListener("click", () => P3.exportXlsx());
    calc.querySelector("#p3-extxt").addEventListener("click", () => P3.exportTxt());
    calc.querySelector("#p3-expimg").addEventListener("click", () => P3.exportPNG());

    grp.querySelector("#p3-g-add").addEventListener("click", () => P3.addGroup());
    grp.querySelector("#p3-g-del").addEventListener("click", () => P3.delLastGroup());
    grp.querySelector("#p3-g-yun").addEventListener("click", () => P3.presetYunGroups());
    grp.querySelector("#p3-g-she").addEventListener("click", () => P3.presetSheGroups(false));
    grp.querySelector("#p3-g-shed").addEventListener("click", () => P3.presetSheDengGroups(false));
    grp.querySelector("#p3-g-shed2").addEventListener("click", () => P3.presetSheDengGroups(true));
    grp.addEventListener("change", ev => {
      if (ev.target.classList.contains("gname")){
        const gi = parseInt(ev.target.dataset.gi, 10);
        if (P3.groups[gi]) P3.groups[gi].name = ev.target.value;
        P3.renderMatrix();
      }
    });
    grp.addEventListener("click", ev => {
      if (ev.target.classList.contains("gdel")){
        const gi = parseInt(ev.target.dataset.gi, 10);
        const g = P3.groups[gi];
        if (!g) return;
        P3.pool = P3.pool.concat(g.items);
        P3.groups.splice(gi, 1);
        P3.renderPool();
        P3.renderMatrix();
      }
    });
    const host = grp.querySelector("#p3-groups"), pool = grp.querySelector("#p3-pool");
    grp.addEventListener("dragstart", ev => {
      const c = ev.target.closest(".chip");
      if (c){
        ev.dataTransfer.setData("text/plain", c.dataset.y);
        ev.dataTransfer.effectAllowed = "move";
        P3._dragFrom = c.dataset.from;
      }
    });
    [host, pool].forEach(box => {
      box.addEventListener("dragover", ev => {
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
      });
      box.addEventListener("drop", ev => {
        ev.preventDefault();
        const y = ev.dataTransfer.getData("text/plain");
        const gbox = ev.target.closest(".gbox");
        if (y && gbox && P3._dragFrom !== undefined)
          P3.moveYm(y, P3._dragFrom, gbox.dataset.g);
        P3._dragFrom = undefined;
      });
    });

    segp.querySelector("#p3-seglist").addEventListener("click", ev => {
      const c = ev.target.closest(".chip");
      if (!c) return;
      P3.showReadMenu(c.dataset.ch, ev);
    });

    P3.renderPool();
    P3.renderSegs();
    P3.renderMatrix();
  },

  render(){
    if (!P3.ymOrder.length) P3.buildYmIndex();
    const has = typeof P1 !== "undefined" && P1.state &&
                P1.state.results && P1.state.results.length;
    if (this.autoDone){
      /* 回到本页时：来源是页1 就按最新页1 结果刷新（页1/页2 改读音后同步） */
      if (this.src === "p1" && has) P3.fromP1(true);
      return;
    }
    this.autoDone = true;
    if (has) P3.fromP1();
    else P3.loadExample(true);
  }
});
