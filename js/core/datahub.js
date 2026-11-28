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

  async load(name){
    try{
      const res = await fetch(this.url(name), { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const rows = parseCSV(await res.text());
      this.store[name] = { rows, objects: toObjects(rows),
                           updatedAt: new Date(), error: null };
    }catch(e){
      this.store[name] = { rows: [], objects: [], updatedAt: null,
                           error: humanFetchError(e) };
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
