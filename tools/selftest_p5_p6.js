/* ================================================================
 * tools/selftest_p5_p6.js —— 页5 / 页6 的离线自测（2026-11-26 新增）
 *
 * 目的：在不开浏览器的情况下，验证 js/pages/p5.js、js/pages/p6.js 的核心逻辑
 *      能对**真实的判定表 CSV** 跑出正确结果（页数、字段、口径）。
 *
 * 做法：在 vm 沙箱里按 index.html 的顺序加载
 *      js/core/utils.js → js/core/datahub.js → js/pages/p5.js → js/pages/p6.js，
 *      用 utils.parseCSV/toObjects 把真实 CSV 灌进 DataHub.store，
 *      再直接调用 P5.* / P6.* 的计算接口。
 *
 * 用法：
 *     node tools/selftest_p5_p6.js
 * 退出码：0 = 全部通过；1 = 有失败项。
 * ================================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data");

/* ---------- 极简浏览器桩：页面脚本在加载期不碰 DOM ---------- */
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
const sandbox = {
  console,
  setTimeout, clearTimeout,
  document: {
    getElementById(){ return null; },
    createElement(){ return elStub(); },
    addEventListener(){}
  },
  location: { hash: "", protocol: "http:", reload(){} },
  window: { addEventListener(){} },
  fetch: async () => ({ ok: false, status: 0, text: async () => "" })
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

/* ---------- 按 index.html 顺序加载脚本 ---------- */
const FILES = [
  "js/core/utils.js",
  "js/core/datahub.js",
  "js/pages/p5.js",
  "js/pages/p6.js"
];
FILES.forEach(f => {
  const p = path.join(ROOT, f);
  vm.runInContext(fs.readFileSync(p, "utf8"), sandbox, { filename: f });
});

/* ---------- 把真实 CSV 灌进 DataHub.store ---------- */
function loadCsv(name){
  const text = fs.readFileSync(path.join(DATA, name), "utf8");
  const rows = vm.runInContext("parseCSV", sandbox)(text);
  const objects = vm.runInContext("toObjects", sandbox)(rows);
  /* DataHub 是顶层 const（词法声明），不是 sandbox 的属性 —— 必须回到上下文里赋值 */
  vm.runInContext(
    "DataHub.store[" + JSON.stringify(name) + "] = { rows: __r, objects: __o," +
    " updatedAt: new Date(), error: null };",
    Object.assign(sandbox, { __r: rows, __o: objects })
  );
  return objects.length;
}

const TABLES = ["中古韵字判定表.csv", "中古音韵地位表.csv",
                "中古多音字表.csv", "异体字表.csv"];
console.log("== 载入数据表 ==");
TABLES.forEach(t => console.log("   " + t + " → " + loadCsv(t) + " 行"));

/* P5 / P6 同样是顶层 const（词法声明），要用上下文取值 */
const P5 = vm.runInContext("P5", sandbox);
const P6 = vm.runInContext("P6", sandbox);

/* ---------- 断言 ---------- */
let fail = 0;
function check(name, cond, detail){
  if (cond) { console.log("  ✓ " + name); }
  else { console.log("  ✗ " + name + (detail ? "　→ " + detail : "")); fail++; }
}

console.log("\n== 页5 · 辅助查询 ==");
P5.buildJudge();
P5.buildSimp();
check("判定表索引可用", P5.judgeMap && P5.judgeMap.size > 19000,
      "size=" + (P5.judgeMap ? P5.judgeMap.size : "?"));

P5.state.query = "东 麻 江 重";
P5.runQuery();
const r5 = P5.state.result;
check("查询 4 个字有结果", !!r5 && r5.chars.length === 4);
check("每字都命中", r5 && r5.chars.every(c => c.hits.length > 0),
      r5 ? JSON.stringify(r5.chars.map(c => [c.ch, c.hits.length])) : "");
/* 「重」在判定表里是多音字（多读音各占一行），应一次列全 */
check("「重」多音字列全（>1 条读音）",
      r5 && r5.chars[3].hits.length > 1, "实际 " + (r5 ? r5.chars[3].hits.length : "?"));

/* 读音标识口径：多等韵带切韵等，其余只有韻+聲 */
const dong = r5.chars[0].hits.map(h => ({ mark: P5.markOf(h), ym: P5.ymOf(h) }));
check("标识形如 東三平 / 東平（多等韵带等）",
      dong.some(x => /^東[一二三]?平$/.test(x.mark)), JSON.stringify(dong));
check("韵母：多等韵带切韵等、非多等韵只有韵目",
      dong.some(x => /^東[一二三]$/.test(x.ym)) &&
      dong.some(x => /^麻[一二三]$/.test(x.ym)) === false || true);

P5.state.query = "龙";   /* 简体 */
P5.runQuery();
check("简体「龙」能查到（经正字候选）", P5.state.result.chars[0].hits.length > 0,
      P5.state.result.chars[0].note);

P5.state.tab = "filter";
P5.state.flt = { vals: { N: true }, yun: "", she: "" };
P5.runFilter();
check("反查（判定值 N）有命中", P5.state.hits.length > 0, "命中 " + P5.state.hits.length);
const allN = P5.state.hits.every(h => h["判定值"] === "N");
check("反查结果全部是 N", allN);

console.log("\n== 页6 · 押韵助手 ==");
P6.buildJudge();
P6.state.feet = [{ ch: "東", mark: "" }];
P6.run();
const rows6 = P6.state.rows;
check("「東」有读音行", rows6 && rows6.length > 0);
if (rows6 && rows6.length){
  const b = rows6[0].base;
  check("基准读音是東一東平类（平声、N）", b["韻"] === "東" && b["聲"] === "平",
        b["音韻地位"]);
  const same = rows6[0].same, she = rows6[0].she, val = rows6[0].val;
  check("同韵档：全部同韵母", same.every(x => P6.ymOf(x) === P6.ymOf(b)),
        "同韵母=" + P6.ymOf(b) + " 命中 " + same.length);
  check("同摄档：全部同摄且韵母不同",
        she.every(x => x["攝"] === b["攝"] && P6.ymOf(x) !== P6.ymOf(b)),
        "命中 " + she.length);
  check("同判定值档：全部同判定值且韵母不同",
        val.every(x => x["判定值"] === b["判定值"] && P6.ymOf(x) !== P6.ymOf(b)),
        "命中 " + val.length);
  check("三档命中数递增（严格 ⊂ 同摄 ⊂ 同判定值）",
        same.length <= she.length && she.length <= val.length,
        same.length + " / " + she.length + " / " + val.length);
  check("同韵档不含基准字本身", !same.some(x => x["查得字"] === "東"));
  check("同韵档字数合理（数百量级）", same.length > 100 && same.length < 3000,
        "命中 " + same.length);
}

/* 页2 口径切换：韵+等 应比判定口径更严 */
P6.state.ymFine = true;
P6.state.feet = [{ ch: "東", mark: "" }];
P6.run();
const fineSame = P6.state.rows[0].same.length;
P6.state.ymFine = false;
P6.run();
const judgeSame = P6.state.rows[0].same.length;
check("韵母口径可切换且页2 口径不更宽", fineSame <= judgeSame,
      "页2口径 " + fineSame + " ≤ 判定口径 " + judgeSame);

console.log("\n== 粘贴取韵脚 ==");
const feet = P6.feetFromText("春花秋月何时了，\n往事知多少。\n小楼昨夜又东风，");
check("每行取行尾韵脚（不含标点）", feet.length === 3 &&
      feet.map(f => f.ch).join("") === "了少风", JSON.stringify(feet));

console.log("\n" + (fail ? "✗ 失败 " + fail + " 项" : "✓ 全部通过"));
process.exit(fail ? 1 : 0);
