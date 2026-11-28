#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
古汉语押韵分析平台 · 本地数据服务器（仅用 Python 标准库，无需安装任何包）
====================================================================

职责
----
1. 把本目录作为静态站点对外服务（默认 http://127.0.0.1:8765 ，仅本机可访问）；
2. 监听 index.html 与 data/*.csv 的改动：文件一变，立即通过 SSE
   （Server-Sent Events，/events 端点）推送给浏览器，页面自动重新加载
   对应数据 —— 在 Excel/WPS 里保存 CSV，约 1 秒后页面即刷新；
3. CSV 编码兜底：优先按 UTF-8 读取；若文件被存成 ANSI/GBK（Excel 的普通
   「CSV(逗号分隔)」格式），自动按 GBK 解码并以 UTF-8 下发，避免中文乱码。

启动方式
--------
双击「启动网站.bat」，或命令行：
    python server.py                 # 启动并自动打开浏览器
    python server.py --port 8800     # 指定端口
    python server.py --no-browser    # 不自动打开浏览器

说明
----
- 监听清单每秒重建一次，data/ 下新增/删除 CSV 也会被自动纳入监听；
- 服务器只绑定 127.0.0.1，不对局域网/外网开放；
- 修改推送逻辑改本文件的 watch_loop（监听端）与 _handle_sse（推送端）；
  浏览器端的接收逻辑在 index.html 的 DataHub 对象。
"""

import argparse
import http.server
import json
import os
import queue
import sys
import threading
import time
import urllib.parse
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(ROOT, "data")
POLL_INTERVAL = 1.0          # 秒：文件变化检测周期
KEEPALIVE_INTERVAL = 15.0    # 秒：SSE 空闲心跳


# ----------------------------------------------------------- SSE 客户端管理

class Broadcaster(object):
    """持有所有 SSE 客户端的消息队列，支持向全体广播一条 JSON 事件。"""

    def __init__(self):
        self._lock = threading.Lock()
        self._clients = {}
        self._next_id = 0

    def register(self):
        q = queue.Queue()
        with self._lock:
            self._next_id += 1
            self._clients[self._next_id] = q
            return self._next_id, q

    def unregister(self, client_id):
        with self._lock:
            self._clients.pop(client_id, None)

    def broadcast(self, changed_names):
        payload = json.dumps(
            {"changed": changed_names, "time": time.strftime("%H:%M:%S")},
            ensure_ascii=False,
        )
        with self._lock:
            clients = list(self._clients.values())
        for q in clients:
            q.put(payload)


BROADCAST = Broadcaster()


# ----------------------------------------------------------- 文件监听

def _scan_watch_targets():
    """返回 [(显示名, 绝对路径)]：
    - data/ 下全部 CSV（页面按文件名引用，改后热更新数据）；
    - 全站 .html/.css/.js（前端资源，改后整页刷新）。"""
    targets = []
    for root, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs
                   if d not in ("__pycache__", "node_modules", ".git")]
        for name in sorted(files):
            ext = os.path.splitext(name)[1].lower()
            if ext == ".csv":
                targets.append((name, os.path.join(root, name)))
            elif ext in (".html", ".htm", ".css", ".js"):
                path = os.path.join(root, name)
                rel = os.path.relpath(path, ROOT).replace("\\", "/")
                targets.append((rel, path))
    return targets


def _snapshot(targets):
    state = {}
    for key, path in targets:
        try:
            st = os.stat(path)
            state[key] = (st.st_mtime_ns, st.st_size)
        except OSError:
            pass
    return state


def watch_loop():
    last = _snapshot(_scan_watch_targets())
    while True:
        time.sleep(POLL_INTERVAL)
        targets = _scan_watch_targets()      # 每轮重建：新增 CSV 也纳入监听
        now = _snapshot(targets)
        changed = [k for k, v in now.items() if last.get(k) != v]
        removed = [k for k in last if k not in now]
        if changed or removed:
            names = sorted(changed + removed)
            print("[监听] 检测到变化: %s" % ", ".join(names))
            BROADCAST.broadcast(names)
        last = now


# ----------------------------------------------------------- CSV 编码兜底

def _decode_bytes(raw):
    """UTF-8(BOM) → UTF-8 → GBK，依次尝试。返回 (文本, 来源编码)。"""
    if raw.startswith(b"\xef\xbb\xbf"):
        return raw.decode("utf-8-sig"), "utf-8-sig"
    try:
        return raw.decode("utf-8"), "utf-8"
    except UnicodeDecodeError:
        return raw.decode("gbk", errors="replace"), "gbk"


# ----------------------------------------------------------- HTTP 服务

class SiteHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *args, **kwargs):
        http.server.SimpleHTTPRequestHandler.__init__(
            self, *args, directory=ROOT, **kwargs)

    # ---- 公共响应头：一律禁止缓存，保证 CSV 改完立即可见 ----
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        http.server.SimpleHTTPRequestHandler.end_headers(self)

    # ---- 文本类响应带 charset，避免乱码 ----
    def guess_type(self, path):
        ext = os.path.splitext(path)[1].lower()
        if ext in (".html", ".htm"):
            return "text/html; charset=utf-8"
        if ext == ".txt":
            return "text/plain; charset=utf-8"
        if ext == ".md":
            return "text/markdown; charset=utf-8"
        return http.server.SimpleHTTPRequestHandler.guess_type(self, path)

    def do_GET(self):
        path = urllib.parse.unquote(self.path.split("?", 1)[0])

        if path == "/events":
            self._handle_sse()
            return
        if path == "/ping":
            self._send_json({"ok": True,
                             "time": time.strftime("%Y-%m-%d %H:%M:%S")})
            return
        norm = path.replace("\\", "/")
        if norm.startswith("/data/") and norm.lower().endswith(".csv"):
            self._send_csv(norm.lstrip("/"))
            return
        http.server.SimpleHTTPRequestHandler.do_GET(self)

    # ---- JSON ----
    def _send_json(self, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # ---- CSV（编码自适应转换后下发） ----
    def _send_csv(self, rel):
        fs_path = os.path.join(ROOT, rel.replace("/", os.sep))
        if not os.path.isfile(fs_path):
            self.send_error(404, "CSV not found: %s" % rel)
            return
        try:
            with open(fs_path, "rb") as f:
                raw = f.read()
        except OSError as e:
            self.send_error(503, "文件暂时不可读（可能正被 Excel 写入）: %s" % e)
            return
        text, enc = _decode_bytes(raw)
        body = text.encode("utf-8")
        self.log_message('serve csv %s (src enc: %s)', rel, enc)
        self.send_response(200)
        self.send_header("Content-Type", "text/csv; charset=utf-8")
        self.send_header("X-Source-Encoding", enc)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # ---- SSE 长连接：推送数据变化事件 ----
    def _handle_sse(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.end_headers()
        client_id, msg_q = BROADCAST.register()
        try:
            self.wfile.write(b"retry: 3000\n\n")
            self.wfile.flush()
            while True:
                try:
                    payload = msg_q.get(timeout=KEEPALIVE_INTERVAL)
                    chunk = "event: data-changed\ndata: %s\n\n" % payload
                except queue.Empty:
                    chunk = ": keep-alive\n\n"          # 注释行，仅保活
                self.wfile.write(chunk.encode("utf-8"))
                self.wfile.flush()
        except (ConnectionError, BrokenPipeError, OSError, ValueError):
            pass                                        # 客户端断开，正常退出
        finally:
            BROADCAST.unregister(client_id)


class QuietServer(http.server.ThreadingHTTPServer):
    """客户端主动断开（关标签页 / 超时）不算错误，不刷堆栈。"""

    def handle_error(self, request, client_address):
        etype = sys.exc_info()[0]
        if issubclass(etype, (ConnectionError, BrokenPipeError)):
            return
        http.server.ThreadingHTTPServer.handle_error(self, request,
                                                     client_address)


# ----------------------------------------------------------- 入口

def main():
    ap = argparse.ArgumentParser(description="古汉语押韵分析平台 · 本地数据服务器")
    ap.add_argument("--port", type=int, default=8765, help="监听端口（默认 8765）")
    ap.add_argument("--no-browser", action="store_true",
                    help="启动后不自动打开浏览器")
    args = ap.parse_args()

    url = "http://127.0.0.1:%d/" % args.port
    print("=" * 60)
    print(" 古汉语押韵分析平台 · 本地数据服务器（框架版）")
    print("   网站地址 : %s   （仅本机可访问）" % url)
    print("   数据目录 : %s" % DATA_DIR)
    print("   热更新   : 监听 index.html 与 data/*.csv，约 %g 秒内推送"
          % POLL_INTERVAL)
    print("   停止方式 : 按 Ctrl+C，或直接关闭本窗口")
    print("=" * 60)

    threading.Thread(target=watch_loop, daemon=True).start()

    try:
        httpd = QuietServer(("127.0.0.1", args.port), SiteHandler)
    except OSError as e:
        print("[错误] 端口 %d 无法监听：%s" % (args.port, e))
        print("       多半已被占用，换端口试试：python server.py --port 8800")
        sys.exit(1)

    if not args.no_browser:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n[退出] 服务器已停止。")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
