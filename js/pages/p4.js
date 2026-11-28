"use strict";
/* ================================================================
 * js/pages/p4.js —— 页4 · 上古汉语分析（暂缓预留）
 * 到开发时改本文件即可；数据表在 data/P4_*.csv
 * （拟音规则已统一展示在页脚 footer 小表格）
 * ================================================================ */
registerPage({
  id: "p4",
  nav: "④ 押韵分析（超切）",
  title: "超切汉语押韵分析",
  tag: { text: "暂缓 · 已预留", cls: "tag-plan" },
  desc: "基于PBOC，对于超切音系，统计各韵之间的通押 / 分用情况，计算并展示两两离合指数。",
  deps: [],

  mount(el){
    el.innerHTML = "";
    el.appendChild(buildHead(this));
  },
  render(el){ }
});
