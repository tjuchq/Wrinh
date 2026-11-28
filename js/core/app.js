"use strict";
/* ================================================================
 * js/core/app.js —— 应用外壳
 * 路由（#/p1 …）与页面容器 / 全局配置 / 服务器连接状态 / 启动。
 * boot 在所有页面模块注册完成后（DOM ready）执行。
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
  },

  async route(){
    const id = (location.hash || "#/p1").replace(/^#\//, "");
    const page = Pages[id] || Pages.p1;
    this.current = page;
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

    /* 进入页面时强制重拉依赖表，保证与磁盘一致 */
    await Promise.all(page.deps.map(n => DataHub.load(n)));
    page.render(sec);
  }
};

/* ---------- 全局配置（data/全局配置.csv → 页头/标题） ---------- */
const CONFIG_FILE = "全局配置.csv";

function applyConfigMap(){
  const d = DataHub.get(CONFIG_FILE);
  if (!d || !d.objects) return;
  const map = {};
  d.objects.forEach(o => { if (o.key) map[o.key] = o.value; });
  if (map.site_name){
    document.getElementById("brand-text").textContent = map.site_name;
    document.title = map.site_name;
  }
  if (map.version){
    const ver = document.getElementById("brand-ver");
    if (ver) ver.textContent = "v" + map.version;   // v0.9：页头版本随配置走
  }
}

async function loadConfig(){
  DataHub.onChange(CONFIG_FILE, applyConfigMap);
  await DataHub.load(CONFIG_FILE);
  applyConfigMap();
}

/* ---------- 服务器连接状态 ---------- */
function setConn(ok, text){
  document.getElementById("conn-dot").className = "dot " + (ok ? "ok" : "bad");
  document.getElementById("conn-text").textContent = text;
}

/* ---------- 启动 ---------- */
function boot(){
  App.buildNav();
  window.addEventListener("hashchange", () => App.route());

  if (location.protocol === "file:"){
    document.getElementById("file-banner").classList.remove("hidden");
    setConn(false, "文件方式打开 · 数据管道不可用");
    App.route();
    return;
  }

  App.route();
  loadConfig();

  /* SSE：接收 server.py 的数据变化推送 */
  const es = new EventSource("/events");
  es.onopen  = () => setConn(true, "已连接 · 热更新开启");
  es.onerror = () => setConn(false, "连接断开 · 自动重连中…");
  es.addEventListener("data-changed", ev => {
    let info = null;
    try { info = JSON.parse(ev.data); } catch(e){ return; }
    if (info && info.changed && info.changed.length){
      DataHub.refresh(info.changed);
      toast("数据已更新：" + info.changed.join("、") + "  " + (info.time || ""));
    }
  });
}

if (document.readyState === "loading"){
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
