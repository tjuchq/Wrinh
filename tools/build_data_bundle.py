# -*- coding: utf-8 -*-
"""把 data/*.csv 打包成 data/data-bundle.js，供「直接双击 index.html（file://）」离线使用。

用法（改过任何 CSV 后重跑一次）：
    python tools/build_data_bundle.py

说明：
- 双击打开时浏览器不允许读本地 CSV，DataHub 会回退到本快照；
- 用 启动网站.bat 打开时仍走实时 CSV + 热更新，本快照不会被使用；
- 本文件由脚本生成，勿手改。
"""
import glob
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(DATA, "data-bundle.js")

bundle = {}
for path in sorted(glob.glob(os.path.join(DATA, "*.csv"))):
    name = os.path.basename(path)
    with open(path, encoding="utf-8", newline="") as f:
        bundle[name] = f.read()

files = {}
for path in sorted(glob.glob(os.path.join(ROOT, "示例", "*.txt"))):
    name = "示例/" + os.path.basename(path)
    with open(path, encoding="utf-8", newline="") as f:
        files[name] = f.read()

js = ("/* 自动生成：tools/build_data_bundle.py —— 由 data/*.csv 打包的离线数据快照，勿手改 */\n"
      "window.__P3_DATA__ = "
      + json.dumps(bundle, ensure_ascii=False, separators=(",", ":"))
      + ";\nwindow.__P3_FILES__ = "
      + json.dumps(files, ensure_ascii=False, separators=(",", ":"))
      + ";\n")
with open(OUT, "w", encoding="utf-8", newline="\n") as f:
    f.write(js)

print("wrote", OUT)
print("tables:", len(bundle), "size:", round(len(js.encode("utf-8")) / 1048576, 2), "MB")