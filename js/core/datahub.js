"use strict";
/* ================================================================
 * js/core/datahub.js —— 数据中枢：CSV 加载 / 缓存 / 热更新（SSE 接收端）
 * 页面模块只声明依赖的 CSV 文件名，加载与刷新都交给这里。
 * server.py 推送 data-changed 事件后：
 *   - CSV      → 重新拉取并 notify（依赖它的页面自动重渲染）
 *   - js/css/html → 整页刷新
 * ================================================================ */
const DataHub = {
  store: {},       // 文件名 -> { rows, objects, updatedAt, error }
  listeners: {},   // 文件名 -> [回调]

  url(name){ return "data/" + encodeURIComponent(name); },

  /* 只用内置快照（data/data-bundle.js）加载，不发网络请求；找不到该表返回 null。
     线上版（js/core/app.js）启动时用，避免 http 模式下再拉一遍十几 MB 的 CSV。 */
  loadFromBundle(name){
    const bundleText = (window.__P3_DATA__ &&
      Object.prototype.hasOwnProperty.call(window.__P3_DATA__, name))
      ? window.__P3_DATA__[name] : null;
    if (bundleText == null) return null;
    try{
      const rows = parseCSV(bundleText);
      this.store[name] = { rows, objects: toObjects(rows),
                           updatedAt: new Date(), error: null, cached: true };
    }catch(e){
      this.store[name] = { rows: [], objects: [], updatedAt: null,
                           error: "内置数据解析失败：" + e.message };
    }
    this.notify(name);
    return this.store[name];
  },

  async load(name){
    /* 内置快照（data/data-bundle.js）：双击 index.html 打开（file://）或 fetch 失败时使用 */
    const bundleText = (window.__P3_DATA__ &&
      Object.prototype.hasOwnProperty.call(window.__P3_DATA__, name))
      ? window.__P3_DATA__[name] : null;
    const useBundle = () => {
      if (bundleText == null) return false;
      try{
        const rows = parseCSV(bundleText);
        this.store[name] = { rows, objects: toObjects(rows),
                             updatedAt: new Date(), error: null, cached: true };
        return true;
      }catch(e){
        this.store[name] = { rows: [], objects: [], updatedAt: null,
                             error: "内置数据解析失败：" + e.message };
        return true;
      }
    };
    if (location.protocol === "file:"){
      if (useBundle()){ this.notify(name); return this.store[name]; }
      this.store[name] = { rows: [], objects: [], updatedAt: null,
                           error: "file:// 打开且未找到内置数据快照（data/data-bundle.js）" };
      this.notify(name);
      return this.store[name];
    }
    try{
      const res = await fetch(this.url(name), { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const rows = parseCSV(await res.text());
      this.store[name] = { rows, objects: toObjects(rows),
                           updatedAt: new Date(), error: null };
    }catch(e){
      if (!useBundle()){
        this.store[name] = { rows: [], objects: [], updatedAt: null,
                             error: humanFetchError(e) };
      }
    }
    this.notify(name);
    return this.store[name];
  },

  get(name){ return this.store[name] || null; },

  onChange(name, fn){
    (this.listeners[name] = this.listeners[name] || []).push(fn);
  },

  notify(name){
    (this.listeners[name] || []).forEach(fn => {
      try{ fn(name); }catch(e){ console.error(e); }
    });
  },

  /* 收到服务器推送后调用 */
  async refresh(changed){
    for (const name of changed){
      if (name === "index.html" || /\.(js|css)$/i.test(name)){
        location.reload();          // 前端资源改动：整页刷新
        return;
      }
      if (this.store[name]) await this.load(name);
    }
  }
};
