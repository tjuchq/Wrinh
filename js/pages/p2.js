"use strict";
/* ================================================================
 * js/pages/p2.js —— 页2 · 韵脚力导向图（v8）
 * ----------------------------------------------------------------
 * 机理（参照力导向图通用定义与用户参考图）：
 *   - 模拟节点间引力（边=弹簧，相押次数越多越强、越短）与斥力，
 *     稳定后绘制；连线长度/角度不承载变量；
 *   - 节点 = 韵脚字（纯文字、无边框无底色），两种尺寸模式可切换；
 *   - 画布长宽可自定义（宽 0 = 自动铺满面板）。
 *
 * v8：① 韵母归一（恢复韵目制，仅東一三/庚二三/麻二三/歌一三带切韵等）；
 *   ② 导出改真 .xlsx（零依赖 zip+OOXML）；③ 单字改色=图内单击选字或手动输入，
 *   繁简/异体都认；④ 双击节点显示包含该字的韵段。
 * v7：
 *   - 韵母细化到「韻+等」：东一/东三、庚二/庚三、麻二/麻三视为不同韵母；
 *     节点自带 n.ym（页1读音直取/粘贴标识「字[韻+等+聲]」解析/判定表回查）；
 *   - 韵母池/一键按摄：摄→韵目按 TshetUinh 韻到攝（内置）；
 *   - 单字改色 = 改组（manualGroup）：聚类着色改聚类信息（跟随参照字所在组）、
 *     韵母组着色改韵母组；着色与导出都按改后的为准；不着色时不可改；
 *   - 导出按着色模式：聚类=组号（改后的）；韵母组=韵部/摄/韵母/韵母组；
 *     不着色=不含分组与韵母相关信息；
 *   - 数据：页1结果（遵循页1筛选，带选定读音的韵母）/粘贴/导入 TXT。
 * 已知行为：两两连接为近完全图，割点少，聚类可能分不足目标组数（保留不改）。
 * ================================================================ */
const P2Graph = {
  nodes: [], links: [],
  colorMap: {}, groupColors: {},
  manualColors: {},                // 单字手动改色（v6）：key -> css 颜色；重建图形后仍生效
  manualYm: {},                    // 未赋韵母人工指定：key -> 韵母（重建后仍生效）
  manualGroup: { cluster: {}, yunmu: {} },  // v7 单字改组：
                                   //   cluster: key -> 参照字key（跟随其所在组）
                                   //   yunmu:   key -> 韵母组名（直接指定组）
  manualNames: {},                 // v9 聚类组名（组首字key -> 自定义名）
  src: "p1",                       // p1 | paste | csv（当前图形来源）
  EXAMPLE2: "示例/力导向韵段.txt",  // 示例韵段（默认数据）
  manual: false,                   // 用户手动选过来源后，数据热更新不再自动覆盖
  colorMode: "none",               // none=不着色(默认) | cluster=按聚类 | yunmugroup=按切韵韵母 | yin=按拟音
  yinEra: "切韵",                  // 按拟音着色：切韵|盛唐|韵图|北宋|金蒙
  xifen: false,                    // 韵母细分：最小标签按「介音+韵母」拆（2026-12-16）
  fhk: false,                      // 分开合口：切韵口径下小标签加 开/合 后缀（2026-12-16）
  mergeSame: false,                // 同字异音合并为同一字（默认分字）
  k: 5,                            // 聚类数（着色/导出分组用，球形 k-means）
  linkMode: "seq",                 // seq=顺次连接（默认） | pair=两两连接
  size: { w: 0, h: 800 },          // 画布尺寸（w=0 表示自动铺满面板）
  mode: "uniform",                 // "uniform"=所有字等大（v9 默认） | "freq"=频率高者大
  fontScale: 1,                    // v9 字号整体缩放系数（两种字体模式下都可用）
  alpha: 0, raf: 0,
  view: { x: 0, y: 0, k: 1 },
  drag: null,
  SPRING: 0.5,                     // 平方弹簧系数：F = 0.5 × w × (d-rest)²/100（伸长越多拉力越强，量级压制斥力）
  G: 2500,                         // 斥力基数：斥力 = 倍数 × G / d²（近强远弱；已按"除10"量级标定）
  repelRatio: 5,                   // 斥力/引力倍数（默认随连接算法：顺次=5，两两=1）
  RATIO_DEF: { seq: 5, pair: 1 },      // 各连接算法的默认倍数
  RATIO_RANGE: { seq: [0, 100], pair: [0, 20] },  // 各连接算法的倍数范围
  NONLINK_BOOST: 3,                // 同岛未连接节点对的排斥倍数（防叠字）
  ISLAND_SEP: 260,                 // 异岛"已分隔"阈值（px）：达到后仅保留弱排斥
  ISLAND_PUSH: 6,                  // 异岛未达分隔阈值时的优先强排斥倍数
  DIFF_SCALE: 0.2,                 // 异岛已分隔后的排斥缩放（团间不相互推挤）
  MAX_REST: 70,                    // 线段静息长度上限（平均边长不能太长）

  /* ---------- 画布与尺寸 ---------- */
  bind(canvas){
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.applyResize = () => {
      const dpr = window.devicePixelRatio || 1;
      const wrap = canvas.parentNode;
      const w = this.size.w > 0 ? this.size.w
        : Math.max(320, wrap.clientWidth - 2);
      const h = Math.max(240, this.size.h || 800);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      this.dpr = dpr;
      this.w = w; this.h = h;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.cx = w / 2;
      this.cy = h / 2;
      this.wake();
    };
    window.addEventListener("resize", this.applyResize);
    if (typeof ResizeObserver !== "undefined"){
      this.ro = new ResizeObserver(() => this.applyResize());
      this.ro.observe(canvas.parentNode);
    }
    this.applyResize();
    this.bindEvents();
  },

  applySize(w, h){
    this.size = { w: Math.max(0, w || 0), h: Math.max(240, h || 800) };
    this.applyResize();
  },

  /* ---------- 节点/边构建 ----------
   * segs: [ [ {ch, val}, ... ], ... ]  val=该字本次读音的判定值（可空）
   * keyOf: 默认 字+判定值（同字异音=不同节点）；勾选合并后按字面。 */
  keyOf(ch, val){
    return (this.mergeSame || !val) ? ch : ch + "·" + val;
  },

  /* v8 韵母归一：恢复韵目制——仅多等韵 東(一三)/庚(二三)/麻(二三)/歌(一三)
     带切韵等（東一/東三、庚二/庚三、麻二/麻三、歌一/歌三），其余只按韵目。
     用户 2026-10-19 指定（全韻+等版视觉过乱）。 */
  NORM_YM_DENG: { 東: "一三", 庚: "二三", 麻: "二三", 歌: "一三" },
  normYm(ym){
    if (!ym) return "";
    const y = ym[0];
    let deng = ym.slice(1);
    if (y === "麻" && deng === "四") deng = "三";   // 用户指定：爹的麻四视同麻三
    const allow = this.NORM_YM_DENG[y];
    if (!allow) return y;                       // 非多等韵：只按韵目
    return (deng && allow.includes(deng)) ? y + deng : y + (deng || "");
  },

  /* 「韻+等+聲」韵母标识解析（页1多音字标识 思[之三平] 的括号内容）：
     之三平 → {ym:之, tone:平}（ym 经 normYm 归一，仅東庚麻歌带等）；
     兼容旧式「之平」；不是该格式返回 null */
  parseCompact(v){
    const s = (v || "").replace(/\s+/g, "");
    if (s.length === 3 && "平上去入".indexOf(s[2]) >= 0 &&
        "一二三四".indexOf(s[1]) >= 0 && /[\u3400-\u9fff]/.test(s[0]))
      return { ym: this.normYm(s[0] + s[1]), tone: s[2] };
    if (s.length === 2 && "平上去入".indexOf(s[1]) >= 0 &&
        /[\u3400-\u9fff]/.test(s[0]))
      return { ym: this.normYm(s[0]), tone: s[1] };
    return null;
  },

  buildFromSegs(segs, meta){
    const pair = new Map();
    const ymByKey = {};   // key -> 韵母（着色/导出用；同 key 多段以首见为准）
    this._hueSeed = Math.random() * 360;   // v9：重新生成图形换一组色相
    this.segsData = segs;   // v8：原始韵段（双击节点显示含该字的韵段用）
    this.segsMeta = meta || segs.map((_, i) => ({ idx: i }));   // v10 段元数据（回写定位）
    let used = 0;
    for (const seg of segs){
      /* 段内去重（同一位置重复出现的同音字只算一次），保持出现顺序 */
      const seq = [];
      const seen = new Set();
      for (const it of seg){
        const key = this.keyOf(it.ch, it.val);
        if (seen.has(key)) continue;
        seen.add(key);
        /* 韵目解析优先级（v9d）：页1提供 → 完整标识「麻三上/之平」解析 →
           单韵目字（旧式）→ 判定值回查 → 字首韵母 */
        let ym = it.ym || "";
        if (!ym && it.val){
          const pc = this.parseCompact(it.val);
          if (pc) ym = pc.ym;                      // 完整标识（含等）
          else if (/[\u3400-\u9fff]/.test(it.val[0])) ym = it.val[0];
          else {
            const y2 = this.yunmu2 ? this.yunmu2[it.ch + "·" + it.val] : "";
            if (y2) ym = y2;
          }
        }
        if (!ym && this.yunmu1){
          const y1 = this.yunmu1[it.ch];
          if (y1) ym = y1;
        }
        ym = this.normYm(ym);   // v8 归一：仅東庚麻歌带等
        if (!(key in ymByKey) && ym) ymByKey[key] = ym;
        seq.push({ key, ch: it.ch, val: it.val || "", ym });
      }
      if (seq.length < 2) continue;
      used++;
      const idx = this.linkMode === "pair"
        ? [...seq.keys()]
        : null;
      const linksOf = this.linkMode === "pair"
        ? (a, b) => true
        : (a, b) => b === a + 1;               // 顺次：只连相邻
      for (let a = 0; a < seq.length; a++){
        for (let b = a + 1; b < seq.length; b++){
          if (!linksOf(a, b)) continue;
          const ka = seq[a].key + "\t" + seq[b].key;
          pair.set(ka, (pair.get(ka) || 0) + 1);
        }
      }
    }
    if (!pair.size){
      toast("没有可用的韵段（每段至少两个不同节点，当前算法：" +
        (this.linkMode === "seq" ? "顺次连接" : "两两连接") + "）");
      return false;
    }
    this.nodes = [];
    this.links = [];
    const byKey = {};
    const nodeOf = (key, ch, val) => {
      if (!byKey[key]){
        const n = { key, ch, val, ym: ymByKey[key] || "",
                    x: 0, y: 0, vx: 0, vy: 0,
                    freq: 0, fs: 20, fixed: false };
        byKey[key] = n;
        this.nodes.push(n);
      }
      return byKey[key];
    };
    pair.forEach((w, key) => {
      const parts = key.split("\t");
      const na = nodeOf(parts[0], parts[0].split("·")[0], parts[0].split("·")[1] || "");
      const nb = nodeOf(parts[1], parts[1].split("·")[0], parts[1].split("·")[1] || "");
      na.freq += w;
      nb.freq += w;
      this.links.push({ a: na, b: nb, w });
    });
    this.finalize();
    toast("已按 " + used + " 个韵段生成：" + this.nodes.length + " 节点 · " +
          this.links.length + " 边（" +
          (this.linkMode === "seq" ? "顺次连接" : "两两连接") +
          (this.mergeSame ? " · 同字异音合并" : " · 同字异音分字") + "）");
    return true;
  },

  /* 来源1（推荐）：页1当前处理结果（含读音）。
     v6：走 P1.exportSegs()——自动遵循页1筛选（显示=导出），
     多音字带选定读音的韵目，页2着色/分组可直接用 */
  buildFromP1(){
    if (typeof P1 === "undefined" || !P1.state || !P1.state.results ||
        !P1.state.results.length){
      toast("页1还没有处理结果：请先到页1「开始处理」");
      return false;
    }
    this.src = "p1";
    const segs = P1.exportSegs();
    if (!segs.length){
      toast("页1当前筛选下没有韵段（可到页1把筛选改回「全部」）");
      return false;
    }
    return this.buildFromSegs(segs, P1.exportSegsMeta());
  },

  /* 来源2：粘贴文本 → 每行一个韵段（带制表符取最后一列） */
  segmentsFromText(text){
    const segs = [];
    for (const raw of text.split(/\r\n|\r|\n/)){
      const line = raw.trim();
      if (!line) continue;
      const parts = line.split("\t");
      segs.push(parts[parts.length - 1]);
    }
    return segs;
  },

  buildFromPaste(){
    const text = document.getElementById("p2-paste").value;
    if (!text.trim()){ toast("请先粘贴韵段（每行一个韵段）"); return false; }
    this.src = "paste";
    const segs = this.segmentsFromText(text).map(line => this.parseLineTokens(line));
    this.applySegContext(segs);   // 跟韵段：多音字按页1 同一套打分取默认读音
    return this.buildFromSegs(segs);
  },

  /* 跟韵段（与页1 同一算法）：无读音标识的多音字按段内环境打分——
     主分先保整段同声同摄，同分先比常见音（+0.6）再比段内主流声调（+0.2）（utils.segScoreOf） */
  applySegContext(segs){
    if (typeof P1 === "undefined" || !P1.judgeChar) return;
    segs.forEach(seg => {
      const info = seg.map(it => {
        let cands = ((P1.judgeChar(it.ch).candidates) || []).filter(c => c.s);
        if (!cands.length){
          /* 简繁/异体回退（与本页图形匹配同源）；空标识的占位候选不要 */
          const seen = new Set();
          for (const t of this.matchChars(it.ch)){
            ((P1.judgeChar(t).candidates) || []).forEach(c => {
              if (c.s && !seen.has(c.s)){ seen.add(c.s); cands.push(c); }
            });
          }
        }
        if (it.pos){
          const hit = cands.find(c => c.s === it.pos) || null;
          if (hit){
            it.val = this.sToMark(hit.s);
            return { it, cands, chosen: hit, fixed: true };
          }
        }
        if (it.val){
          if (parseStatus(it.val)){
            const hit = cands.find(c => c.s === it.val) || null;
            if (hit){
              it.val = this.sToMark(hit.s);
              return { it, cands, chosen: hit, fixed: true };
            }
          }
          const hit = cands.find(c => this.sToMark(c.s) === it.val) || null;
          return { it, cands, chosen: hit, fixed: true };
        }
        return { it, cands, chosen: cands[0] || null, fixed: false };
      });
      const cnt = {}, rcnt = {}, scnt = {}, tcnt = {};
      info.forEach(x => {
        const c = x.chosen; if (!c) return;
        if (c.v) cnt[c.v] = (cnt[c.v] || 0) + 1;
        if (c.yunmu) rcnt[c.yunmu] = (rcnt[c.yunmu] || 0) + 1;
        if (c.she) scnt[c.she] = (scnt[c.she] || 0) + 1;
        const td = c.tone || segToneOf(c.s);
        if (td) tcnt[td] = (tcnt[td] || 0) + 1;
      });
      info.forEach(x => {
        const c = x.chosen; if (!c) return;
        cnt[c.v] = Math.max(0, (cnt[c.v] || 0) - 1);
        rcnt[c.yunmu] = Math.max(0, (rcnt[c.yunmu] || 0) - 1);
        scnt[c.she] = Math.max(0, (scnt[c.she] || 0) - 1);
        const selfTone = c.tone || segToneOf(c.s);
        if (selfTone) tcnt[selfTone] = Math.max(0, (tcnt[selfTone] || 0) - 1);
        if (!x.fixed && x.cands.length > 1){
          const cp = (typeof P1 !== "undefined" && P1.commonReading)
            ? P1.commonReading(x.it.ch) : "";
          const ctx = { cnt: cnt, rcnt: rcnt, scnt: scnt, tone: segToneMain(tcnt) };
          let best = x.cands[0], bs = -1;
          x.cands.forEach(cd => {
            const s = segScoreOf(cd.v, cd.yunmu || cd.ym || "", cd.she || "",
              cd.tone || segToneOf(cd.s), cd.s === cp, ctx);
            if (s > bs){ bs = s; best = cd; }
          });
          if (best && bs <= 0){
            const cc = x.cands.find(c2 => c2.s === cp);
            if (cc) best = cc;
          }
          if (best) x.it.val = this.sToMark(best.s);
        }
        if (!x.fixed && x.cands.length === 1){
          x.it.val = this.sToMark(x.cands[0].s);
        }
        cnt[c.v] = (cnt[c.v] || 0) + 1;
        rcnt[c.yunmu] = (rcnt[c.yunmu] || 0) + 1;
        scnt[c.she] = (scnt[c.she] || 0) + 1;
        if (selfTone) tcnt[selfTone] = (tcnt[selfTone] || 0) + 1;
      });
    });
  },

  /* 行 → [{ch, val}]：识别「字[判定值]」读音标识（页1复制输出带）；无标识 val="" */
  parseLineTokens(line){
    const out = [];
    const re = /([\u3400-\u9fff\uf900-\ufaff])(?:\[([^\[\]]*)\])?(?:\(([^()]*)\))?/g;
    let m;
    while ((m = re.exec(line))){
      out.push({ ch: m[1], val: m[2] || "", pos: m[3] || "" });
    }
    return out;
  },

  /* 来源3（已废弃共现表）：分组算法——球形 k-means（余弦距离），
     参考 MATLAB rhyme_network.m：kmeans(共现矩阵行向量, k, 'Distance','cosine','Replicates',5) */
  /* 分组：球形 k-means（余弦距离），支持任意节点子集（岛内细分用） */
  kmeansOn(subNodes, k){
    const N = subNodes;
    const n = N.length;
    if (k < 2 || n <= k) return N.map((_, i) => i + 1);
    const keySet = new Set(N.map(x => x.key));
    const idx = new Map(N.map((x, i) => [x.key, i]));
    const vec = N.map(() => new Map());
    this.links.forEach(L => {
      if (!keySet.has(L.a.key) || !keySet.has(L.b.key)) return;
      const i = idx.get(L.a.key), j = idx.get(L.b.key);
      vec[i].set(j, (vec[i].get(j) || 0) + L.w);
      vec[j].set(i, (vec[j].get(i) || 0) + L.w);
    });
    const dot = (a, b) => {
      const [x, y] = a.size < b.size ? [a, b] : [b, a];
      let s = 0;
      x.forEach((w, i) => { const w2 = y.get(i); if (w2) s += w * w2; });
      return s;
    };
    const norm = m => Math.sqrt(dot(m, m)) || 1e-12;
    const cosSim = (a, b) => dot(a, b) / (norm(a) * norm(b));

    let best = null, bestInertia = Infinity;
    for (let rep = 0; rep < 5; rep++){
      /* k-means++ 式选心 */
      const centers = [vec[Math.floor(Math.random() * n)]];
      while (centers.length < k){
        let pickIdx = -1, pickD = -1;
        for (let i = 0; i < n; i++){
          let d = 1;
          centers.forEach(c => { const s = cosSim(vec[i], c); if (1 - s < d) d = 1 - s; });
          if (d > pickD){ pickD = d; pickIdx = i; }
        }
        if (pickIdx < 0) break;
        centers.push(vec[pickIdx]);
      }
      let labels = new Array(n).fill(0), inertia = 0;
      for (let iter = 0; iter < 30; iter++){
        let changed = false;
        inertia = 0;
        for (let i = 0; i < n; i++){
          let bi = 0, bs = -2;
          centers.forEach((c, ci) => {
            const s = cosSim(vec[i], c);
            if (s > bs){ bs = s; bi = ci; }
          });
          inertia += 1 - bs;
          if (labels[i] !== bi) changed = true;
          labels[i] = bi;
        }
        const sums = centers.map(() => new Map());
        const cnts = centers.map(() => 0);
        labels.forEach((ci, i) => {
          vec[i].forEach((w, j) => sums[ci].set(j, (sums[ci].get(j) || 0) + w));
          cnts[ci]++;
        });
        for (let ci = 0; ci < k; ci++){
          if (cnts[ci] === 0){
            centers[ci] = vec[Math.floor(Math.random() * n)];
            continue;
          }
          const c = sums[ci], nm = norm(c);
          const normed = new Map();
          c.forEach((w, i) => normed.set(i, w / nm));
          centers[ci] = normed;
        }
        if (!changed) break;
      }
      if (inertia < bestInertia){ bestInertia = inertia; best = labels.slice(); }
    }
    return best.map(x => x + 1);
  },

  kmeansGroup(k){ return this.kmeansOn(this.nodes, k); },

  /* 连通分量：key -> 分量号（视觉岛，不相连的组各自成一岛） */
  components(){
    const adj = new Map();
    this.nodes.forEach(n => adj.set(n.key, []));
    this.links.forEach(L => {
      adj.get(L.a.key).push(L.b.key);
      adj.get(L.b.key).push(L.a.key);
    });
    const comp = new Map();
    let cid = 0;
    this.nodes.forEach(n => {
      if (comp.has(n.key)) return;
      cid++;
      const st = [n.key];
      comp.set(n.key, cid);
      while (st.length){
        const k = st.pop();
        adj.get(k).forEach(kk => {
          if (!comp.has(kk)){ comp.set(kk, cid); st.push(kk); }
        });
      }
    });
    return comp;
  },

  /* ---------- 分裂式分组：反复按割点分割 ----------
     用户描述：某点左侧连一群、右侧连一群，两群之间无连——找这种割点分割。
     每轮选「分割最平衡」的割点（移除后各块尽量大），割点自成一小组；
     重复直到组数达到设定值（聚类数）或无割点可分。 */
  visualGroups(){
    let groups = [];
    const comp = this.components();
    const members = {};
    this.nodes.forEach(n => {
      const c = comp.get(n.key);
      (members[c] = members[c] || []).push(n);
    });
    Object.keys(members).forEach(c => groups.push(members[c]));
    groups.sort((a, b) => b.length - a.length);

    const wadj = new Map();
    this.nodes.forEach(n => wadj.set(n.key, new Map()));
    this.links.forEach(L => {
      wadj.get(L.a.key).set(L.b.key, L.w);
      wadj.get(L.b.key).set(L.a.key, L.w);
    });

    const target = Math.max(1, Math.min(this.k, this.nodes.length));
    while (groups.length < target){
      /* 在所有组中寻找「割点分割最平衡」者：
         链式结构的割点移除后只会分出单字小块（得分低），
         大聚类的割点两侧都是成块的（得分高）——自动优先分割大聚类 */
      let best = null;
      for (let gi = 0; gi < groups.length; gi++){
        const g = groups[gi];
        if (g.length < 3) continue;
        const res = this.articulationSplit(g, wadj);
        if (!res) continue;
        const mn = Math.min(...res.map(p => p.length));
        const mx = Math.max(...res.map(p => p.length));
        const score = mn * 10000 + mx;
        if (!best || score > best.score) best = { gi, res, score, mn };
      }
      if (!best || best.mn < 2) break;         // 只剩链式割点（分出单字）→ 停止
      groups.splice(best.gi, 1);
      groups.push(...best.res);
    }
    groups.sort((a, b) => b.length - a.length);
    return groups;
  },

  /* 在 nodes 的子图上找割点并按最优割点分割。返回 null = 无割点。 */
  articulationSplit(nodes, wadj){
    const keySet = new Set(nodes.map(n => n.key));
    const idx = new Map(nodes.map((n, i) => [n.key, i]));
    const gadj = nodes.map(() => []);
    nodes.forEach((n, i) => {
      wadj.get(n.key).forEach((w, kk) => {
        if (keySet.has(kk)) gadj[i].push(idx.get(kk));
      });
    });
    /* Tarjan 割点（迭代式，防深递归） */
    const disc = new Array(nodes.length).fill(-1);
    const low = new Array(nodes.length).fill(0);
    const isArt = new Array(nodes.length).fill(false);
    let timer = 0;
    for (let root = 0; root < nodes.length; root++){
      if (disc[root] !== -1) continue;
      const st = [[root, -1, 0]];
      disc[root] = low[root] = timer++;
      let rootChildren = 0;
      while (st.length){
        const fr = st[st.length - 1];
        const u = fr[0];
        if (fr[2] < gadj[u].length){
          const v = gadj[u][fr[2]++];
          if (v === fr[1]) continue;
          if (disc[v] !== -1){ low[u] = Math.min(low[u], disc[v]); }
          else {
            if (u === root) rootChildren++;
            disc[v] = low[v] = timer++;
            st.push([v, u, 0]);
          }
        } else {
          st.pop();
          if (st.length){
            const p = fr[1];
            low[p] = Math.min(low[p], low[u]);
            if (p === root){
              if (rootChildren > 1) isArt[root] = true;
            } else if (low[u] >= disc[p]){
              isArt[p] = true;
            }
          }
        }
      }
    }
    const arts = [];
    for (let i = 0; i < nodes.length; i++) if (isArt[i]) arts.push(i);
    if (!arts.length) return null;
    /* 选割点：移除后各连通块尽量大（分割最平衡） */
    let best = null;
    for (const a of arts){
      const rest = nodes.filter((_, i) => i !== a);
      const rset = new Set(rest.map(n => n.key));
      const ridx = new Map(rest.map((n, i) => [n.key, i]));
      const radj = rest.map(() => []);
      rest.forEach((n, i) => {
        wadj.get(n.key).forEach((w, kk) => {
          if (rset.has(kk)) radj[i].push(ridx.get(kk));
        });
      });
      const comp = new Array(rest.length).fill(-1);
      let nc = 0;
      for (let i = 0; i < rest.length; i++){
        if (comp[i] !== -1) continue;
        nc++;
        const st = [i];
        comp[i] = nc;
        while (st.length){
          const u = st.pop();
          for (const v of radj[u]) if (comp[v] === -1){ comp[v] = nc; st.push(v); }
        }
      }
      const sizes = new Array(nc + 1).fill(0);
      rest.forEach((n, i) => sizes[comp[i]]++);
      const score = Math.min(...sizes.slice(1)) * 1000 + Math.max(...sizes.slice(1));
      if (!best || score > best.score) best = { a, rest, comp, nc, score, ridx };
    }
    if (!best) return null;
    /* 分量号 -> 节点数组（v6 修复：此前 byComp 未定义，割点分割会报错） */
    const byComp = {};
    best.rest.forEach((n, i) => {
      (byComp[best.comp[i]] = byComp[best.comp[i]] || []).push(n);
    });
    best.byComp = byComp;
    /* 割点不单独成组：随连接更强的一侧（边权和） */
    const akey = nodes[best.a].key;
    const wTo = new Array(best.nc + 1).fill(0);
    wadj.get(akey).forEach((w, kk) => {
      const ri = best.ridx.get(kk);
      if (ri !== undefined) wTo[best.comp[ri]] += w;
    });
    let home = 1;
    for (let c = 2; c <= best.nc; c++)
      if (wTo[c] > wTo[home]) home = c;
    const out = [];
    for (let c = 1; c <= best.nc; c++){
      const piece = best.byComp[c] || [];
      if (c === home) piece.push(nodes[best.a]);   // 割点并入强侧
      if (piece.length) out.push(piece);
    }
    return out;
  },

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
    document.getElementById("p2-paste").value = text;
    toast("已导入 " + file.name + "（" + enc + "），点击「生成图形」");
  },

  /* ---- 示例韵段（默认数据）：载入并直接绘制 ---- */
  async loadExample(build){
    try{
      const text = await fetchText(this.EXAMPLE2);
      document.getElementById("p2-paste").value = text;   // 同步填入粘贴框，便于手动重生成
      if (build){
        this.buildFromPaste();   // 统一走粘贴通道（内部完成 字→{ch,val} 映射）
      }
    }catch(e){
      if (build) toast("示例韵段载入失败：" + humanFetchError(e));
    }
  },

  /* ---- 导出：图片（白底 PNG）与力关联数据（Excel 双表） ---- */
  exportPNG(){
    if (!this.nodes.length){ toast("当前没有图形数据"); return; }
    const c = document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const cx = c.getContext("2d");
    cx.fillStyle = "#ffffff";
    cx.fillRect(0, 0, c.width, c.height);
    cx.drawImage(this.canvas, 0, 0);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = "韵脚力导向图_" + stamp() + ".png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast("已导出图片（PNG，白底）");
  },

  /* 力关联数据导出（v8 改 .xlsx；按着色模式区分）：
     - 按聚类：节点表含 聚类组/组大小（单字改组后的结果）；
     - 按韵母组：节点表含 韵部(韻)/攝/韵母/韵母组（含单字改组），无聚类信息；
     - 不着色：无分组/韵母相关信息；
     连接明细表恒有。 */
  exportData(){
    if (!this.nodes.length){ toast("当前没有图形数据"); return; }
    const adj = new Map();
    this.nodes.forEach(n => adj.set(n.key, []));
    this.links.forEach(L => {
      adj.get(L.a.key).push({ n: L.b, w: L.w });
      adj.get(L.b.key).push({ n: L.a, w: L.w });
    });
    const disp = n => (n.val ? n.ch + "〔" + n.val + "〕" : n.ch);
    const nbOf = n => adj.get(n.key).slice().sort((a, b) => b.w - a.w)
      .map(e => disp(e.n) + ":" + e.w).join("、");

    let nodeRows, sheetName;
    if (this.colorMode === "cluster"){
      /* 聚类：割点分割 + 手动挪组后的分组 */
      const groups = this.clusterGroups();
      const gOf = new Map();
      groups.forEach((g, gi) => g.forEach(n => gOf.set(n.key, gi)));
      sheetName = "节点分组";
      nodeRows = [["字", "读音", "韵母", "聚类组", "组大小", "频率",
        "直接相连（字:次数）"]];
      [...this.nodes].sort((a, b) =>
        (gOf.get(a.key) - gOf.get(b.key)) || (b.freq - a.freq)).forEach(n => {
        nodeRows.push([disp(n), n.val || "", this.yunmuOf(n),
          gOf.get(n.key) + 1, groups[gOf.get(n.key)].length, n.freq, nbOf(n)]);
      });
    } else if (this.colorMode === "yunmugroup" || this.colorMode === "yin"){
      /* 韵母组：韵部(韻)/攝/韵母/韵母组（含单字改组），无聚类信息 */
      if (!this.yunmu1) this.buildYunmuMap();
      if (!this.yunmuGroups) this.buildYunmuGroups();
      const gOf = this._yunmuGOf || (() => {
        const t = {};
        this.yunmuGroups.forEach((g, gi) => g.items.forEach(y => { t[y] = gi; }));
        return t;
      })();
      const grpName = n => {
        const man = this.manualGroup.yunmu[n.key];
        if (man !== undefined &&
            this.yunmuGroups.some(g => g.name === man)) return man;
        const y = this.yunmuOf(n);
        return (y && gOf[y] !== undefined &&
                this.yunmuGroups[gOf[y]]) ? this.yunmuGroups[gOf[y]].name : "（未分组）";
      };
      sheetName = "节点分组";
      nodeRows = [["字", "读音", "韵部", "摄", "韵母", "韵母组", "频率",
        "直接相连（字:次数）"]];
      [...this.nodes].sort((a, b) =>
        (grpName(a) < grpName(b) ? -1 : grpName(a) > grpName(b) ? 1 : 0) ||
        (b.freq - a.freq)).forEach(n => {
        const y = this.yunmuOf(n);
        nodeRows.push([disp(n), n.val || "", y ? y[0] : "",
          y ? this.sheOfYunmu(y) : "", y, grpName(n), n.freq, nbOf(n)]);
      });
    } else {
      /* 不着色：不含分组/韵母相关信息 */
      sheetName = "节点表";
      nodeRows = [["字", "读音", "频率", "直接相连（字:次数）"]];
      [...this.nodes].sort((a, b) => b.freq - a.freq).forEach(n => {
        nodeRows.push([disp(n), n.val || "", n.freq, nbOf(n)]);
      });
    }
    const linkRows = [["字A", "字B", "相押次数"]];
    this.links.slice().sort((a, b) => b.w - a.w).forEach(L => {
      linkRows.push([disp(L.a), disp(L.b), L.w]);
    });
    downloadFile("力关联数据_" + stamp() + ".xlsx",
      makeXlsx([{ name: sheetName, rows: nodeRows },
                { name: "连接明细", rows: linkRows }]));
    toast("已导出关联数据（.xlsx；" +
      (this.colorMode === "cluster" ? "聚类分组" :
       this.colorMode === "yunmugroup" || this.colorMode === "yin" ? "韵部与韵母组" : "节点表") +
      " + 连接明细）");
  },

  /* ---------- 离散取色（v10）：OKLCH 感知均匀空间贪心分配 ----------
     第 1 色随机起始（_hueSeed，重新生成图形时重置→颜色不固定）；
     色相上逐度扫描取「与已用色最小角距」最大者（OKLCH 色相符合人眼感知，
     比 HSV 均匀）；明度/彩度按序交替增加第二维区分；
     色相挤满（最小角距 < 40°）后改为明度交替为主。输出 sRGB。 */
  disperseColors(n){
    if (this._hueSeed === undefined) this._hueSeed = Math.random() * 360;
    const pts = [{ L: 0.58, C: 0.13, H: ((this._hueSeed % 360) + 360) % 360 }];
    const LC = [[0.58, 0.13], [0.70, 0.11], [0.46, 0.12]];   // 明度/彩度交替序列
    while (pts.length < n){
      let best = 0, bestD = -1;
      for (let h = 0; h < 360; h++){
        let d = 360;
        for (const p of pts){
          const dh = Math.abs(p.H - h);
          d = Math.min(d, dh, 360 - dh);
        }
        if (d > bestD){ bestD = d; best = h; }
      }
      const i = pts.length;
      const [L, C] = (bestD < 40) ? LC[i % 3] : LC[0];   // 挤满后靠明度区分
      pts.push({ L, C, H: best });
    }
    return pts.slice(0, Math.max(1, n)).map(p => this.oklchToCss(p.L, p.C, p.H));
  },

  /* OKLCH → sRGB css()（Björn Ottosson 标准转换矩阵；超界裁剪） */
  oklchToCss(L, C, H){
    const rad = H * Math.PI / 180;
    const a = C * Math.cos(rad), b = C * Math.sin(rad);
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
    const lin = [
      +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    ];
    const gam = c => {
      c = Math.min(1, Math.max(0, c));
      return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255);
    };
    return "rgb(" + gam(lin[0]) + "," + gam(lin[1]) + "," + gam(lin[2]) + ")";
  },

  /* 节点的切韵韵目：节点自带（页1读音/粘贴标识解析所得）优先，
     回退判定表映射（分字用 字·判定值，合并用 字首韵） */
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
    this._huByPos = m;
    return m;
  },
  /* 分开合口后的标签 → 基础韵母 */
  cqBaseOf(u){
    const t = String(u || "");
    if (this.fhk && t.length >= 2 && /[开合]$/.test(t)){
      const b = t.slice(0, -1);
      if ((this.yunmuOrder || []).indexOf(b) >= 0) return b;
    }
    return t;
  },
  yunmuOf(n){
    if (this.colorMode === "yin") return this.yinSymOf(n);
    const b = (this.manualYm && this.manualYm[n.key]) || n.ym ||
      (this.yunmu1 ? this.yunmu1[n.ch] : "") ||
      (!this.mergeSame && this.yunmu2 ? this.yunmu2[n.key] : "") || "";
    if (!this.fhk || !b) return b;
    const st = this.yinStatusOf(n);
    const hu = (st && this.huByPosMap()[st]) || "";
    return b + (hu === "合" ? "合" : (hu === "開" ? "开" : ""));
  },

  /* 按拟音着色：字(+读音标记/判定值) → 该时代韵母（去声调） */
  buildYinYm(){
    const era = this.yinEra || "切韵";
    const yt = DataHub.get("中古拟音表.csv");
    const em = new Map();
    ((yt && yt.objects) || []).forEach(o => em.set(o["字"] + "|" + o["音韻地位"], o));
    const jd = DataHub.get("中古韵字判定表.csv");
    const m1 = {}, m2 = {}, m3 = {}, stByMark = {}, stFirst = {};
    const c1 = {}, c2 = {}, c3 = {}, mdPos = {}, mdByCombo = {}, cUnit = {}, unitCombos = {};
    ((jd && jd.objects) || []).forEach(o => {
      const ch = o["字"]; if (!ch) return;
      const y = em.get(ch + "|" + o["音韻地位"]);
      let v = y ? (y[era + "韵母"] || "") : "";
      v = v.split(" / ")[0].replace(/（[^）]*）/g, "");   // 两读统一取前者（去括号/地名）
      v = v.replace(/[˥˦˧˨˩]+/g, "");
      if (era === "切韵") v = v.replace(/[ʔh]$/, "");
      if (!v) return;
      if (!(ch in m1)) m1[ch] = v;
      const k2 = ch + "·" + (o["判定值"] || "");
      if (!(k2 in m2)) m2[k2] = v;
      /* 读音标记（頁1 sToMark 同规则，如「東一平」「唐平」）→ 的精确回查 */
      const st = o["音韻地位"] || "";
      const mk = this.sToMark(st);
      if (mk){
        const k3 = ch + "·" + mk;
        if (!(k3 in m3)) m3[k3] = v;
        if (!(k3 in stByMark)) stByMark[k3] = st;
      }
      if (!(ch in stFirst)) stFirst[ch] = st;
      /* 韵母细分：介音+韵母 → 组合标签；同 key 只记第一条 */
      const md = y ? String(y[era + "介音"] || "").trim() : "";
      const cmb = yinComboLabel(md, v);
      if (!(ch in c1)) c1[ch] = cmb;
      if (!(k2 in c2)) c2[k2] = cmb;
      if (mk && !((ch + "·" + mk) in c3)) c3[ch + "·" + mk] = cmb;
      if (!(ch + "|" + st in mdPos)) mdPos[ch + "|" + st] = md;
      if (cmb && !(cmb in cUnit)){
        cUnit[cmb] = v;
        mdByCombo[cmb] = md;
        (unitCombos[v] = unitCombos[v] || []).push(cmb);
      }
    });
    this.yinYm1 = m1; this.yinYm2 = m2; this.yinYm3 = m3; this.yinYmEra = era;
    this.yinCombo = { c1, c2, c3, mdPos, mdByCombo, cUnit, unitCombos };
    this.yinEm = em; this.yinStByMark = stByMark; this.yinStFirst = stFirst;
  },
  /* 双读变体选择表：页2/页3 共用，独立于页1（页1 只管音韻地位）；键=字|音韻地位|时代 */
  pickStore(){
    const g = (typeof globalThis !== "undefined") ? globalThis : window;
    g.__YIN_PICKS__ = g.__YIN_PICKS__ || {};
    return g.__YIN_PICKS__;
  },
  /* 变体选择改动后，让页3 立即重绘（不经过页1） */
  syncPickToP3(){
    if (typeof P3 !== "undefined" && P3.segs && P3.segs.length){
      try{ P3.refreshAfterPick(); }catch(e){ /* 页3 未就绪时忽略 */ }
    }
  },
  /* 确保当前时代的拟音索引就绪（改读音菜单/变体查询用） */
  ensureYin(){
    const era = this.yinEra || "切韵";
    if (!this.yinEm || this.yinYmEra !== era) this.buildYinYm();
  },
  /* 节点当前读音对应的音韻地位（读音标记 → 该字首条） */
  yinStatusOf(n){
    if (!n) return "";
    this.ensureYin();
    if (n.val && this.yinStByMark && this.yinStByMark[n.ch + "·" + n.val])
      return this.yinStByMark[n.ch + "·" + n.val];
    return (this.yinStFirst && this.yinStFirst[n.ch]) || "";
  },
  /* 某读音在所选时代的全部拟音（全串，含声调；地名以空格显示；用于改读音菜单） */
  yinVariantRaw(ch, status){
    this.ensureYin();
    const era = this.yinEra || "切韵";
    const row = this.yinEm && this.yinEm.get(ch + "|" + status);
    const raw = row ? (row[era + "拟音"] || "") : "";
    if (!raw) return [];
    return raw.split(" / ").map(s => s.replace(/（([^）]*)）/g, " $1").trim());
  },
  /* 某读音的指定变体 → 去声调韵母（与默认「前者」同口径） */
  yinPickValue(ch, status, k){
    this.ensureYin();
    const era = this.yinEra || "切韵";
    const row = this.yinEm && this.yinEm.get(ch + "|" + status);
    if (!row) return "";
    const parts = (row[era + "韵母"] || "").split(" / ");
    let v = parts[k] || parts[0] || "";
    v = v.replace(/（[^）]*）/g, "").replace(/[˥˦˧˨˩]+/g, "");
    if (era === "切韵") v = v.replace(/[ʔh]$/, "");
    return v;
  },
  /* 细分符号：节点在该时代的「介音+韵母」组合（未细分时同韵母） */
  yinSymOf(n){
    if (!this.xifen) return this.yinYmOf(n);
    this.ensureYin();
    const era = this.yinEra || "切韵";
    const st = this.yinStatusOf(n);
    const c = this.yinCombo || {};
    if (st){
      const pick = this.pickStore()[n.ch + "|" + st + "|" + era];
      if (pick != null){
        const pv = this.yinPickValue(n.ch, st, pick);
        if (pv) return yinComboLabel((c.mdPos && c.mdPos[n.ch + "|" + st]) || "", pv);
      }
    }
    return (c.c2 && (c.c2[n.key] || c.c3[n.key] || c.c1[n.ch])) || this.yinYmOf(n);
  },
  yinYmOf(n){
    const era = this.yinEra || "切韵";
    if (this.yinYmEra !== era || !this.yinYm2) this.buildYinYm();
    const st = this.yinStatusOf(n);
    if (st){
      const pick = this.pickStore()[n.ch + "|" + st + "|" + era];
      if (pick != null){
        const pv = this.yinPickValue(n.ch, st, pick);
        if (pv) return pv;
      }
    }
    return this.yinYm2[n.key] || this.yinYm3[n.key] || this.yinYm1[n.ch] || "";
  },
  /* 拟音/拉丁系取值用 P5 同款衬线 IPA 字体（.yin）；中文韵目/摄名不加 */
  ipaCls(s){
    return /^[\u3400-\u9fff]/.test(s || "") ? "" : " yin";
  },
  /* 细分符号（组合标签）→ 韵母；未细分或未收录时原样返回 */
  symUnit(sym){
    if (!this.xifen || !sym) return sym;
    this.ensureYin();
    return (this.yinCombo && this.yinCombo.cUnit[sym]) || sym;
  },
  /* 介音排序（同韵母内） */
  medialRank(md){
    const order = ["CV", "CɹV", "CjV", "CʲV", "CˠV", "CwV", "CəV", "CɹwV", "CʲwV", "CˠwV",
                   "CɥV", "CwVˤ", "CəVˤ", "CəwVˤ", "CVˤ"];
    const i = order.indexOf(md);
    return i < 0 ? 99 : i;
  },
  /* 拟音模式一键分组：当前图形涉及的每个拟音韵母各成一组（可再拖拽合并） */
  presetYinGroups(){
    if (!this.yinYm2) this.buildYinYm();
    if (this.xifen){
      /* 韵母细分：组名仍按韵母，组内是该韵母在用的组合标签 */
      const used = new Set();
      this.nodes.forEach(n => { const s2 = this.yinSymOf(n); if (s2) used.add(s2); });
      this.ensureYin();
      const uc = (this.yinCombo && this.yinCombo.unitCombos) || {};
      const units = Object.keys(uc).filter(u => uc[u].some(c => used.has(c)));
      units.sort((a, b) => this.yinOrdCmp(a, b));
      const c = this.yinCombo || {};
      this.yunmuGroups = units.map(u => ({ name: u,
        items: uc[u].filter(x => used.has(x))
          .sort((x, y) => this.medialRank((c.mdByCombo || {})[x] || "") -
                          this.medialRank((c.mdByCombo || {})[y] || "")) }));
      return;
    }
    const set = new Set();
    this.nodes.forEach(n => {
      const y = this.yinYmOf(n);
      if (y) set.add(y);
    });
    const items = [...set].sort((a, b) => this.yinOrdCmp(a, b));
    this.yunmuGroups = items.map(y => ({ name: y, items: [y] }));
  },
  /* 一键细分：每个「介音+韵母」组合各成一组 */
  splitYinGroups(){
    if (this.colorMode !== "yin" || !this.xifen){
      toast("先在「按拟音」着色下勾「韵母细分」，再点一键细分");
      return;
    }
    const used = new Set();
    this.nodes.forEach(n => { const s2 = this.yinSymOf(n); if (s2) used.add(s2); });
    if (!used.size){ toast("还没有可分的韵母：先取数"); return; }
    this.yunmuGroups = [...used].sort((a, b) => this.yinOrdCmp(a, b))
      .map(u => ({ name: u, items: [u] }));
  },
  /* 拟音韵母 → 摄（按判定表逐行归属计数取主摄；每时代缓存一次） */
  buildYinSheMap(){
    const era = this.yinEra || "切韵";
    this._yinSheCache = this._yinSheCache || {};
    if (this._yinSheCache[era]) return this._yinSheCache[era];
    const jd = DataHub.get("中古韵字判定表.csv");
    if (!jd || !jd.objects) return null;
    const yt = DataHub.get("中古拟音表.csv");
    const em = new Map();
    ((yt && yt.objects) || []).forEach(o => em.set(o["字"] + "|" + o["音韻地位"], o));
    const counts = {};
    jd.objects.forEach(o => {
      const ch = o["字"]; if (!ch) return;
      const y = em.get(ch + "|" + o["音韻地位"]);
      let v = y ? (y[era + "韵母"] || "") : "";
      v = v.split(" / ")[0].replace(/（[^）]*）/g, "");   // 两读统一取前者（去括号/地名）
      v = v.replace(/[˥˦˧˨˩]+/g, "");
      if (era === "切韵") v = v.replace(/[ʔh]$/, "");
      const she = (o["攝"] || "").trim();
      if (!v || !she) return;
      const c = counts[v] = counts[v] || {};
      c[she] = (c[she] || 0) + 1;
    });
    const map = {};
    const order = Object.keys(this.YUNMU2SHE);   // 摄序，平票时靠前者优先
    Object.keys(counts).forEach(v => {
      const c = counts[v];
      const best = Object.keys(c).sort((a, b) =>
        (c[b] - c[a]) || (order.indexOf(a) - order.indexOf(b)))[0];
      if (best) map[v] = best;
    });
    this._yinSheCache[era] = map;
    return map;
  },
    /* 各时代拟音韵母固定排序（表在 utils.js：YIN_ORD_BY_ERA_DEFAULT，五套全量） */
  YIN_ORD_BY_ERA: YIN_ORD_BY_ERA_DEFAULT,
  /* 拟音韵母 → 主「韵目|等|呼|舒入」键（按字行计数取多数；每时代缓存） */
  yinOrdKeyMap(era){
    era = era || this.yinEra || "切韵";
    this._yinOrdCache = this._yinOrdCache || {};
    if (this._yinOrdCache[era]) return this._yinOrdCache[era];
    this.ensureYin();
    const jd = DataHub.get("中古韵字判定表.csv");
    if (!jd || !jd.objects || !this.yinEm) return null;
    const counts = {}, sheCnt = {};
    jd.objects.forEach(o => {
      const ch = o["字"]; if (!ch) return;
      const y = this.yinEm.get(ch + "|" + o["音韻地位"]);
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
        const iy = this.CQ_YUN_ORDER.indexOf(ya) - this.CQ_YUN_ORDER.indexOf(yb);
        if (iy) return iy;
        const id = "一二三四".indexOf(da) - "一二三四".indexOf(db);
        if (id) return id;
        const ih = HUO.indexOf(ha) - HUO.indexOf(hb);
        if (ih) return ih;
        return ra === "舒" ? -1 : 1;
      })[0];
      const [yun, deng, hu, ru] = best.split("|");
      const yi = this.CQ_YUN_ORDER.indexOf(yun);
      const sc = sheCnt[v] || {};
      const sheOrder = Object.keys(this.YUNMU2SHE);
      const she = Object.keys(sc).sort((a, b) =>
        (sc[b] - sc[a]) || (sheOrder.indexOf(a) - sheOrder.indexOf(b)))[0] || "";
      map[v] = { y: yi < 0 ? 999 : yi, d: Math.max(0, "一二三四".indexOf(deng)),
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
    if (this.xifen){ a = this.symUnit(a); b = this.symUnit(b); }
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
    if (this.xifen){
      this.ensureYin();
      const c = this.yinCombo || {};
      const ma = (c.mdByCombo && c.mdByCombo[sa]) || "";
      const mb = (c.mdByCombo && c.mdByCombo[sb]) || "";
      return this.medialRank(ma) - this.medialRank(mb) || (sa < sb ? -1 : sa > sb ? 1 : 0);
    }
    return 0;
  },
  /* 拟音模式一键按摄分组：拟音韵母按其主摄归组；mergeClose 合并江宕/止蟹/梗曾 */
  presetYinSheGroups(mergeClose){
    const map = this.buildYinSheMap();
    if (!map){ toast("拟音数据未就绪"); return; }
    const mergeMap = mergeClose
      ? { 江: "江宕", 宕: "江宕", 止: "止蟹", 蟹: "止蟹", 梗: "梗曾", 曾: "梗曾" } : null;
    const involved = new Set();
    this.nodes.forEach(n => {
      const y = this.yinSymOf(n);
      if (y) involved.add(y);
    });
    const byKey = {};
    involved.forEach(v => {
      const she = map[this.symUnit(v)];
      if (!she) return;
      const key = (mergeMap && mergeMap[she]) || she;
      (byKey[key] = byKey[key] || []).push(v);
    });
    const order = Object.keys(this.YUNMU2SHE);
    const sheIdx = name => {
      if (name === "江宕") return order.indexOf("江");
      if (name === "止蟹") return order.indexOf("止");
      if (name === "梗曾") return order.indexOf("梗");
      return order.indexOf(name);
    };
    const keys = Object.keys(byKey).sort((a, b) => sheIdx(a) - sheIdx(b));
    this.yunmuGroups = keys.map(k => ({
      name: k,
      items: byKey[k].sort((a, b) => this.yinOrdCmp(a, b))
    }));
  },

  /* ---------- 聚类分组（v7）：自动割点分割 + 单字手动挪组 ----------
     manualGroup.cluster: key -> 参照字 key（该字跟随参照字所在组）；
     着色与导出共用同一结果（导出即所见）。 */
  clusterGroups(){
    const groups = this.visualGroups();
    const gOf = new Map();
    groups.forEach((g, gi) => g.forEach(n => gOf.set(n.key, gi)));
    Object.keys(this.manualGroup.cluster).forEach(k => {
      const ref = this.manualGroup.cluster[k];
      const gi = gOf.get(ref);
      if (gi === undefined) return;                 // 参照字不在图中：忽略
      const cur = gOf.get(k);
      if (cur === gi) return;
      const node = this.nodes.find(n => n.key === k);
      if (!node) return;
      if (cur !== undefined){
        const i = groups[cur].indexOf(node);
        if (i >= 0) groups[cur].splice(i, 1);
      }
      groups[gi].push(node);
      gOf.set(k, gi);
    });
    return groups;
  },

  /* 聚类组显示名（v9）：用户改名（manualNames，锚=组首字key）优先，
     否则默认「组N（M字）」 */
  clusterGroupName(g, gi){
    const custom = g.length && this.manualNames[g[0].key];
    return custom ? custom : "组" + (gi + 1) + "（" + g.length + "字）";
  },

  /* ---------- 着色：不着色(默认) / 按聚类 / 按切韵韵母组 ---------- */
  applyColors(){
    this.colorMap = {};
    this.groupColors = {};
    if (this.colorMode === "cluster"){
      /* 割点分割（含手动挪组）后各组离散取色 */
      const groups = this.clusterGroups();
      this._clusterGroups = groups;   // 单字改色下拉复用
      const cols = this.disperseColors(groups.length);
      groups.forEach((g, gi) => {
        g.forEach(n => { this.colorMap[n.key] = cols[gi]; });
        this.groupColors[this.clusterGroupName(g, gi)] = cols[gi];
      });
    } else if (this.colorMode === "yunmugroup" || this.colorMode === "yin"){
      /* 按切韵/拟音韵母组着色：分组面板决定 韵母 → 组 → 颜色；单字覆盖；未分组不着色 */
      if (this.colorMode === "yunmugroup"){
        if (!this.yunmu1) this.buildYunmuMap();
        if (!this.yunmuGroups) this.buildYunmuGroups();
      } else {
        if (!this.yinYm2) this.buildYinYm();
        if (!this.yunmuGroups) this.yunmuGroups = [];
      }
      const gOf = {};
      this.yunmuGroups.forEach((g, gi) => {
        g.items.forEach(y => { gOf[y] = gi; });
      });
      const cols = this.disperseColors(this.yunmuGroups.length);
      this._yunmuGOf = gOf;                 // 导出「韵母组」列复用
      this.nodes.forEach(n => {
        let gi;
        const man = this.manualGroup.yunmu[n.key];
        if (man !== undefined){
          const mi = this.yunmuGroups.findIndex(g => g.name === man);
          if (mi >= 0) gi = mi;
        }
        if (gi === undefined){
          const y = this.yunmuOf(n);
          if (!y || !(y in gOf)) return;
          gi = gOf[y];
        }
        this.colorMap[n.key] = cols[gi];
      });
      this.yunmuGroups.forEach((g, gi) => {
        if (g.items.length) this.groupColors[g.name] = cols[gi];
      });
    } else {
      /* 默认不着色：统一墨色 */
    }
  },

  /* 字 → 切韵韵母（v8 归一：仅東庚麻歌带切韵等，其余纯韵目）；
     韵母切韵序按中古音韵地位表行序 */
  buildYunmuMap(){
    const d1 = DataHub.get("中古韵字判定表.csv");
    const m1 = {}, m2 = {};
    ((d1 && d1.objects) || []).forEach(o => {
      const ch = o["字"];
      const y = this.normYm((o["韻"] || "") + (o["等"] || ""));
      if (!ch || !o["韻"]) return;
      if (!(ch in m1)) m1[ch] = y;
      const k2 = ch + "·" + (o["判定值"] || "");
      if (!(k2 in m2)) m2[k2] = y;
    });
    const order = [], seen = new Set();
    const d2 = DataHub.get("中古音韵地位表.csv");
    ((d2 && d2.objects) || []).forEach(o => {
      const y = this.normYm((o["韻"] || "") + (o["等"] || ""));
      if (!o["韻"] || seen.has(y)) return;
      seen.add(y);
      order.push(y);
    });
    this.yunmu1 = m1;
    this.yunmu2 = m2;
    this.yunmuOrder = order;
  },

  /* 韵目 → 摄（TshetUinh 拓展音韻屬性·韻到攝，内置） */
  YUNMU2SHE: {
    通: "東冬鍾", 江: "江", 止: "支脂之微", 遇: "魚虞模",
    蟹: "齊佳皆灰咍祭泰夬廢", 臻: "真臻文殷魂痕", 山: "元寒刪山先仙",
    效: "蕭宵肴豪", 果: "歌", 假: "麻", 宕: "陽唐", 梗: "庚耕清青",
    曾: "蒸登", 流: "尤侯幽", 深: "侵", 咸: "覃談鹽添咸銜嚴凡",
  },
  /* 切韵韵目序（拟音韵母一键分组/韵母池按它排） */
  CQ_YUN_ORDER: ["東","冬","鍾","江","支","脂","之","微","魚","虞","模","齊","佳","皆","灰","咍",
    "祭","泰","夬","廢","真","臻","文","殷","元","魂","痕","寒","刪","山","先","仙","蕭","宵","肴","豪",
    "歌","麻","陽","唐","庚","耕","清","青","蒸","登","尤","侯","幽","侵","覃","談","鹽","添","咸","銜","嚴","凡"],
  sheOfYunmu(ym){          // 韵母（韻+等）→ 摄（按韵目）
    const m = (this.sheMap = this.sheMap || (() => {
      const t = {};
      Object.keys(this.YUNMU2SHE).forEach(she =>
        this.YUNMU2SHE[she].split("").forEach(y => { t[y] = she; }));
      return t;
    })());
    return m[ym[0]] || "";
  },

  /* ---- 韵母分组（按切韵韵母组着色）：默认组框全空，由用户拖拽或一键分组 ---- */
  buildYunmuGroups(){
    let groups = [];
    const d = DataHub.get("P2_韵母分组.csv");
    if (d && d.objects && d.objects.length){
      const byG = {};
      const order = [];
      d.objects.forEach(o => {
        const g = (o["组名"] || "").trim(), y = (o["韵母"] || "").trim();
        if (!y) return;
        if (!(g in byG)){ byG[g] = []; order.push(g); }
        byG[g].push(y);
      });
      if (order.length) groups = order.map(g => ({ name: g, items: byG[g] }));
    }
    this.yunmuGroups = groups;
  },

  /* 一键按摄分组（16 摄，摄→韵目按 TshetUinh 韻到攝；mergeClose=true 时
     江宕/止蟹/梗曾各自合并）。只保留当前图形涉及到的韵母（未涉及的不显示）。 */
  presetSheGroups(mergeClose){
    if (!this.yunmu1) this.buildYunmuMap();
    const involved = new Set();
    if (this.nodes.length){
      this.nodes.forEach(n => {
        const y = this.yunmuOf(n);
        if (y) involved.add(y);
      });
    }
    let groups = Object.keys(this.YUNMU2SHE).map(she =>
      ({ name: she, items: this.YUNMU2SHE[she].split("").flatMap(y => {
          const dengs = this.NORM_YM_DENG[y];       // v8 归一：多等韵带等
          return dengs ? dengs.split("").map(d => y + d) : [y];
        }) }));
    if (mergeClose){
      const merge = (a, b, name) => {
        const ga = groups.find(g => g.name === a);
        const gb = groups.find(g => g.name === b);
        if (ga && gb){
          ga.items = ga.items.concat(gb.items);
          ga.name = name;
          groups = groups.filter(g => g !== gb);
        }
      };
      merge("江", "宕", "江宕");
      merge("止", "蟹", "止蟹");
      merge("梗", "曾", "梗曾");
    }
    /* 只保留当前图形涉及到的韵母（未涉及的不显示）；分开合口时展开成 开/合 */
    if (involved.size){
      const invBase = new Set();
      involved.forEach(u => invBase.add(this.cqBaseOf(u)));
      groups.forEach(g => { g.items = g.items.filter(y => invBase.has(y)); });
    }
    if (this.fhk){
      const byBase = {};
      involved.forEach(u => { const b = this.cqBaseOf(u); (byBase[b] = byBase[b] || []).push(u); });
      groups.forEach(g => {
        const out = [];
        g.items.forEach(b => {
          const vs = byBase[b];
          if (vs) out.push.apply(out, vs.slice().sort());
          else out.push(b);
        });
        g.items = out;
      });
    }
    this.yunmuGroups = groups;
  },

  /* 韵母池 = 当前图形涉及到的韵母中未分组者，按切韵顺序排列 */
  unassignedYunmu(){
    const assigned = new Set();
    (this.yunmuGroups || []).forEach(g => g.items.forEach(y => assigned.add(y)));
    if (!this.yunmu1) this.buildYunmuMap();
    const involved = new Set();
    this.nodes.forEach(n => {
      const y = this.yunmuOf(n);
      if (y) involved.add(y);
    });
    let order = this.yunmuOrder || [];
    if (this.fhk){
      const ord2 = [];
      order.forEach(b => {
        ["开", "合"].forEach(sfx => {
          const u = b + sfx;
          if (involved.has(u)) ord2.push(u);
        });
      });
      order = ord2;
    }
    const inOrder = order.filter(y => involved.has(y) && !assigned.has(y));
    const rest = [...involved].filter(y => !assigned.has(y) && !order.includes(y))
                              .sort((a, b) => this.colorMode === "yin"
                                ? this.yinOrdCmp(a, b)
                                : (a.localeCompare(b, "zh")));
    return inOrder.concat(rest);
  },

  renderYunmuGroups(){
    const host = document.getElementById("p2-groups");
    const pool = document.getElementById("p2-pool");
    if (!host || !pool) return;
    if (!this.yunmuGroups) this.buildYunmuGroups();
    const chip = (y, from) =>
      '<span class="chip' + this.ipaCls(y) + '" draggable="true" data-y="' + esc(y) +
      '" data-from="' + from + '">' + esc(y) + '</span>';
    host.innerHTML = this.yunmuGroups.map((g, gi) =>
      '<div class="gbox" data-g="' + gi + '">' +
      '<div class="ghead"><input class="gname' + this.ipaCls(g.name) + '" data-gi="' + gi +
      '" value="' + esc(g.name) + '">' +
      '<button class="gdel" data-gi="' + gi + '" title="删除该组">✕</button></div>' +
      '<div class="gitems">' + g.items.map(y => chip(y, String(gi))).join("") +
      '</div></div>').join("");
    const un = this.unassignedYunmu();
    pool.innerHTML = '<div class="gbox pool" data-g="-1">' +
      '<div class="ghead">未分组韵母（' + un.length + '）</div>' +
      '<div class="gitems">' + un.map(y => chip(y, "-1")).join("") + '</div></div>';
  },

  moveYunmu(y, from, to){
    if (from === to) return;
    const groups = this.yunmuGroups;
    if (from !== "-1"){
      const g = groups[parseInt(from, 10)];
      const i = g ? g.items.indexOf(y) : -1;
      if (i < 0) return;
      g.items.splice(i, 1);
    }
    if (to !== "-1"){
      const g = groups[parseInt(to, 10)];
      if (g) g.items.push(y);
    }
    this.renderYunmuGroups();
    this.applyColors();
    this.updateStatLegend();
    this.wake();
  },

  /* ---------- 公共收尾：着色 → 布局 → 统计/图例 → 启动模拟 ---------- */
  finalize(){
    this.applyColors();
    /* 韵母组模式下刷新韵母池（反映当前图形涉及的韵母） */
    if (this.colorMode === "yunmugroup" || this.colorMode === "yin") this.renderYunmuGroups();

    /* 邻接表：用于区分已连/未连节点对（未连者强排斥） */
    this.nodes.forEach(n => { n.adj = new Set(); });
    this.links.forEach(L => {
      L.a.adj.add(L.b);
      L.b.adj.add(L.a);
    });

    this.updateStatLegend();
    this.renderUnassigned();
    this.relayout();
  },

  /* 未赋韵母节点：按切韵着色时列在图下，提供音韻地位人工赋值 */
  renderUnassigned(){
    const wrap = document.getElementById("p2-unassigned-wrap");
    const host = document.getElementById("p2-unassigned");
    if (!wrap || !host) return;
    if (this.colorMode !== "yunmugroup" && this.colorMode !== "yin"){
      wrap.style.display = "none";
      host.innerHTML = "";
      return;
    }
    const list = this.nodes.filter(n => !this.yunmuOf(n));
    if (!list.length){
      wrap.style.display = "none";
      host.innerHTML = "";
      return;
    }
    wrap.style.display = "";
    host.innerHTML =
      '<div class="mount-note" style="margin:0 0 6px">' + (this.colorMode === "yin"
        ? "以下节点没有匹配到所选时代的拟音韵母，无法归组（赋值仅对切韵韵母组着色生效）。"
        : "以下节点没有确定的韵母，按切韵着色时无法归组；填音韻地位后点「赋值」。") + '</div>' +
      list.map((n, i) => '<div class="p2-un-row">' +
        '<span class="p2-un-ch">' + esc(n.ch) +
        (n.val ? '<i class="mount-note">' + esc(n.val) + "</i>" : "") + "</span>" +
        '<input class="p2-un-inp" data-i="' + i + '" placeholder="音韻地位，如 端一東平" style="width:180px">' +
        '<button class="p2-un-ok" data-i="' + i + '">赋值</button></div>').join("");
    host.querySelectorAll(".p2-un-ok").forEach(btn =>
      btn.addEventListener("click", () => {
        const i = parseInt(btn.dataset.i, 10), n = list[i];
        const inp = host.querySelector('.p2-un-inp[data-i="' + i + '"]');
        const v = inp ? inp.value.trim() : "";
        if (!v){ toast("请填音韻地位"); return; }
        const p = parseStatus(v);
        if (!p){ toast("音韻地位格式无法解析，如：端一東平"); return; }
        const ym = this.normYm(p.ym + p.dj);
        this.manualYm[n.key] = ym;
        n.ym = ym;
        (this.segsData || []).forEach(seg => seg.forEach(it => {
          if (it.key === n.key) it.ym = ym;
        }));
        this.applyColors();
        if (this.colorMode === "yunmugroup" || this.colorMode === "yin") this.renderYunmuGroups();
        this.updateStatLegend();
        this.renderUnassigned();
        this.wake();
        toast("已给「" + n.ch + "」赋韵母：" + ym);
      }));
  },

  updateStatLegend(){
    const srcName = this.src === "p1" ? "页1结果"
      : this.src === "paste" ? "粘贴/TXT" : "数据表";
    const modeName = this.colorMode === "cluster" ? "按分割聚类"
      : this.colorMode === "yunmugroup" ? "按切韵韵母组"
      : this.colorMode === "yin" ? "按拟音（" + (this.yinEra || "切韵") + "）" : "不着色";
    const stat = document.getElementById("p2-stat");
    if (stat) stat.textContent = this.nodes.length + " 节点 · " +
      this.links.length + " 边（频率 = 节点各边相押次数之和） · 来源：" + srcName +
      " · " + (this.linkMode === "seq" ? "顺次连接" : "两两连接") +
      " · 同字异音" + (this.mergeSame ? "合并" : "分字") +
      " · 着色：" + modeName;
    const lg = document.getElementById("p2-legend");
    if (lg){
      const gs = Object.keys(this.groupColors);
      lg.innerHTML = gs.length
        ? "图例：" + gs.map(g => '<span class="jch"><span class="jchar" style="color:' +
            esc(this.groupColors[g]) + '">●</span><span class="' + (this.ipaCls(g) ? "yin" : "") +
            '">' + esc(g) + '</span></span>').join(" ")
        : "";
    }
    /* 单字改色的组色下拉（v7 按模式）：
       聚类=组列表（value=组内参照字 key，显示名含用户改名）；韵母组=组名 */
    const mc = document.getElementById("p2-mc-color");
    if (mc){
      let opts = "", dis = true;
      if (this.colorMode === "cluster"){
        const groups = this._clusterGroups || [];
        if (groups.length){
          dis = false;
          opts = groups.map((g, gi) =>
            '<option value="' + esc(g[0] ? g[0].key : "") + '">' +
            esc(this.clusterGroupName(g, gi)) + '</option>').join("");
        }
      } else if (this.colorMode === "yunmugroup" || this.colorMode === "yin"){
        const gs = (this.yunmuGroups || []).filter(g => g.items.length);
        if (gs.length){
          dis = false;
          opts = gs.map(g => '<option value="' + esc(g.name) + '">' +
            esc(g.name) + '（' + g.items.length + ' 韵母）</option>').join("");
        }
      }
      mc.innerHTML = opts || '<option value="">（请先选择着色模式）</option>';
      mc.disabled = dis;
      mc.classList.toggle("yin", this.colorMode === "yin");
    }
    /* v9 聚类组名编辑行（仅按聚类着色时显示；锚=组首字，随组走） */
    const lgHost = lg ? lg.parentNode : null;
    if (lgHost){
      let gne = document.getElementById("p2-gnames-row");
      if (this.colorMode === "cluster" && (this._clusterGroups || []).length){
        if (!gne){
          gne = document.createElement("div");
          gne.id = "p2-gnames-row";
          gne.className = "opt-row";
          lgHost.insertBefore(gne, lg.nextSibling);
          gne.addEventListener("change", ev => {
            const ref = ev.target.dataset && ev.target.dataset.gref;
            if (ref === undefined) return;
            const v = ev.target.value.trim();
            if (v) P2Graph.manualNames[ref] = v;
            else delete P2Graph.manualNames[ref];
            P2Graph.applyColors();
            P2Graph.updateStatLegend();
            P2Graph.wake();
          });
        }
        gne.style.display = "";
        gne.innerHTML = "<span>聚类组名（可改）：</span>" +
          this._clusterGroups.map((g, gi) =>
            '<input data-gref="' + esc(g[0] ? g[0].key : "") + '" value="' +
            esc(this.clusterGroupName(g, gi)) +
            '" style="width:110px">').join(" ");
      } else if (gne) gne.style.display = "none";
    }
  },

  relayout(){
    /* 初始铺得更大：让全图一开始就尽量显示在画布内 */
    const R = 16 * Math.sqrt(this.nodes.length) + 60;
    this.nodes.forEach((n, i) => {
      const r = R * Math.sqrt((i + 0.6) / this.nodes.length);
      const t = i * 2.399963;
      n.x = this.cx + r * Math.cos(t);
      n.y = this.cy + r * Math.sin(t);
    });
    this.applyMode();
    this.view = { x: 0, y: 0, k: 1 };
    this.alpha = 1;
    this.wake();
  },

  applyMode(){
    const k = this.fontScale || 1;   // v9 整体字号缩放（两种模式通用）
    this.nodes.forEach(n => {
      const base = this.mode === "uniform" ? 20
        : Math.min(36, 11 + 3.4 * Math.sqrt(n.freq));
      n.fs = base * k;
    });
  },

  /* ---------- 物理模拟：斥力 + 弹簧引力 + 弱向心，阻尼积分 ---------- */
  step(){
    const N = this.nodes, a = this.alpha;
    for (let i = 0; i < N.length; i++){
      const n1 = N[i];
      for (let j = i + 1; j < N.length; j++){
        const n2 = N[j];
        let dx = n2.x - n1.x, dy = n2.y - n1.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1){ dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
        const d = Math.sqrt(d2);
        /* 斥力 = 倍数 × G / d²：近距离增强（防叠字）、远距离削弱（团间不排太开）；
           未关联节点对再乘 NONLINK_BOOST */
        const linked = n1.adj && n1.adj.has(n2);
        let f = (linked ? 1 : this.NONLINK_BOOST) *
                this.repelRatio * this.G / (d * d) * a;
        /* 硬防叠字：位置直接校正一半 + 局部降速——密集区快速安定、不振荡，
           且不拉高全局活跃度；其他区域阻尼不受影响 */
        const minD = Math.max(n1.fs, n2.fs) * 1.15;
        if (d < minD){
          const push = (minD - d) * 0.5;
          const ux = dx / d, uy = dy / d;
          if (!n1.fixed){
            n1.x -= ux * push * 0.5; n1.y -= uy * push * 0.5;
            n1.vx *= 0.6; n1.vy *= 0.6;
          }
          if (!n2.fixed){
            n2.x += ux * push * 0.5; n2.y += uy * push * 0.5;
            n2.vx *= 0.6; n2.vy *= 0.6;
          }
          f += (minD - d) * 4 * a;
        }
        const fx = dx / d * f, fy = dy / d * f;
        n1.vx -= fx; n1.vy -= fy;
        n2.vx += fx; n2.vy += fy;
      }
    }
    for (const L of this.links){
      const n1 = L.a, n2 = L.b;
      const dx = n2.x - n1.x, dy = n2.y - n1.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const rest = Math.min(Math.max(36, 110 - L.w * 9), this.MAX_REST);
      const ext = d - rest;   // 伸长为正(拉回)，压缩为负(推开)
      /* 平方弹簧：拉力与伸长量平方成正比；权重只缩短边长，不再放大拉力 */
      const f = this.SPRING * (ext * Math.abs(ext)) / 100 * a;
      const fx = dx / d * f, fy = dy / d * f;
      n1.vx += fx; n1.vy += fy;
      n2.vx -= fx; n2.vy -= fy;
    }
    for (const n of N){
      if (n.fixed){ n.vx = 0; n.vy = 0; continue; }
      n.vx += (this.cx - n.x) * 0.008 * a;
      n.vy += (this.cy - n.y) * 0.008 * a;
      n.vx *= 0.85; n.vy *= 0.85;
      n.x += Math.max(-24, Math.min(24, n.vx));
      n.y += Math.max(-24, Math.min(24, n.vy));
    }
    this.alpha *= 0.99;
  },

  draw(){
    const ctx = this.ctx;
    const w = this.canvas.width / this.dpr, h = this.canvas.height / this.dpr;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(this.view.x, this.view.y);
    ctx.scale(this.view.k, this.view.k);
    ctx.strokeStyle = "#d8d2c4";
    ctx.lineWidth = 1 / this.view.k;
    ctx.beginPath();
    for (const L of this.links){
      ctx.moveTo(L.a.x, L.a.y);
      ctx.lineTo(L.b.x, L.b.y);
    }
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    /* 字号随缩放全量抵抗：屏幕字号基本恒定（缩小视图时字不变小） */
    const fscale = 1 / this.view.k;
    for (const n of this.nodes){
      ctx.font = (n.fs * fscale) + 'px "Noto Serif SC","STZhongsong",SimSun,serif';
      /* v7 单字改色=改组：颜色随组（导出同此），不再单独存字色 */
      ctx.fillStyle = this.colorMap[n.key] || "#2c2a25";
      ctx.fillText(n.ch, n.x, n.y);
    }
    ctx.restore();
  },

  wake(){
    if (!this.raf) this.raf = requestAnimationFrame(() => this.frame());
  },
  frame(){
    this.raf = 0;
    if (this.alpha > 0.02 || this.drag) this.step();
    this.draw();
    if (this.alpha > 0.02 || this.drag) this.wake();
  },

  toWorld(ev){
    const rect = this.canvas.getBoundingClientRect();
    return { x: (ev.clientX - rect.left - this.view.x) / this.view.k,
             y: (ev.clientY - rect.top - this.view.y) / this.view.k };
  },
  pick(p){
    let best = null, bd = 1e9;
    for (const n of this.nodes){
      const d = (n.x - p.x) * (n.x - p.x) + (n.y - p.y) * (n.y - p.y);
      if (d < n.fs * n.fs && d < bd){ best = n; bd = d; }
    }
    return best;
  },

  /* ---------- 交互：拖字微调 / 滚轮缩放 / 拖空白平移 ----------
     v8：单击节点=选中到「单字改色」输入框（繁简都认）；双击节点=显示含该字的韵段 */
  bindEvents(){
    const cv = this.canvas;
    cv.style.touchAction = "none";   // 手势由画布处理，否则单指拖拽会被当成页面滚动
    const pts = new Map();
    let pinch = null;
    const local = ev => {
      const r = cv.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    };
    this._pinchInfo = a => {
      const r = cv.getBoundingClientRect();
      return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1,
               x: (a[0].x + a[1].x) / 2 - r.left,
               y: (a[0].y + a[1].y) / 2 - r.top };
    };
    /* 以画布内 (mx,my) 为锚点缩放 */
    this.zoomAt = (mx, my, factor) => {
      const k2 = Math.min(6, Math.max(0.2, this.view.k * factor));
      const r = k2 / this.view.k;
      this.view.x = mx - (mx - this.view.x) * r;
      this.view.y = my - (my - this.view.y) * r;
      this.view.k = k2;
      this.wake();
    };
    this.zoomBy = f => this.zoomAt(this.cx, this.cy, f);
    /* 适应窗口：把所有节点缩放进可视范围 */
    this.fitView = () => {
      if (!this.nodes.length || !this.w) return;
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      for (const n of this.nodes){
        a = Math.min(a, n.x - n.fs); c = Math.max(c, n.x + n.fs);
        b = Math.min(b, n.y - n.fs); d = Math.max(d, n.y + n.fs);
      }
      const pad = 20;
      const k = Math.min(6, Math.max(0.2, Math.min(
        (this.w - pad * 2) / Math.max(1, c - a),
        (this.h - pad * 2) / Math.max(1, d - b))));
      this.view.k = k;
      this.view.x = this.w / 2 - k * (a + c) / 2;
      this.view.y = this.h / 2 - k * (b + d) / 2;
      this.wake();
    };

    cv.addEventListener("wheel", ev => {
      ev.preventDefault();
      const p = local(ev);
      this.zoomAt(p.x, p.y, ev.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });

    cv.addEventListener("pointerdown", ev => {
      pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pts.size === 2){                 // 第二指落下：放弃拖拽，改捏合
        if (this.drag && this.drag.node) this.drag.node.fixed = false;
        this.drag = null; this._down = null;
        pinch = this._pinchInfo([...pts.values()]);
        return;
      }
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
      const n = this.pick(this.toWorld(ev));
      this._down = n ? { x: ev.clientX, y: ev.clientY, node: n,
                         t: Date.now(), touch: ev.pointerType !== "mouse" } : null;
      this.drag = n ? { node: n }
                    : { pan: true, sx: ev.clientX, sy: ev.clientY,
                        vx: this.view.x, vy: this.view.y };
      if (n){ n.fixed = true; this.alpha = Math.max(this.alpha, 0.35); }
      ev.preventDefault();
    });

    cv.addEventListener("pointermove", ev => {
      if (!pts.has(ev.pointerId)) return;
      pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pinch && pts.size >= 2){
        const info = this._pinchInfo([...pts.values()]);
        this.view.x += info.x - pinch.x;
        this.view.y += info.y - pinch.y;
        this.zoomAt(info.x, info.y, info.d / pinch.d);
        pinch = info;
        return;
      }
      if (!this.drag) return;
      if (this.drag.pan){
        this.view.x = this.drag.vx + (ev.clientX - this.drag.sx);
        this.view.y = this.drag.vy + (ev.clientY - this.drag.sy);
      } else {
        const p = this.toWorld(ev);
        this.drag.node.x = p.x;
        this.drag.node.y = p.y;
        this.alpha = Math.max(this.alpha, 0.25);
      }
      this.wake();
    });

    const finish = ev => {
      if (!pts.has(ev.pointerId)) return;
      pts.delete(ev.pointerId);
      if (pts.size < 2) pinch = null;
      if (ev.type === "pointerup" && this._down && this.drag && this.drag.node){
        /* 轻点（位移 < 4px）节点 → 改组；手机连点两下同一字 → 看所在韵段。
           长按（模拟右击）已经弹出「改读音」，松手时不再叠一层改组把它盖住。 */
        const dx = ev.clientX - this._down.x, dy = ev.clientY - this._down.y;
        const heldLong = this._down.touch && (Date.now() - this._down.t >= 450 ||
          (this._ctxAt && Date.now() - this._ctxAt < 900));
        if (!heldLong && dx * dx + dy * dy < 16){
          const n = this._down.node;
          const quick = this._lastTap && this._lastTap.node === n &&
                        Date.now() - this._lastTap.t < 450;
          const m = document.getElementById("p2-grpmenu");
          if (this._down.touch && quick){
            this._lastTap = null;
            if (m) m.remove();
            this.showSegPop(n);
          } else {
            this._lastTap = { node: n, t: Date.now() };
            this.showGroupMenu(n, ev);
          }
        }
      }
      this._down = null;
      if (this.drag && this.drag.node) this.drag.node.fixed = false;
      this.drag = null;
      this.wake();
    };
    cv.addEventListener("pointerup", finish);
    cv.addEventListener("pointercancel", finish);
    window.addEventListener("pointerup", finish);   // 捕获失败时的兜底
    /* 双击节点 → 显示包含该字的韵段 */
    cv.addEventListener("dblclick", ev => {
      const n = this.pick(this.toWorld(ev));
      if (n) this.showSegPop(n);
    });
    /* v10 右击节点 → 修改多音字读音（按段/全部），改后重建并回写来源 */
    cv.addEventListener("contextmenu", ev => {
      ev.preventDefault();
      this._ctxAt = (this._down && this._down.touch) ? Date.now() : 0;
      const n = this.pick(this.toWorld(ev));
      if (n) this.showCtxMenu(n, ev);
      else this.hideCtxMenu();
    });
    document.addEventListener("click", ev => {
      const m = document.getElementById("p2-ctxmenu");
      if (!m || m.style.display === "none" || m.contains(ev.target)) return;
      /* 手指离开时浏览器会补发一次 click，长按刚弹出的改读音不能被它关掉 */
      if (this._ctxAt && Date.now() - this._ctxAt < 900) return;
      this.hideCtxMenu();
    });
  },

  /* ---------- v10 右击改读音：页1/页2 互动机制 ----------
     修改一律写回来源（页1 polyChoices / segsData），再按来源重建图形：
     该合并的合并、该分的分；页1 侧重建后筛选自动生效（不合筛选的段
     在页1 隐藏、exportSegs 不再输出 → 页2 图同步隐藏）。 */
  showCtxMenu(n, ev){
    if (typeof P1 === "undefined" || !P1.judgeMap) {
      if (typeof P1 !== "undefined") P1.buildJudge();
    }
    /* 挂在 body 上按视口定位：画布容器 overflow:hidden 会把弹窗裁掉半截 */
    const old = document.getElementById("p2-ctxmenu");
    if (old) old.remove();
    const menu = document.createElement("div");
    menu.id = "p2-ctxmenu";
    menu.style.cssText = "position:fixed;z-index:80;background:#fffdf6;" +
      "border:1px solid #d8d2c4;border-radius:6px;padding:12px 14px;" +
      "box-shadow:0 3px 14px rgba(0,0,0,.18);font-size:15px;line-height:1.8;" +
      "min-width:280px;max-width:min(560px,94vw);max-height:78vh;overflow:auto";
    document.body.appendChild(menu);
    const j = (typeof P1 !== "undefined") ? P1.judgeChar(n.ch) : { candidates: [] };
    const cands = (j.candidates || []).filter(c => c.s);
    /* 该字出现的段（含段内当前读音） */
    const segList = (this.segsData || []).map((seg, i) => {
      const hits = seg.filter(it => it.ch === n.ch);
      return hits.length ? { idx: i, no: this.segsMeta[i] ? (this.segsMeta[i].no || i + 1) : i + 1,
        cur: hits[0].val || "（无标识）" } : null;
    }).filter(Boolean);
    const curSegNos = segList.filter(x =>
      segList.some(s => s.idx === x.idx)).map(x => x.no).join("、");
    /* 读音选项：只有「按拟音着色」才把读音拆成拟音变体（双读字同地位两音可分别选）；
       其余着色方案只按音韻地位改，不牵出拟音、也不报默认时代 */
    const showYin = (this.colorMode === "yin");
    const era = this.yinEra || "切韵";
    const curSt = showYin ? this.yinStatusOf(n) : "";
    const curPick = curSt ? this.pickStore()[n.ch + "|" + curSt + "|" + era] : undefined;
    const optRows = [];
    cands.forEach(c => {
      const vs = showYin ? this.yinVariantRaw(n.ch, c.s) : [];
      const stMatch = curSt ? c.s === curSt : (c.s === n.val || this.sToMark(c.s) === n.val);
      if (!vs.length){
        optRows.push({ v: c.s, k: null,
          label: (typeof P1 !== "undefined") ? P1.polyOptionLabel(c) : c.s,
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
      ? (this.yinVariantRaw(n.ch, curSt)[curPick] || "") : "";
    menu.innerHTML =
      '<div style="font-weight:bold;margin-bottom:6px">字「' + esc(n.ch) +
      '」<span class="mount-note">当前读音：' + esc(n.val || "（无标识）") +
      (curRaw ? "（" + esc(curRaw) + "）" : "") +
      "（" + curSegNos + " 段出现）</span>" +
      ' <button id="p2-ctx-close" style="float:right;border:none;background:none;cursor:pointer;font-size:16px;line-height:1">✕</button></div>' +
      (cands.length
        ? '修改为：<select id="p2-ctx-read" style="min-width:220px">' +
          optRows.map(o => '<option value="' + esc(o.v) + '"' +
            (o.sel ? " selected" : "") + '>' + esc(o.label) + '</option>').join("") +
          '</select><br>' +
          '生效范围：<label><input type="radio" name="p2-ctx-scope" value="all" checked> 所有韵段</label>' +
          '　<label><input type="radio" name="p2-ctx-scope" value="seg"> 仅段：</label>' +
          '<select id="p2-ctx-seg" disabled style="max-width:160px">' +
          segList.map(x => '<option value="' + x.idx + '">段' + x.no +
            '（当前 ' + esc(x.cur) + '）</option>').join("") + '</select>' +
          '<div class="btn-row" style="margin-top:8px">' +
          '<button id="p2-ctx-ok">确定修改</button>' +
          '<button id="p2-ctx-reset">恢复默认</button>' +
          '<button id="p2-ctx-gloss">释义</button>' +
          '<button id="p2-ctx-cancel">取消</button></div>' +
          '<div class="mount-note" style="margin-top:4px">改后按新读音重建图形（合并/分字自动处理），并回写来源（页1 或粘贴框）；页1 侧不合筛选的段将随之隐藏，页3 有相同韵段时一并同步。' +
          (showYin ? "拟音按当前时代：" + esc(era) + "。" : "") + '</div>'
        : '<div class="mount-note">判定表未收录该字读音，也无异体可借音；请按切韵着色，在下方「未赋韵母」列表里人工赋音。' +
            (this.colorMode === "yunmugroup" ? "" : "（当前着色模式不是「按切韵韵母组」，此列表不显示）") + '</div>' +
          '<div class="btn-row"><button id="p2-ctx-gloss">释义</button>' +
          '<button id="p2-ctx-cancel">关闭</button></div>');
    placePopAt(menu, ev);
    const p2gl = menu.querySelector("#p2-ctx-gloss");
    if (p2gl) p2gl.onclick = ev => showGlossPopup(n.ch, ev);
    /* 事件 */
    const scopeRadios = menu.querySelectorAll('input[name="p2-ctx-scope"]');
    const segSel = menu.querySelector("#p2-ctx-seg");
    scopeRadios.forEach(r => r.addEventListener("change", () => {
      segSel.disabled = menu.querySelector('input[name="p2-ctx-scope"]:checked').value !== "seg";
    }));
    const cancel = menu.querySelector("#p2-ctx-cancel");
    if (cancel) cancel.onclick = () => this.hideCtxMenu();
    const xclose = menu.querySelector("#p2-ctx-close");
    if (xclose) xclose.onclick = () => this.hideCtxMenu();
    const rst = menu.querySelector("#p2-ctx-reset");
    if (rst) rst.onclick = () => { this.hideCtxMenu(); this.resetReadingOf(n.ch); };
    const ok = menu.querySelector("#p2-ctx-ok");
    if (ok) ok.onclick = () => {
      const raw = menu.querySelector("#p2-ctx-read").value;
      let s = raw, pick = null;
      const bar = raw.lastIndexOf("|");
      if (bar > 0 && /^\d+$/.test(raw.slice(bar + 1))){
        s = raw.slice(0, bar);
        pick = parseInt(raw.slice(bar + 1), 10);
      }
      const scope = menu.querySelector('input[name="p2-ctx-scope"]:checked').value;
      const segIdx = segSel ? parseInt(segSel.value, 10) : -1;
      this.applyReadingChange(n.ch, s, scope, segIdx, pick);
      this.hideCtxMenu();
    };
  },

  /* 恢复某字默认读音：页1 来源清掉该字的多音选择；粘贴来源取第一候选 */
  resetReadingOf(ch){
    const pre = ch + "|";
    let hadPick = false;
    const pst = this.pickStore();
    Object.keys(pst).forEach(k => {
      if (k.indexOf(pre) === 0){ delete pst[k]; hadPick = true; }
    });
    if (this.src === "p1" && typeof P1 !== "undefined" && P1.state && P1.state.results){
      let n = 0;
      P1.state.results.forEach(r => r.chars.forEach(c => {
        if (c.ch === ch && P1.state.polyChoices[c.key] !== undefined){
          delete P1.state.polyChoices[c.key]; n++;
        }
      }));
      if (!n){
        if (hadPick){
          this.rebuild();
          this.syncPickToP3();
          toast("「" + ch + "」已恢复默认拟音（取前者）");
          return;
        }
        toast("「" + ch + "」没有改过的读音"); return;
      }
      P1.recompute();
      this.buildFromSegs(P1.exportSegs(), P1.exportSegsMeta());
      this.src = "p1";
      if (typeof P3 !== "undefined" && P3.src === "p1" && P3.segs && P3.segs.length){
        try{ P3.fromP1(true); }catch(e){}
      }
      toast("「" + ch + "」已恢复默认读音");
    } else {
      const j = (typeof P1 !== "undefined") ? P1.judgeChar(ch) : { candidates: [] };
      const c0 = (j.candidates || [])[0];
      if (!c0){ toast("「" + ch + "」无法恢复（判定表未收录）"); return; }
      this.applyReadingChange(ch, c0.s, "all", -1);
    }
  },

  /* 左键单击节点：改组小窗（下拉 + 确认修改 / 恢复默认 / 取消 / ✕） */
  showGroupMenu(n, ev){
    const old = document.getElementById("p2-grpmenu");
    if (old) old.remove();
    if (this.colorMode === "none"){
      toast("先选择着色模式（按聚类 / 按切韵韵母组 / 按拟音）再改组");
      return;
    }
    let opts = [];
    if (this.colorMode === "cluster"){
      const groups = this._clusterGroups || [];
      if (!groups.length){ toast("当前还没有聚类分组"); return; }
      opts = groups.map((g, gi) => ({ v: g[0] ? g[0].key : "", label: this.clusterGroupName(g, gi) }));
    } else {
      const gs = (this.yunmuGroups || []).filter(g => g.items.length);
      if (!gs.length){ toast("还没有韵母组：先在下方分组面板分组"); return; }
      opts = gs.map(g => ({ v: g.name, label: g.name + "（" + g.items.length + " 韵母）" }));
    }
    const cur = this.colorMode === "cluster"
      ? (this.manualGroup.cluster[n.key] || "")
      : (this.manualGroup.yunmu[n.key] || "");
    const menu = document.createElement("div");
    menu.id = "p2-grpmenu";
    menu.style.cssText = "position:fixed;z-index:60;background:#fffdf6;border:1px solid #d8d2c4;" +
      "border-radius:8px;padding:12px 14px;box-shadow:0 4px 18px rgba(0,0,0,.2);font-size:15px;" +
      "line-height:1.7;max-width:min(520px,90vw);max-height:60vh;overflow:auto";
    menu.innerHTML =
      '<div style="font-weight:bold;margin-bottom:6px">字「' + esc(n.ch) + "」改组" +
      ' <button id="p2-grp-close" style="float:right;border:none;background:none;cursor:pointer;font-size:16px;line-height:1">✕</button></div>' +
      '只改这个字（同字形节点一并）：' +
      '<select id="p2-grp-sel" style="min-width:200px">' +
      '<option value="">（恢复自动分组）</option>' +
      opts.map(o => '<option value="' + esc(o.v) + '"' + (cur === o.v ? " selected" : "") +
        ">" + esc(o.label) + "</option>").join("") +
      "</select>" +
      '<div class="btn-row" style="margin-top:8px"><button id="p2-grp-ok" class="btn-primary">确认修改</button>' +
      '<button id="p2-grp-rst">恢复默认</button><button id="p2-grp-cancel">取消</button></div>' +
      '<div class="mount-note" style="margin-top:4px">若该字形含不同读音，请先右键改读音，再改组；未赋韵母也可先归组（会记在此字上）。</div>';
    document.body.appendChild(menu);
    menu.style.left = Math.max(8, Math.min((ev && ev.clientX) || 200,
      window.innerWidth - (menu.offsetWidth + 24))) + "px";
    menu.style.top = Math.max(8, Math.min((ev && ev.clientY) || 120,
      window.innerHeight - (menu.offsetHeight + 24))) + "px";
    const apply = (v) => {
      const targets = this.nodesOfChar(n.ch);
      targets.forEach(x => {
        delete this.manualGroup.cluster[x.key];
        delete this.manualGroup.yunmu[x.key];
        if (v){
          if (this.colorMode === "cluster") this.manualGroup.cluster[x.key] = v;
          else this.manualGroup.yunmu[x.key] = v;
        }
      });
      this.applyColors();
      this.updateStatLegend();
      this.wake();
      toast(v ? "已把「" + n.ch + "」及同字形（" + targets.length + " 个节点）改到所选组"
              : "已恢复「" + n.ch + "」的自动分组");
    };
    menu.querySelector("#p2-grp-close").onclick = () => menu.remove();
    menu.querySelector("#p2-grp-cancel").onclick = () => menu.remove();
    menu.querySelector("#p2-grp-ok").onclick = () => {
      apply(menu.querySelector("#p2-grp-sel").value);
      menu.remove();
    };
    menu.querySelector("#p2-grp-rst").onclick = () => {
      apply("");
      menu.remove();
    };
  },

  /* 一键恢复默认读音（针对字）：页1 来源清空多音选择；粘贴来源逐字取第一候选 */
  resetAllReadings(){
    const pst = this.pickStore();
    Object.keys(pst).forEach(k => { delete pst[k]; });
    if (this.src === "p1" && typeof P1 !== "undefined" && P1.state && P1.state.results){
      P1.state.polyChoices = {};
      P1.recompute();
      this.buildFromSegs(P1.exportSegs(), P1.exportSegsMeta());
      this.src = "p1";
      if (typeof P3 !== "undefined" && P3.src === "p1" && P3.segs && P3.segs.length){
        try{ P3.fromP1(true); }catch(e){}
      }
      this.syncPickToP3();
      toast("已一键恢复默认读音（页1 多音字选择已清空）");
    } else {
      let n = 0;
      (this.segsData || []).forEach(seg => seg.forEach(it => {
        const j = (typeof P1 !== "undefined") ? P1.judgeChar(it.ch) : { candidates: [] };
        const c0 = (j.candidates || [])[0];
        if (c0 && P1.judgeMap){ it.val = this.sToMark(c0.s); n++; }
      }));
      if (!n){ toast("无法恢复（判定表不可用或没有粘贴数据）"); return; }
      this.buildFromSegs(this.segsData, this.segsMeta);
      const ta = document.getElementById("p2-paste");
      if (ta) ta.value = this.segsData.map(seg =>
        seg.map(it => it.ch + (it.val ? "[" + it.val + "]" : "")).join("")).join("\n");
      this.syncPickToP3();
      toast("已一键恢复默认读音");
    }
  },

  hideCtxMenu(){
    const m = document.getElementById("p2-ctxmenu");
    if (m) m.style.display = "none";
  },

  /* 音韻地位串 → 读音标识（多等韵带等，与页1 markOf 同规则） */
  sToMark(s){
    const p = parseStatus(s || "");
    if (!p) return "";
    if (p.ym === "麻" && p.dj === "四") p.dj = "三";   // 爹的麻四视同麻三
    const allow = (typeof P1 !== "undefined" && P1.NORM_YM_DENG) ?
      P1.NORM_YM_DENG[p.ym] : null;
    return allow ? p.ym + p.dj + p.tone : p.ym + p.tone;
  },

  /* 页1 改了读音：文本来源的页2 按相同韵段整段同步 */
  applyExternalSegments(segs){
    if (this.src === "p1" || !this.segsData || !segs || !segs.length) return;
    const byText = new Map();
    segs.forEach(seg => byText.set(seg.map(it => it.ch).join(""), seg));
    let n = 0;
    this.segsData.forEach(seg => {
      const src = byText.get(seg.map(it => it.ch).join(""));
      if (!src) return;
      seg.forEach((it, i) => {
        const s = src[i];
        if (s && s.ch === it.ch){ it.val = s.val || ""; it.pos = s.pos || ""; n++; }
      });
    });
    if (!n) return;
    this.buildFromSegs(this.segsData, this.segsMeta);
    const ta = document.getElementById("p2-paste");
    if (ta){
      ta.value = this.segsData
        .map(seg => seg.map(it => it.ch + (it.val ? "[" + it.val + "]" : "")).join(""))
        .join("\n");
    }
  },

  /* 页3 改了读音：只同步两边都有的相同韵段 */
  applyExternalReading(texts, ch, s){
    if (!this.segsData || !texts || !texts.length) return;
    const set = new Set(texts);
    if (this.src === "p1" && typeof P1 !== "undefined" && P1.state.results){
      let n = 0;
      this.segsData.forEach((seg, i) => {
        if (!set.has(seg.map(it => it.ch).join(""))) return;
        const meta = this.segsMeta[i] || {};
        const r = P1.state.results.find(x => x.bi === meta.bi);
        if (!r) return;
        r.chars.forEach(c => {
          if (c.ch !== ch || c.status !== "poly") return;
          /* 只切双读变体（地位没变）不进页1；地位变了才写 polyChoices */
          const eff = P1.state.polyChoices[c.key] || c.chosenKey || "";
          if (eff === s) return;
          P1.state.polyChoices[c.key] = s; n++;
        });
      });
      if (!n){
        /* 地位未变也可能只是双读变体：有选择就按新变体重建 */
        const hasPick = Object.keys(this.pickStore())
          .some(k => k.indexOf(ch + "|") === 0);
        if (hasPick) this.rebuild();
        return;
      }
      P1.recompute();
      this.buildFromSegs(P1.exportSegs(), P1.exportSegsMeta());
      this.src = "p1";
      return;
    }
    const mark = this.sToMark(s);
    let n = 0;
    this.segsData.forEach(seg => {
      if (!set.has(seg.map(it => it.ch).join(""))) return;
      seg.forEach(it => { if (it.ch === ch){ it.val = mark; n++; } });
    });
    if (!n) return;
    this.buildFromSegs(this.segsData, this.segsMeta);
    const ta = document.getElementById("p2-paste");
    if (ta){
      ta.value = this.segsData
        .map(seg => seg.map(it => it.ch + (it.val ? "[" + it.val + "]" : "")).join(""))
        .join("\n");
    }
  },

  applyReadingChange(ch, s, scope, segIdx, pick){
    const mark = this.sToMark(s);
    const era = this.yinEra || "切韵";
    if (pick != null) this.pickStore()[ch + "|" + s + "|" + era] = pick;
    let n = 0;
    if (this.src === "p1" && typeof P1 !== "undefined" && P1.state.results){
      /* 回写页1：polyChoices[key]=音韻地位串 → recompute → 重建 */
      (this.segsData || []).forEach((seg, i) => {
        if (scope === "seg" && i !== segIdx) return;
        const meta = this.segsMeta[i] || {};
        const r = P1.state.results.find(x => x.bi === meta.bi);
        if (!r) return;
        r.chars.forEach(c => {
          if (c.ch !== ch || c.status !== "poly") return;
          /* 只切双读变体（地位没变）不进页1；地位变了才写 polyChoices */
          const eff = P1.state.polyChoices[c.key] || c.chosenKey || "";
          if (eff === s) return;
          P1.state.polyChoices[c.key] = s; n++;
        });
      });
      if (!n){
        /* 单读字没有可改的地位：只切双读变体，重建即可生效 */
        if (pick != null){
          this.rebuild();
          this.syncPickToP3();
          toast("已把「" + ch + "」的" + era + "拟音选为 " +
            (this.yinVariantRaw(ch, s)[pick] || "") + "（图已重建）");
          return;
        }
        toast("页1 中未找到可改的该字读音"); return;
      }
      const texts = [];
      (this.segsData || []).forEach((seg, i) => {
        if (scope === "seg" && i !== segIdx) return;
        if (seg.some(it => it.ch === ch)) texts.push(seg.map(it => it.ch).join(""));
      });
      P1.recompute();   // 页1 重渲染（筛选自动生效）
      const segs = P1.exportSegs();
      this.buildFromSegs(segs, P1.exportSegsMeta());
      this.src = "p1";
      if (typeof P3 !== "undefined" && P3.segs && P3.segs.length){
        try{
          if (P3.src === "p1") P3.fromP1(true);
          else P3.applyExternalReading(texts, ch, s);
        }catch(e){}
      }
    } else {
      /* 回写粘贴数据：改 segsData 的 val → 重建 + 写回输入框 */
      (this.segsData || []).forEach((seg, i) => {
        if (scope === "seg" && i !== segIdx) return;
        seg.forEach(it => {
          if (it.ch === ch){ it.val = mark; n++; }
        });
      });
      if (!n){ toast("未找到可改的该字读音"); return; }
      const texts = [];
      (this.segsData || []).forEach((seg, i) => {
        if (scope === "seg" && i !== segIdx) return;
        if (seg.some(it => it.ch === ch)) texts.push(seg.map(it => it.ch).join(""));
      });
      this.buildFromSegs(this.segsData, this.segsMeta);
      const ta = document.getElementById("p2-paste");
      if (ta){
        ta.value = this.segsData
          .map(seg => seg.map(it => it.ch + (it.val ? "[" + it.val + "]" : "")).join(""))
          .join("\n");
      }
      if (typeof P3 !== "undefined" && P3.src !== "p1"){
        try{ P3.applyExternalReading(texts, ch, s); }catch(e){ /* 页3 未就绪时忽略 */ }
      }
    }
    if (pick != null) this.syncPickToP3();
    toast("已把「" + ch + "」改为 " + this.sToMark(s) + "（" + n + " 处，图已重建）");
  },

  /* 字形匹配集（v8 繁简都认）：字本身 + 简繁转换候选 + 异体字 */
  matchChars(ch){
    const set = new Set([ch]);
    try{
      if (typeof P1 !== "undefined"){
        if (!P1.charMap || !P1.charMap.size) P1.buildS2T();
        (P1.charMap.get(ch) || []).forEach(t => set.add(t));
        /* 反向：图中简体、输入繁体（charMap 反查） */
        P1.charMap.forEach((tards, s) => {
          if (tards.includes(ch)) set.add(s);
        });
        if (!P1.yitiziGraph || !P1.yitiziGraph.size) P1.buildYitizi();
        (P1.yitiziGraph.get(ch) || []).forEach(t => set.add(t));
      }
    }catch(e){ /* 数据未就绪时按字面匹配 */ }
    return set;
  },

  /* 节点按字面匹配（繁简/异体互认） */
  nodesOfChar(ch){
    const set = this.matchChars(ch);
    return this.nodes.filter(n => set.has(n.ch));
  },

  /* v8：双击节点 → 浮层显示包含该字的韵段 */
  showSegPop(n){
    const host = this.canvas.parentNode;
    let pop = document.getElementById("p2-segpop");
    if (!pop){
      pop = document.createElement("div");
      pop.id = "p2-segpop";
      pop.style.cssText = "position:absolute;top:10px;right:10px;z-index:9;" +
        "background:#fffdf6;border:1px solid #d8d2c4;border-radius:6px;" +
        "padding:10px 12px;max-width:420px;max-height:60%;overflow:auto;" +
        "box-shadow:0 2px 10px rgba(0,0,0,.12);font-size:15px;line-height:1.7";
      if (getComputedStyle(host).position === "static")
        host.style.position = "relative";
      host.appendChild(pop);
    }
    const chs = this.matchChars(n.ch);
    const hits = (this.segsData || []).map((seg, i) =>
      ({ no: i + 1,
         text: seg.map(it => it.ch + (it.val ? "[" + it.val + "]" : "")).join(""),
         hit: seg.some(it => chs.has(it.ch)) }))
      .filter(x => x.hit);
    pop.innerHTML = '<div style="font-weight:bold;margin-bottom:6px">包含「' +
      esc(n.ch) + '」的韵段（' + hits.length + '）' +
      '<button id="p2-segpop-x" style="float:right;cursor:pointer;border:none;' +
      'background:none;font-size:15px">✕</button></div>' +
      (hits.length
        ? hits.map(x => '<div>' + x.no + '. ' + esc(x.text) + '</div>').join("")
        : '<div class="mount-note">（当前数据中没有含该字的韵段）</div>');
    pop.style.display = "";
    pop.querySelector("#p2-segpop-x").onclick = () => { pop.style.display = "none"; };
  },
};

/* ============ 页面注册：② 韵脚力导向图 ============ */
registerPage({
  id: "p2",
  nav: "② 韵脚力导向图",
  title: "韵脚力导向图",
  tag: { text: "已开发", cls: "tag-ok" },
  desc: "1. 以韵脚字为节点、相押关系为边绘制：相押越多、关系越近的字聚集越紧；<br>2. 连接算法可选「顺次连接（默认）」或「两两连接」，系联默认同字异音分字，可勾选合并；<br>3. 着色方式四选一：不着色（默认，统一墨色）/ 按聚类 / 按切韵韵母组（同韵异等为不同韵母，可在下方拖拽面板分组+一键按摄分组）/ 按拟音（切韵、盛唐、韵图、北宋、金蒙五套任选，按所选时代拟音韵母自动分组，可拖拽合并；一键按摄：切韵/盛唐/韵图按十六摄，北宋/金蒙为江宕、止蟹、梗曾合并版）；<br>4. 图中单字可修改颜色：把字直接挪到所选颜色的组，着色与导出都按改后的为准；双击图中字可查看所在韵段；右击图中字可修改多音字读音（可选仅某一韵段或所有韵段，改后将按新读音重建图形并回写页1或粘贴框）。",
  deps: ["中古韵字判定表.csv", "中古音韵地位表.csv", "中古多音字表.csv",
         "异体字表.csv", "简繁词组.csv", "广韵释义表.csv", "中古拟音表.csv"],

  mount(el){
    el.innerHTML = "";
    el.appendChild(buildHead(this));

    const srcPanel = document.createElement("div");
    srcPanel.className = "panel";
    srcPanel.innerHTML =
      '<h3>数据来源与系联</h3>' +
      '<div class="opt-row">' +
      '<button id="p2-fromp1" class="btn-primary">用页1结果生成</button>' +
      '<button id="p2-example">载入示例韵段</button>' +
      '<button id="p2-pastebtn">粘贴韵段…</button>' +
      '<button id="p2-import">导入 TXT</button>' +
      '<input type="file" id="p2-file" accept=".txt,text/plain" class="hidden">' +
      '<label><input type="checkbox" id="p2-merge"> 同字异音合并为同一字</label>' +
      '<label>连接算法：<select id="p2-linkmode">' +
      '<option value="seq" selected>顺次连接（相邻相连）</option>' +
      '<option value="pair">两两连接（段内全连）</option></select></label>' +
      "</div>" +
      '<textarea id="p2-paste" class="input-box" style="min-height:110px;display:none" ' +
      'placeholder="每行一个韵段（可含标题与标点，自动提取汉字）；支持 字[韻+等+聲]、字(音韻地位)、字[音韻地位]；带制表符时取最后一列"></textarea>' +
      '<div class="btn-row" id="p2-paste-actions" style="display:none">' +
      '<button id="p2-build" class="btn-primary">生成图形</button>' +
      "</div>" +
      '<div class="mount-note">输入请用<b>繁体</b>；若是简体，请先到页1「转换」模式转换后再粘贴。' +
      '页1 结果含多音字读音，同字异音按不同节点系联，优先用「用页1结果生成」；' +
      '预先选音支持：字[韻+等+聲]（如 思[之平]）、字(音韻地位)（如 去(溪開三C魚上)）、字[音韻地位]（同）；' +
      '无标识时按段内同类韵打分选音：先保整段同声同摄，同分先比常见音、再比段内主流声调；上/去同判定值，故上去通押段按常见音定。</div>';
    el.appendChild(srcPanel);

    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML =
      '<div class="opt-row">' +
      '<label><input type="radio" name="p2-mode" value="uniform" checked> 所有字等大</label>' +
      '<label><input type="radio" name="p2-mode" value="freq"> 出现频率高的字大一些</label>' +
      '<button id="p2-fsup" title="整体放大字号（等比例，两种字体模式通用）">字号＋</button>' +
      '<button id="p2-fsdn" title="整体缩小字号（等比例，两种字体模式通用）">字号−</button>' +
      '<label>着色：<select id="p2-colormode">' +
      '<option value="none" selected>不着色（默认）</option>' +
      '<option value="cluster">按聚类着色</option>' +
      '<option value="yunmugroup">按切韵韵母组着色</option>' +
      '<option value="yin">按拟音着色</option></select></label>' +
      '<label>聚类数 <input type="number" id="p2-k" min="2" max="30" value="5" style="width:60px"></label>' +
      '<label>斥力/引力倍数 <input type="number" id="p2-ratio" min="0" max="100" step="0.1" value="5" style="width:64px"></label>' +
      '<button id="p2-relayout">重新布局</button>' +
      '<span style="display:inline-flex;align-items:center;gap:4px">画布宽 ' +
      '<input type="number" id="p2-w" min="0" max="2400" step="20" value="0" style="width:76px">（0=铺满）' +
      '　高 <input type="number" id="p2-h" min="240" max="1400" step="20" value="800" style="width:76px">' +
      "</span>" +
      '<button id="p2-size">应用尺寸</button>' +
      '<button id="p2-zin">视图放大</button>' +
      '<button id="p2-zout">视图缩小</button>' +
      '<button id="p2-zfit">适应窗口</button>' +
      '<span class="mount-note" style="margin:0">拖字微调 · 滚轮缩放 · 拖空白平移 · 单击字=改组 · 双击字=看所在韵段 · 右击字=改读音</span>' +
      "</div>" +
      '<div class="opt-row" style="margin-top:4px">' +
      '<button id="p2-reset-read">一键恢复默认（读音）</button>' +
      '<button id="p2-reset-grp">一键恢复默认（分组）</button>' +
      '<span class="mount-note" style="margin:0">针对「字」：清掉所有改过的读音 / 改组（单击字可单独改组）</span>' +
      "</div>" +
      '<div class="graph-wrap"><canvas id="p2-canvas"></canvas></div>' +
      '<div class="btn-row">' +
      '<button id="p2-expng">导出图片（PNG）</button>' +
      '<button id="p2-exdata">导出关联数据（Excel）</button>' +
      '<span class="mount-note" style="margin:0">关联数据「节点分组」按割点依次分割（参数行可设组数 2–30）</span>' +
      "</div>" +
      '<div class="stats-line" id="p2-stat"></div>' +
      '<div class="stats-line" id="p2-legend"></div>' +
      '<div id="p2-unassigned-wrap" style="display:none"><h3>未赋韵母</h3><div id="p2-unassigned"></div></div>';
    el.appendChild(panel);

    /* 韵母分组面板（按切韵韵母组 / 按拟音着色时显示） */
    const yg = document.createElement("div");
    yg.className = "panel";
    yg.id = "p2-ygpanel";
    yg.style.display = "none";
    yg.innerHTML =
      "<h3>韵母分组 <span class=\"tag tag-plan\">拖动韵母到分组框；改动即时生效</span></h3>" +
      '<div class="opt-row" id="p2-yinera-row" style="display:none">' +
      "<span>拟音时代：</span>" +
      ["切韵", "盛唐", "韵图", "北宋", "金蒙"].map(e =>
        '<label><input type="radio" name="p2-yinera" value="' + e + '"' +
        ((P2Graph.yinEra || "切韵") === e ? " checked" : "") + "> " + e + "</label>").join("") +
      '<label style="margin-left:12px" title="最小标签按介音+韵母拆开（Ca、C̙aˤn 这种）">' +
      '<input type="checkbox" id="p2-xifen"' + (P2Graph.xifen ? " checked" : "") + "> 韵母细分</label>" +
      "</div>" +
      '<div class="opt-row" id="p2-fhk-row" style="display:none">' +
      '<label title="切韵小标签按开/合拆开（寒开、寒合、麻二开、麻二合）">' +
      '<input type="checkbox" id="p2-fhk"' + (P2Graph.fhk ? " checked" : "") + "> 分开合口</label>" +
      "</div>" +
      '<div class="btn-row">' +
      '<button id="p2-yg-add">添加组</button>' +
      '<button id="p2-yg-reset">重置分组</button>' +
      '<button id="p2-yg-she">一键按摄分组</button>' +
      '<button id="p2-yg-she2">一键按摄分组（不分江宕、止蟹、梗曾）</button>' +
      '<button id="p2-yg-yin" style="display:none">一键按韵母分组</button>' +
      '<button id="p2-yg-split" style="display:none">一键细分</button>' +
      '<span class="mount-note" style="margin:0">未分组的韵母不着色</span>' +
      "</div>" +
      '<div class="yg-wrap" id="p2-groups"></div>' +
      '<div class="ds-head" style="margin-top:14px">韵母池（拖入上方分组框）</div>' +
      '<div class="yg-wrap" id="p2-pool"></div>';
    el.appendChild(yg);

    P2Graph.bind(document.getElementById("p2-canvas"));

    /* 韵母分组面板：渲染 + 拖拽 + 组操作 */
    const renderYG = () => P2Graph.renderYunmuGroups();
    /* 拟音口径下的按钮显隐：前三时代（切韵/盛唐/韵图）按摄；后两时代（北宋/金蒙）用合并版 */
    const syncYinUI = () => {
      const yin = P2Graph.colorMode === "yin";
      const era = P2Graph.yinEra || "切韵";
      const mergeOnly = yin && (era === "北宋" || era === "金蒙");
      const eraRow = yg.querySelector("#p2-yinera-row");
      if (eraRow) eraRow.style.display = yin ? "" : "none";
      const fhkRow = yg.querySelector("#p2-fhk-row");
      if (fhkRow) fhkRow.style.display = (!yin && P2Graph.colorMode === "yunmugroup") ? "" : "none";
      const bShe = yg.querySelector("#p2-yg-she"), bShe2 = yg.querySelector("#p2-yg-she2"),
            bYin = yg.querySelector("#p2-yg-yin");
      if (bShe) bShe.style.display = (!yin || !mergeOnly) ? "" : "none";
      if (bShe2) bShe2.style.display = (!yin || mergeOnly) ? "" : "none";
      if (bYin) bYin.style.display = yin ? "" : "none";
      const bSplit = yg.querySelector("#p2-yg-split");
      if (bSplit) bSplit.style.display = (yin && P2Graph.xifen) ? "" : "none";
    };
    panel.querySelector("#p2-colormode").addEventListener("change", ev => {
      const mode = ev.target.value;
      P2Graph.colorMode = mode;
      if (mode === "yin"){
        P2Graph.yinYm2 = null;
        P2Graph.yunmuGroups = [];
        P2Graph.manualGroup.yunmu = {};
      } else if (mode === "yunmugroup"){
        P2Graph.yunmuGroups = null;
        P2Graph.manualGroup.yunmu = {};
      }
      syncYinUI();
      yg.style.display = (mode === "yunmugroup" || mode === "yin") ? "" : "none";
      if (mode === "yunmugroup"){
        if (!P2Graph.yunmuGroups) P2Graph.buildYunmuGroups();
        renderYG();
        yg.scrollIntoView({ behavior: "smooth", block: "start" });
        toast("请在下方「切韵韵母分组」面板中拖拽韵母入组，或使用一键按摄分组");
      } else if (mode === "yin"){
        P2Graph.presetYinGroups();
        renderYG();
        yg.scrollIntoView({ behavior: "smooth", block: "start" });
        toast("已按「" + (P2Graph.yinEra || "切韵") + "」拟音韵母自动分组，可拖拽合并或改动组名");
      }
      P2Graph.applyColors();
      P2Graph.renderUnassigned();
      P2Graph.updateStatLegend();
      P2Graph.wake();
    });
    const p2xf = yg.querySelector("#p2-xifen");
    if (p2xf) p2xf.addEventListener("change", ev => {
      P2Graph.xifen = ev.target.checked;
      P2Graph.yunmuGroups = [];
      P2Graph.manualGroup.yunmu = {};
      P2Graph.presetYinGroups();
      syncYinUI();
      renderYG();
      P2Graph.applyColors();
      P2Graph.renderUnassigned();
      P2Graph.updateStatLegend();
      P2Graph.wake();
    });
    const p2split = yg.querySelector("#p2-yg-split");
    if (p2split) p2split.addEventListener("click", () => {
      P2Graph.splitYinGroups();
      P2Graph.manualGroup.yunmu = {};
      renderYG();
      P2Graph.applyColors();
      P2Graph.updateStatLegend();
      P2Graph.wake();
    });
    yg.querySelectorAll('input[name="p2-yinera"]').forEach(r =>
      r.addEventListener("change", ev => {
        if (!ev.target.checked) return;
        P2Graph.yinEra = ev.target.value;
        P2Graph.yinYm2 = null;
        P2Graph.yunmuGroups = [];
        P2Graph.manualGroup.yunmu = {};
        P2Graph.presetYinGroups();
        syncYinUI();
        P2Graph.applyColors();
        P2Graph.renderYunmuGroups();
        P2Graph.renderUnassigned();
        P2Graph.updateStatLegend();
        P2Graph.wake();
      }));
    const p2fhk = yg.querySelector("#p2-fhk");
    if (p2fhk) p2fhk.addEventListener("change", ev => {
      P2Graph.fhk = ev.target.checked;
      P2Graph.yunmuGroups = [];
      P2Graph.manualGroup.yunmu = {};
      renderYG();
      P2Graph.applyColors();
      P2Graph.renderUnassigned();
      P2Graph.updateStatLegend();
      P2Graph.wake();
    });
    yg.querySelector("#p2-yg-add").addEventListener("click", () => {
      (P2Graph.yunmuGroups = P2Graph.yunmuGroups || []).push({ name: "组" + (P2Graph.yunmuGroups.length + 1), items: [] });
      renderYG();
      P2Graph.applyColors();
      P2Graph.updateStatLegend();
      P2Graph.wake();
    });
    yg.querySelector("#p2-yg-reset").addEventListener("click", () => {
      /* 重置分组：所有组清空，全部韵母回到「未分组」；字级改组一并清除 */
      P2Graph.yunmuGroups = [];
      P2Graph.manualGroup.yunmu = {};
      renderYG();
      P2Graph.applyColors();
      P2Graph.updateStatLegend();
      P2Graph.wake();
      toast("已重置分组：全部韵母回到未分组（字级改组已清除）");
    });
    yg.querySelector("#p2-yg-she").addEventListener("click", () => {
      if (P2Graph.colorMode === "yin") P2Graph.presetYinSheGroups(false);
      else P2Graph.presetSheGroups(false);
      renderYG();
      P2Graph.applyColors();
      P2Graph.updateStatLegend();
      P2Graph.wake();
    });
    yg.querySelector("#p2-yg-she2").addEventListener("click", () => {
      if (P2Graph.colorMode === "yin") P2Graph.presetYinSheGroups(true);
      else P2Graph.presetSheGroups(true);
      renderYG();
      P2Graph.applyColors();
      P2Graph.updateStatLegend();
      P2Graph.wake();
    });
    const bYin = yg.querySelector("#p2-yg-yin");
    if (bYin) bYin.addEventListener("click", () => {
      P2Graph.presetYinGroups();
      renderYG();
      P2Graph.applyColors();
      P2Graph.updateStatLegend();
      P2Graph.wake();
    });
    yg.addEventListener("change", ev => {
      if (ev.target.classList.contains("gname")){
        P2Graph.yunmuGroups[parseInt(ev.target.dataset.gi, 10)].name = ev.target.value;
        ev.target.classList.toggle("yin", !/^[\u3400-\u9fff]/.test(ev.target.value));
        P2Graph.applyColors();
        P2Graph.updateStatLegend();
      }
    });
    /* 拖拽：chip 拖起 → 分组框/池 接收 */
    const ygHost = yg.querySelector("#p2-groups");
    const ygPool = yg.querySelector("#p2-pool");
    yg.addEventListener("dragstart", ev => {
      const c = ev.target.closest(".chip");
      if (c){
        ev.dataTransfer.setData("text/plain", c.dataset.y);
        ev.dataTransfer.effectAllowed = "move";
        P2Graph._dragFrom = c.dataset.from;
      }
    });
    [ygHost, ygPool].forEach(box => {
      box.addEventListener("dragover", ev => {
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "move";
      });
      box.addEventListener("drop", ev => {
        ev.preventDefault();
        const y = ev.dataTransfer.getData("text/plain");
        const gbox = ev.target.closest(".gbox");
        if (y && gbox && P2Graph._dragFrom !== undefined)
          P2Graph.moveYunmu(y, P2Graph._dragFrom, gbox.dataset.g);
        P2Graph._dragFrom = undefined;
      });
    });

    /* 触屏：HTML5 拖放在手机上不工作，改点选——点韵母选中，再点目标组即移入 */
    yg.addEventListener("click", ev => {
      if (!isTouchDevice()) return;
      const chip = ev.target.closest(".chip");
      if (chip){
        const same = P2Graph._pickY === chip.dataset.y;
        clearPickClasses(yg);
        P2Graph._pickY = same ? null : chip.dataset.y;
        P2Graph._pickFrom = same ? null : chip.dataset.from;
        if (!same){
          chip.classList.add("chip-pick");
          toast("已选「" + chip.dataset.y + "」：再点目标组（含未分组池）即移入；再点它自己＝取消");
        }
        return;
      }
      if (!P2Graph._pickY) return;
      if (ev.target.closest("input,button,select")) return;
      const box = ev.target.closest(".gbox");
      if (!box) return;
      P2Graph.moveYunmu(P2Graph._pickY, P2Graph._pickFrom, box.dataset.g);
      P2Graph._pickY = null; P2Graph._pickFrom = null;
    });

    const setPasteUI = () => {
      document.getElementById("p2-paste").style.display =
        P2Graph.pasteOpen ? "" : "none";
      document.getElementById("p2-paste-actions").style.display =
        P2Graph.pasteOpen ? "" : "none";
    };
    srcPanel.querySelector("#p2-example").addEventListener("click", () => {
      P2Graph.manual = true;
      P2Graph.loadExample(true);
    });
    srcPanel.querySelector("#p2-fromp1").addEventListener("click", () => {
      P2Graph.manual = true;
      P2Graph.buildFromP1();
    });
    srcPanel.querySelector("#p2-pastebtn").addEventListener("click", () => {
      P2Graph.pasteOpen = !P2Graph.pasteOpen;
      setPasteUI();
    });
    srcPanel.querySelector("#p2-import").addEventListener("click", () =>
      document.getElementById("p2-file").click());
    srcPanel.querySelector("#p2-file").addEventListener("change", async ev => {
      const f = ev.target.files && ev.target.files[0];
      if (f){
        P2Graph.manual = true;
        await P2Graph.importFile(f);
        P2Graph.buildFromPaste();
      }
      ev.target.value = "";
    });
    srcPanel.querySelector("#p2-build").addEventListener("click", () => {
      P2Graph.manual = true;
      P2Graph.buildFromPaste();
    });
    srcPanel.querySelector("#p2-merge").addEventListener("change", ev => {
      P2Graph.mergeSame = ev.target.checked;
      P2Graph.rebuild();
    });
    srcPanel.querySelector("#p2-linkmode").addEventListener("change", ev => {
      P2Graph.linkMode = ev.target.value;
      /* 切换算法时带入该算法的默认倍数与输入框范围 */
      P2Graph.repelRatio = P2Graph.RATIO_DEF[P2Graph.linkMode];
      const range = P2Graph.RATIO_RANGE[P2Graph.linkMode];
      const ri = document.getElementById("p2-ratio");
      ri.min = range[0];
      ri.max = range[1];
      ri.value = P2Graph.repelRatio;
      P2Graph.rebuild();
    });

    panel.querySelectorAll('input[name="p2-mode"]').forEach(r =>
      r.addEventListener("change", ev => {
        P2Graph.mode = ev.target.value;
        P2Graph.applyMode();
        P2Graph.wake();
      }));
    /* 字号整体放缩（v9）：等比例作用于所有字，两种字体模式下都可用 */
    const fontStep = k => {
      P2Graph.fontScale = Math.min(4, Math.max(0.3, (P2Graph.fontScale || 1) * k));
      P2Graph.applyMode();
      P2Graph.wake();
      toast("字号整体缩放至 " + Math.round(P2Graph.fontScale * 100) + "%");
    };
    panel.querySelector("#p2-fsup").addEventListener("click", () => fontStep(1.15));
    panel.querySelector("#p2-fsdn").addEventListener("click", () => fontStep(1 / 1.15));
    panel.querySelector("#p2-ratio").addEventListener("change", ev => {
      const range = P2Graph.RATIO_RANGE[P2Graph.linkMode];
      P2Graph.repelRatio = Math.min(range[1],
        Math.max(range[0], parseFloat(ev.target.value) || P2Graph.RATIO_DEF[P2Graph.linkMode]));
      ev.target.value = P2Graph.repelRatio;
      P2Graph.alpha = Math.max(P2Graph.alpha, 0.3);   // 改斥力后重排
      P2Graph.wake();
    });
    panel.querySelector("#p2-relayout").addEventListener("click", () =>
      P2Graph.relayout());
    panel.querySelector("#p2-zin").addEventListener("click", () => P2Graph.zoomBy(1.25));
    panel.querySelector("#p2-zout").addEventListener("click", () => P2Graph.zoomBy(1 / 1.25));
    panel.querySelector("#p2-zfit").addEventListener("click", () => P2Graph.fitView());
    panel.querySelector("#p2-size").addEventListener("click", () => {
      P2Graph.applySize(
        parseInt(document.getElementById("p2-w").value, 10) || 0,
        parseInt(document.getElementById("p2-h").value, 10) || 560);
    });
    panel.querySelector("#p2-expng").addEventListener("click", () =>
      P2Graph.exportPNG());
    panel.querySelector("#p2-exdata").addEventListener("click", () =>
      P2Graph.exportData());
    /* 单字改组改为画布左键弹窗（showGroupMenu）；此处只留两个总体恢复按钮 */
    panel.querySelector("#p2-reset-read").addEventListener("click", () => P2Graph.resetAllReadings());
    panel.querySelector("#p2-reset-grp").addEventListener("click", () => {
      P2Graph.manualGroup.cluster = {};
      P2Graph.manualGroup.yunmu = {};
      P2Graph.applyColors();
      P2Graph.updateStatLegend();
      P2Graph.wake();
      toast("已一键恢复默认分组（字级改组已全部清除）");
    });
    panel.querySelector("#p2-k").addEventListener("change", ev => {
      P2Graph.k = Math.min(30, Math.max(2, parseInt(ev.target.value, 10) || 5));
      ev.target.value = P2Graph.k;
    });
    P2Graph.updateStatLegend();   // 初始化单字改色下拉（不着色时为提示项）
  },

  render(){
    /* 打开页面不自动生成 P2_韵字共现 等旧数据；
       默认数据 = 示例韵段（可直接载入绘制），页1有结果则优先用页1结果 */
    if (typeof P2Graph === "undefined") return;
    if (P2Graph.manual || P2Graph.autoDone) return;
    /* 依赖表未全部就绪时不自动载入（否则会用半套数据生成 0 节点图） */
    const ready = this.deps.every(n => {
      const d = (typeof DataHub !== "undefined") && DataHub.get(n);
      return d && d.objects && d.objects.length;
    });
    if (!ready) return;
    P2Graph.autoDone = true;
    const has = typeof P1 !== "undefined" && P1.state &&
                P1.state.results && P1.state.results.length;
    /* 首次打开不预置示例；只有页1已有结果时才自动取页1，否则等用户点载入/粘贴 */
    if (has) P2Graph.buildFromP1();
  }
});

/* 重算辅助：按当前来源设置重建（合并/算法切换时用） */
P2Graph.rebuild = function(){
  if (this.src === "p1"){ const ok = this.buildFromP1(); if (ok) return; }
  if (this.src === "paste"){
    const t = document.getElementById("p2-paste").value;
    if (t.trim()){ this.buildFromPaste(); return; }
  }
  this.reload();
};
