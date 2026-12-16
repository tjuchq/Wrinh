"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data");

const sandbox = {
  console, setTimeout, clearTimeout,
  document: { getElementById(){ return null; }, createElement(){ return {}; }, addEventListener(){} },
  location: { hash: "", protocol: "http:", reload(){} },
  window: { addEventListener(){} },
  navigator: { maxTouchPoints: 0 },   // utils.isTouchDevice 会读它
  fetch: async () => ({ ok: false, status: 0, text: async () => "" })
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
["js/core/utils.js", "js/core/datahub.js", "js/pages/p1.js"].forEach(f =>
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), sandbox, { filename: f }));

function loadCsv(name){
  const text = fs.readFileSync(path.join(DATA, name), "utf8");
  const rows = vm.runInContext("parseCSV", sandbox)(text);
  const objects = vm.runInContext("toObjects", sandbox)(rows);
  vm.runInContext("DataHub.store[" + JSON.stringify(name) + "] = { rows: __r, objects: __o, updatedAt: new Date(), error: null };",
    Object.assign(sandbox, { __r: rows, __o: objects }));
}
["中古韵字判定表.csv", "异体字表.csv", "简繁词组.csv", "中古多音字表.csv", "中古音韵地位表.csv", "生僻字表.csv"].forEach(loadCsv);
const P1 = vm.runInContext("P1", sandbox);
P1.buildS2T(); P1.buildJudge(); P1.buildYitizi(); P1.buildStatus();
P1.state.markPoly = true;

const expected = fs.readFileSync(path.join(ROOT, "示例", "转换示例_期望.txt"), "utf8")
  .split(/\r\n|\r|\n/).filter(s => s.trim());
const simp = expected.map(line => {
  const bare = line.replace(/\[[^\]]*\]/g, "");
  let out = "";
  for (const ch of bare){
    const rev = P1.charRev && P1.charRev.get(ch);
    out += (rev && rev.length) ? (ch === "竚" ? "伫" : rev[0]) : ch;
  }
  return out;
});
fs.writeFileSync(path.join(ROOT, "示例", "转换示例_简.txt"), simp.join("\r\n"), "utf8");
const got = P1.convertLines(simp.join("\n")).map(r => r.out);
let bad = 0;
for (let i = 0; i < expected.length; i++){
  if (got[i] !== expected[i]){
    bad++;
    if (bad <= 40){
      console.log("行 " + (i + 1));
      console.log("  简 " + simp[i]);
      console.log("  期望 " + expected[i]);
      console.log("  实得 " + got[i]);
    }
  }
}
/* 导出管线：把转换结果挂成 P1 的 results，走 buildTsv（复制/ TXT 同源） */
P1.state.convText = simp.join("\n");
const rows = P1.convertLines(P1.state.convText);
P1.state.results = rows.map((r, i) => ({ no: i + 1, bi: i, title: r.src, chars: r.items }));
P1.state.stats = { segs: rows.length, rhymes: rows.reduce((n, r) => n + r.items.length, 0),
                   poly: 0, missing: 0, s2t: 0, skippedLines: 0, badLines: 0 };
P1.state.outMode = "rhyme"; P1.state.markPoly = true;
const tsv = P1.buildTsv().split(/\r\n|\r|\n/);let exBad = 0;
for (let i = 0; i < expected.length; i++) if (tsv[i] !== expected[i]) exBad++;
console.log("导出管线（buildTsv）：" + expected.length + " 行，不一致 " + exBad + " 行");
console.log("共 " + expected.length + " 行，转换不一致 " + bad + " 行");

/* 提取模式的预置读音标识 */
let markBad = 0;
const chk = (line, want) => {
  const r = P1.rhymeSrcOf(line);
  const got = r ? (r.ch + "|" + (r.pos || r.mark || "")) : "null";
  if (got !== want){ markBad++; console.log("  标识失败：" + line + " → " + got + "（期望 " + want + "）"); }
};
chk("春風吹又生。", "生|");
chk("春風吹又生[庚平]。", "生|庚平");
chk("春風吹又生[音韻地位]。", "生|音韻地位");
chk("去(溪開三C魚上)。", "去|溪開三C魚上");
chk("去[溪開三C魚上]。", "去|溪開三C魚上");
console.log("提取预置读音：" + (markBad ? markBad + " 项失败" : "全部通过"));
process.exit((bad + exBad + markBad) ? 1 : 0);