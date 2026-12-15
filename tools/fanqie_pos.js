#!/usr/bin/env node
/* 反切 → 音韻地位 推导（tshet-uinh 執行反切）
 * 用法：node tools/fanqie_pos.js <pairs.csv> [out.csv]
 * pairs.csv 表头：字,反切（反切取上字+下字，两字，如「崇玄」；「音某」类直音条目跳过）
 * 依赖：npm tshet-uinh（先找本仓库 node_modules，再找 D:\workspace\qita\tmp\qy2\node_modules）
 */
"use strict";
const fs = require("fs"), path = require("path");
function loadLib(){
  for (const t of ["tshet-uinh", "D:/workspace/qita/tmp/qy2/node_modules/tshet-uinh"]){
    try { return require(t); } catch (e) { /* next */ }
  }
  throw new Error("未找到 tshet-uinh：请 npm i tshet-uinh 或改用可 require 的路径");
}
const T = loadLib();
const ROOT = path.resolve(__dirname, "..");
function readCSV(f){
  return fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "")
    .split(/\r?\n/).filter(l => l.trim()).map(l => l.split(","));
}
const jd = readCSV(path.join(ROOT, "data", "中古韵字判定表.csv"));
const H = jd[0], IZ = H.indexOf("字"), IP = H.indexOf("音韻地位");
const posOf = {};
for (const r of jd.slice(1)){
  if (r.length <= IP) continue;
  (posOf[r[IZ]] = posOf[r[IZ]] || []).push(r[IP]);
}
const parse = s => { try { return T.音韻地位.from描述(s, true); } catch (e) { return null; } };

const inFile = process.argv[2];
if (!inFile){ console.log("用法：node tools/fanqie_pos.js <pairs.csv> [out.csv]"); process.exit(2); }
const rows = readCSV(inFile);
const hdr = rows[0];
const iz = hdr.indexOf("字"), ifq = hdr.indexOf("反切");
if (iz < 0 || ifq < 0) throw new Error("输入需含表头：字,反切");
const out = [["字", "反切", "候选音韻地位", "候选数"]];
for (const r of rows.slice(1)){
  const ch = r[iz], fq0 = (r[ifq] || "").replace(/[切反]$/, "");
  const fq = Array.from(fq0).filter(c => /[\u3400-\u9fff\uf900-\ufaff]/.test(c));
  if (fq.length < 2){ out.push([ch, r[ifq] || "", "（直音或无法拆字）", "0"]); continue; }
  const [up, down] = fq;
  const cands = new Set();
  for (const a of posOf[up] || []) for (const b of posOf[down] || []){
    const pa = parse(a), pb = parse(b);
    if (!pa || !pb) continue;
    let res = [];
    try { res = T.執行反切(pa, pb) || []; } catch (e) { res = []; }
    res.forEach(x => cands.add(x.toString()));
  }
  const list = [...cands];
  out.push([ch, r[ifq] || "", list.length ? list.join("｜") : "（推导失败）", String(list.length)]);
}
const outFile = process.argv[3];
const text = out.map(r => r.join(",")).join("\n") + "\n";
if (outFile) fs.writeFileSync(outFile, "\ufeff" + text, "utf8");
console.log(text);
