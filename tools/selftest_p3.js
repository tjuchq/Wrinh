/* ================================================================
 * tools/selftest_p3.js —— 页3 的离线自测
 *
 * 目的：不开浏览器，用真实判定表 + 人工算例验证 js/pages/p3.js 的核心统计：
 *      字次口径、韵次/韵组两种单位、传统法取值、M 法链接（M法地位|M法地位）。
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
  navigator: { maxTouchPoints: 0 },   // utils.isTouchDevice 会读它
  fetch: async () => ({ ok: false, status: 0, text: async () => "" })
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const FILES = ["js/core/utils.js", "js/core/datahub.js", "js/pages/p1.js", "js/pages/p3.js"];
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
  P3.unit = "yunci"; P3.rowMode = "group";
  P3.manual = null; P3.src = "";
}

console.log("== 载入数据表 ==");
console.log("   中古韵字判定表.csv → " + loadCsv("中古韵字判定表.csv") + " 行");
console.log("   中古音韵地位表.csv → " + loadCsv("中古音韵地位表.csv") + " 行");
const POS_ROWS = vm.runInContext('DataHub.store["中古音韵地位表.csv"].objects', sandbox);
P3.buildYmIndex();
check("M法地位 无「中」（用户指定：東/江開，冬/鍾/模合，尤/侯開）",
      POS_ROWS.every(r => !(r["M法地位"] || "").endsWith("中")),
      POS_ROWS.filter(r => (r["M法地位"] || "").endsWith("中")).length + " 行");
check("東一 → 通東锐一開",
      POS_ROWS.some(r => r["M法地位"] === "通東锐一開"));
check("江钝二 → 江江钝二開",
      POS_ROWS.some(r => r["M法地位"] === "江江钝二開"));
/* 韵母＝韻+等，归一同页2：仅 東/庚/麻/歌 带切韵等；麻四并入麻三后共 62 个 */
check("韵母索引可用（归一同页2：共 62，麻四并入麻三）", P3.ymOrder.length === 62,
      "共 " + P3.ymOrder.length);

/* 庄族归二等：莊组一律按「韻+二」计（陽三莊 → 陽二；庚三莊 → 庚二） */
P3.zhuangToEr = true;
check("庄归二：陽/三/莊 → 陽二", P3.unitKey("陽", "三", "莊") === "陽二");
check("庄归二：庚/三/莊 → 庚二", P3.unitKey("庚", "三", "莊") === "庚二");
check("庄归二：非莊不变（陽）/三/ → 陽", P3.unitKey("陽", "三", "") === "陽");
P3.zhuangToEr = false;
check("庄归二关闭：陽/三/莊 回 陽", P3.unitKey("陽", "三", "莊") === "陽");
check("爹的麻四视同麻三（normYm/unitKey/sToMark）",
      P3.normYm("麻四") === "麻三" && P3.unitKey("麻", "四", "端") === "麻三" &&
      P3.sToMark("端開四麻平") === "麻三平",
      P3.sToMark("端開四麻平"));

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

console.log("\n== M 法链接（内部中间结果） ==");
/* 去苦雨住許古舞 → 按 M法地位（摄+韵系+式组+韵图等+开合唇）连成「A|B」 */
reset();
P3.fromText("去苦雨住許古舞");
P3.unit = "yunci";
let mlinks = P3.mLinksAll()[0] || [];
console.log("   相邻：" + mlinks.join("  "));
check("示例段：相邻链接 6 条", mlinks.length === 6, "共 " + mlinks.length);
check("示例段：首条 遇魚钝三開|遇模钝一合",
      mlinks[0] === "遇魚钝三開|遇模钝一合", mlinks[0]);
check("示例段：住—許 遇虞锐三合|遇魚钝三開",
      mlinks[3] === "遇虞锐三合|遇魚钝三開", mlinks[3]);
check("示例段：末条 遇模钝一合|遇虞钝三唇",
      mlinks[5] === "遇模钝一合|遇虞钝三唇", mlinks[5]);
P3.unit = "yunzu";
mlinks = P3.mLinksAll()[0] || [];
check("示例段：两两链接 21 条", mlinks.length === 21, "共 " + mlinks.length);
check("示例段：两两首条同相邻首条",
      mlinks[0] === "遇魚钝三開|遇模钝一合", mlinks[0]);
check("示例段：两两末条 遇模钝一合|遇虞钝三唇",
      mlinks[20] === "遇模钝一合|遇虞钝三唇", mlinks[20]);
P3.unit = "yunci";

console.log("\n== M 法计算准备（列表/字频/分组） ==");
reset();
P3.fromText("東[東平]東[東平]\n江[江平]江[江平]\n東[東平]江[江平]");
P3.unit = "yunci";
P3.groups = [{ name: "東", items: ["東一"] }, { name: "江", items: ["江"] }];
const prep = P3.mPrepare();
const labD = prep.labels.indexOf("通東锐一開"), labJ = prep.labels.indexOf("江江钝二開");
check("列表标签含通東锐一開/江江钝二開", labD >= 0 && labJ >= 0,
      prep.labels.join("、"));
const ML = prep.list.matrix;
check("列表有向计数 東→東=1、東→江=1、江→江=1、江→東=0",
      ML[labD][labD] === 1 && ML[labD][labJ] === 1 &&
      ML[labJ][labJ] === 1 && ML[labJ][labD] === 0,
      JSON.stringify(ML));
check("列表链接总数 = 3", prep.list.total === 3, "total=" + prep.list.total);
const fD = prep.freq.find(x => x.label === "通東锐一開");
const fJ = prep.freq.find(x => x.label === "江江钝二開");
check("字频：東 字次和=3、平方和=9", fD && fD.sum === 3 && fD.sumsq === 9,
      fD ? fD.sum + "/" + fD.sumsq : "");
check("字频：江 字次和=3、平方和=9", fJ && fJ.sum === 3 && fJ.sumsq === 9,
      fJ ? fJ.sum + "/" + fJ.sumsq : "");
const GM = prep.group.matrix;
check("分组：通東锐一開→東组，江江钝二開→江组",
      GM[labD][0] === 1 && GM[labD][1] === 0 &&
      GM[labJ][1] === 1 && GM[labJ][0] === 0,
      JSON.stringify(GM));

/* 東江東：韵次首尾各1、中间2；韵组每字 段长−1=2 */
reset();
P3.fromText("東[東平]江[江平]東[東平]");
P3.groups = [{ name: "東", items: ["東一"] }, { name: "江", items: ["江"] }];
P3.unit = "yunci";
let p2 = P3.mPrepare();
let dD = p2.freq.find(x => x.label === "通東锐一開");
let dJ = p2.freq.find(x => x.label === "江江钝二開");
check("字频·韵次：東=2（首尾1+1）、江=2（中间）",
      dD && dD.sum === 2 && dD.sumsq === 4 && dJ && dJ.sum === 2 && dJ.sumsq === 4,
      (dD ? dD.sum : "?") + "/" + (dJ ? dJ.sum : "?"));
check("列表·韵次：東→江 1、江→東 1，共 2",
      p2.list.total === 2, "total=" + p2.list.total);
P3.unit = "yunzu";
p2 = P3.mPrepare();
dD = p2.freq.find(x => x.label === "通東锐一開");
dJ = p2.freq.find(x => x.label === "江江钝二開");
check("字频·韵组：東=4（两处×2）、江=2（×2）",
      dD && dD.sum === 4 && dD.sumsq === 16 && dJ && dJ.sum === 2 && dJ.sumsq === 4,
      (dD ? dD.sum : "?") + "/" + (dJ ? dJ.sum : "?"));
check("列表·韵组：東→江、東→東、江→東，共 3",
      p2.list.total === 3, "total=" + p2.list.total);
P3.unit = "yunci";

/* 用户例：去苦雨住許古舞（韵次）→ 各行 3/4/2/2/1；平方按各字次数平方和 */
reset();
P3.fromText("去苦雨住許古舞");
P3.unit = "yunci"; P3.groups = [];
const p3u = P3.mPrepare();
const want = {
  "遇魚钝三開": [3, 5], "遇模钝一合": [4, 8],
  "遇虞钝三合": [2, 4], "遇虞锐三合": [2, 4], "遇虞钝三唇": [1, 1]
};
Object.keys(want).forEach(L => {
  const row = p3u.freq.find(x => x.label === L);
  check("字频例：" + L + " → " + want[L][0] + "/" + want[L][1],
        row && row.sum === want[L][0] && row.sumsq === want[L][1],
        row ? row.sum + "/" + row.sumsq : "缺");
});
check("字频总计：字次和=12、字次平方和=22",
      p3u.freqTotals.sum === 12 && p3u.freqTotals.sumsq === 22,
      p3u.freqTotals.sum + "/" + p3u.freqTotals.sumsq);

/* 同一 M地位 被拖到不同组：运行时拆成 @组名，CSV 不动 */
reset();
P3.fromText("東[東平]同[東平]");
P3.groups = [{ name: "甲", items: ["東一"] }, { name: "乙", items: [] }];
P3.segs[0].items[1].grp = "乙";
P3.unit = "yunci";
const ps = P3.mPrepare();
check("拆分：同一 M地位 拆成 @甲/@乙 两行",
      ps.labels.length === 2 &&
      ps.labels.indexOf("通東锐一開@甲") >= 0 &&
      ps.labels.indexOf("通東锐一開@乙") >= 0,
      ps.labels.join("、"));
const fsA = ps.freq.find(x => x.label === "通東锐一開@甲");
const fsB = ps.freq.find(x => x.label === "通東锐一開@乙");
check("拆分：字频各计 1/1", fsA && fsA.sum === 1 && fsB && fsB.sum === 1,
      (fsA ? fsA.sum : "?") + "/" + (fsB ? fsB.sum : "?"));
check("拆分：分组矩阵 @甲→甲、@乙→乙",
      ps.group.matrix[ps.labels.indexOf("通東锐一開@甲")][0] === 1 &&
      ps.group.matrix[ps.labels.indexOf("通東锐一開@甲")][1] === 0 &&
      ps.group.matrix[ps.labels.indexOf("通東锐一開@乙")][1] === 1,
      JSON.stringify(ps.group.matrix));
check("拆分：链接 1 条（@甲|@乙）", ps.list.total === 1, "total=" + ps.list.total);

/* msoeg 最终量：東東/江江/東江，组 東/江 */
reset();
P3.fromText("東[東一平]東[東一平]\n江[江平]江[江平]\n東[東一平]江[江平]");
P3.groups = [{ name: "東", items: ["東一"] }, { name: "江", items: ["江"] }];
P3.unit = "yunci";
const fin = P3.mFinal();
check("最终：N 组连接数 [[2,1],[1,2]]",
      JSON.stringify(fin.num) === "[[2,1],[1,2]]", JSON.stringify(fin.num));
check("最终：Z=[3,3]、S=[9,9]",
      JSON.stringify(fin.Z) === "[3,3]" && JSON.stringify(fin.S) === "[9,9]",
      JSON.stringify(fin.Z) + "/" + JSON.stringify(fin.S));
check("最终：分母 [[4,3],[3,4]]",
      near(fin.den[0][0], 4) && near(fin.den[0][1], 3) &&
      near(fin.den[1][0], 3) && near(fin.den[1][1], 4),
      JSON.stringify(fin.den));
check("最终：结论 [[50,33.33],[33.33,50]]",
      near(fin.index[0][0], 50, 1e-9) && near(fin.index[0][1], 100 / 3, 1e-9) &&
      near(fin.index[1][0], 100 / 3, 1e-9) && near(fin.index[1][1], 50, 1e-9),
      JSON.stringify(fin.index));
els["p3-matrix"] = elStub();
P3.computeMsoeg();
const mst = P3.stats;
check("msoeg 回填：右上/左下 I=33.33、左下韵次=1、对角保持传统",
      mst && near(mst.rows[0].cells[1].I, 100 / 3, 1e-9) &&
      near(mst.rows[1].cells[0].I, 100 / 3, 1e-9) &&
      mst.rows[1].cells[0].value === 1 &&
      near(mst.rows[0].cells[0].I, (2 * 3 - 1) / 3 * 100, 1e-9),
      mst ? (mst.rows[0].cells[1].I + "/" + mst.rows[1].cells[0].I +
             "/" + mst.rows[0].cells[0].I) : "");
P3.method = "msoeg";
P3.moveGroup(0, 1);
const swapI = P3.stats.rows[0].cells[1].I;
check("msoeg 选中后拖动组框重算仍走 msoeg（I≈33.33）",
      near(swapI, 100 / 3, 1e-9), "I=" + swapI);
P3.method = "trad";

console.log("\n== 输入标识：字(音韻地位) ==");
reset();
P3.fromText("去(溪開三C魚上)苦(溪一模上)");
const posItems = P3.segs[0].items;
check("（音韻地位）标识：去→魚 三，pos=溪開三C魚上",
      posItems[0].ym === "魚" && posItems[0].pos === "溪開三C魚上",
      posItems[0].ym + "/" + posItems[0].pos);
check("（音韻地位）M法：去=遇魚钝三開、苦=遇模钝一合",
      P3.mfaOf(posItems[0]) === "遇魚钝三開" &&
      P3.mfaOf(posItems[1]) === "遇模钝一合",
      P3.mfaOf(posItems[0]) + " / " + P3.mfaOf(posItems[1]));
P3.fromText("去[溪開三C魚上]");
check("方括号也可写完整音韻地位", P3.segs[0].items[0].pos === "溪開三C魚上",
      P3.segs[0].items[0].pos);

console.log("\n== 未定值人工赋音 ==");
reset();
P3.segs = [{ title: "t", items: [{ ch: "甲", ym: "" }] }];
P3.groups = []; P3.stats = null; P3.manualStatus = {}; P3.manualYmInfo = {};

console.log("\n== 字级改组是否进统计 ==");
reset();
P3.segs = [{ title: "t", items: [{ ch: "東", ym: "東" }, { ch: "江", ym: "江" }] }];
P3.groups = [{ name: "東", items: ["東"] }, { name: "江", items: ["江"] }];
P3.charGrp = {}; P3.unitOrder = []; P3.unitInfo = {};
P3.afterData(); P3.compute();
P3.charGrp["江"] = "東"; P3.stats = null; P3.compute();
let stG = P3.stats;
const zD = stG.rows.find(r => r.name === "東").z;
const zJ = stG.rows.find(r => r.name === "江").z;
check("有音改组：江并入東后 東=2、江=0", zD === 2 && zJ === 0,
      "東=" + zD + " 江=" + zJ);
reset();
P3.segs = [{ title: "t", items: [{ ch: "東", ym: "東" }, { ch: "江", ym: "江" }] }];
P3.groups = [{ name: "東", items: ["東"] }, { name: "江", items: ["江"] }];
P3.charGrp = {}; P3.unitOrder = []; P3.unitInfo = {};
P3.afterData(); P3.compute();
P3.moveYm("江", "1", "0");
const zM = P3.stats.rows.find(r => r.name === "東").z;
check("拖动韵母改组后自动重算（江→東，東=2）", zM === 2, "東=" + zM);

reset();
P3.segs = [{ title: "t", items: [{ ch: "甲", ym: "" }, { ch: "東", ym: "東" }] }];
P3.groups = [{ name: "東", items: ["東"] }, { name: "江", items: ["江"] }];
P3.charGrp = {}; P3.unitOrder = []; P3.unitInfo = {}; P3.manualStatus = {}; P3.manualYmInfo = {};
els["toast-box"] = elStub();
P3.applyGroupChange("甲", "東", "all", 0);
P3.applyManualStatus("甲", "見開二銜平", "all", 0);
P3.stats = null; P3.compute();
stG = P3.stats;
check("无音先改组再赋音：甲按東组计入（東=2）",
      stG.rows.find(r => r.name === "東").z === 2,
      "東=" + stG.rows.find(r => r.name === "東").z);

/* 组改名/重置后，字级改组不能变成无主哨兵，否则统计漏字 */
reset();
P3.segs = [{ title: "t", items: [{ ch: "東", ym: "東" }, { ch: "江", ym: "江" }] }];
P3.groups = [{ name: "東", items: ["東"] }, { name: "江", items: ["江"] }];
P3.charGrp = {}; P3.unitOrder = []; P3.unitInfo = {};
P3.afterData(); P3.charGrp["江"] = "東"; P3.stats = null; P3.compute();
const zBeforeRename = P3.stats.rows.reduce((n, r) => n + r.z, 0);
P3.groups[0].name = "庚"; P3.remapGroupName("東", "庚");
P3.stats = null; P3.compute();
const zAfterRename = P3.stats.rows.reduce((n, r) => n + r.z, 0);
check("组改名：字级改组跟着改名，总字次不变",
      P3.charGrp["江"] === "庚" && zBeforeRename === zAfterRename &&
      P3.stats.rows.find(r => r.name === "庚").z === 2,
      "z=" + zBeforeRename + "→" + zAfterRename + "，江组=" + P3.charGrp["江"]);
P3.segs[0].items[1].grp = "庚";
P3.resetGroups();
check("重置分组：段级改组一并清空",
      !P3.segs[0].items[1].grp && Object.keys(P3.charGrp).length === 0,
      JSON.stringify(P3.segs[0].items[1]));

/* 用户算例：嵉/垧只设组“青”、不设读音，仍要计入字次与连边 */
reset();
P3.manualStatus = {}; P3.manualYmInfo = {}; P3.charGrp = {};
const caseText = [
  "衡橫[庚二平]亨[庚二平]行[庚二平]",
  "客陌", "澤客", "鱯[耕入]頟白宅", "形靈冥齡", "聲英",
  "誠明牲纓盈聲併[清上]", "聲精[清平]英", "英清平[庚三平]", "城鳴",
  "盈平[庚三平]聲生[庚三平]成", "嶺秉景永聘請[清上]", "聖命", "碧石",
  "闢籍役", "積[清入]石脊", "適[清入]尺跡石",
  "嵉星平[庚三平]形經[青平]成垧縈青",
  "明成靈盈聲情", "莖[耕平]鶯驚", "摘[耕入]襞射[清入]隙席役惜"
].join(String.fromCharCode(10));
P3.fromText(caseText);
const caseUsed = [...P3.usedYms()];
P3.groups = ["庚", "耕", "青", "清"].map(n =>
  ({ name: n, items: caseUsed.filter(y => y[0] === n) }));
P3.charGrp["嵉"] = "青"; P3.charGrp["垧"] = "青";
P3.stats = null; P3.compute();
const stCase = P3.stats;
const caseZ = stCase.rows.map(r => r.z);
check("用户算例：字次 42/5/18/59（含只设组的嵉/垧）",
      caseZ.join(",") === "42,5,18,59", caseZ.join(","));
check("用户算例：青自押 5、青×清 6",
      stCase.rows[2].cells[2].value === 5 &&
      stCase.rows[2].cells[3].value === 6,
      "青自押=" + stCase.rows[2].cells[2].value + "，青清=" + stCase.rows[2].cells[3].value);
const r2 = x => Math.round(x * 100) / 100;
check("用户算例：离合指数 27.54 / 59.04 / 81.52 / 35.97",
      r2(stCase.rows[0].cells[2].I) === 27.54 &&
      r2(stCase.rows[2].cells[3].I) === 59.04 &&
      r2(stCase.rows[0].cells[3].I) === 81.52 &&
      r2(stCase.rows[1].cells[3].I) === 35.97,
      [stCase.rows[0].cells[2].I, stCase.rows[2].cells[3].I,
       stCase.rows[0].cells[3].I, stCase.rows[1].cells[3].I].map(r2).join(","));

/* 恢复后续手填测试所需的状态 */
reset();
P3.segs = [{ title: "t", items: [{ ch: "甲", ym: "" }, { ch: "東", ym: "東" }] }];
P3.groups = [{ name: "東", items: ["東"] }, { name: "江", items: ["江"] }];
P3.charGrp = {}; P3.unitOrder = []; P3.unitInfo = {};
P3.manualStatus = {}; P3.manualYmInfo = {};
P3.manualStatus = {}; P3.manualYmInfo = {}; P3.charGrp = {};
els["p3-matrix"] = elStub();
els["toast-box"] = elStub();
P3.unitOrder = []; P3.unitInfo = {};
P3.applyManualStatus("甲", "見開二銜平", "all", 0);
check("手填：甲→銜，pos 保留",
      P3.segs[0].items[0].ym === "銜" &&
      P3.segs[0].items[0].pos === "見開二銜平",
      P3.segs[0].items[0].ym + "/" + P3.segs[0].items[0].pos);
check("手填：韵母进入单元表", P3.unitOrder.includes("銜"));
P3.applyManualStatus("甲", "", "all", 0);
check("清除手填：甲恢复判定表读音", !!P3.segs[0].items[0].ym,
      P3.segs[0].items[0].ym);
P3.manualStatus = { "去": "溪開三C魚去" };
P3.manualYmInfo = {};
P3.fromText("去苦雨");
check("手填读音优先于段内打分", P3.segs[0].items[0].pos === "溪開三C魚去",
      P3.segs[0].items[0].pos);
P3.manualStatus = {}; P3.manualYmInfo = {};

console.log("\n== 姜白石示例 · 全链路 ==");
reset();
const text = fs.readFileSync(path.join(ROOT, "示例", "力导向韵段.txt"), "utf8");
const ok = P3.fromText(text);
check("示例能解析成韵段", ok && P3.segs.length > 10, "段数=" + P3.segs.length);
const unparsed = P3.segs.reduce((n, s) => n + s.items.filter(it => !it.ym).length, 0);
check("未查到韵母的字为 0（判定表全命中）", unparsed === 0, "未命中 " + unparsed + " 字");
const noMfa = P3.segs.reduce((n, s) =>
  n + s.items.filter(it => !P3.mfaOf(it)).length, 0);
check("示例全部韵脚能取到 M法地位", noMfa === 0, "缺 " + noMfa + " 字");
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

  const mp = P3.mPrepare();
  const nLinks = mp.links.reduce((n, a) => n + a.length, 0);
  check("M预备：列表总计 = 链接总数", mp.list.total === nLinks,
        mp.list.total + " / " + nLinks);
  check("M预备：字频行数 = 标签数", mp.freq.length === mp.labels.length,
        mp.freq.length + " / " + mp.labels.length);
  check("M预备：分组矩阵每行恰一个组",
        mp.group.matrix.every(r => r.reduce((a, b) => a + b, 0) === 1));
  console.log("   M预备：标签 " + mp.labels.length + "、链接 " + nLinks +
              "、组 " + mp.group.groups.length);
  const mf = P3.mFinal();
  const gn = mf.groups.length;
  check("最终三表：方阵尺寸=组数", mf.num.length === gn &&
        mf.num.every(r => r.length === gn) &&
        mf.den.length === gn && mf.index.length === gn,
        "组=" + gn);
  check("最终三表：N 对称", mf.num.every((r, a) => r.every((v, b) => v === mf.num[b][a])));
  check("最终三表：Z/S 非负、结论有限",
        mf.Z.every(x => x >= 0) && mf.S.every(x => x >= 0) &&
        mf.index.every(r => r.every(x => isFinite(x))));
  let pr = -1, pc = -1, oldI = null;
  st.rows.some((r, ri) => r.cells.some((cell, ci) => {
    if (ci > ri && cell.O){ pr = ri; pc = ci; oldI = cell.I; return true; }
    return false;
  }));
  P3.computeMsoeg();
  const newI = P3.stats.rows[pr].cells[pc].I;
  check("msoeg 真实数据：右上指数被结论替换（不与传统相同）",
        oldI != null && isFinite(newI) && newI !== oldI,
        "传统=" + (oldI == null ? "?" : oldI.toFixed(2)) +
        " / msoeg=" + (isFinite(newI) ? newI.toFixed(2) : newI));
}

console.log("\n== 手动输入模式 ==");
reset();
P3.manual = { groups: [
  { name: "甲", cells: [2] },       // 自2 + 与乙互1 → 字次 2×2+1 = 5
  { name: "乙", cells: [1, 3] },    // 与甲互1 + 自3 → 字次 2×3+1 = 7
  { name: "丙", cells: [0, 0, 1] }  // 自1 → 字次 2×1 = 2
]};
els["toast-box"] = elStub();
P3.computeManual();
st = P3.stats;
check("手输：总字次 = 14、三韵部", st && st.manual && st.totalZ === 14 && st.cols.length === 3,
      st ? "total=" + st.totalZ : "");
if (st){
  check("手输：字次按行+列合计（5/7/2）", st.rows.map(r => r.z).join(",") === "5,7,2",
        st.rows.map(r => r.z).join(","));
  /* 乙×甲：M=7,N=5,O=1,L=3+2+1=6 → (12·11·1)/(2·7·5·6)×100 = 31.4286 */
  const cell = st.rows[1].cells[0];
  check("手输：乙—甲 传统法 I ≈ 31.4286",
        near(cell.I, 132 / 420 * 100, 1e-9), "I=" + cell.I);
  check("手输：对角自合指数 乙 = 185.714",
        near(st.rows[1].cells[1].I, 13 / 7 * 100, 1e-9),
        "I=" + st.rows[1].cells[1].I);
  /* 右上三角与左下对称（曾因只存左下、右上取空而全为 0） */
  check("手输：指数左右对称", near(P3.stats.rows[0].cells[1].I,
        P3.stats.rows[1].cells[0].I, 1e-12) &&
        near(P3.stats.rows[0].cells[2].I, P3.stats.rows[2].cells[0].I, 1e-12),
        "右上=" + P3.stats.rows[0].cells[1].I + " 左下=" + P3.stats.rows[1].cells[0].I);
}
/* 字次可手改：乙 的自押只有 0，但手填字次 10 */
P3.manual = { groups: [
  { name: "甲", cells: [1] },
  { name: "乙", z: 10, zManual: true, cells: [0, 0] }
]};
P3.computeManual();
check("手输：字次可手改（乙=10）", P3.stats.rows[1].z === 10,
      "z=" + P3.stats.rows[1].z);

/* 粘贴输入：字(音韻地位) / 字[音韻地位] 都要保留为预置读音 */
P3.fromText("去(溪開三C魚上)\n去[溪開三C魚上]");
check("粘贴：字(音韻地位) 预置读音",
      P3.segs && P3.segs[0] && P3.segs[0].items[0] &&
      P3.segs[0].items[0].pos === "溪開三C魚上" &&
      P3.segs[0].items[0].ym === "魚",
      P3.segs && P3.segs[0] && JSON.stringify(P3.segs[0].items[0]));
check("粘贴：字[音韻地位] 预置读音",
      P3.segs && P3.segs[1] && P3.segs[1].items[0] &&
      P3.segs[1].items[0].pos === "溪開三C魚上" &&
      P3.segs[1].items[0].ym === "魚",
      P3.segs && P3.segs[1] && JSON.stringify(P3.segs[1].items[0]));

/* 页1 同步重建：保留「仅本段」改组 */
const P1 = vm.runInContext("P1", sandbox);
const savedP1 = {
  results: P1.state.results, exportSegs: P1.exportSegs, exportSegsMeta: P1.exportSegsMeta
};
try{
  P3.segs = [{ title: "t", items: [
    { ch: "東", ym: "東", grp: "東" }, { ch: "江", ym: "江" }
  ] }];
  P3.segsMeta = [{ bi: 7 }];
  P3.manualStatus = {};
  P1.state.results = [{}];
  P1.exportSegs = () => [[
    { ch: "東", ym: "東", val: "", pos: "端一東平" },
    { ch: "江", ym: "江", val: "", pos: "見二江平" }
  ]];
  P1.exportSegsMeta = () => [{ bi: 7 }];
  P3.fromP1(true);
  check("fromP1 重建保留仅本段改组",
        P3.segs[0].items[0].grp === "東" && !P3.segs[0].items[1].grp,
        JSON.stringify(P3.segs[0].items));
}finally{
  P1.state.results = savedP1.results;
  P1.exportSegs = savedP1.exportSegs;
  P1.exportSegsMeta = savedP1.exportSegsMeta;
}

/* 手动输表 msoeg：大表给 N，小韵表给各组 Z/S */
reset();
P3.method = "msoeg";
P3.manual = {
  groups: [
    { name: "甲", z: 0, zManual: false, cells: [2] },
    { name: "乙", z: 0, zManual: false, cells: [1, 1] }
  ],
  units: [
    { gi: 0, sum: 3, sumsq: 9 },
    { gi: 0, sum: 2, sumsq: 4 },
    { gi: 1, sum: 3, sumsq: 9 }
  ]
};
P3.stats = null;
P3.computeManualMsoeg();
const stM = P3.stats;
/* 甲/乙：Z=5/3，S=13/9，N=4/1/1/2 → R=35 */
check("手动 msoeg：Z=5/3、S=13/9、R甲×乙=35",
      stM && P3.msoegFinal &&
      P3.msoegFinal.Z.join(",") === "5,3" &&
      P3.msoegFinal.S.join(",") === "13,9" &&
      near(stM.rows[0].cells[1].I, 35, 1e-9),
      stM ? "Z=" + P3.msoegFinal.Z + " S=" + P3.msoegFinal.S +
            " R=" + stM.rows[0].cells[1].I : "");
P3.method = "trad";
P3.manual = null;

/* 内置手动示例：应能载入并跑出结果 */
const exampleAll = JSON.parse(fs.readFileSync(path.join(ROOT, "示例", "手动示例.txt"), "utf8"));
const mEx = exampleAll.msoeg;
reset();
P3.method = "msoeg";
P3.manual = {
  groups: mEx.groups.map((g, i) => ({
    name: P3.cnNum(i + 1), z: Number(g.z) || 0, zManual: g.zManual !== false,
    cells: (mEx.cells[i] || []).map(Number)
  })),
  units: mEx.units.map(u => ({ gi: (u[0] || 1) - 1, sum: Number(u[1]) || 0, sumsq: Number(u[2]) || 0 }))
};
P3.stats = null; P3.computeManualMsoeg();
check("手动 M 法示例：6 个韵部分组 / 29 个M式地位可载入计算",
      P3.stats && P3.manual.groups.length === 6 && P3.manual.units.length === 29 &&
      P3.msoegFinal && near(P3.msoegFinal.index[0][1], 57.40516545601291, 1e-6),
      P3.msoegFinal ? "R12=" + P3.msoegFinal.index[0][1] : "");
const tEx = exampleAll.traditional;
reset();
P3.method = "trad";
P3.manual = {
  groups: tEx.groups.map((g, i) => ({
    name: P3.cnNum(i + 1), z: 0, zManual: false,
    cells: (tEx.cells[i] || []).map(Number)
  })),
  units: []
};
P3.stats = null; P3.computeManual();
check("手动传统法示例：6 个韵部分组可载入计算",
      P3.stats && P3.stats.rows.length === 6 && P3.stats.rows[0].z === 18,
      P3.stats ? "z0=" + P3.stats.rows[0].z : "");
P3.method = "trad"; P3.manual = null;

/* 双向链接：N=Gᵀ(M+Mᵀ)G 的跨组项只应等于 Mij+Mji，不能重复相加 */
reset();
P3.fromText("東[東一平]江[江平]" + String.fromCharCode(10) + "江[江平]東[東一平]");
P3.groups = [{ name: "東", items: ["東一"] }, { name: "江", items: ["江"] }];
P3.unit = "yunci";
const finBi = P3.mFinal();
check("最终：双向互押 N 不重复计 [[0,2],[2,0]]",
      JSON.stringify(finBi.num) === "[[0,2],[2,0]]", JSON.stringify(finBi.num));
check("最终：双向互押 R=100", near(finBi.index[0][1], 100, 1e-9),
      String(finBi.index[0][1]));
/* 校验.xlsx 的最小三组：花/遮/家各自成组，跨组各 1 */
reset();
P3.method = "msoeg";
P3.manual = { groups: [
  { name: "一", z: 0, zManual: false, cells: [0] },
  { name: "二", z: 0, zManual: false, cells: [1, 0] },
  { name: "三", z: 0, zManual: false, cells: [1, 0, 0] }
], units: [
  { gi: 0, sum: 2, sumsq: 4 },
  { gi: 1, sum: 1, sumsq: 1 },
  { gi: 2, sum: 1, sumsq: 1 }
] };
P3.stats = null; P3.computeManualMsoeg();
check("校验.xlsx 最小三组：花遮/花家 R=100",
      P3.stats && near(P3.stats.rows[0].cells[1].I, 100, 1e-9) &&
      near(P3.stats.rows[0].cells[2].I, 100, 1e-9),
      P3.stats ? [P3.stats.rows[0].cells[1].I,P3.stats.rows[0].cells[2].I].join("/") : "");
P3.manual = null; P3.method = "trad";

/* ---------- 韵部分组口径 · 按拟音（2026-12-02） ---------- */
console.log("\n== 韵部分组口径 · 按拟音 ==");
console.log("   中古拟音表.csv → " + loadCsv("中古拟音表.csv") + " 行");
P3._stash = {}; P3._yinIdx = null; P3.ymMode = "cq"; P3.yinEra = "切韵";
reset();
P3.segs = [{ title: "t", items: [
  { ch: "東", ym: "東一", mark: "東一平" },
  { ch: "董", ym: "東一", mark: "東一上" },
  { ch: "凍", ym: "東一", mark: "東一去" },
  { ch: "屋", ym: "東一", mark: "東一入" }
] }];
check("cq 口径单位＝切韵韵母 東一", P3.unitOf(P3.segs[0].items[0]) === "東一",
      P3.unitOf(P3.segs[0].items[0]));
P3.setYmMode("yin");
check("yin 口径：平/上/去 → uŋ", ["東", "董", "凍"].every(ch => {
      const it = P3.segs[0].items.find(x => x.ch === ch);
      return P3.unitOf(it) === "uŋ";
    }), P3.segs[0].items.map(it => it.ch + "=" + P3.unitOf(it)).join(" "));
check("yin 口径：入声 → uk",
      P3.unitOf(P3.segs[0].items.find(x => x.ch === "屋")) === "uk");
P3.presetYunGroups();
check("yin 一键分组：uŋ / uk 两组",
      P3.groups.length === 2 &&
      P3.groups.map(g => g.name).sort().join("|") === "uk|uŋ",
      P3.groups.map(g => g.name).join("|"));
P3.groups = [{ name: "東", items: ["uŋ"] }, { name: "屋", items: ["uk"] }];
P3.unit = "yunci"; P3.stats = null;
P3.compute();
check("yin 口径计算：東组字次 5、東×屋 互押 1",
      P3.stats && P3.stats.rows[0].z === 5 && P3.stats.rows[0].cells[1].O === 1,
      P3.stats ? P3.stats.rows[0].z + "/" + P3.stats.rows[0].cells[1].O : "null");
P3.presetYinSheGroups(false);
check("yin 按摄分组：uŋ/uk → 通 一组",
      P3.groups.length === 1 && P3.groups[0].name === "通" &&
      P3.groups[0].items.slice().sort().join("|") === "uk|uŋ",
      P3.groups.map(g => g.name + ":" + g.items.join(",")).join(" / "));
P3.setYmMode("cq");
check("切回 cq：单位恢复切韵韵母", P3.unitOf(P3.segs[0].items[0]) === "東一",
      P3.unitOf(P3.segs[0].items[0]));
/* 两读统一取前者（去括号/地名）：佳 盛唐=長安 aˤj，韵图=洛陽 aˤ */
P3.yinEra = "盛唐"; P3._yinIdx = null;
check("两读取前者：盛唐 佳 = aˤj",
      P3.yinUnitOf({ ch: "佳", ym: "佳", mark: "佳平" }) === "aˤj",
      P3.yinUnitOf({ ch: "佳", ym: "佳", mark: "佳平" }));
P3.yinEra = "韵图"; P3._yinIdx = null;
check("两读取前者：韵图 佳 = aˤ",
      P3.yinUnitOf({ ch: "佳", ym: "佳", mark: "佳平" }) === "aˤ",
      P3.yinUnitOf({ ch: "佳", ym: "佳", mark: "佳平" }));
/* 双读变体选择：佳 盛唐 第二读（洛陽） */
P3.yinEra = "盛唐"; P3._yinIdx = null;
check("盛唐 佳 两个拟音变体",
      P3.yinVariantRaw("佳", "見開二佳平").length === 2,
      P3.yinVariantRaw("佳", "見開二佳平").join(" / "));
P3.pickStore()["佳|見開二佳平|盛唐"] = 1;
check("选第二读：佳 = aˤ",
      P3.yinUnitOf({ ch: "佳", ym: "佳", mark: "佳平" }) === "aˤ",
      P3.yinUnitOf({ ch: "佳", ym: "佳", mark: "佳平" }));
delete P3.pickStore()["佳|見開二佳平|盛唐"];
/* ---------- 韵母细分（2026-12-16）：最小标签＝介音+韵母，ˤ 落韵腹后 ---------- */
console.log("\n== 韵母细分（介音+韵母） ==");
const yinComboLabel = vm.runInContext("yinComboLabel", sandbox);
check("标签：C̙Vˤ＋an → C̙aˤn", yinComboLabel("C̙Vˤ", "an") === "C̙aˤn",
      yinComboLabel("C̙Vˤ", "an"));
check("标签：CɹwV＋an → Cɹwan", yinComboLabel("CɹwV", "an") === "Cɹwan",
      yinComboLabel("CɹwV", "an"));
P3.ymMode = "yin"; P3.yinEra = "北宋"; P3._yinIdx = null; P3.xifen = true;
check("细分：家 北宋 → Ca", P3.unitOf({ ch: "家", pos: "見開二麻平" }) === "Ca",
      P3.unitOf({ ch: "家", pos: "見開二麻平" }));
check("细分：爹 北宋 → Cja（与三等同格）",
      P3.unitOf({ ch: "爹", pos: "端開四麻平" }) === "Cja" &&
      P3.unitOf({ ch: "伽", pos: "羣開三C歌平" }) === "Cja",
      P3.unitOf({ ch: "爹", pos: "端開四麻平" }) + " / " + P3.unitOf({ ch: "伽", pos: "羣開三C歌平" }));
check("细分排序：同韵母内 Ca 在 Cja 前", P3.yinOrdCmp("Ca", "Cja") < 0,
      P3.yinOrdCmp("Ca", "Cja"));
P3.yinEra = "切韵"; P3._yinIdx = null;
check("细分：花 切韵 → C̙waˤ（ˤ 不重复）",
      P3.unitOf({ ch: "花", pos: "曉合二麻平" }) === "C̙waˤ",
      P3.unitOf({ ch: "花", pos: "曉合二麻平" }));
check("细分：干 切韵 → C̙ɑn",
      P3.unitOf({ ch: "干", pos: "見開一寒平" }) === "C̙ɑn",
      P3.unitOf({ ch: "干", pos: "見開一寒平" }));
check("细分：東 切韵 → C̙uŋ（原韵段数据）",
      P3.unitOf(P3.segs[0].items[0]) === "C̙uŋ",
      P3.unitOf(P3.segs[0].items[0]));
P3.presetYunGroups();
check("细分一键按韵母：组名仍 uŋ/uk、组内为组合标签",
      P3.groups.map(g => g.name).sort().join("|") === "uk|uŋ" &&
      P3.groups.map(g => g.items.join(",")).sort().join("|") === "C̙uk|C̙uŋ",
      P3.groups.map(g => g.name + ":" + g.items.join(",")).join(" / "));
P3.presetYinSheGroups(false);
check("细分一键按摄：通 组内为组合标签",
      P3.groups.length === 1 && P3.groups[0].name === "通" &&
      P3.groups[0].items.slice().sort().join("|") === "C̙uk|C̙uŋ",
      P3.groups.map(g => g.name + ":" + g.items.join(",")).join(" / "));
P3.xifen = true; P3.ymMode = "yin"; P3.yinEra = "切韵"; P3._yinIdx = null;
P3.groups = [];
P3.splitYinGroups();
check("一键细分：每个组合各成一组",
      P3.groups.map(g => g.name).sort().join("|") === "C̙uk|C̙uŋ" &&
      P3.groups.every(g => g.items.length === 1 && g.items[0] === g.name),
      P3.groups.map(g => g.name + ":" + g.items.join(",")).join(" / "));
/* 分开合口（切韵口径，2026-12-16） */
P3.ymMode = "cq"; P3.xifen = false; P3.fhk = false; P3._yinIdx = null;
P3._huByPos = null;
P3.segs = [{ title: "t", items: [
  { ch: "干", ym: "寒", pos: "見開一寒平" },
  { ch: "官", ym: "寒", pos: "見合一寒平" },
  { ch: "家", ym: "麻二", pos: "見開二麻平" },
  { ch: "華", ym: "麻二", pos: "匣合二麻平" }
] }];
P3.fhk = true;
const fu = P3.segs[0].items.map(it => P3.unitOf(it));
check("分开合口：寒开/寒合/麻二开/麻二合",
      fu.join("|") === "寒开|寒合|麻二开|麻二合", fu.join("|"));
P3.presetYunGroups();
check("分开合口·一键按韵+等：组名寒/麻二，组内含开合变体",
      P3.groups.map(g => g.name).sort().join("|") === "寒|麻二" &&
      P3.groups.map(g => g.items.slice().sort().join(",")).sort().join("|") === "寒合,寒开|麻二合,麻二开",
      P3.groups.map(g => g.name + ":" + g.items.join(",")).join(" / "));
P3.fhk = false;
check("关分开合口：单位回到寒",
      P3.unitOf(P3.segs[0].items[0]) === "寒",
      P3.unitOf(P3.segs[0].items[0]));
P3.segs = [{ title: "t", items: [
  { ch: "東", ym: "東一", mark: "東一平" },
  { ch: "董", ym: "東一", mark: "東一上" },
  { ch: "凍", ym: "東一", mark: "東一去" },
  { ch: "屋", ym: "東一", mark: "東一入" }
] }];
P3.setYmMode("cq");
check("细分后切回 cq：单位恢复切韵韵母", P3.unitOf(P3.segs[0].items[0]) === "東一",
      P3.unitOf(P3.segs[0].items[0]));
P3.ymMode = "yin"; P3.yinEra = "切韵"; P3._yinIdx = null;
P3.xifen = false;
check("关细分：回到韵母 uŋ", P3.unitOf(P3.segs[0].items[0]) === "uŋ",
      P3.unitOf(P3.segs[0].items[0]));
/* 还原原测试流：此段之后保持 cq + 盛唐（两读变体测试用的状态） */
P3.ymMode = "cq"; P3.yinEra = "盛唐"; P3._yinIdx = null;
check("清掉选择恢复前者：佳 = aˤj",
      P3.yinUnitOf({ ch: "佳", ym: "佳", mark: "佳平" }) === "aˤj");
/* ---------- 相对字频：字次 ÷ 组内字诗文库字频和，最大值归一 100 ---------- */
console.log("\n== 相对字频 ==");
reset();
P3.fromText("東[東一平]東[東一平]" + String.fromCharCode(10) + "江[江平]江[江平]");
P3.groups = [{ name: "東", items: ["東一"] }, { name: "江", items: ["江"] }];
P3._charFreq = new Map([["東", 10], ["江", 90]]);
P3.unit = "yunci"; P3.stats = null;
P3.showRel = true; P3.compute();
check("相对字频：東=100.0、江=11.1（字次÷组内字频和 后归一）",
      P3.stats && Math.abs(P3.stats.rows[0].rel - 100) < 1e-9 &&
      Math.abs(P3.stats.rows[1].rel - 100 * (2 / 90) / (2 / 10)) < 1e-9,
      P3.stats ? P3.stats.rows.map(r => r.rel.toFixed(1)).join("/") : "null");
check("相对字频核验数据：字频和 10/90、按全量字计数",
      P3.stats && P3.stats.rows[0].relSum === 10 && P3.stats.rows[1].relSum === 90 &&
      P3.stats.rows[0].relN > 1 && P3.stats.rows[1].relN > 1,
      P3.stats ? P3.stats.rows.map(r => r.relN + "字/" + r.relSum).join("  ") : "null");
/* 默认关闭不计算；勾选后按需算 */
P3.showRel = false; P3.stats = null;
P3.compute();
check("默认不计算相对字频（rel 未算）",
      P3.stats && P3.stats.rows[0].rel == null);
P3.ensureRel();
check("勾选后按需计算：東=100.0",
      P3.stats && Math.abs(P3.stats.rows[0].rel - 100) < 1e-9,
      P3.stats && P3.stats.rows[0].rel != null ? P3.stats.rows[0].rel.toFixed(1) : "null");
P3._charFreq = null; P3.stats = null; P3.showRel = false;

/* ---------- M法按拟音口径落组（回归：M地位识别不到分组 → 矩阵全零） ---------- */
console.log("\n== M法 · 按拟音口径落组 ==");
P3._stash = {}; P3.ymMode = "yin"; P3.yinEra = "北宋"; P3._yinIdx = null;
P3.unit = "yunci"; P3.rowMode = "group"; P3.charGrp = {};
P3.segs = [{ title: "t", items: [
  { ch: "客", ym: "庚二", mark: "庚二入", pos: "溪開二庚入" },
  { ch: "屐", ym: "庚三", mark: "庚三入", pos: "羣開三B庚入" }
] }];
P3.presetYunGroups();
const kd0 = P3.mKeyData();
check("M地位按各字自己的拟音单位落组（不再未分组）",
      kd0.rows[0].every(o => o.gi >= 0),
      JSON.stringify(kd0.rows[0].map(o => o.L + "→" + o.gi)));
P3.stats = null; P3.computeMsoeg();
check("M法矩阵非全零（客×屐 指数=100）",
      P3.stats && Math.abs(P3.stats.rows[0].cells[1].I - 100) < 1e-6,
      P3.stats ? String(P3.stats.rows[0].cells[1].I) : "null");
/* 同一 M地位的字被拖到不同组 → 自动裂成两个临时标签 */
P3.groups = [{ name: "甲", items: ["iˤk"] }, { name: "乙", items: [] }];
P3.charGrp = { "喀": "乙" };
P3.segs = [{ title: "t", items: [
  { ch: "客", ym: "庚二", mark: "庚二入", pos: "溪開二庚入" },
  { ch: "喀", ym: "庚二", mark: "庚二入", pos: "溪開二庚入" }
] }];
const kd1 = P3.mKeyData();
const splitLabels = kd1.labels.filter(l => l.indexOf("梗陌") === 0);
check("同一 M地位分到两组 → 自动裂成两个标签",
      splitLabels.length === 2, kd1.labels.join(" / "));
P3.stats = null; P3.computeMsoeg();
check("拆分后 M法指数=100",
      P3.stats && Math.abs(P3.stats.rows[0].cells[1].I - 100) < 1e-6,
      P3.stats ? String(P3.stats.rows[0].cells[1].I) : "null");
/* 拟音韵母按各时代固定序列（P3 一键分组/pool 同此序） */
P3.yinEra = "北宋"; P3._yinIdx = null;
const ord3 = ["uk", "yj", "iw", "a", "uj", "u", "i", "aw", "ɛw", "ɨ", "ɯ"]
  .sort((a, b) => P3.yinOrdCmp(a, b));
check("页3拟音按北宋固定序列", ord3.join(" ") === "i yj ɨ uj ɯ u aw ɛw a iw uk",
      ord3.join(" "));
const lstQ3 = P3.YIN_ORD_BY_ERA["切韵"];
check("切韵固定序列共 68 个", lstQ3.length === 68, String(lstQ3.length));
P3.yinEra = "切韵"; P3._yinIdx = null;
check("数据：微 韵母=ɨj（w 在介音）",
      P3.yinUnitOf({ ch: "微", ym: "微", mark: "微平" }) === "ɨj",
      P3.yinUnitOf({ ch: "微", ym: "微", mark: "微平" }));
/* ---------- 导出图片：勾选「相对字频」时该列随图一起导出 ---------- */
(function(){
  sandbox.Blob = function(){};
  sandbox.URL = { createObjectURL: () => "blob:x", revokeObjectURL(){} };
  if (!sandbox.document.body) sandbox.document.body = { appendChild(){} };
  const origCreate = sandbox.document.createElement;
  let last = null;
  sandbox.document.createElement = function(tag){
    if (tag !== "canvas") { const e = origCreate(tag); if (!e.click) e.click = () => {}; return e; }
    const texts = [];
    const g = {
      fillText: (s, x, y) => texts.push({ s: String(s), x, y }),
      scale(){}, fillRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, stroke(){}, strokeRect(){}
    };
    last = { texts, get width(){ return this._w; }, set width(v){ this._w = v; },
             height: 0, getContext: () => g, toDataURL: () => "data:image/png;base64,x" };
    return last;
  };
  const mk = (name, z, rel) => ({ name, z, rel, cells: [] });
  const rows = [mk("東", 12, 100), mk("冬", 5, 41.7)];
  rows.forEach((r, i) => { r.cells = rows.map((c, j) =>
    ({ O: true, I: 60 + i * 10 + j, value: String(3 * (i + 1) * (j + 1)) })); });
  P3.stats = { rows, cols: [{ name: "東" }, { name: "冬" }], unit: "yunci" };
  P3.showRel = true;
  P3.exportPNG();
  const W1 = last._w;
  check("导出图片含「相对字频」表头", last.texts.some(t => t.s === "相对字频"));
  check("导出图片写入相对值 100.0 / 41.7",
        last.texts.some(t => t.s === "100.0") && last.texts.some(t => t.s === "41.7"));
  check("相对字频列排在字次右侧、韵部列左侧",
        (() => { const h = last.texts.find(t => t.s === "相对字频");
                 const hz = last.texts.find(t => t.s === "字次");
                 const hy = last.texts.find(t => t.s === "東" && t.y < 120);
                 return h && hz && hy && h.x > hz.x && h.x < hy.x; })(),
        JSON.stringify(last.texts.filter(t => ["字次", "相对字频", "東"].includes(t.s)).slice(0, 3)));
  P3.showRel = false;
  P3.exportPNG();
  check("未勾选时图片不含该列",
        !last.texts.some(t => t.s === "相对字频") && last._w === W1 - 84 * 2,
        "宽 " + last._w + " vs " + W1);
  sandbox.document.createElement = origCreate;
  P3.stats = null;
})();
console.log("\n== 页1/页3 默认读音同一份实现（上去通押段取常见音）==");
(function(){
  const LINE = "度數處暮語付";
  P3.manualStatus = {}; P3.manualYmInfo = {};
  P3.fromText(LINE);
  const a = P3.segs[0].items.map(i => i.ch + "=" + i.pos).join(" ");
  check("页3 无标注段：處/數 取去、語 仍取上",
        a === "度=定一模去 數=生合三虞去 處=昌開三魚去 暮=明一模去 語=疑開三C魚上 付=幫三C虞去", a);
  const r = P1.convertLines([LINE])[0];
  const c = r.items.map(i => i.ch + "=" + i.chosenKey).join(" ");
  check("页1 同段结果与页3 一致", c === a, c);
  P3.fromText("數[虞上]處[魚上]");
  const mk = P3.segs[0].items.map(i => i.mark).join(",");
  check("显式标音仍按标注保留（不被段内打分改写）", mk === "虞上,魚上", mk);
  const src = n => fs.readFileSync(path.join(ROOT, "js/pages/" + n), "utf8");
  const f1 = src("p1.js"), f2 = src("p2.js"), f3 = src("p3.js");
  const shared = vm.runInContext("typeof segResolveReadings", sandbox);
  check("页1/页2/页3 都调用 utils.segResolveReadings，且不再各自打分",
        shared === "function" &&
        [f1, f2, f3].every(f => f.indexOf("segResolveReadings(wrapped)") > 0) &&
        [f1, f2, f3].every(f => f.indexOf("segScoreOf(") < 0),
        "typeof=" + shared + " 页内 segScoreOf 调用=" +
        [f1, f2, f3].map(f => f.split("segScoreOf(").length - 1).join("/"));
})();

/* 还原 */
P3.charGrp = {}; P3.segs = []; P3.groups = []; P3.stats = null;
P3.ymMode = "cq"; P3.yinEra = "切韵"; P3._yinIdx = null; P3._stash = {}; P3.xifen = false;

console.log("\n" + (fail ? "✗ 失败 " + fail + " 项" : "✓ 全部通过"));
process.exit(fail ? 1 : 0);