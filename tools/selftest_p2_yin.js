/* ================================================================
 * tools/selftest_p2_yin.js —— 页2「按拟音着色」离线自测（2026-12-02）
 *
 * 在 vm 沙箱中加载 utils.js → datahub.js → p2.js，
 * 用真实 中古拟音表.csv / 中古韵字判定表.csv 验证：
 *   ① 五套拟音韵母取值（去声调）与切韵上/去声尾 ʔ/h 清理；
 *   ② 同字异音按 字·判定值 区分、合并模式回退到按字；
 *   ③ 拟音模式一键分组 presetYinGroups；
 *   ④ applyColors 能给入组节点上色。
 *
 * 用法：node tools/selftest_p2_yin.js    退出码 0=通过 1=失败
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
const sandbox = {
  console, setTimeout, clearTimeout,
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

["js/core/utils.js", "js/core/datahub.js", "js/pages/p1.js", "js/pages/p2.js"].forEach(f => {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), sandbox, { filename: f });
});

const DataHub = vm.runInContext("DataHub", sandbox);
const P2Graph = vm.runInContext("P2Graph", sandbox);
const parseCSV = vm.runInContext("parseCSV", sandbox);
const toObjects = vm.runInContext("toObjects", sandbox);
function loadCSV(name){
  const text = fs.readFileSync(path.join(DATA, name), "utf8");
  const rows = parseCSV(text);
  DataHub.store[name] = { rows, objects: toObjects(rows), updatedAt: new Date(), error: null };
}
loadCSV("中古拟音表.csv");
loadCSV("中古韵字判定表.csv");

let failed = 0;
function eq(actual, expected, label){
  const ok = actual === expected;
  if (!ok) failed++;
  console.log((ok ? "PASS" : "FAIL") + "  " + label +
    (ok ? "" : "  got=" + JSON.stringify(actual) + " want=" + JSON.stringify(expected)));
}

/* 样本：東韻一等的平/上/去/入 + 三等的以母；读音标记与页1 markOf 同规则 */
function node(ch, val){ return { ch, val, key: val ? ch + "·" + val : ch }; }
const N_LST = [
  node("東", "東一平"), node("董", "東一上"),
  node("凍", "東一去"), node("屋", "東一入"),
  node("融", "東三平")
];
P2Graph.nodes = N_LST.slice();
P2Graph.colorMode = "yin";

/* ① 切韵：平/上/去 同组（uŋ），入声 uk */
P2Graph.yinEra = "切韵"; P2Graph.yinYm2 = null; P2Graph.yinYmEra = null;
eq(P2Graph.yinYmOf(N_LST[0]), "uŋ", "切韵 東一平=uŋ");
eq(P2Graph.yinYmOf(N_LST[1]), "uŋ", "切韵 東一上=uŋ（ʔ 已清）");
eq(P2Graph.yinYmOf(N_LST[2]), "uŋ", "切韵 東一去=uŋ（h 已清）");
eq(P2Graph.yinYmOf(N_LST[3]), "uk", "切韵 東一入=uk");

/* ② 多音字按读音标记区分：行 唐平(ɑŋ) vs 庚二平(aˤŋ) */
P2Graph.nodes = [node("行", "唐平"), node("行", "庚二平")];
eq(P2Graph.yinYmOf(P2Graph.nodes[0]), "ɑŋ", "切韵 行·唐平=ɑŋ");
eq(P2Graph.yinYmOf(P2Graph.nodes[1]), "aˤŋ", "切韵 行·庚二平=aˤŋ（标记精确回查）");

/* ③ 盛唐：声调符号已去 */
P2Graph.yinEra = "盛唐"; P2Graph.yinYm2 = null;
eq(P2Graph.yinYmOf(N_LST[0]), "ɨwŋ", "盛唐 東一平=ɨwŋ（调已去）");
eq(/[˥˦˧˨˩]/.test(P2Graph.yinYmOf(N_LST[2])), false, "盛唐 去声无调符");

/* ④ 金蒙 */
P2Graph.yinEra = "金蒙"; P2Graph.yinYm2 = null;
eq(P2Graph.yinYmOf(N_LST[0]), "uŋ", "金蒙 東一平=uŋ");

/* ⑤ 一键分组：切韵下 東一平/上/去/三=uŋ、入=uk → 2 组 */
P2Graph.yinEra = "切韵"; P2Graph.yinYm2 = null; P2Graph.nodes = N_LST.slice();
P2Graph.presetYinGroups();
eq(P2Graph.yunmuGroups.length, 2, "presetYinGroups 切韵 2 组");
eq(P2Graph.yunmuGroups.every(g => g.items.length === 1 && g.items[0] === g.name), true, "组名=韵母、每组 1 个韵母");

/* ⑥ applyColors：全部 5 节点上色 */
P2Graph.manualGroup = { cluster: {}, yunmu: {} };
P2Graph.applyColors();
eq(Object.keys(P2Graph.colorMap).length, 5, "applyColors 全部 5 节点上色");

/* ⑦ 合并同字模式：key=字 时回退 m1（東→uŋ） */
P2Graph.nodes = [node("東", null)];
P2Graph.mergeSame = true;
eq(P2Graph.yinYmOf(P2Graph.nodes[0]), "uŋ", "合并模式 東 回退按字=uŋ");

/* ⑧ 拟音按摄分组：通（uŋ/uk）与江（oˤŋ） */
P2Graph.mergeSame = false;
P2Graph.nodes = [node("東", "東一平"), node("屋", "東一入"), node("江", "江平")];
P2Graph.colorMode = "yin"; P2Graph.yinEra = "切韵"; P2Graph.yinYm2 = null;
P2Graph.presetYinSheGroups(false);
const sheNames = P2Graph.yunmuGroups.map(g => g.name).sort();
eq(sheNames.join("|"), "江|通", "拟音按摄分组：通/江 两组");
const tongG = P2Graph.yunmuGroups.find(g => g.name === "通");
eq(tongG ? tongG.items.slice().sort().join("|") : "", "uk|uŋ", "通组含 uŋ/uk");

/* ⑨ 合并版按摄：江+宕 → 江宕 */
P2Graph.nodes.push(node("唐", "唐平"));
P2Graph.presetYinSheGroups(true);
const mergeG = P2Graph.yunmuGroups.find(g => g.name === "江宕");
eq(mergeG ? mergeG.items.length : 0, 2, "江宕组含 江/宕 两个韵母");

/* ⑩ 两读统一取前者（去括号/地名）：佳 盛唐=長安 aˤj，韵图=洛陽 aˤ */
P2Graph.nodes = [node("佳", "佳平")];
P2Graph.yinEra = "盛唐"; P2Graph.yinYm2 = null;
eq(P2Graph.yinYmOf(P2Graph.nodes[0]), "aˤj", "盛唐 佳 取前者 aˤj（无地名括号）");
P2Graph.yinEra = "韵图"; P2Graph.yinYm2 = null;
eq(P2Graph.yinYmOf(P2Graph.nodes[0]), "aˤ", "韵图 佳 取前者 aˤ");

/* ⑪ 双读变体选择：佳 盛唐 第二读（洛陽 aˤ） */
P2Graph.yinEra = "盛唐"; P2Graph.yinYm2 = null;
const jiaVs = P2Graph.yinVariantRaw("佳", "見開二佳平");
eq(jiaVs.length, 2, "盛唐 佳 两个拟音变体");
eq(/aˤj/.test(jiaVs[0]) && /aˤ/.test(jiaVs[1]), true, "变体音含 aˤj / aˤ");
P2Graph.pickStore()["佳|見開二佳平|盛唐"] = 1;
eq(P2Graph.yinYmOf(P2Graph.nodes[0]), "aˤ", "选第二读后 佳=aˤ");
delete P2Graph.pickStore()["佳|見開二佳平|盛唐"];
eq(P2Graph.yinYmOf(P2Graph.nodes[0]), "aˤj", "清掉选择恢复前者 aˤj");

/* ⑫ 拟音韵母一键分组按各时代固定序列（用户 2026-12-03 给定五套） */
P2Graph.yinEra = "北宋"; P2Graph.yinYm2 = null;
eq(P2Graph.YIN_ORD_BY_ERA["北宋"].length, 53, "北宋固定序列共 53 个");
const ord = ["uk", "yj", "iw", "a", "uj", "u", "i", "aw", "ɛw", "ɨ", "ɯ"]
  .sort((a, b) => P2Graph.yinOrdCmp(a, b));
eq(ord.join(" "), "i yj ɨ uj ɯ u aw ɛw a iw uk", "北宋拟音按固定序列");
P2Graph.yinEra = "切韵"; P2Graph.yinYm2 = null;
const lstQ = P2Graph.YIN_ORD_BY_ERA["切韵"];
eq(lstQ.length, 68, "切韵固定序列共 68 个");
P2Graph.buildYinYm();
eq(P2Graph.yinYm1["微"], "ɨj", "数据：微 韵母=ɨj（w 在介音）");

/* ⑤ 段内默认读音：与页1/页3 同一份实现（上去通押段先保同声同摄，同分比常见音） */
(function(){
  const items = ["度","數","處","暮","語","付"].map(ch => ({ ch, val: "", pos: "" }));
  P2Graph.applySegContext([items]);
  eq(items.map(i => i.val).join(" "),
     "模去 虞去 魚去 模去 魚上 虞去",
     "页2 上去通押段：處/數 取去、語 取上（与页1/页3 同一实现）");
})();
console.log(failed ? "\n" + failed + " 项失败" : "\n全部通过");
process.exit(failed ? 1 : 0);