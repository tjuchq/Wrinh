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
  method: "trad",        // trad | msoeg
  zhuangToEr: false,     // 庄组一律归二等（分组口径选项）
  charGrp: {},           // 字级改组：字 → 组名（只影响该字的统计归属，不改整个韵母）
  unit: "yunci",         // yunci（韵次：相邻相押）| yunzu（韵组：段内任意两韵脚）
  rowMode: "group",      // group（行=韵部）| yunmu（行=韵母）
  gran: "deng",          // 已取消（保留字段不生效）：韵部粒度固定为「韵+等」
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
    this.segsMeta = P1.exportSegsMeta();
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

  /* 段内读音消歧（跟韵段）：与页1 同一套打分——
     候选判定值段内支持×100 + 候选韵母支持×5 + 候选本摄支持×3 + 互认摄支持 */
  resolveSeg(raw){
    const cands = raw.map(it => {
      if (it.mark && it.mark.length >= 2)
        return [{ ym: this.normYm(it.mark.slice(0, -1)), pan: "", she: "",
                  yun: "", deng: "", zu: "" }];
      return this.lookupCands(it.ch).map(c => ({
        ym: this.unitKey(c.yun, c.deng, c.zu),
        pan: c.pan || "", she: c.she || "",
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
      const fixed = !!(it.mark && it.mark.length >= 2);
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
        cnt[self.pan] = (cnt[self.pan] || 0) + 1;
        rcnt[self.ym] = (rcnt[self.ym] || 0) + 1;
        scnt[self.she] = (scnt[self.she] || 0) + 1;
        return { ch: it.ch, ym: best.ym, yun: best.yun, deng: best.deng, zu: best.zu };
      }
      return { ch: it.ch, ym: self ? self.ym : "",
               yun: self ? self.yun : "", deng: self ? self.deng : "", zu: self ? self.zu : "" };
    });
  },

  /* 候选读音：本字 → 繁体候选 → 异体候选
     注意：判定表同时收了简体形（少数简体字另有一条罕用读音，如「圣」→魂韻），
     故简体字优先取其繁体形的读音，本字读音保留在后面（供改音菜单切换）。 */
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
    const info = this.unitInfo[ym] || this.ymInfo[ym];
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

  /* 单位口径：韵母单元名＝韵+等（与页2 同口径，多等韵才带等）
     庄组归二等开启时，組=莊的字一律按「韻+二」计（如 陽三莊 → 陽二） */
  unitKey(yun, deng, zu){
    if (!yun) return "";
    if (this.zhuangToEr && zu === "莊") return yun + "二";
    return this.normYm(yun + deng);
  },

  /* 重新计算各字韵母单元（切换「庄组归二等」时用），然后重建索引与分组 */
  reunit(){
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
        it.ym = this.unitKey(it.yun, it.deng, it.zu);
      }
    }));
    this.unitOrder = [];
    this.buildUnitIndex();
    this.afterData();
    if (this.stats) this.compute();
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
        const effDeng = (this.zhuangToEr && zu === "莊") ? "二" : deng;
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
      '<div class="mount-note" style="margin:0 0 6px">单击字＝改读音（金色边框为多音字）· 双击字＝看所在韵段 · 右键字＝把该字韵母移到组（需已建组）。</div>' +
      this.segs.map((s, si) =>
      '<div class="p3-seg-line"><span class="p3-segno">' + (si + 1) + "</span>" +
      s.items.map(it => {
        const poly = this.isPolyChar(it.ch);
        return '<span class="chip p3-ch' + (poly ? " p3-poly" : "") +
          (this.highlightCh && it.ch === this.highlightCh ? " p3-hl" : "") + '" data-si="' + si +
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

  showReadMenu(ch, ev, si){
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
      (curMark ? ' <span class="mount-note">当前：' + esc(curMark) + "</span>" : "") +
      ' <button id="p3-ctx-close" style="float:right;border:none;background:none;cursor:pointer;font-size:16px;line-height:1">✕</button></div>' +
      '修改为：<select id="p3-ctx-read" style="min-width:220px">' +
      cands.map(c => '<option value="' + esc(c.s) + '"' +
        (this.sToMark(c.s) === curMark ? " selected" : "") + ">" +
        esc(P1.polyOptionLabel(c)) + "</option>").join("") + "</select>" +
      '<div class="opt-row" style="margin-top:6px">生效范围：' +
      '<label><input type="radio" name="p3-rscope" value="all" checked> 全部韵段中的该字</label>' +
      '<label><input type="radio" name="p3-rscope" value="seg"> 仅本段</label></div>' +
      '<div class="btn-row" style="margin-top:8px"><button id="p3-ctx-ok">确定修改</button>' +
      '<button id="p3-ctx-reset">恢复默认</button>' +
      '<button id="p3-ctx-cancel">取消</button></div>' +
      '<div class="mount-note" style="margin-top:4px">' +
      (this.src === "p1" ? "回写页1 多音字选择，页1/页2/页3 同步" : "仅改本页粘贴数据") + "</div>";
    menu.querySelector("#p3-ctx-close").onclick = () => menu.remove();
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
      const s = menu.querySelector("#p3-ctx-read").value;
      const scope = scopeOf();
      menu.remove();
      this.applyReadingChange(ch, s, scope, si);
    };
  },

  applyReadingChange(ch, s, scope, si){
    const mark = this.sToMark(s);
    if (!mark){ toast("读音解析失败"); return; }
    const ym = mark.slice(0, -1);          // 多等韵 ym+dj+tone / 普通 ym+tone
    if (this.src === "p1" && typeof P1 !== "undefined" && P1.state.results){
      let n = 0;
      const bi = (scope === "seg" && this.segsMeta && this.segsMeta[si])
        ? this.segsMeta[si].bi : null;
      P1.state.results.forEach(r => r.chars.forEach(c => {
        if (c.ch === ch && c.status === "poly" &&
            (bi == null || r.bi === bi)){
          P1.state.polyChoices[c.key] = s; n++;
        }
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
      this.segs.forEach((seg, i) => {
        if (scope === "seg" && i !== si) return;
        seg.items.forEach(it => {
          if (it.ch === ch){ it.ym = ym; it.mark = mark; n++; }
        });
      });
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
    const A = st.rows[ri].items;
    const inA = y => A.indexOf(y) >= 0;
    if (ri === ci){
      /* 对角＝自押：韵次口径＝相邻两韵脚都在本组；韵组口径＝段内本组韵脚 ≥2 个 */
      const hits = [];
      this.segs.forEach((s, i) => {
        const ys = s.items.map(it => it.ym || "");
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
      const ys = s.items.map(it => it.ym || "");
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
    if (!this.groups.length){ toast("先在「三、计算口径」里建好组（一键分组或添加组）"); return; }
    const item = this.segs.flatMap(s => s.items).find(x => x.ch === ch);
    if (!item || !item.ym){ toast("「" + ch + "」没有确定的韵母"); return; }
    const y = item.ym;
    const segItem = (si != null && this.segs[si])
      ? this.segs[si].items.find(x => x.ch === ch) : null;
    const cur = (segItem && segItem.grp) || this.charGrp[ch] || "";
    const gname = this.groups.find(g => g.items.indexOf(y) >= 0);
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
      const info = (g.items[0] && (this.unitInfo[g.items[0]] || this.ymInfo[g.items[0]])) || {};
      const cname = info.she || "其他";
      let box = cats.find(x => x.name === cname);
      if (!box){ box = { name: cname, list: [] }; cats.push(box); }
      box.list.push(g.name);
    });
    cats.sort((a, b) => p3idx(P3_SHE_ORDER, a.name) - p3idx(P3_SHE_ORDER, b.name));
    const defName = gname ? gname.name : "未分组";
    menu.innerHTML =
      '<div style="font-weight:bold;margin-bottom:6px">字「' + esc(ch) + "」（韵母 " + esc(y) + "）改组" +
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
      '<div class="mount-note" style="margin-top:4px">只改本字在统计中的归属（同一韵母的其他字不变）。</div>';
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
    this.stats = null;
    this.renderMatrix();
  },

  /* 恢复某字的默认读音（页1 来源：清掉该字的多音选择；文本来源：按判定表重新消歧） */
  resetReadingOf(ch, scope, si){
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
      if (!n){ toast("「" + ch + "」没有改过的读音"); return; }
      P1.recompute();
      this.fromP1(true);
      if (typeof P2Graph !== "undefined" && P2Graph.autoDone){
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
            n++;
          }
        });
      });
      if (!n){ toast("没有找到该字"); return; }
      this.stats = null;
      this.renderSegs();
      this.renderMatrix();
      toast("「" + ch + "」已恢复默认读音");
    }
  },

  /* 总体一键恢复 */
  resetAllReadings(){
    if (this.src === "p1" && typeof P1 !== "undefined" && P1.state){
      P1.state.polyChoices = {};
      P1.recompute();
      this.fromP1(true);
      if (typeof P2Graph !== "undefined" && P2Graph.autoDone){
        try{ P2Graph.buildFromP1(); }catch(e){ /* 页2 未挂载时忽略 */ }
      }
    } else {
      this.segs.forEach(s => {
        const raw = s.items.map(it => ({ ch: it.ch, mark: "" }));
        const res = this.resolveSeg(raw);
        s.items.forEach((it, i) => {
          it.ym = res[i].ym; it.mark = "";
          it.yun = res[i].yun; it.deng = res[i].deng; it.zu = res[i].zu;
        });
      });
      this.afterData();
    }
    if (this.stats) this.compute();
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
    const order = this.unitOrder.length ? this.unitOrder : this.ymOrder;
    this.pool = order.filter(y => used.has(y) && !assigned.has(y));
  },

  /* 组的排序键：先摄（合并组按前者：江宕→江、止蟹→止、梗曾→梗），再等（一二三四），再韵目 */
  groupSheIdx(g){
    if (g.name.indexOf("江宕") === 0) return p3idx(P3_SHE_ORDER, "江");
    if (g.name.indexOf("止蟹") === 0) return p3idx(P3_SHE_ORDER, "止");
    if (g.name.indexOf("梗曾") === 0) return p3idx(P3_SHE_ORDER, "梗");
    const info = (g.items[0] && (this.unitInfo[g.items[0]] || this.ymInfo[g.items[0]])) || {};
    return p3idx(P3_SHE_ORDER, info.she);
  },
  sortGroups(){
    const keyOf = (g) => {
      const info = (g.items[0] && (this.unitInfo[g.items[0]] || this.ymInfo[g.items[0]])) || {};
      const d = "一二三四".indexOf(info.deng);
      return [this.groupSheIdx(g), d < 0 ? 9 : d, p3idx(P3_YUN_ORDER, info.yun)];
    };
    this.groups.sort((a, b) => {
      const ka = keyOf(a), kb = keyOf(b);
      return (ka[0] - kb[0]) || (ka[1] - kb[1]) || (ka[2] - kb[2]);
    });
  },

  /* 字级改组的“哨兵韵母”：某字的韵母在统计里并入指定组 */
  effUnit(y, ch){
    const g = (this.charGrp || {})[ch];
    return (y && g) ? y + "\u0000" + g : y;
  },
  overrideUnits(gname){
    const out = new Set();
    this.segs.forEach(s => s.items.forEach(it => {
      if (it.ch && it.ym && this.charGrp[it.ch] === gname)
        out.add(it.ym + "\u0000" + gname);
    }));
    return Array.from(out);
  },
  hasOverrides(gname){
    return this.segs.some(s => s.items.some(it =>
      it.ym && (it.grp || (this.charGrp[it.ch] || "")) === gname));
  },

  /* ---------- 分组（韵部） ---------- */
  addGroup(){ this.groups.push({ name: "组" + (this.groups.length + 1), items: [] }); this.renderPool(); },
  /* 重置分组：全部组清空、韵母回到未分组；字级改组一并清除 */
  resetGroups(){
    this.groups = [];
    this.charGrp = {};
    this.syncPool();
    this.stats = null;
    this.renderPool();
    this.renderMatrix();
    toast("已重置分组：全部韵母回到未分组（字级改组已清除）");
  },
  usedYms(){
    const used = new Set();
    this.segs.forEach(s => s.items.forEach(it => { if (it.ym) used.add(it.ym); }));
    return used;
  },

  /* 一键按韵+等分组：每个韵母单元一组（麻二/麻三分开） */
  presetYunGroups(){
    if (!this.unitOrder.length) this.buildUnitIndex();
    const used = this.usedYms();
    if (!used.size){ toast("还没有可分组的韵母：请先取数"); return; }
    this.groups = this.unitOrder.filter(y => used.has(y)).map(y => ({ name: y, items: [y] }));
    this.sortGroups();
    this.syncPool();
    this.renderPool();
    this.renderMatrix();
  },

  /* 一键按摄+等分组：同一摄内按切韵等再分（组名＝摄+等）；mergeClose 时 江宕/止蟹/梗曾 合并 */
  presetSheDengGroups(mergeClose){
    if (!this.unitOrder.length) this.buildUnitIndex();
    const used = this.usedYms();
    if (!used.size){ toast("还没有可分组的韵母：请先取数"); return; }
    const mergeMap = mergeClose
      ? { 江: "江宕", 宕: "江宕", 止: "止蟹", 蟹: "止蟹", 梗: "梗曾", 曾: "梗曾" } : null;
    const byKey = {};
    this.unitOrder.forEach(y => {
      if (!used.has(y)) return;
      const info = this.unitInfo[y] || {};
      if (!info.she) return;
      const she = (mergeMap && mergeMap[info.she]) || info.she;
      const key = she + (info.deng || "");
      (byKey[key] = byKey[key] || []).push(y);
    });
    this.groups = Object.keys(byKey).map(k => ({ name: k, items: byKey[k] }));
    this.sortGroups();
    this.syncPool();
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
    this.syncPool();
    this.renderPool();
    this.renderMatrix();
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
    this.renderMatrix();
  },

  /* 拖动组框/行头调整列/行顺序：有结果时重算（矩阵的行列顺序取自计算时的快照） */
  moveGroup(from, to){
    if (from === to || !this.groups[from] || !this.groups[to]) return;
    const g = this.groups.splice(from, 1)[0];
    this.groups.splice(to, 0, g);
    this.renderPool();
    if (this.stats) this.compute();
    else this.renderMatrix();
  },

  /* ---------- 统计核心 ---------- */
  /* 返回 { self:{}, mutual:{}, z:{}, csq:{} } —— 韵母层统计
     csq[韵母] = Σ(该韵母下每个字的字次)²（Excel「字频」表 SUMSQ 列口径，msoeg 法用） */
  collect(){
    const self = {}, mutual = {}, z = {}, cz = {};
    const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
    this.segs.forEach(s => {
      const ys = s.items.map(it => it.ym ? this.effUnit(it.ym, it) : "");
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
      '<span class="chip" draggable="true" data-y="' + esc(y) +
      '" data-from="' + from + '">' + esc(y) + "</span>";
    host.innerHTML = this.groups.map((g, gi) =>
      '<div class="gbox" data-g="' + gi + '" draggable="true">' +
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
    const tri = this.rowMode === "group";
    let html = '<div class="stats-line">韵段 ' + st.segCount +
      " 段 · 行列=韵部组 · 左下＝韵次 · 右上＝离合指数</div>";

    /* 主表：阶梯形双曲线（左下=韵次，右上=离合指数） */
    this.rowLines = this.rowLines || new Set();
    html += '<div class="mount-note" style="margin:0 0 6px">拖动行头「≡」上下交换韵步顺序（列随行同步）；右键行头＝加/去该行（及对应列）的细黑分隔线；右键数据格＝看该两韵通押的韵段。</div>';
    html += '<div style="overflow:auto;max-height:68vh"><table class="p3-mt"><thead><tr>' +
      "<th>韵部</th><th>字次</th>" +
      st.cols.map((c, ci) => "<th" + (this.rowLines.has(ci) ? ' class="p3-line-left"' : "") +
        ">" + esc(c.name) + "</th>").join("") +
      "</tr></thead><tbody>";
    st.rows.forEach((r, ri) => {
      const lt = this.rowLines.has(ri) ? " p3-line-top" : "";
      html += '<tr><th class="p3-rh' + lt + '" data-g="' + ri +
        '" title="按住 ≡ 上下拖动调顺序；右键＝加/去细黑分隔线">' +
        '<span class="p3-handle" title="按住上下拖动">≡</span>' + esc(r.name) + '</th>' +
        '<td class="p3-z' + lt + '">' + r.z + "</td>";
      r.cells.forEach((cell, ci) => {
        let cls = "p3-cell", style = "", text;
        if (this.rowLines.has(ri)) cls += " p3-line-top";
        if (this.rowLines.has(ci)) cls += " p3-line-left";
        if (tri && ci > ri){
          /* 右上三角：指数区。有数据按 50/90 三档；无互押＝红底横杠（同 I<50 红） */
          cls += " p3-i" + (ci === ri + 1 ? " p3-edge" : "");
          if (cell.O){ text = cell.I.toFixed(1); style = this.colorOf(cell.I); }
          else { text = "—"; style = "background:rgb(253,233,233);color:#8c2f22"; }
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
    html += "</tbody></table></div>";

    host.innerHTML = html;
  },

  /* ---------- 导出 ---------- */
  exportXlsx(){
    const st = this.stats;
    if (!st){ toast("先计算"); return; }
    const tri = this.rowMode === "group";
    const rows = [];
    rows.push(["韵离合指数表"]);
    rows.push(["韵部", "字次"].concat(st.cols.map(c => c.name)));
    st.rows.forEach((r, ri) => {
      const line = [r.name, r.z];
      r.cells.forEach((cell, ci) => {
        if (tri && ci > ri)
          line.push(cell.O
            ? { v: Math.round(cell.I * 10) / 10, bg: this.colorHex(cell.I) }
            : { v: "—", bg: "fde9e9" });
        else if (tri && ci === ri)
          line.push({ v: cell.value || "", bg: "eeffff" });
        else if (tri)
          line.push({ v: cell.value || 0, bg: cell.O ? this.colorHex(cell.I) : "fde9e9" });
        else
          line.push({ v: cell.value || 0, bg: this.colorHex(cell.I) });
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
    const lines = [];
    lines.push("韵离合指数表");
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
    g.fillText("韵离合指数表", W / 2, pad + 12);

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
      r.cells.forEach((cell, ci) => {
        const x = cellX(ci);
        let bg, text, fg = "#2c2a25";
        if (ci > ri){
          bg = cell.O ? cssColor(cell.I) : "rgb(253,233,233)";
          text = cell.O ? cell.I.toFixed(1) : "—";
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
  deps: ["中古韵字判定表.csv", "中古音韵地位表.csv", "异体字表.csv", "简繁词组.csv"],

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
      '<div id="p3-seglist"></div>' +
      '<div class="btn-row" style="margin-top:8px">' +
      '<button id="p3-reset-read">一键恢复默认（读音）</button>' +
      '<button id="p3-reset-grp">一键恢复默认（分组）</button>' +
      "</div>";
    el.appendChild(segp);

    const calc = document.createElement("div");
    calc.className = "panel";
    calc.innerHTML =
      "<h3>三、计算口径</h3>" +
      '<div class="opt-row">' +
      "<span>方法口径：</span>" +
      '<label><input type="radio" name="p3-method" value="trad" checked> 传统法（朱晓农）</label>' +
      '<label><input type="radio" name="p3-method" value="msoeg"> msoeg 法（按 Excel 公式）</label>' +
      "</div>" +
      '<div class="opt-row" style="margin-top:8px">' +
      "<span>统计口径：</span>" +
      '<label><input type="radio" name="p3-unit" value="yunci" checked> 仅相邻两韵脚相押</label>' +
      '<label><input type="radio" name="p3-unit" value="yunzu"> 段内任意两韵脚相押</label>' +
      "</div>" +
      '<div class="opt-row" style="margin-top:8px">' +
      "<span>韵部分组口径：</span>" +
      '<label><input type="radio" name="p3-gmode" value="cq" checked> 按切韵韵母组分组</label>' +
      "</div>" +
      '<div id="p3-groupbox">' +
      '<div class="ds-head" style="margin-top:12px">韵部分组 <span class="tag tag-plan">拖动韵母到分组框；拖动组框可调顺序；每组＝矩阵的一列</span></div>' +
      '<div class="btn-row">' +
      '<button id="p3-g-add">添加组</button>' +
      '<button id="p3-g-reset">重置分组</button>' +
      '<button id="p3-g-yun">一键按韵+等分组</button>' +
      '<button id="p3-g-shed">一键按摄+等分组</button>' +
      '<button id="p3-g-shed2">一键按摄+等分组（江宕/止蟹/梗曾合并）</button>' +
      '<span class="mount-note" style="margin:0">未分组的韵母不参与统计</span>' +
      "</div>" +
      '<div class="yg-wrap" id="p3-groups"></div>' +
      '<div class="ds-head" style="margin-top:14px">韵母池（拖入上方分组框）</div>' +
      '<div class="yg-wrap" id="p3-pool"></div>' +
      '<div class="opt-row" style="margin-top:10px">' +
      '<label><input type="checkbox" id="p3-zhuang"> 庄组一律归二等（勾选后可能出现「陽二」这类韵）</label>' +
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
    calc.querySelector("#p3-calc").addEventListener("click", () => P3.compute());
    calc.querySelectorAll('input[name="p3-gmode"]').forEach(r =>
      r.addEventListener("change", ev => {
        const box = document.getElementById("p3-groupbox");
        if (box) box.style.display = ev.target.value === "cq" ? "" : "none";
      }));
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
        P3.groups.splice(gi, 1);
        P3.syncPool();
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
    }

    P3.renderPool();
    P3.renderSegs();
    P3.renderMatrix();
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
