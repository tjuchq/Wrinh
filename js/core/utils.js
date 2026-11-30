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

/* ---------- xlsx 生成（v0.8，零依赖：STORED zip + OOXML 最小结构） ----------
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

function _xlsxStylesXml(bgs){
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return H + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="1"><font><sz val="11"/><name val="宋体"/></font></fonts>' +
    '<fills count="' + (bgs.length + 1) + '">' +
    '<fill><patternFill patternType="none"/></fill>' +
    bgs.map(hex => '<fill><patternFill patternType="solid"><fgColor rgb="FF' +
      hex.toUpperCase() + '"/><bgColor indexed="64"/></patternFill></fill>').join("") +
    "</fills>" +
    '<borders count="1"><border/></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="' + (bgs.length + 1) + '">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    bgs.map((_, i) => '<xf numFmtId="0" fontId="0" fillId="' + (i + 1) +
      '" borderId="0" xfId="0" applyFill="1"/>').join("") +
    "</cellXfs></styleSheet>";
}

function _xlsxSheetXml(rows, bgIndex){
  const cell = v => {
    const obj = (v && typeof v === "object") ? v : null;
    const val = obj ? obj.v : v;
    let s = "";
    if (obj && obj.bg){
      const hex = String(obj.bg).replace("#", "").toLowerCase();
      if (bgIndex && bgIndex[hex] != null) s = ' s="' + bgIndex[hex] + '"';
    }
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
  /* 收集单元格底色（{v,bg} 形式），生成 fills/styles */
  const bgList = [];
  const bgIndex = {};
  sheets.forEach(s => s.rows.forEach(r => r.forEach(c => {
    if (c && typeof c === "object" && c.bg){
      const hex = String(c.bg).replace("#", "").toLowerCase();
      if (!(hex in bgIndex)){ bgIndex[hex] = bgList.length + 1; bgList.push(hex); }
    }
  })));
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
    entries.push(["xl/worksheets/sheet" + (i + 1) + ".xml", _xlsxSheetXml(s.rows, bgIndex)]));
  entries.push(["xl/styles.xml", _xlsxStylesXml(bgList)]);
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
