/* ================================================================
 * tools/selftest_p3.js —— 页3 的离线自测
 *
 * 目的：不开浏览器，用真实判定表 + 人工算例验证 js/pages/p3.js 的核心统计：
 *      字次口径、韵次/韵组两种单位、传统法与 msoeg 法的取值关系。
 *
 * 用法：node tools/selftest_p3.js
 * 退出码：0 = 全部通过；1 = 有失败项。
 * ================================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data");

function elStub(){
  return {
    classList: { toggle(){}, add(){}, remove(){} },
    style: {}, dataset: {},
    innerHTML: "", textContent: "", value: "",
    appendChild(){}, remove(){}, replaceWith(){},
    querySelector(){ return null; }, querySelectorAll(){ return []; },
    addEventListener(){}
  };
}
const els = {};
const sandbox = {
  console,
  setTimeout, clearTimeout,
  document: {
    getElementById(id){ return els[id] || null; },
    createElement(){ return elStub(); },
    addEventListener(){}
  },
  location: { hash: "", protocol: "http:", reload(){} },
  window: { addEventListener(){} },
  fetch: async () => ({ ok: false, status: 0, text: async () => "" })
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const FILES = ["js/core/utils.js", "js/core/datahub.js", "js/pages/p3.js"];
FILES.forEach(f => {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), sandbox, { filename: f });
});

function loadCsv(name){
  const text = fs.readFileSync(path.join(DATA, name), "utf8");
  const rows = vm.runInContext("parseCSV", sandbox)(text);
  const objects = vm.runInContext("toObjects", sandbox)(rows);
  vm.runInContext(
    "DataHub.store[" + JSON.stringify(name) + "] = { rows: __r, objects: __o," +
    " updatedAt: new Date(), error: null };",
    Object.assign(sandbox, { __r: rows, __o: objects })
  );
  return objects.length;
}

const P3 = vm.runInContext("P3", sandbox);

let fail = 0;
function check(name, cond, detail){
  if (cond) console.log("  ✓ " + name);
  else { console.log("  ✗ " + name + (detail ? "　→ " + detail : "")); fail++; }
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

function reset(){
  P3.segs = []; P3.groups = []; P3.pool = []; P3.stats = null;
  P3.unit = "yunci"; P3.method = "trad"; P3.rowMode = "group";
}

console.log("== 载入数据表 ==");
console.log("   中古韵字判定表.csv → " + loadCsv("中古韵字判定表.csv") + " 行");
console.log("   中古音韵地位表.csv → " + loadCsv("中古音韵地位表.csv") + " 行");
P3.buildYmIndex();
/* 韵母＝韻+等，归一同页2：仅 東/庚/麻/歌 带切韵等（麻另有三等 麻四，共 63 个） */
check("韵母索引可用（归一同页2：共 63）", P3.ymOrder.length === 63, "共 " + P3.ymOrder.length);

/* 庄族归二等：莊组一律按「韻+二」计（陽三莊 → 陽二；庚三莊 → 庚二） */
P3.zhuangToEr = true;
check("庄归二：陽/三/莊 → 陽二", P3.unitKey("陽", "三", "莊") === "陽二");
check("庄归二：庚/三/莊 → 庚二", P3.unitKey("庚", "三", "莊") === "庚二");
check("庄归二：非莊不变（陽）/三/ → 陽", P3.unitKey("陽", "三", "") === "陽");
P3.zhuangToEr = false;
check("庄归二关闭：陽/三/莊 回 陽", P3.unitKey("陽", "三", "莊") === "陽");

console.log("\n== 人工算例 · 韵次口径 ==");
/* 段1: 東東 (z東=2, 自押1)
 * 段2: 江江 (z江=2, 自押1)
 * 段3: 東江 (z東+1=3, z江+1=3, 互押1)
 * 离合指数 I = (3+3)(3+3−1)×1 / (2×3×3×(1+1+1)) ×100 = 55.56 */
reset();
P3.fromText("東[東平]東[東平]\n江[江平]江[江平]\n東[東平]江[江平]");
P3.groups = [{ name: "東", items: ["東"] }, { name: "江", items: ["江"] }];
P3.afterData();
els["p3-matrix"] = elStub();
P3.compute();
let st = P3.stats;
check("三段都能取数", st && st.segCount === 3);
if (st){
  const r = st.rows.find(x => x.name === "東"), c = st.cols.findIndex(x => x.name === "江");
  const cell = r && r.cells[c];
  check("字次：東=3、江=3", r && r.z === 3 && st.rows.find(x => x.name === "江").z === 3,
        r ? "東=" + r.z : "");
  check("互押韵次 O=1", cell && cell.O === 1, cell ? "O=" + cell.O : "");
  check("传统法 I ≈ 55.56", cell && near(cell.I, 55.55555, 1e-3), cell ? "I=" + cell.I : "");
  const diag = r.cells[0];
  check("对角自合指数 (2M−1)/M×100 ≈ 166.67", near(diag.I, (2 * 3 - 1) / 3 * 100, 1e-6),
        "I=" + diag.I);
  /* 版式：左下＝韵次（p3-n），右上＝离合指数（p3-i） */
  const html = els["p3-matrix"].innerHTML;
  check("版式：右上格显示离合指数 55.6",
        /<td class="p3-cell p3-i[^"]*"[^>]*>55\.6<\/td>/.test(html),
        html.slice(0, 400));
  check("版式：左下格显示韵次 1",
        /<td class="p3-cell p3-n"[^>]*>1<\/td>/.test(html));
}

console.log("\n== 人工算例 · 两种方法对照（同一数据） ==");
if (st){
  const tradI = st.rows.find(x => x.name === "東").cells[st.cols.findIndex(x => x.name === "江")].I;
  P3.method = "msoeg";
  P3.compute();
  const mc = P3.stats.rows.find(x => x.name === "東")
    .cells[P3.stats.cols.findIndex(x => x.name === "江")];
  /* Excel 原式：Z=字次(SUM)、S=平方和(SUMSQ)、四项和=2L
     den = M·N·four/((M+N)²−S_a−S_b) = 3·3·6/(36−9−9) = 3；I = 1/3×100 = 33.33 */
  check("msoeg 法按 Excel 原式：I ≈ 33.33", near(mc.I, 100 / 3, 1e-6), "I=" + mc.I);
  check("msoeg 分母 = 3", near(mc.den, 3, 1e-9), "den=" + mc.den);
  check("两法数值不相等（口径不同）", Math.abs(mc.I - tradI) > 1,
        "msoeg=" + mc.I.toFixed(2) + " / trad=" + tradI.toFixed(2));
  P3.method = "trad";
}

console.log("\n== 人工算例 · 韵组口径 ==");
/* 段: 東 江 東（任意两韵脚互为一次）
 * 三对：(東,江) 互押、字次各 +1；(江,東) 互押、字次各 +1；(東,東) 自押、字次 +2
 * → 互押 東|江 = 2；自押 東 = 1；z東 = 1+2+1 = 4、z江 = 2
 * I = (4+2)(4+2−1)×2 / (2×4×2×(1+0+2)) ×100 = 60/48×100 = 125 */
reset();
P3.segs = [{ title: "t", items: [{ ch: "東", ym: "東" }, { ch: "江", ym: "江" }, { ch: "東", ym: "東" }] }];
P3.unit = "yunzu";
P3.groups = [{ name: "東", items: ["東"] }, { name: "江", items: ["江"] }];
P3.afterData();
P3.compute();
st = P3.stats;
if (st){
  const cell = st.rows.find(x => x.name === "東").cells[st.cols.findIndex(x => x.name === "江")];
  check("韵组口径 O=2", cell.O === 2, "O=" + cell.O);
  check("韵组口径 I ≈ 125（z東=4、z江=2、L=3）", near(cell.I, 125, 1e-6), "I=" + cell.I);
}

console.log("\n== 未定值不参与 · 不跨空相押 ==");
reset();
P3.segs = [{ title: "t", items: [
  { ch: "東", ym: "東" }, { ch: "〇", ym: "" }, { ch: "江", ym: "江" }] }];
P3.groups = [{ name: "東", items: ["東"] }, { name: "江", items: ["江"] }];
P3.afterData();
P3.compute();
st = P3.stats;
check("未知韵母不计字次、不产生互押",
      st && st.rows.every(r => r.cells.every(c => c.value === 0 || c.same)),
      st ? JSON.stringify(st.rows.map(r => r.cells.map(c => c.value))) : "");

console.log("\n== 姜白石示例 · 全链路 ==");
reset();
const text = fs.readFileSync(path.join(ROOT, "示例", "力导向韵段.txt"), "utf8");
const ok = P3.fromText(text);
check("示例能解析成韵段", ok && P3.segs.length > 10, "段数=" + P3.segs.length);
const unparsed = P3.segs.reduce((n, s) => n + s.items.filter(it => !it.ym).length, 0);
check("未查到韵母的字为 0（判定表全命中）", unparsed === 0, "未命中 " + unparsed + " 字");
P3.presetSheDengGroups(false);
check("按摄+等自动分组成功", P3.groups.length > 5, "组数=" + P3.groups.length);
check("分组后未分组池为空", P3.pool.length === 0, "池=" + P3.pool.length);
P3.compute();
st = P3.stats;
check("矩阵生成", !!st && st.rows.length === P3.groups.length);
if (st){
  const allI = [];
  st.rows.forEach((r, ri) => r.cells.forEach((c, ci) => { if (ri !== ci && c.O) allI.push(c.I); }));
  check("所有韵对 I 为有限数", allI.every(x => isFinite(x)), "共 " + allI.length + " 对");
  const pairs = [];
  st.rows.forEach((r, ri) => r.cells.forEach((c, ci) => {
    if (ci > ri && c.O) pairs.push([r.name, st.cols[ci].name, c.O, c.I]);
  }));
  pairs.sort((a, b) => b[3] - a[3]);
  console.log("   互押韵对 " + pairs.length + " 个，前 5：");
  pairs.slice(0, 5).forEach(p => console.log("     " +
    p[0] + "—" + p[1] + "  O=" + p[2] + "  I=" + p[3].toFixed(1)));

  /* msoeg 法在真实数据上也要能跑（只做韵次口径） */
  P3.method = "msoeg";
  P3.compute();
  const st2 = P3.stats;
  const vals = [];
  st2.rows.forEach((r, ri) => r.cells.forEach((c, ci) => {
    if (ci > ri && c.O) vals.push([r.name, st2.cols[ci].name, c.I]);
  }));
  check("msoeg 真实数据：逗押韵对全部有限", vals.every(x => isFinite(x[2])),
        "共 " + vals.length + " 对");
  vals.sort((a, b) => b[2] - a[2]);
  console.log("   msoeg 前 3：" + vals.slice(0, 3).map(v =>
    v[0] + "—" + v[1] + "  I=" + v[2].toFixed(1)).join("；"));
  P3.method = "trad";
  P3.compute();
}

console.log("\n" + (fail ? "✗ 失败 " + fail + " 项" : "✓ 全部通过"));
process.exit(fail ? 1 : 0);