# -*- coding: utf-8 -*-
"""cnkgraph 开放数据包下载器（多连接分段 + 断点续传）

用法：
    python tools/fetch_cnkgraph.py writings   # 诗文库（约 488 MB）
    python tools/fetch_cnkgraph.py guji       # 古籍库（约 2 GB）
    python tools/fetch_cnkgraph.py all        # 依次下载

保存位置：D:\\本科文件\\新资料\\诗文古籍库\\cnkgraph\\packages\\
中断后重跑同一条命令即可续传（.partN 分段文件保留进度，合并完成后自动清理）。
"""
import os
import re
import sys
import threading
import time
import urllib.request

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120 Safari/537.36")
DEST = r"D:\本科文件\新资料\诗文古籍库\cnkgraph\packages"
JOBS = {
    "writings": ("https://c.cnkgraph.com/data/cnkgraph.writings.zip",
                 "cnkgraph.writings.zip"),
    "guji": ("https://c.cnkgraph.com/kanripo.zip/GuJi.zip", "GuJi.zip"),
}
CONNECTIONS = 8

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def probe(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Range": "bytes=0-0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        m = re.search(r"/(\d+)$", r.headers.get("Content-Range", ""))
        if r.status == 206 and m:
            return int(m.group(1))
        n = r.headers.get("Content-Length")
        if n:
            return int(n)
        raise RuntimeError("无法获得文件大小：" + url)


def seg_bounds(total, n):
    base = total // n
    out = []
    for i in range(n):
        s = i * base
        e = total - 1 if i == n - 1 else (i + 1) * base - 1
        out.append((s, e))
    return out


def download(url, out_path, nconn=CONNECTIONS):
    if os.path.exists(out_path):
        total = probe(url)
        if os.path.getsize(out_path) == total:
            print("已存在且完整，跳过：" + out_path, flush=True)
            return
        os.remove(out_path)  # 旧的不完整文件（本工具或 curl 留下的半截）
    total = probe(url)
    print("总大小：%.1f MB → %s" % (total / 1048576.0, out_path), flush=True)
    bounds = seg_bounds(total, nconn)
    parts = [out_path + ".part%d" % i for i in range(nconn)]
    run = {"stop": False, "err": None}
    lock = threading.Lock()

    def worker(i):
        s, e = bounds[i]
        part = parts[i]
        have = os.path.getsize(part) if os.path.exists(part) else 0
        needle = s + have
        fails = 0
        while needle <= e and not run["stop"]:
            try:
                req = urllib.request.Request(url, headers={
                    "User-Agent": UA, "Range": "bytes=%d-%d" % (needle, e)})
                with urllib.request.urlopen(req, timeout=60) as r, open(part, "ab") as f:
                    while needle <= e and not run["stop"]:
                        b = r.read(262144)
                        if not b:
                            break
                        f.write(b)
                        with lock:
                            needle += len(b)
                fails = 0
            except Exception as ex:
                fails += 1
                if fails > 50:
                    with lock:
                        run["stop"] = True
                        run["err"] = "分段 %d 多次失败：%s" % (i, ex)
                    return
                time.sleep(min(30, 3 * fails))

    threads = [threading.Thread(target=worker, args=(i,), daemon=True)
               for i in range(nconn)]
    for t in threads:
        t.start()
    last, last_t = 0, time.time()
    while any(t.is_alive() for t in threads):
        time.sleep(10)
        done = sum(os.path.getsize(p) if os.path.exists(p) else 0 for p in parts)
        now = time.time()
        speed = (done - last) / max(0.1, now - last_t)
        print("  %.1f%%  %.1f/%.1f MB  %.0f KB/s" % (
            done * 100.0 / total, done / 1048576.0, total / 1048576.0,
            speed / 1024), flush=True)
        last, last_t = done, now
    for t in threads:
        t.join()
    if run["err"]:
        raise SystemExit(run["err"])
    sizes = [os.path.getsize(p) if os.path.exists(p) else 0 for p in parts]
    if sum(sizes) != total:
        raise SystemExit("分段总大小不符：%d != %d（重跑可续传）" % (sum(sizes), total))
    tmp = out_path + ".tmp"
    with open(tmp, "wb") as w:
        for p in parts:
            with open(p, "rb") as f:
                while True:
                    b = f.read(4194304)
                    if not b:
                        break
                    w.write(b)
    if os.path.getsize(tmp) != total:
        raise SystemExit("合并后大小不符（tmp 保留，可分段落查）")
    os.replace(tmp, out_path)
    for p in parts:
        os.remove(p)
    print("完成：%s（%.1f MB）" % (out_path, total / 1048576.0), flush=True)


def main():
    which = (sys.argv[1] if len(sys.argv) > 1 else "all").lower()
    if which not in JOBS and which != "all":
        raise SystemExit("用法：python tools/fetch_cnkgraph.py writings|guji|all")
    os.makedirs(DEST, exist_ok=True)
    names = ["writings", "guji"] if which == "all" else [which]
    for name in names:
        url, fn = JOBS[name]
        download(url, os.path.join(DEST, fn))


if __name__ == "__main__":
    main()