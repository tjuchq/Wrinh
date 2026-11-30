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

/* ---------- 启动：先更新数据，再进入 ---------- */
const BOOT_TABLES = ["中古韵字判定表.csv", "中古音韵地位表.csv", "中古多音字表.csv",
                     "异体字表.csv", "简繁词组.csv", "全局配置.csv"];

async function boot(){
  App.buildNav();
  window.addEventListener("hashchange", () => App.route());

  const scr = document.getElementById("boot-screen");
  const status = document.getElementById("boot-status");

  const renderStatus = () => {
    const lines = BOOT_TABLES.map(n => {
      const d = DataHub.get(n);
      const ok = d && d.objects && d.objects.length;
      const extra = ok ? "（" + d.objects.length + " 行）" : (d && d.error ? "（" + d.error + "）" : "（未加载）");
      return (ok ? "✓ " : "✗ ") + n + extra;
    });
    lines.push(location.protocol === "file:"
      ? '<span class="mount-note">离线快照模式：数据来自内置 data-bundle.js。如有更新，替换该文件（或运行 python tools/build_data_bundle.py 重建）后刷新本页；线上版可直接「更新数据」拉取最新。</span>'
      : '<span class="mount-note">联网模式：点「更新数据」会重新拉取 data/ 下的最新 CSV。</span>');
    status.innerHTML = lines.join("<br>");
  };

  const updateData = async () => {
    const bu0 = document.getElementById("boot-update");
    const be0 = document.getElementById("boot-enter");
    if (bu0) bu0.disabled = true;
    if (be0) be0.disabled = true;      // 数据就绪前不可进入，避免空索引
    status.textContent = "正在更新数据…";
    await Promise.all(BOOT_TABLES.map(n => DataHub.load(n)));
    renderStatus();
    if (bu0) bu0.disabled = false;
    if (be0) be0.disabled = false;
    toast("数据已更新");
  };

  const enter = () => {
    if (scr) scr.remove();
    loadConfig();
    if (location.protocol === "file:"){
      setConn(true, "离线模式 · 内置数据快照");
    } else {
      /* SSE：接收 server.py 的数据变化推送（开发/本机预览用；纯静态部署时不生效） */
      try{
        const es = new EventSource("/events");
        es.onopen  = () => setConn(true, "已连接 · 热更新开启");
        es.onerror = () => setConn(false, "热更新未启用（静态托管属正常）");
        es.addEventListener("data-changed", ev => {
          let info = null;
          try { info = JSON.parse(ev.data); } catch(e){ return; }
          if (info && info.changed && info.changed.length){
            DataHub.refresh(info.changed);
            toast("数据已更新：" + info.changed.join("、") + "  " + (info.time || ""));
          }
        });
      }catch(e){ setConn(false, ""); }
    }
    App.route();
  };

  /* 深链接（#/p1、#/p5、#/p6）预选用途；否则默认页1 */
  const dm = (location.hash || "").match(/^#\/(p[156])$/);
  if (dm){
    const r = document.querySelector('input[name="boot-purpose"][value="' + dm[1] + '"]');
    if (r) r.checked = true;
  }

  const bu = document.getElementById("boot-update");
  const be = document.getElementById("boot-enter");
  if (bu) bu.onclick = updateData;
  if (be) be.onclick = () => {
    const pick = document.querySelector('input[name="boot-purpose"]:checked');
    const target = pick ? pick.value : "p1";
    /* 深链接在页2/3/4时保留原页面；其余按用途直达 */
    if (!/^#\/(p[234])$/.test(location.hash || "")) location.hash = "#/" + target;
    enter();
  };
  await updateData();   // 自动先拉一遍；用户可在启动页再点「更新数据」
}

if (document.readyState === "loading"){
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
