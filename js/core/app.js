"use strict";
/* ================================================================
 * js/core/app.js —— 应用外壳（线上版：不自动更新数据，直接用内置快照秒开）
 * 路由（#/p1 …）与页面容器 / 全局配置 / 服务器连接状态 / 启动。
 * 本机（file:// 或 localhost）用 app.local.js：保留启动时更新数据与热更新。
 * 由 index.html 按 hostname 二选一加载；app.local.js 已写入 .gitignore，不上传。
 * ================================================================ */

/* ---------- 路由与页面容器 ---------- */
const App = {
  current: null,
  els: {},          // 页面 id -> section 元素（惰性创建，切换只改显示）

  buildNav(){
    const nav = document.getElementById("nav");
    nav.innerHTML = "";
    Object.values(Pages).forEach(p => {
      const a = document.createElement("a");
      a.href = "#/" + p.id;
      a.textContent = p.nav;
      a.dataset.page = p.id;
      nav.appendChild(a);
    });
    const head = document.querySelector("header");
    const btn = document.getElementById("nav-toggle");
    const setNavOpen = open => {
      head.classList.toggle("nav-closed", !open);
      btn.textContent = open ? "收起目录" : "目录";
      btn.setAttribute("aria-expanded", String(open));
    };
    setNavOpen(true);   // 窄屏默认展开：目录现为一行，不再遮挡内容；桌面端按钮隐藏，无影响
    btn.onclick = () => setNavOpen(head.classList.contains("nav-closed"));
  },

  async route(){
    const id = (location.hash || "#/p1").replace(/^#\//, "");
    const page = Pages[id] || Pages.p1;
    this.current = page;
    try{ localStorage.setItem("yz:lastPage", page.id); }catch(e){ /* 隐私模式等忽略 */ }
    document.querySelectorAll("#nav a").forEach(a =>
      a.classList.toggle("active", a.dataset.page === page.id));

    let sec = this.els[page.id];
    if (!sec){
      sec = document.createElement("section");
      sec.className = "page";
      sec.dataset.page = page.id;
      document.getElementById("main").appendChild(sec);
      this.els[page.id] = sec;
    }
    /* 先显示目标页、再挂载：保证页2画布挂载时能取到真实宽度 */
    Object.values(this.els).forEach(s => s.classList.toggle("on", s === sec));

    if (!sec.dataset.mounted){
      sec.dataset.mounted = "1";
      page.mount(sec);
      page.deps.forEach(n => DataHub.onChange(n, () => {
        if (App.current === page) page.render(sec);
      }));
    }

    /* 线上版：数据全部来自内置快照，切页不再重拉 CSV */
    page.render(sec);
  }
};

/* ---------- 站点信息（原 data/全局配置.csv，2026-12-15 内联：只在页头展示） ---------- */
const SITE_INFO = { name: "古汉语押韵分析平台", version: "14" };

function applySiteInfo(){
  const bt = document.getElementById("brand-text");
  if (bt) bt.textContent = SITE_INFO.name;
  document.title = SITE_INFO.name;
  const ver = document.getElementById("brand-ver");
  if (ver) ver.textContent = "v" + SITE_INFO.version;
}

/* ---------- 服务器连接状态 ---------- */
function setConn(ok, text){
  document.getElementById("conn-dot").className = "dot " + (ok ? "ok" : "bad");
  document.getElementById("conn-text").textContent = text;
}

/* ---------- 启动：线上版直接用内置快照，不再先拉 CSV（线上拉取会卡） ---------- */
const BOOT_TABLES = ["中古韵字判定表.csv", "中古音韵地位表.csv", "中古多音字表.csv",
                     "中古拟音表.csv", "异体字表.csv", "简繁词组.csv", "生僻字表.csv",
                     "广韵释义表.csv"];

async function boot(){
  App.buildNav();
  window.addEventListener("hashchange", () => App.route());

  const scr = document.getElementById("boot-screen");
  const status = document.getElementById("boot-status");

  /* 线上版没有手动更新一说：入口整行摘掉，标题按内置快照说明 */
  const bu = document.getElementById("boot-update");
  if (bu && bu.parentElement) bu.parentElement.remove();
  else if (bu) bu.remove();
  const tag = scr ? scr.querySelector(".tag-plan") : null;
  if (tag) tag.textContent = "内置数据快照 · 打开即用";

  /* 上次位置：没有记忆时进第 1 页 */
  let lastId = "";
  try{ lastId = localStorage.getItem("yz:lastPage") || ""; }catch(e){ lastId = ""; }
  if (!/^p[1-6]$/.test(lastId)) lastId = "p1";

  let ready = false, pending = "", pendingLabel = "";
  const go = id => {
    if (scr) scr.remove();
    const h = "#/" + id;
    if ((location.hash || "") !== h){
      /* replaceState 不触发 hashchange，避免渲染两次，也不多占一条历史记录 */
      try{ history.replaceState(null, "", h); }catch(e){ location.hash = h; return; }
    }
    App.route();
  };
  const enter = (id, label) => {
    if (ready) return go(id);
    /* 数据还在解析：先记下选择，解析完自动进去，不让按钮点了没反应 */
    pending = id; pendingLabel = label || id;
    paint("已选择「" + pendingLabel + "」，数据载入完成后自动进入。");
  };
  const bl = document.getElementById("boot-last");
  if (bl) bl.onclick = () => enter(lastId, "上次打开的位置");
  document.querySelectorAll("[data-boot-page]").forEach(b =>
    b.onclick = () => enter(b.dataset.bootPage, b.textContent.trim()));

  /* 只解析 data/data-bundle.js，不发起 CSV 网络请求；只有缺表时才回退拉取 */
  function paint(extra){
    const done = BOOT_TABLES.filter(n => {
      const d = DataHub.get(n); return d && d.objects && d.objects.length; }).length;
    const tabs = document.getElementById("boot-tables");
    if (tabs) tabs.innerHTML = BOOT_TABLES.map(n => {
      const d = DataHub.get(n);
      const ok = d && d.objects && d.objects.length;
      const note = ok ? "（" + d.objects.length + " 行）"
                      : (d && d.error ? "（" + d.error + "）" : "（待载入）");
      return (ok ? "✓ " : "· ") + esc(n) + note;
    }).join("<br>");
    const sum = document.getElementById("boot-detail-sum");
    if (sum) sum.textContent = "数据表明细（" + done + " / " + BOOT_TABLES.length + " 张表）";
    if (!status) return;
    if (done < BOOT_TABLES.length)
      status.textContent = "正在载入内置数据 " + done + " / " + BOOT_TABLES.length +
        " 张表" + (extra ? "——" + extra : "，可直接点页面，载入完成后自动进入。");
    else if (extra) status.textContent = extra;
    else status.innerHTML = "数据已就位（内置快照，共 " + BOOT_TABLES.length +
      ' 张表）。<span class="mount-note">线上版不逐表更新，选择要进入的页面即可。</span>';
  }
  paint();

  for (const n of BOOT_TABLES){
    if (!DataHub.loadFromBundle(n)) await DataHub.load(n);
    paint();
    /* 每张表之后让出一帧，十几 MB 的解析过程看得见在走 */
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  }

  applySiteInfo();
  setConn(true, "静态托管 · 内置数据快照");
  ready = true;
  if (pending) go(pending); else paint();
}

if (document.readyState === "loading"){
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
