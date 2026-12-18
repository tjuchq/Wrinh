"use strict";
/* ================================================================
 * js/core/utils.js —— 通用工具与共享渲染助手
 * 包含：CSV 解析 / 对象转换 / HTML 转义 / 时间戳 / 文件下载 /
 *       提示框 / 页面注册表 / 页头与数据表预览渲染
 * （页面注册表 Pages 放在这里，保证各页模块加载时即可注册）
 * ================================================================ */

/* ---------- CSV 解析（支持引号转义、逗号、CRLF、BOM） ---------- */
function parseCSV(text){
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const rows = [];
  let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++){
    const c = text[i];
    if (inQ){
      if (c === '"'){
        if (text[i + 1] === '"'){ field += '"'; i++; }
        else inQ = false;
      } else field += c;
    }
    else if (c === '"') inQ = true;
    else if (c === ','){ row.push(field); field = ""; }
    else if (c === '\n'){ row.push(field); field = ""; rows.push(row); row = []; }
    else if (c !== '\r') field += c;
  }
  if (field !== "" || row.length){ row.push(field); rows.push(row); }
  return rows.filter(r => !(r.length === 1 && (r[0] || "").trim() === ""));
}

/* 首行作表头，转为对象数组 */
function toObjects(rows){
  if (!rows.length) return [];
  const head = rows[0].map(h => h.trim());
  return rows.slice(1).map(r => {
    const o = {};
    head.forEach((h, i) => { o[h] = i < r.length ? r[i].trim() : ""; });
    return o;
  });
}

/* ---------- 其他小工具 ---------- */
function esc(s){
  return String(s).replace(/[&<>"]/g,
    m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
}

function humanFetchError(err){
  const s = String(err || "");
  if (s.indexOf("Failed to fetch") >= 0 || s.indexOf("NetworkError") >= 0)
    return "无法读取数据文件 —— 请确认 data/data-bundle.js 已生成（python tools/build_data_bundle.py），或用 python server.py 起本地服务";
  return s;
}

function stamp(){
  const d = new Date(), p = n => (n < 10 ? "0" : "") + n;
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) +
         "_" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

function downloadFile(name, content, mime){
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* 复制文本到剪贴板：优先 Clipboard API，失败回退 execCommand（file:// 也能用） */
function copyText(text){
  const fallback = () => {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try{ document.execCommand("copy"); }catch(e){ /* 忽略 */ }
    ta.remove();
  };
  if (navigator.clipboard && navigator.clipboard.writeText)
    return navigator.clipboard.writeText(text).catch(fallback);
  fallback();
}

/* ---------- 《廣韻》释义（data/广韵释义表.csv；来源 untPhesoca QYS4MCPDict） ---------- */
const GLOSS_TABLE = "广韵释义表.csv";
let _glossIndex = null;

function glossRowsOf(ch){
  const d = (typeof DataHub !== "undefined") ? DataHub.get(GLOSS_TABLE) : null;
  if (!_glossIndex){
    if (!d || !d.objects || !d.objects.length) return [];
    const m = new Map();
    d.objects.forEach(o => {
      const c = (o["字頭"] || o["字"] || "").trim();
      if (!c) return;
      const add = k => {
        if (!k) return;
        if (!m.has(k)) m.set(k, []);
        if (m.get(k).indexOf(o) < 0) m.get(k).push(o);
      };
      add(c);
      /* 字头带异体注的（如 爼〈俎〉、𪔝〈𪔜〉）：拆开也让两边的字查得到 */
      const mm = c.match(/^([^〈]+)〈([^〉]+)〉$/);
      if (mm){
        add(mm[1].trim());
        for (const x of mm[2]) add(x);
      }
    });
    _glossIndex = m;
  }
  return _glossIndex.get(ch) || [];
}

/* 常见读音/判定值索引：释义弹窗等多处共用 */
let _commonIdx = null, _judgeValIdx = null;
function commonReadingOf(ch){
  if (!_commonIdx || !_commonIdx.size){
    const d = (typeof DataHub !== "undefined") ? DataHub.get("中古韵字判定表.csv") : null;
    const m = new Map();
    ((d && d.objects) || []).forEach(o => {
      const c = (o["字"] || "").trim(), p = (o["音韻地位"] || "").trim();
      if (c && p && o["常见音"] === "1" && !m.has(c)) m.set(c, p);
    });
    if (m.size) _commonIdx = m;
  }
  return _commonIdx ? (_commonIdx.get(ch) || "") : "";
}
function judgeValOf(pos){
  if (!_judgeValIdx || !_judgeValIdx.size){
    const d = (typeof DataHub !== "undefined") ? DataHub.get("中古韵字判定表.csv") : null;
    const m = new Map();
    ((d && d.objects) || []).forEach(o => {
      const p = (o["音韻地位"] || "").trim(), v = (o["判定值"] || "").trim();
      if (p && v && !m.has(p)) m.set(p, v);
    });
    if (m.size) _judgeValIdx = m;
  }
  return _judgeValIdx ? (_judgeValIdx.get(pos) || "") : "";
}
function sortGlossRows(ch, rows){
  const common = commonReadingOf(ch);
  const VAL = ["A", "AQ", "N", "NQ", "Q"];
  return rows.slice().sort((a, b) => {
    const pa = (a["切韻音系描述"] || "").trim();
    const pb = (b["切韻音系描述"] || "").trim();
    const ca = pa === common, cb = pb === common;
    if (ca !== cb) return ca ? -1 : 1;
    const va = VAL.indexOf(judgeValOf(pa)), vb = VAL.indexOf(judgeValOf(pb));
    if (va !== vb) return (va < 0 ? 9 : va) - (vb < 0 ? 9 : vb);
    return pa.localeCompare(pb, "zh");
  });
}

function normFq(s){ return String(s || "").replace(/[切音\s]/g, ""); }

/* 反切校注：X〈Y〉/X｟Y｠/X〖Y〗 可能是「X 改成 Y」，也可能只是异文；
   查读音时两种都试（扶涕〈沸〉切 → 扶沸 / 扶涕），避免漏配（2026-12-17） */
function fqKeys(s){
  const raw = String(s || "").trim();
  const out = [normFq(raw)];
  /* 反切并列：“五剄（五冷）”“仕叱（崱瑟 仕乙）”→ 主切与括号内各切都算 */
  const pm = raw.match(/^(.*?)[（(](.*?)[）)]\s*$/);
  if (pm){
    out.push(normFq(pm[1]));
    pm[2].split(/[\s、,，]+/).forEach(x => out.push(normFq(x)));
  }
  let t = raw;
  for (let i = 0; i < 6; i++){
    const t2 = t.replace(/(.)[〈｟〖]([^〉｠〗]*)[〉｠〗]/, "$2");
    if (t2 === t) break;
    t = t2;
  }
  out.push(normFq(t));
  out.push(normFq(raw.replace(/[〈｟〖][^〉｠〗]*[〉｠〗]/g, "")));
  return out.filter((x, i) => x && out.indexOf(x) === i);
}

function glossTextOf(o){
  const a = (o["釋義"] || "").trim(), b = (o["王三釋義"] || "").trim();
  return a && b ? a + "；" + b : (a || b);
}
function glossForReading(ch, fanqie){
  const rows = glossRowsOf(ch);
  if (!rows.length) return "";
  const keys = fqKeys(fanqie);
  if (keys.length){
    const hit = rows.find(o => {
      const rk = fqKeys(o["反切或直音"]);
      return rk.some(x => keys.indexOf(x) >= 0);
    });
    if (hit) return glossTextOf(hit);
  }
  return rows.length === 1 ? glossTextOf(rows[0]) : "";
}

async function ensureGlossLoaded(){
  if (typeof DataHub === "undefined") return;
  const d = DataHub.get(GLOSS_TABLE);
  if (!d || !d.objects || !d.objects.length){
    try{ await DataHub.load(GLOSS_TABLE); }catch(e){ /* 离线且快照缺表时静默 */ }
  }
  _glossIndex = null;
}

async function showGlossPopup(ch, ev, fanqie){
  await ensureGlossLoaded();
  const old = document.getElementById("gloss-pop");
  if (old) old.remove();
  const rows = sortGlossRows(ch, glossRowsOf(ch));
  const keys = fqKeys(fanqie);
  const pop = document.createElement("div");
  pop.id = "gloss-pop";
  pop.style.cssText = "position:fixed;z-index:70;background:#fffdf6;border:1px solid #d8d2c4;" +
    "border-radius:8px;padding:10px 12px;box-shadow:0 4px 18px rgba(0,0,0,.2);font-size:15px;" +
    "line-height:1.7;max-width:min(560px,92vw);max-height:60vh;overflow:auto";
  const body = rows.length
    ? rows.map(o => {
        const on = keys.length && fqKeys(o["反切或直音"]).some(x => keys.indexOf(x) >= 0);
        return '<div class="gloss-row' + (on ? " on" : "") + '">' +
          '<div class="gloss-rh">' + esc(o["切韻音系描述"] || "") +
          "（" + esc(o["反切或直音"] || "") + "）</div>" +
          '<div class="gloss-tx">' + esc(glossTextOf(o) || "（无释文）") + "</div></div>";
      }).join("")
    : '<div class="mount-note">暂无《廣韻》释义（该字未收或数据未加载）。</div>';
  pop.innerHTML =
    '<div style="font-weight:bold;margin-bottom:4px">字「' + esc(ch) + "」释义" +
    ' <button id="gloss-pop-close" style="float:right;border:none;background:none;cursor:pointer;font-size:16px;line-height:1">✕</button></div>' +
    body;
  document.body.appendChild(pop);
  pop.style.left = Math.max(8, Math.min((ev && ev.clientX) || 200,
    window.innerWidth - (pop.offsetWidth + 24))) + "px";
  pop.style.top = Math.max(8, Math.min((ev && ev.clientY) || 120,
    window.innerHeight - (pop.offsetHeight + 24))) + "px";
  pop.querySelector("#gloss-pop-close").onclick = () => pop.remove();
  setTimeout(() => document.addEventListener("click", function close(){
    pop.remove();
    document.removeEventListener("click", close);
  }), 0);
}

/* ============================================================
   段内多音字消歧（页1/页2/页3 共用一套规则，改这里即三处同时生效）
   主分（整数，先保「整段同声同摄」）：
     判定值段内支持 ×100 ＋ 韵母支持 ×5 ＋ 本摄支持 ×3 ＋ 互认摄支持
   主分相同才看附加分（两项都小于 1，越不过任何一级主分）：
     常见音 +0.6 —— 得分一样时先取本字的常见音
     同调 +0.2 —— 候选声调＝段内主流声调（常见音分不出高下时才管用）
   判定值把上/去并成一类（AQ/NQ），所以上去通押段里上、去两读主分相同，
   由常见音在两读之间定夺——否则「處/去」这类字会被排在前面那条罕用上声吃掉。
   ============================================================ */
function segToneOf(s){
  const t = String(s || "").trim().slice(-1);
  return "平上去入".indexOf(t) >= 0 ? t : "";
}

/* 段内主流声调；上去通押、或声调支持各半时返回空（＝不按声调加分） */
function segToneMain(tcnt){
  const n = tcnt || {};
  if (n.上 && n.去 && !n.平 && !n.入) return "";
  const ks = Object.keys(n).filter(k => n[k] > 0)
    .sort((a, b) => (n[b] - n[a]) || ("平上去入".indexOf(a) - "平上去入".indexOf(b)));
  if (!ks.length) return "";
  if (ks.length > 1 && n[ks[0]] === n[ks[1]]) return "";
  return ks[0];
}

/* 单个候选在本段内的得分；ctx = { cnt, rcnt, scnt, tone } */
function segScoreOf(v, yunmu, she, tone, common, ctx){
  const cnt = ctx.cnt || {}, rcnt = ctx.rcnt || {}, scnt = ctx.scnt || {};
  const allyMap = (typeof P1 !== "undefined" && P1.SHE_ALLY) ? P1.SHE_ALLY
    : ((typeof P3_SHE_ALLY !== "undefined") ? P3_SHE_ALLY : {});
  const ally = allyMap[she] || {};
  let a = 0;
  Object.keys(ally).forEach(k => { a += (scnt[k] || 0) * ally[k]; });
  const base = (cnt[v] || 0) * 100 + (rcnt[yunmu] || 0) * 5 + (scnt[she] || 0) * 3 + a;
  let s = base;
  if (common) s += 0.6;
  if (ctx.tone && tone === ctx.tone) s += 0.2;
  return s;
}

/* 段内多音字消歧的唯一实现：页1 提取/转换、页2 力导向、页3 押韵分析都调本函数，
   不再各写一份打分循环（2026-12-18 统一）。
   items = [{ cands:[候选], chosen:当前候选, fixed:是否人为指定 }]；
   候选字段：s 音韻地位、v 判定值、yunmu 韻+等、she 攝、tone 聲、common 是否常见音。
   逐字处理：把该字从段内计数中剔除后按 segScoreOf 打分，胜者写回 chosen；
   已定读音（fixed）与单读字只作为其它字的段内环境，不被改动。 */
function segResolveReadings(items){
  const list = items || [];
  const tally = excl => {
    const cnt = {}, rcnt = {}, scnt = {}, tcnt = {};
    list.forEach(it => {
      if (it === excl) return;
      const c = it.chosen;
      if (!c) return;
      if (c.v) cnt[c.v] = (cnt[c.v] || 0) + 1;
      const ym = c.yunmu || c.ym || "";
      if (ym) rcnt[ym] = (rcnt[ym] || 0) + 1;
      if (c.she) scnt[c.she] = (scnt[c.she] || 0) + 1;
      const td = c.tone || segToneOf(c.s || c.pos);
      if (td) tcnt[td] = (tcnt[td] || 0) + 1;
    });
    return { cnt: cnt, rcnt: rcnt, scnt: scnt, tcnt: tcnt };
  };
  list.forEach(it => {
    if (it.fixed) return;
    const cands = (it.cands || []).filter(c => c && (c.s || c.pos));
    if (cands.length < 2) return;
    const t = tally(it);
    const ctx = { cnt: t.cnt, rcnt: t.rcnt, scnt: t.scnt, tone: segToneMain(t.tcnt) };
    let best = null, bs = -1;
    cands.forEach(cd => {
      const s = segScoreOf(cd.v, cd.yunmu || cd.ym || "", cd.she || "",
        cd.tone || segToneOf(cd.s || cd.pos), !!cd.common, ctx);
      if (s > bs){ bs = s; best = cd; }
    });
    if (best && bs <= 0){
      const cc = cands.find(x => x.common);
      if (cc) best = cc;
    }
    if (best) it.chosen = best;
  });
  return list;
}
/* 弹窗按视口定位（配合 position:fixed + document.body）：
   容器有 overflow:hidden 时，绝对定位的弹窗会被裁切，故一律挂到 body 上算坐标。 */
function placePopAt(pop, ev){
  pop.style.display = "";
  const w = pop.offsetWidth || 300;
  const h = Math.min(pop.offsetHeight || 200, window.innerHeight * 0.8);
  pop.style.left = Math.max(8, Math.min(((ev && ev.clientX) || 200) + 6,
    window.innerWidth - (w + 12))) + "px";
  pop.style.top = Math.max(8, Math.min(((ev && ev.clientY) || 120) + 6,
    window.innerHeight - (h + 12))) + "px";
}

/* 触屏判定：平板「桌面模式」也报 maxTouchPoints，故不依赖 ontouchstart */
function isTouchDevice(){
  return (typeof matchMedia === "function" && matchMedia("(hover:none)").matches) ||
         (navigator.maxTouchPoints || 0) > 0;
}

/* 点选态（手机端拖放的替代交互）清空 */
function clearPickClasses(root){
  (root || document).querySelectorAll(".chip-pick,.gbox-pick").forEach(x => {
    x.classList.remove("chip-pick"); x.classList.remove("gbox-pick");
  });
}

/* 移动端：长按模拟右击（派发 contextmenu），对全局生效 */
(function installLongPressContextMenu(){
  if (!isTouchDevice()) return;
  const DUR = 550, MOVE = 12;
  let timer = null, sx = 0, sy = 0, target = null;
  const clear = () => { if (timer){ clearTimeout(timer); timer = null; } };
  document.addEventListener("touchstart", ev => {
    if (ev.touches.length !== 1) return;
    const t = ev.touches[0];
    sx = t.clientX; sy = t.clientY; target = ev.target;
    clear();
    timer = setTimeout(() => {
      timer = null;
      if (!target || !target.dispatchEvent) return;
      target.dispatchEvent(new MouseEvent("contextmenu", {
        bubbles: true, cancelable: true, clientX: sx, clientY: sy, button: 2
      }));
    }, DUR);
  }, { passive: true });
  document.addEventListener("touchmove", ev => {
    if (!timer) return;
    const t = ev.touches[0];
    if (!t || Math.abs(t.clientX - sx) > MOVE || Math.abs(t.clientY - sy) > MOVE) clear();
  }, { passive: true });
  document.addEventListener("touchend", clear, { passive: true });
  document.addEventListener("touchcancel", clear, { passive: true });
})();

/* ---------- xlsx 生成（v8，零依赖：STORED zip + OOXML 最小结构） ----------
   makeXlsx([{name:"表名", rows:[[单元格,...],...]}]) → Blob（真 .xlsx，
   Excel/WPS 直接打开；单元格 string=文本、number=数值） */
function escXml(s){
  return String(s).replace(/[&<>"]/g,
    m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
}

const _CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++){
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(u8){
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = _CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function _xlsxStylesXml(bgs, bds, xfs){
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const side = (tag, on) => on
    ? '<' + tag + ' style="medium"><color rgb="FF3F3A32"/></' + tag + '>'
    : '<' + tag + "/>";
  return H + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="1"><font><sz val="11"/><name val="宋体"/></font></fonts>' +
    '<fills count="' + (bgs.length + 1) + '">' +
    '<fill><patternFill patternType="none"/></fill>' +
    bgs.map(hex => '<fill><patternFill patternType="solid"><fgColor rgb="FF' +
      hex.toUpperCase() + '"/><bgColor indexed="64"/></patternFill></fill>').join("") +
    "</fills>" +
    '<borders count="' + (bds.length + 1) + '">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    bds.map(k => '<border>' + side("left", k.includes("l")) + side("right", k.includes("r")) +
      side("top", k.includes("t")) + side("bottom", k.includes("b")) +
      '<diagonal/></border>').join("") +
    "</borders>" +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="' + xfs.length + '">' +
    xfs.map(xf => '<xf numFmtId="0" fontId="0" fillId="' + xf.fill + '" borderId="' + xf.border +
      '" xfId="0"' + (xf.fill ? ' applyFill="1"' : "") +
      (xf.border ? ' applyBorder="1"' : "") + "/>").join("") +
    "</cellXfs></styleSheet>";
}

function _xlsxSheetXml(rows, styleOf){
  const cell = v => {
    const obj = (v && typeof v === "object") ? v : null;
    const val = obj ? obj.v : v;
    const idx = styleOf(v);
    const s = idx ? ' s="' + idx + '"' : "";
    if (typeof val === "number" && isFinite(val))
      return "<c" + s + "><v>" + val + "</v></c>";
    return '<c' + s + ' t="inlineStr"><is><t xml:space="preserve">' +
      escXml(val == null ? "" : val) + "</t></is></c>";
  };
  const body = rows.map(r => "<row>" + r.map(cell).join("") + "</row>").join("");
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    "<sheetData>" + body + "</sheetData></worksheet>";
}

function _zipStore(entries){
  /* entries: [ [name, stringContent], ... ]（全部 STORED 不压缩，xlsx 合法） */
  const enc = new TextEncoder();
  const chunks = [], central = [];
  let offset = 0;
  entries.forEach(([name, content]) => {
    const nb = enc.encode(name), cb = enc.encode(content);
    const crc = crc32(cb);
    const lh = new Uint8Array(30 + nb.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0x0800, true);            // UTF-8 文件名
    dv.setUint16(8, 0, true);                 // STORED
    dv.setUint32(14, crc, true);
    dv.setUint32(18, cb.length, true);
    dv.setUint32(22, cb.length, true);
    dv.setUint16(26, nb.length, true);
    lh.set(nb, 30);
    chunks.push(lh, cb);
    const ch = new Uint8Array(46 + nb.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, cb.length, true);
    cv.setUint32(24, cb.length, true);
    cv.setUint16(28, nb.length, true);
    cv.setUint32(42, offset, true);
    ch.set(nb, 46);
    central.push(ch);
    offset += lh.length + cb.length;
  });
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end],
    { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

function makeXlsx(sheets){
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  /* 收集单元格样式（{v,bg} 底色；{v,bd:{t,l,b,r}} 黑框），生成 fills/borders/cellXfs */
  const bgs = [], bgIx = {}, bds = [], bdIx = {};
  const xfs = [{ fill: 0, border: 0 }], xfIx = {};
  const styleOf = c => {
    let bg = "", bk = "", borderId = 0;
    if (c && typeof c === "object"){
      if (c.bg){
        bg = String(c.bg).replace("#", "").toLowerCase();
        if (!(bg in bgIx)){ bgIx[bg] = bgs.length + 1; bgs.push(bg); }
      }
      if (c.bd){
        const b = c.bd;
        bk = (b.t ? "t" : "") + (b.l ? "l" : "") + (b.b ? "b" : "") + (b.r ? "r" : "");
      }
    }
    if (!bg && !bk) return 0;
    if (bk){
      if (!(bk in bdIx)){ bdIx[bk] = bds.length + 1; bds.push(bk); }
      borderId = bdIx[bk];
    }
    const key = bg + "|" + bk;
    if (!(key in xfIx)){
      xfIx[key] = xfs.length;
      xfs.push({ fill: bg ? bgIx[bg] : 0, border: borderId });
    }
    return xfIx[key];
  };
  const entries = [];
  entries.push(["[Content_Types].xml",
    H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) +
      '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("") +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    "</Types>"]);
  entries.push(["_rels/.rels",
    H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    "</Relationships>"]);
  entries.push(["xl/workbook.xml",
    H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
    sheets.map((s, i) => '<sheet name="' + escXml(s.name) + '" sheetId="' + (i + 1) +
      '" r:id="rId' + (i + 1) + '"/>').join("") + "</sheets></workbook>"]);
  entries.push(["xl/_rels/workbook.xml.rels",
    H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) +
      '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" ' +
      'Target="worksheets/sheet' + (i + 1) + '.xml"/>').join("") +
    '<Relationship Id="rId' + (sheets.length + 1) +
    '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    "</Relationships>"]);
  sheets.forEach((s, i) =>
    entries.push(["xl/worksheets/sheet" + (i + 1) + ".xml", _xlsxSheetXml(s.rows, styleOf)]));
  entries.push(["xl/styles.xml", _xlsxStylesXml(bgs, bds, xfs)]);
  return _zipStore(entries);
}

/* ---------- 提示框 ---------- */
/* 文本资源读取：优先 fetch（http），file:// 或失败时回退内置快照 window.__P3_FILES__ */
async function fetchText(url){
  const embedded = (window.__P3_FILES__ &&
    Object.prototype.hasOwnProperty.call(window.__P3_FILES__, url))
    ? window.__P3_FILES__[url] : null;
  if (location.protocol === "file:" && embedded != null) return embedded;
  try{
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.text();
  }catch(e){
    if (embedded != null) return embedded;
    throw e;
  }
}

function toast(msg){
  const box = document.getElementById("toast-box");
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.remove(), 4500);
}

/* ---------- 页面注册表（各页模块调用 registerPage 即可） ---------- */
const Pages = {};
function registerPage(p){ Pages[p.id] = p; }

/* ---------- 页头（标题 + 状态标签 + 描述） ---------- */
function buildHead(page){
  const h = document.createElement("div");
  h.innerHTML = "<h2>" + esc(page.title) +
    (page.tag ? ' <span class="tag ' + page.tag.cls + '">' + esc(page.tag.text) +
      "</span>" : "") +
    '</h2><p class="desc">' + page.desc + "</p>";
  return h;
}

/* ---------- 数据表预览（自动跟随 CSV 表头；供需要展示数据源的页使用） ---------- */
function renderDataTable(name){
  const d = DataHub.get(name);
  const wrap = document.createElement("div");
  const head = document.createElement("div");
  head.className = "ds-head";
  const time = d && d.updatedAt
    ? d.updatedAt.toLocaleTimeString("zh-CN", { hour12: false }) : "—";
  head.innerHTML = '<span>数据源：<code>data/' + esc(name) + '</code></span>' +
                   '<span>更新于 ' + esc(time) + '</span>';
  wrap.appendChild(head);

  if (!d || d.error){
    const p = document.createElement("div");
    p.className = "ds-err";
    p.textContent = "加载失败：" + (d && d.error ? d.error : "尚未加载");
    wrap.appendChild(p);
    return wrap;
  }
  if (!d.objects.length){
    const p = document.createElement("div");
    p.className = "ds-empty";
    p.textContent = "表为空（仅表头或无内容）。";
    wrap.appendChild(p);
    return wrap;
  }
  const MAX = 8;
  const cols = Object.keys(d.objects[0]);
  const table = document.createElement("table");
  let html = "<thead><tr>" + cols.map(c => "<th>" + esc(c) + "</th>").join("") +
             "</tr></thead><tbody>";
  d.objects.slice(0, MAX).forEach(o => {
    html += "<tr>" + cols.map(c => "<td>" + esc(o[c] == null ? "" : o[c]) +
             "</td>").join("") + "</tr>";
  });
  html += "</tbody>";
  table.innerHTML = html;
  wrap.appendChild(table);
  if (d.objects.length > MAX){
    const p = document.createElement("div");
    p.className = "ds-empty";
    p.textContent = "… 其余 " + (d.objects.length - MAX) +
      " 行从略（数据已完整载入内存）。";
    wrap.appendChild(p);
  }
  return wrap;
}

/* 依赖 CSV 预览区（页3/页4 使用；页1/页2 不展示数据源） */
function renderDeps(page, el){
  let zone = el.querySelector(".deps-zone");
  if (!zone){
    zone = document.createElement("div");
    zone.className = "deps-zone";
    el.appendChild(zone);
  }
  zone.innerHTML = "";
  const note = document.createElement("div");
  note.className = "mount-note";
  note.innerHTML = "本页依赖的数据表：" +
    page.deps.map(n => "<code>data/" + esc(n) + "</code>").join(" · ") +
    "<br>在 Excel 中修改并保存 CSV 后，约 1 秒内本区自动刷新。";
  zone.appendChild(note);
  page.deps.forEach(n => zone.appendChild(renderDataTable(n)));
}

/* ============================================================
 * 拟音韵母各时代固定默认排序（用户 2026-12-03 给定五套全量）
 * 页2/页3 一键分组与韵母池、页6 邻韵组与自选韵母清单均按此排序。
 * ============================================================ */
/* 汉字判定（含扩展 B 及以后：𣅝、𤜼 等） */
const CJK_ONE_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u{20000}-\u{2FA1F}]/u;

/* 细分标签：介音串（CV/C̙V/CwVˤ…）＋韵母 → 标签。V 换成韵母；末尾 ˤ 落在韵腹（韵母第一个元音）后面，如 C̙Vˤ＋an → C̙aˤn，韵母本身带 ˤ 则不重复加。 */
function yinComboLabel(medial, unit){
  const m = String(medial || "CV").trim();
  const u = String(unit || "");
  if (!u) return m;
  if (!/ˤ$/.test(m) || m.indexOf("V") < 0) return m.replace(/V/g, u);
  const pre = m.slice(0, -1).replace(/V/g, "");
  const k = u.search(/[aeiouɨɛɑʌɔyəæ]/);
  const nu = (k >= 0 && u.charAt(k + 1) === "ˤ") ? u
    : (k >= 0 ? u.slice(0, k + 1) + "ˤ" + u.slice(k + 1) : u + "ˤ");
  return pre + nu;
}

const YIN_ORD_BY_ERA_DEFAULT = {
  "切韵": ["uŋ","oŋ","oˤŋ","e","i","ɨ","ɨj","ə","o","ej","ɑj","eˤ","eˤj","aˤj","əj",
    "in","ɨn","un","ən","ɑn","aˤn","eˤn","en","əw","aˤw","ew","ɑ","aˤ","a","ɑŋ","aˤŋ","aŋ",
    "eˤŋ","eŋ","ɨŋ","əŋ","u","iw","im","əm","ɑm","aˤm","eˤm","em","uk","ok","oˤk",
    "it","ɨt","ut","ət","ɑt","aˤt","eˤt","et","ɑk","aˤk","ak","eˤk","ek","ɨk","ək",
    "ip","əp","ɑp","aˤp","eˤp","ep"],
  "盛唐": ["ɨwŋ","uŋ","aˤwŋ","ie","i","ɨj","ɨ","u","ej","ɑj","aˤj","əj","in","ɨn","un","ən",
    "ɑn","aˤn","en","ɑw","aˤw","ew","ɑ","aˤ","a","ɑŋ","aŋ","aˤŋ","eŋ","ɨŋ","ɨw","im",
    "ɑm","aˤm","em","əm","ɨwk","uk","aˤwk","it","ɨt","ut","ət","ɑt","aˤt","et",
    "ɑk","ak","aˤk","ek","ɨk","ip","ɑp","aˤp","ep","əp"],
  "韵图": ["ɨwŋ","uŋ","ɑŋ","aˤwŋ","i","ɨ","u","ɛj","ɑj","aˤj","in","un","ɨn","ɑn","aˤn","ɛn",
    "ɑw","aˤw","ɛw","ɑ","aˤ","a","ɛŋ","ɛˤŋ","ɨŋ","ɨw","im","ɑm","aˤm","ɛm","ɨwk","uk",
    "ɑk","aˤwk","it","ut","ɨt","ɑt","aˤt","ɛt","ɛk","ɛˤk","ɨk","ip","ɑp","aˤp","ɛp"],
  "北宋": ["uŋ","ɑŋ","aŋ","i","yj","ɨ","uj","ɯ","u","ɑj","aj","in","yn","ɨn","un","ɑn","an","ɛn",
    "ɑw","aw","ɛw","ʌ","a","iŋ","yjŋ","iˤŋ","ɨjŋ","iw","ɨw","im","ɨm","ɑm","am","ɛm",
    "uk","ɑwk","awk","it","yt","ɨt","ut","ɑt","at","ɛt","ik","yjk","iˤk","ɨjk","ip","ɨp","ɑp","ap","ɛp"],
  "金蒙": ["uŋ","aŋ","i","yj","ɨ","uj","u","aj","in","yn","ɨn","un","ɔn","an","ɛn","aw","ɛw",
    "ʌ","ɔ","a","ɛ","iŋ","yŋ","ɨŋ","iw","ɨw","im","ɨm","am","ɛm","uʔ","awʔ","iʔ","yʔ",
    "yjʔ","ɨʔ","ɨjʔ","ajʔ","ʌʔ","ɔʔ","aʔ","ɛʔ"],
};

/* ============================================================
   触屏适配（手机端）
   ============================================================ */

/* 桌面文案在手机上说不通：右击→长按、滚轮缩放→双指缩放。
   页面用 innerHTML 重绘，故用 MutationObserver 持续替换；
   替换后文本不再含触发词，观察器不会自激循环。 */
const TOUCH_WORD_MAP = [
  ["把韵母拖进组", "点韵母再点组移入"], ["拖入上方分组框", "点选后移入上方分组"],
  ["拖动韵母到分组框", "点韵母再点分组框"],
  ["按住 ≡ 上下拖动调顺序", "点行头再点另一行调顺序"],
  ["拖动行头「≡」上下交换", "点行头再点另一行交换"],
  ["拖拽韵母入组", "点选韵母入组"], ["拖拽合并", "点选合并"],
  ["拖拽分组", "点选分组"], ["拖拽面板", "分组面板"],
  ["拖动组框", "点组框两下"], ["拖动行头", "点行头"],
  ["拖进去", "点选移入"], ["拖进组", "点选移入"], ["拖入", "移入"],
  ["滚轮缩放", "双指缩放"], ["右键", "长按"], ["右击", "长按"]];

function touchWord(s){
  for (const [a, b] of TOUCH_WORD_MAP){
    if (s.indexOf(a) >= 0) s = s.split(a).join(b);
  }
  return s;
}

function applyTouchWording(root){
  if (!root || root.nodeType !== 1) return;
  /* title 提示在手机上靠点击读出，文案同样要换成触屏说法 */
  const titled = root.matches && root.matches("[title]") ? [root] : [];
  titled.push.apply(titled, root.querySelectorAll("[title]"));
  for (const el of titled){
    const t = el.getAttribute("title");
    if (t){
      const n = touchWord(t);
      if (n !== t) el.setAttribute("title", n);
    }
  }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = tw.nextNode())){
    if (!n.nodeValue) continue;
    const s = touchWord(n.nodeValue);
    if (s !== n.nodeValue) n.nodeValue = s;
  }
}

(function installTouchWording(){
  if (!isTouchDevice()) return;
  applyTouchWording(document.body);
  if (typeof MutationObserver === "undefined") return;
  new MutationObserver(muts => {
    const roots = new Set();
    for (const m of muts){
      if (m.type === "childList"){
        m.addedNodes.forEach(nd => {
          const el = nd.nodeType === 1 ? nd : nd.parentElement;
          if (el) roots.add(el);
        });
      } else if (m.type === "characterData"){
        const t = m.target.nodeValue || "";
        if (TOUCH_WORD_MAP.some(([a]) => t.indexOf(a) >= 0)) roots.add(m.target.parentElement);
      }
    }
    roots.forEach(r => applyTouchWording(r));
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
})();

/* 手机上没有悬停：点一下带 title 的元素，把提示内容显示出来 */
(function installTouchTitleHints(){
  if (!isTouchDevice()) return;
  let last = "", lastT = 0;
  document.addEventListener("click", ev => {
    const el = ev.target && ev.target.closest ? ev.target.closest("[title]") : null;
    if (!el) return;
    const t = (el.getAttribute("title") || "").trim();
    if (!t) return;
    const now = Date.now();
    if (t === last && now - lastT < 1200) return;
    last = t; lastT = now;
    toast(t);
  }, { passive: true });
})();
