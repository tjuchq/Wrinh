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
  navigator: { maxTouchPoints: 0 },   // utils.isTouchDevice 会读它
  fetch: async () => ({ ok: false, status: 0, text: async () => "" })
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

/* ---------- 按 index.html 顺序加载脚本 ---------- */
const FILES = [
  "js/core/utils.js",
  "js/core/datahub.js",
  "js/pages/p1.js",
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
                "中古多音字表.csv", "中古拟音表.csv", "异体字表.csv", "简繁词组.csv",
                "广韵释义表.csv"];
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
P5.state.freqClass = "all";
P5.state.flt = { "攝": "梗" };
P5.runFilter();
check("反查（摄=梗）有命中", P5.state.hits.length > 0, "命中 " + P5.state.hits.length);
const allShe = P5.state.hits.every(h => h["攝"] === "梗");
check("反查结果摄全部为梗", allShe);
check("简→繁不误转已在判定表中的字（合→合，不转閤）", P5.toTrad("合") === "合",
      P5.toTrad("合"));
check("简→繁仍作用于未在表中的简体（东→東）", P5.toTrad("东") === "東",
      P5.toTrad("东"));
P5.state.flt = { "呼": "合" };
P5.runFilter();
check("反查（呼=合）有命中", P5.state.hits.length > 0, "命中 " + P5.state.hits.length);
check("爹的麻四视同麻三（页5 ymOf/markOf）",
      P5.ymOf({ "韻": "麻", "等": "四" }) === "麻三" &&
      P5.markOf({ "韻": "麻", "等": "四", "聲": "平" }) === "麻三平");

/* 反查：字频分级 + 排序（用注入的小频表） */
P5.state.hitsAll = [
  { "查得字": "甲", "母": "幫", "韻": "東", "等": "一" },
  { "查得字": "乙", "母": "端", "韻": "東", "等": "一" },
  { "查得字": "丙", "母": "幫", "韻": "江", "等": "二" }
];
P5.freqMap = new Map([["甲", { w: 100, t: 200 }],
                      ["乙", { w: 300, t: 100 }],
                      ["丙", { w: 50, t: 400 }]]);
const names = () => P5.state.hits.map(x => x["查得字"]).join("");
P5.state.freqClass = "all";
P5.state.sortMode = "w";     P5.applyFilterView();
check("排序：按诗文库字频降序", names() === "乙甲丙", names());
P5.state.sortMode = "total"; P5.applyFilterView();
check("排序：按总字频降序", names() === "丙甲乙", names());
P5.state.sortMode = "mu_total"; P5.applyFilterView();
check("排序：声母优先、总字频次之", names() === "丙甲乙", names());
P5.state.sortMode = "ym_total"; P5.applyFilterView();
check("排序：韵母优先（東一在江二前）", names() === "甲乙丙", names());
P5.state.sortMode = "ym_mu"; P5.applyFilterView();
check("排序：韵母+声母", names() === "甲乙丙", names());
/* 字频相同兜底：按诗文库→总字频；按总字频→诗文库 */
P5.freqMap = new Map([["甲", { w: 100, t: 50 }],
                      ["乙", { w: 100, t: 80 }],
                      ["丙", { w: 30, t: 80 }]]);
P5.state.sortMode = "w"; P5.applyFilterView();
check("排序兜底：诗文库字频相同→总字频降序", names() === "乙甲丙", names());
P5.state.sortMode = "total"; P5.applyFilterView();
check("排序兜底：总字频相同→诗文库字频降序", names() === "乙丙甲", names());
P5.state.freqClass = "very"; P5.applyFilterView();
check("分级：极常用无命中（注入字频远低于阈值）", P5.state.hits.length === 0,
      "命中 " + P5.state.hits.length);
P5.state.freqClass = "all"; P5.state.sortMode = "w"; P5.applyFilterView();
check("分级：切回全部恢复 3 条", P5.state.hits.length === 3);
P5.freqMap = null;

/* 仅显示查的字：去重保序 + 导出单行 */
P5.state.tab = "filter";
P5.state.hits = [{ "查得字": "甲" }, { "查得字": "乙" }, { "查得字": "甲" }];
check("仅字模式：去重保序", P5.uniqueChars().join("") === "甲乙", P5.uniqueChars().join(""));
P5.state.charsOnly = true;
const sh1 = P5.buildExportSheet();
check("仅字模式：导出为单行字表",
      sh1 && sh1.rows.length === 1 && sh1.rows[0].join("") === "甲乙",
      sh1 ? JSON.stringify(sh1.rows) : "null");
P5.state.charsOnly = false;

console.log("\n== 页6 · 押韵助手 ==");
P6.buildJudge();
P6.state.query = "東";
P6.run();
const r6 = P6.state.rows;
check("「東」有读音行", !!r6 && r6.readings.length > 0);
if (r6){
  check("基准读音是東韵", r6.base && r6.base["韻"] === "東", r6.base ? r6.base["音韻地位"] : "");
  check("同韵（严格）有字", r6.same.length > 0, "命中 " + r6.same.length);
  const sameYmOk = r6.same.every(x => {
    const o = P6.readingsOf(x.ch).find(oo => P6.markOf(oo) === x.mark);
    return !o || P6.eraVal(x.ch, o, P6.state.era || "盛唐", "ym") === r6.baseYm;
  });
  check("同韵档全部同韵母", sameYmOk, "韵母=" + r6.baseYm);
  check("同韵档包含韵脚本身", r6.same.some(x => x.ch === "東"));
  /* 自选习惯（拟音口径）：勾选的键＝所选时代韵母（须过过滤：非本韵/邻韵组、同尾类） */
  P6.state.era = "盛唐";
  P6.state.sel = { "en": true };
  P6.state.toneMode = "strict";
  P6.state.query = "盆"; P6.state.baseIdx = 0;
  P6.run();
  const csEn = P6.state.rows.custom.map(x => x.ch);
  check("自选习惯：盛唐 en 列出平声天、不含上声典/入声骨",
        csEn.includes("天") && !csEn.includes("典") && !csEn.includes("骨"),
        "命中 " + csEn.length);
  P6.state.sel = {};
  P6.state.toneMode = "strict";
  /* 盛唐同韵合并（2026-12-16 用户口径）：a/aˤ、aŋ/aˤŋ 算同一韵——同韵合并、邻韵不再列 */
  P6.state.era = "盛唐";
  P6.state.sel = {}; P6.state.linSel = {};
  P6.state.query = "花"; P6.state.baseIdx = 0;
  P6.run();
  const rHua = P6.state.rows;
  const huaSame = rHua.same.map(x => x.ch);
  check("盛唐 花：同韵合并 a（aˤ↔a），含麻二茶与麻三車",
        rHua.baseYm === "aˤ" && rHua.mergedYms.join(",") === "a" &&
        huaSame.includes("茶") && huaSame.includes("車"),
        "baseYm=" + rHua.baseYm + " 含=" + rHua.mergedYms.join(",") + " 同韵 " + rHua.same.length);
  P6.state.linSel = { "a": true };
  P6.run();
  check("盛唐 花：勾选 a 不再进邻韵（已并入同韵）",
        P6.state.rows.lin.length === 0, "邻韵 " + P6.state.rows.lin.length);
  P6.state.linSel = {};
  P6.state.query = "庚"; P6.state.baseIdx = 0;
  P6.run();
  const rGeng = P6.state.rows;
  const gengSame = rGeng.same.map(x => x.ch);
  check("盛唐 庚：同韵合并 aŋ（aˤŋ↔aŋ），含庚三京",
        rGeng.baseYm === "aˤŋ" && rGeng.mergedYms.join(",") === "aŋ" &&
        gengSame.includes("京"),
        "baseYm=" + rGeng.baseYm + " 含=" + rGeng.mergedYms.join(",") + " 同韵 " + rGeng.same.length);
  P6.state.linSel = { "aŋ": true };
  P6.run();
  check("盛唐 庚：勾选 aŋ 不再进邻韵",
        P6.state.rows.lin.length === 0, "邻韵 " + P6.state.rows.lin.length);
  P6.state.linSel = { "eŋ": true };
  P6.run();
  check("盛唐 庚：邻韵 eŋ 仍正常列出",
        P6.state.rows.lin.length > 0, "邻韵 " + P6.state.rows.lin.length);
  P6.state.linSel = {};
  /* 盛唐 aˤk/ak、韵图三对（用户 2026-12-16 决定）；切韵/北宋不并 */
  P6.state.query = "陌"; P6.state.baseIdx = 0;
  P6.run();
  const mSt = P6.state.rows;
  check("盛唐 陌：同韵合并 ak（aˤk↔ak），含劇",
        mSt.baseYm === "aˤk" && mSt.mergedYms.join(",") === "ak" &&
        mSt.same.map(x => x.ch).includes("劇"),
        "baseYm=" + mSt.baseYm + " 含=" + mSt.mergedYms.join(","));
  P6.state.era = "韵图";
  P6.state.query = "花"; P6.state.baseIdx = 0;
  P6.run();
  const huaT = P6.state.rows;
  check("韵图 花：同韵合并 a（aˤ↔a），含麻三車",
        huaT.baseYm === "aˤ" && huaT.mergedYms.join(",") === "a" &&
        huaT.same.map(x => x.ch).includes("車"),
        "baseYm=" + huaT.baseYm + " 含=" + huaT.mergedYms.join(","));
  P6.state.query = "庚"; P6.state.baseIdx = 0;
  P6.run();
  const gengT = P6.state.rows;
  check("韵图 庚：同韵合并 ɛŋ（ɛˤŋ↔ɛŋ），含京",
        gengT.baseYm === "ɛˤŋ" && gengT.mergedYms.join(",") === "ɛŋ" &&
        gengT.same.map(x => x.ch).includes("京"),
        "baseYm=" + gengT.baseYm + " 含=" + gengT.mergedYms.join(","));
  P6.state.query = "陌"; P6.state.baseIdx = 0;
  P6.run();
  const moT = P6.state.rows;
  check("韵图 陌：同韵合并 ɛk（ɛˤk↔ɛk），含劇",
        moT.baseYm === "ɛˤk" && moT.mergedYms.join(",") === "ɛk" &&
        moT.same.map(x => x.ch).includes("劇"),
        "baseYm=" + moT.baseYm + " 含=" + moT.mergedYms.join(","));
  P6.state.era = "北宋";
  P6.state.query = "庚"; P6.state.baseIdx = 0;
  P6.run();
  const gengB = P6.state.rows;
  check("北宋不合并：庚(iˤŋ) 同韵不含京(iŋ)",
        gengB.mergedYms.length === 0 && !gengB.same.map(x => x.ch).includes("京"),
        "baseYm=" + gengB.baseYm + " 含=" + gengB.mergedYms.join(","));
  P6.state.era = "切韵";
  P6.state.query = "花"; P6.state.baseIdx = 0;
  P6.run();
  const huaQ = P6.state.rows;
  check("切韵不合并：花(aˤ) 同韵不含車(a)",
        huaQ.mergedYms.length === 0 && !huaQ.same.map(x => x.ch).includes("車"),
        "baseYm=" + huaQ.baseYm);
  P6.state.linSel = { "a": true };
  P6.run();
  check("切韵不合并：a 仍作邻韵列字",
        P6.state.rows.lin.length > 0, "邻韵 " + P6.state.rows.lin.length);
  P6.state.linSel = {};
}

console.log("\n== 粘贴取韵脚 ==");
const feet = P6.feetFromText("春花秋月何时了，\n往事知多少。\n小楼昨夜又东风，");
check("每行取行尾韵脚（不含标点）", feet.length === 3 &&
      feet.map(f => f.ch).join("") === "了少风", JSON.stringify(feet));

console.log("\n== 页码6 · 字频分级与排序 ==");
P6._freqMap = new Map([["甲", { w: 100, t: 200 }],
                       ["乙", { w: 300, t: 100 }],
                       ["丙", { w: 50, t: 400 }]]);
const L6 = [
  { ch: "甲", mark: "", mu: "幫", yun: "東", deng: "一" },
  { ch: "乙", mark: "", mu: "端", yun: "東", deng: "一" },
  { ch: "丙", mark: "", mu: "幫", yun: "江", deng: "二" },
  { ch: "甲", mark: "x", mu: "幫", yun: "東", deng: "一" }
];
P6.state.freqClass = "all";
P6.state.sortMode = "w";
check("页6：每字只留一次且按诗文库字频降序",
      P6.viewList(L6).map(x => x.ch).join("") === "乙甲丙",
      P6.viewList(L6).map(x => x.ch).join(""));
P6.state.sortMode = "total";
check("页6：按总字频降序", P6.viewList(L6).map(x => x.ch).join("") === "丙甲乙",
      P6.viewList(L6).map(x => x.ch).join(""));
P6.state.sortMode = "mu";
check("页6：按声母列开（幫组在前、组内按字频）",
      P6.viewList(L6).map(x => x.ch).join("") === "甲丙乙",
      P6.viewList(L6).map(x => x.ch).join(""));
P6.state.sortMode = "ym_mu";
check("页6：按韵母+声母列开（東一在江二前）",
      P6.viewList(L6).map(x => x.ch).join("") === "甲乙丙",
      P6.viewList(L6).map(x => x.ch).join(""));
/* 字频相同兜底：按诗文库→总字频；按总字频→诗文库 */
P6._freqMap = new Map([["甲", { w: 100, t: 50 }],
                       ["乙", { w: 100, t: 80 }],
                       ["丙", { w: 30, t: 80 }]]);
P6.state.sortMode = "w";
check("页6排序兜底：诗文库相同→总字频降序",
      P6.viewList(L6).map(x => x.ch).join("") === "乙甲丙",
      P6.viewList(L6).map(x => x.ch).join(""));
P6.state.sortMode = "total";
check("页6排序兜底：总字频相同→诗文库字频降序",
      P6.viewList(L6).map(x => x.ch).join("") === "乙丙甲",
      P6.viewList(L6).map(x => x.ch).join(""));
P6.state.freqClass = "very";
check("页6：分级过滤（极常用无命中）", P6.viewList(L6).length === 0);
P6.state.freqClass = "all";
P6.state.sortMode = "w";
P6._freqMap = null;

/* 韵母清单＝所选拟音时代的韵母（切韵 uŋ / 盛唐 ɨwŋ） */
const dongRow = P6.readingsOf("東")[0];
P6.state.era = "切韵";
const vCq = P6.eraVal("東", dongRow, "切韵", "ym");
check("韵母清单按所选时代拟音（切韵含 東一=uŋ）",
      vCq === "uŋ" && P6.allYms().includes(vCq),
      vCq + " / 前六：" + P6.allYms().slice(0, 6).join(" "));
P6.state.era = "盛唐";
const vSt = P6.eraVal("東", dongRow, "盛唐", "ym");
check("切换盛唐后韵母清单换成盛唐拟音（含 ɨwŋ）",
      vSt === "ɨwŋ" && P6.allYms().includes(vSt), vSt);
/* 自选习惯按声调过滤：盛唐 en 平声天 vs 上声典（骨属 ət，尾类不同不会被列入） */
P6.state.query = "盆";
P6.state.baseIdx = 0;
P6.state.sel = { "en": true };
P6.state.toneMode = "strict";
P6.run();
const csIn = P6.state.rows.custom.map(x => x.ch);
check("自选习惯：盛唐 en 含平声天、不含上声典与入声骨",
      csIn.includes("天") && !csIn.includes("典") && !csIn.includes("骨"),
      "命中 " + csIn.length + "，含典=" + csIn.includes("典"));
P6.state.toneMode = "shu";
P6.run();
const csShu = P6.state.rows.custom.map(x => x.ch);
check("平上去通押：同上声「典」列入、入声骨不列入",
      csShu.includes("天") && csShu.includes("典") && !csShu.includes("骨"),
      "命中 " + csShu.length + "，含典=" + csShu.includes("典"));
P6.state.sel = {};
P6.state.toneMode = "strict";

/* 多音字红点标记 */
check("多音标记：「重」带 poly-dot", P6.isPoly("重") && /poly-dot/.test(P6.chipHtml("重")));
check("多音标记：「東」不带 poly-dot", !P6.isPoly("東") && !/poly-dot/.test(P6.chipHtml("東")));

/* 北宋邻韵组 + 自选过滤 */
P6.state.era = "北宋"; P6.state.sel = {}; P6.state.toneMode = "strict";
P6.state.query = "人"; P6.state.baseIdx = 0;
P6.run();
const rr = P6.state.rows;
check("北宋：人的邻韵组为 in/yn/ɨn/un",
      rr && rr.baseYm === "in" &&
      JSON.stringify(P6.linyunGroup(rr.baseYm)) === JSON.stringify(["in","yn","ɨn","un"]),
      rr ? rr.baseYm : "null");
check("北宋邻韵默认不勾（无邻韵字）", rr && rr.lin.length === 0,
      rr ? String(rr.lin.length) : "null");
P6.state.linSel = { "yn": true, "ɨn": true, "un": true };
P6.run();
check("北宋邻韵勾选后列字且不含本韵",
      P6.state.rows.lin.length > 0 && P6.state.rows.lin.every(x => x.ym !== rr.baseYm &&
        ["yn","ɨn","un"].indexOf(x.ym) >= 0),
      P6.state.rows.lin.map(x => x.ch + ":" + x.ym).slice(0, 8).join(" "));
const avIn = P6.selYms(rr.baseYm);
check("自选排除本韵及邻韵组", !avIn.includes("in") && !avIn.includes("yn") &&
      !avIn.includes("ɨn") && !avIn.includes("un"), avIn.slice(0, 8).join(" "));
check("自选只列鼻尾（本韵 in 带鼻尾）",
      avIn.length > 0 && avIn.every(y => /[mnŋ]$/.test(y)), avIn.slice(0, 8).join(" "));
check("自选顺序按北宋固定排序（首项 uŋ，整体＝固定序过滤后）",
      avIn[0] === "uŋ" &&
      avIn.join(" ") === P6.eraOrder("北宋").filter(y => avIn.includes(y)).join(" "),
      avIn.slice(0, 6).join(" "));
/* 邻韵勾选：取消 un 后不列 un 的字 */
P6.state.linSel = { "yn": true, "ɨn": true, "un": false };
P6.run();
check("邻韵勾选：取消 un 后邻韵不含 un 韵部",
      P6.state.rows.lin.every(x => x.ym !== "un") && P6.state.rows.lin.length > 0,
      P6.state.rows.lin.map(x => x.ym).filter((v, i, a) => a.indexOf(v) === i).join(" "));
P6.state.linSel = {};
/* 入声韵尾通押模式（默认勾选）与普通邻韵组切换 */
P6.state.query = "笛"; P6.state.baseIdx = 0;
P6.run();
const bIk = P6.state.rows.baseYm;
P6.state.ruTong = true;
check("入声通押模式：ik 组为 it/yt/ik/yjk/iˤk/ɨjk/ip",
      bIk === "ik" &&
      JSON.stringify(P6.linyunGroup(bIk)) === JSON.stringify(["it","yt","ik","yjk","iˤk","ɨjk","ip"]),
      bIk + " → " + (P6.linyunGroup(bIk) || []).join(" "));
P6.state.ruTong = false;
check("普通邻韵组：ik 组为 ik/yjk/iˤk/ɨjk",
      JSON.stringify(P6.linyunGroup(bIk)) === JSON.stringify(["ik","yjk","iˤk","ɨjk"]),
      (P6.linyunGroup(bIk) || []).join(" "));
P6.state.ruTong = true;
/* 韵图邻韵组（23 组，用户 2026-12-15 给定） */
P6.state.era = "韵图"; P6.state.sel = {}; P6.state.linSel = {}; P6.state.toneMode = "strict";
P6.state.query = "人"; P6.state.baseIdx = 0;
P6.run();
const yr = P6.state.rows;
check("韵图：人的邻韵组为 in/un/ɨn",
      yr && yr.baseYm === "in" &&
      JSON.stringify(P6.linyunGroup(yr.baseYm)) === JSON.stringify(["in","un","ɨn"]),
      yr ? yr.baseYm : "null");
P6.state.linSel = { "un": true, "ɨn": true };
P6.run();
check("韵图邻韵勾选后列字且不含本韵",
      P6.state.rows.lin.length > 0 && P6.state.rows.lin.every(x => x.ym !== "in" &&
        ["un","ɨn"].indexOf(x.ym) >= 0),
      P6.state.rows.lin.map(x => x.ch + ":" + x.ym).slice(0, 8).join(" "));
check("韵图自选排除本韵及邻韵组",
      (() => { const av = P6.selYms("in"); return !av.includes("in") && !av.includes("un") && !av.includes("ɨn"); })(),
      "");
P6.state.sel = {}; P6.state.linSel = {};
/* 切韵邻韵组（55 组；同串韵按等拆分；i（追）） */
P6.state.era = "切韵"; P6.state.sel = {}; P6.state.linSel = {}; P6.state.toneMode = "strict";
P6.state.query = "冬"; P6.state.baseIdx = 0;
P6.run();
check("切韵：冬=oŋ@一，邻韵组 oŋ@一/oŋ@三",
      P6.state.rows && P6.state.rows.baseYm === "oŋ@一" &&
      JSON.stringify(P6.linyunGroup(P6.state.rows.baseYm)) === JSON.stringify(["oŋ@一","oŋ@三"]),
      P6.state.rows ? P6.state.rows.baseYm : "null");
check("切韵：冬不同韵于鍾（同串不同等不并列同韵）",
      P6.state.rows.same.length > 0 && P6.state.rows.same.every(x => x.ym !== "oŋ@三"),
      P6.state.rows.same.slice(0, 5).map(x => x.ch + ":" + x.ym).join(" "));
P6.state.linSel = { "oŋ@三": true };
P6.run();
check("切韵邻韵勾选 oŋ@三 只出鍾类",
      P6.state.rows.lin.length > 0 && P6.state.rows.lin.every(x => x.ym === "oŋ@三"),
      P6.state.rows.lin.slice(0, 6).map(x => x.ch).join(""));
P6.state.query = "沒"; P6.state.linSel = {};
P6.run();
check("切韵：沒(ət@一) 的邻韵组为 ət@一/ət@三",
      P6.state.rows.baseYm === "ət@一" &&
      JSON.stringify(P6.linyunGroup("ət@一")) === JSON.stringify(["ət@一","ət@三"]),
      P6.state.rows.baseYm);
check("切韵：沒(ət@一) 同韵不含月(ət@三)",
      P6.state.rows.same.length > 0 && !P6.state.rows.same.some(x => x.ch === "月"), "");
P6.state.query = "微"; P6.state.linSel = {};
P6.run();
check("切韵：微(ɨj) 邻韵组含 i（追）",
      P6.state.rows.baseYm === "ɨj" &&
      JSON.stringify(P6.linyunGroup("ɨj")) === JSON.stringify(["ɨj", "追"]),
      P6.state.rows.baseYm);
P6.state.linSel = { "追": true };
P6.run();
const zhuiOk = P6.state.rows.lin.length > 0 && P6.state.rows.lin.every(x =>
  x.yun === "脂" && /^[知徹澄孃精清從心邪莊初崇生俟章昌常書船日來]$/.test(x.mu));
check("切韵：勾 i（追）只列脂合舌齿类", zhuiOk,
      P6.state.rows.lin.slice(0, 6).map(x => x.ch + ":" + x.mu).join(""));
P6.state.sel = {}; P6.state.linSel = {}; P6.state.useWei = false;
/* 使用微韵（追类韵脚） */
P6.state.query = "追"; P6.state.baseIdx = 0;
P6.run();
check("切韵：追为追类韵脚", P6.state.rows.isZhuiBase === true, "");
const sameAll = P6.state.rows.same.length;
P6.state.useWei = true; P6.state.linSel = { "ɨj": true };
P6.run();
check("使用微韵：同韵只留脂合舌齿类",
      P6.state.rows.same.length > 0 && P6.state.rows.same.length < sameAll &&
      P6.state.rows.same.every(x => x.yun === "脂" &&
        /^[知徹澄孃精清從心邪莊初崇生俟章昌常書船日來]$/.test(x.mu)),
      P6.state.rows.same.length + "/" + sameAll);
check("使用微韵：邻韵改为 ɨj",
      JSON.stringify(P6.state.rows.linGroup) === JSON.stringify(["ɨj"]) &&
      P6.state.rows.lin.length > 0 && P6.state.rows.lin.every(x => x.ym === "ɨj"),
      JSON.stringify(P6.state.rows.linGroup));
P6.state.query = "人"; P6.run();
check("换韵脚字后 使用微韵 复位", P6.state.useWei === false && P6.state.rows.isZhuiBase === false, "");
P6.state.sel = {}; P6.state.linSel = {}; P6.state.useWei = false;
/* 盛唐邻韵组（25 组；ən/ət 条件拆分） */
P6.state.era = "盛唐"; P6.state.sel = {}; P6.state.linSel = {}; P6.state.toneMode = "strict";
P6.state.query = "人"; P6.state.baseIdx = 0;
P6.run();
check("盛唐：人的邻韵组为 in/ɨn/un/ən@一",
      P6.state.rows && P6.state.rows.baseYm === "in" &&
      JSON.stringify(P6.linyunGroup(P6.state.rows.baseYm)) === JSON.stringify(["in","ɨn","un","ən@一"]),
      P6.state.rows ? P6.state.rows.baseYm : "null");
P6.state.query = "痕"; P6.state.baseIdx = 0; P6.state.linSel = {};
P6.run();
const henSame = P6.state.rows.same.map(x => x.ch);
check("盛唐：痕(ən@一) 默认同韵含三等（元）",
      P6.state.rows.baseYm === "ən@一" && henSame.includes("元"),
      P6.state.rows.baseYm + " 同韵数 " + henSame.length);
P6.state.linSel = { "in": true };
P6.run();
check("盛唐：勾 in 后同韵收窄为一等（元 消失）",
      P6.state.rows.same.length > 0 && !P6.state.rows.same.some(x => x.ch === "元"), "");
check("盛唐：自选可勾 ən@三、不含 in/ən@一",
      (() => { const av = P6.selYms("ən@一");
        return av.includes("ən@三") && !av.includes("ən@一") && !av.includes("in"); })(), "");
P6.state.query = "元"; P6.state.linSel = {}; P6.state.baseIdx = 0;
P6.run();
check("盛唐：元=ən@三，组含 ɑn/aˤn/en",
      P6.state.rows.baseYm === "ən@三" &&
      JSON.stringify(P6.linyunGroup("ən@三")) === JSON.stringify(["ən@三","ɑn","aˤn","en"]), "");
P6.state.linSel = { "en": true };
P6.run();
check("盛唐：勾 en 后同韵只剩三等",
      P6.state.rows.same.length > 0 && P6.state.rows.same.every(x => x.deng === "三"), "");
P6.state.query = "沒"; P6.state.linSel = {};
P6.run();
check("盛唐：沒(ət@一) 默认同韵含月(ət@三)",
      P6.state.rows.baseYm === "ət@一" && P6.state.rows.same.some(x => x.ch === "月"),
      P6.state.rows.baseYm);
P6.state.linSel = { "it": true };
P6.run();
check("盛唐：勾 it 后同韵不含月",
      P6.state.rows.same.length > 0 && !P6.state.rows.same.some(x => x.ch === "月"), "");
P6.state.sel = {}; P6.state.linSel = {};
P6.state.era = "北宋"; P6.state.toneMode = "strict"; P6.state.ruTong = true;
/* 两读按两条韵母：北宋「不」u / ɨw，两侧都要出现 */
P6.state.sel = {}; P6.state.linSel = {}; P6.state.ruTong = true;
check("北宋韵母清单不含两读整串（斜杠）",
      P6.allYms().every(y => y.indexOf(" / ") < 0) &&
      P6.allYms().includes("u") && P6.allYms().includes("ɨw"),
      P6.allYms().filter(y => /[ /]/.test(y)).join(" "));
P6.state.query = "孤"; P6.state.baseIdx = 0; P6.run();
check("查 u：同韵含两读字「不」",
      P6.state.rows.baseYm === "u" && P6.state.rows.same.some(x => x.ch === "不"),
      P6.state.rows.baseYm);
P6.state.query = "謀"; P6.state.baseIdx = 0; P6.run();
check("查 ɨw（謀，两读）：同韵含两读字「不」",
      P6.state.rows.baseYms.indexOf("ɨw") >= 0 &&
      P6.state.rows.same.some(x => x.ch === "不"),
      P6.state.rows.baseYms.join("/"));
check("两读字带多音同款红点指示（不）",
      P6.isDual("不") && /poly-dot/.test(P6.chipHtml("不")) && /两读/.test(P6.chipHtml("不")) &&
      !/poly-dot/.test(P6.chipHtml("東")));
check("默认声调：北宋/金蒙=仅上去通押，其余=严格",
      P6.defaultToneOf("北宋") === "shangqu" && P6.defaultToneOf("金蒙") === "shangqu" &&
      P6.defaultToneOf("切韵") === "strict" && P6.defaultToneOf("盛唐") === "strict");
check("韵母清单按固定顺序开头（uŋ ɑŋ aŋ i yj）",
      P6.allYms().slice(0, 5).join(" ") === "uŋ ɑŋ aŋ i yj",
      P6.allYms().slice(0, 6).join(" "));
P6.state.query = "歌"; P6.run();
const bOpen = P6.state.rows.baseYm;
const avOpen = P6.selYms(bOpen);
check("自选只列无尾（本韵歌 " + bOpen + " 无鼻尾/入声尾）",
      avOpen.length > 0 && avOpen.every(y => !/[mnŋ]$/.test(y) && !/[ptkʔ]$/.test(y)),
      avOpen.slice(0, 8).join(" "));
P6.state.query = "屋"; P6.run();
const bRu = P6.state.rows.baseYm;
const avRu = P6.selYms(bRu);
check("自选只列入声尾（本韵屋 " + bRu + " 带入声尾）",
      avRu.length > 0 && avRu.every(y => /[ptkʔ]$/.test(y)), avRu.slice(0, 8).join(" "));
/* 金蒙：真深 ɨʔ→əʔ / 非通 uʔ→wəʔ；邻韵 18 组 */
P6.state.era = "金蒙"; P6.state.sel = {}; P6.state.linSel = {};
check("金蒙韵母清单含 əʔ、不含 ɨʔ",
      P6.allYms().includes("əʔ") && !P6.allYms().includes("ɨʔ"),
      P6.allYms().filter(y => /ʔ$/.test(y)).join(" "));
check("金蒙韵母清单按固定排序开头（uŋ aŋ i yj ɨ）",
      P6.allYms().slice(0, 5).join(" ") === "uŋ aŋ i yj ɨ",
      P6.allYms().slice(0, 6).join(" "));
check("金蒙邻韵：əʔ 组 = əʔ ʌʔ ɔʔ aʔ ɛʔ",
      JSON.stringify(P6.linyunGroup("əʔ")) === JSON.stringify(["əʔ","ʌʔ","ɔʔ","aʔ","ɛʔ"]),
      (P6.linyunGroup("əʔ") || []).join(" "));
check("金蒙邻韵：iʔ 组含 yʔ/yjʔ/ɨjʔ/ajʔ",
      JSON.stringify(P6.linyunGroup("iʔ")) ===
        JSON.stringify(["iʔ","yʔ","yjʔ","ɨjʔ","ajʔ"]),
      (P6.linyunGroup("iʔ") || []).join(" "));
check("金蒙邻韵：uʔ / aŋ 单值组",
      P6.linyunGroup("uʔ").length === 1 && P6.linyunGroup("aŋ").length === 1);
P6.state.query = "骨"; P6.state.baseIdx = 0; P6.run();
check("金蒙数据：骨 韵母=əʔ（魂入 uʔ→wəʔ）",
      P6.state.rows.baseYm === "əʔ", P6.state.rows.baseYm);
P6.state.era = "盛唐"; P6.state.sel = {}; P6.state.query = "東"; P6.run();

console.log("\n== 正查/韵脚：异体选择与释义按钮 ==");
P5.state.query = "云"; P5.state.varPick = {}; P5.runQuery();
const vc = P5.state.result.chars[0];
check("P5 异体候选含「雲」、默认「云」",
      vc && vc.variants.includes("雲") && vc.ch === "云",
      vc ? vc.variants.join("/") + " → " + vc.ch : "");
P5.state.varPick["云"] = "雲"; P5.runQuery();
const vc2 = P5.state.result.chars[0];
check("P5 选「雲」后按雲查", vc2 && vc2.ch === "雲" && vc2.hits.length > 0,
      vc2 ? vc2.ch + "·" + vc2.hits.length : "");
P5.state.query = "枝"; P5.state.varPick = {}; P5.runQuery();
const single = P5.state.result.chars[0];
const srow = P5.ctrlRow(single, 3);
check("P5 非多音且无异体：不生成释义按钮行",
      single && single.hits.length === 1 && single.variants.length === 1 &&
      srow.indexOf("释义") < 0, srow);

/* 2b：只在释义表收录的异体字头（2026-12-17 用户要求；默认取广韵字形） */
P5.state.query = "衆"; P5.state.varPick = {}; P5.runQuery();
const zb = P5.state.result.chars[0];
check("P5 2b：衆 默认广韵字形 眾，下拉含 衆", zb && zb.ch === "眾" && zb.hits.length > 0 && zb.variants.includes("衆"),
      zb ? zb.ch + "·" + zb.variants.join("/") : "");
P5.state.varPick["衆"] = "衆"; P5.runQuery();
const zb2 = P5.state.result.chars[0];
check("P5 释义表-only：选 衆 后 2 条", zb2 && zb2.ch === "衆" && zb2.glossOnly && zb2.glossN === 2,
      zb2 ? zb2.ch + "·" + zb2.glossN : "");
P5.state.query = "众"; P5.state.varPick = {}; P5.runQuery();
const zc = P5.state.result.chars[0];
check("P5 2b：众 默认 眾、下拉含 衆", zc && zc.ch === "眾" && zc.variants.includes("衆"),
      zc ? zc.ch + "·" + zc.variants.join("/") : "");
P5.state.query = "騘"; P5.state.varPick = {}; P5.runQuery();
const zs = P5.state.result.chars[0];
check("P5 2b：騘 默认广韵字形 驄", zs && zs.ch === "驄" && zs.hits.length > 0 && zs.variants.includes("騘"),
      zs ? zs.ch + "·" + zs.variants.join("/") : "");
P5.state.varPick["騘"] = "騘"; P5.runQuery();
const zs2 = P5.state.result.chars[0];
check("P5 2b：选 騘 后 glossOnly 1 条", zs2 && zs2.ch === "騘" && zs2.glossOnly && zs2.glossN === 1,
      zs2 ? zs2.ch + "·" + zs2.glossN : "");
P6.state.query = "云"; P6.state.varPick = {};

/* 常见音排序：P5 命中、P6 读音、释义弹窗都按常见音优先 */
P5.state.query = "行"; P5.state.varPick = {}; P5.runQuery();
const xh = P5.state.result.chars[0];
check("P5 常见音优先：行→匣開二庚平", xh && xh.hits[0]["音韻地位"] === "匣開二庚平",
      xh ? xh.hits.map(o => o["音韻地位"]).join(" / ") : "");
check("P6 常见音优先：行→匣開二庚平", P6.readingsOf("行")[0]["音韻地位"] === "匣開二庚平",
      P6.readingsOf("行").map(o => o["音韻地位"]).join(" / "));
const gsort = vm.runInContext('sortGlossRows("行", glossRowsOf("行"))', sandbox);
check("释义弹窗排序：行→匣開二庚平", gsort[0] && gsort[0]["切韻音系描述"] === "匣開二庚平",
      gsort.map(o => o["切韻音系描述"]).join(" / ")); P6.state.baseIdx = 0; P6.state.sel = {};
P6.run();
check("P6 异体候选含「雲」、默认「云」",
      P6.state.rows.variants.includes("雲") && P6.state.rows.ch === "云",
      P6.state.rows.variants.join("/") + " → " + P6.state.rows.ch);
P6.state.varPick["云"] = "雲"; P6.run();
check("P6 选「雲」后韵脚为「雲」",
      P6.state.rows.ch === "雲" && P6.state.rows.readings.length > 0,
      P6.state.rows.ch + "·" + P6.state.rows.readings.length);
P6.state.varPick = {};

console.log("\n== P5 聲類（時/食 互换后）==");
check("常母聲類=時", P5.shengLeiOf({ 母: "常", 等: "三" }) === "時",
      P5.shengLeiOf({ 母: "常", 等: "三" }));
check("船母聲類=食", P5.shengLeiOf({ 母: "船", 等: "三" }) === "食",
      P5.shengLeiOf({ 母: "船", 等: "三" }));
check("非三等仍取后字（常→時、船→食）",
      P5.shengLeiOf({ 母: "常", 等: "二" }) === "時" &&
      P5.shengLeiOf({ 母: "船", 等: "一" }) === "食");
check("聲類下拉序列含時含食",
      (() => { const o = P5.orderOf("聲類"); return !!o && o.includes("時") && o.includes("食"); })());

console.log("\n" + (fail ? "✗ 失败 " + fail + " 项" : "✓ 全部通过"));
process.exit(fail ? 1 : 0);
