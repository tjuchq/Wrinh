# -*- coding: utf-8 -*-
"""构建 data/生僻字表.csv：字,生僻,字频

- 语料：chinese-poetry 公开数据集（全唐诗 / 宋词 / 元曲 / 五代 / 诗经 / 楚辞 / 四书五经 / 论语 / 蒙学 等），
  首次运行下载并缓存到系统临时目录（之后复用缓存，不再联网）。
- 字频：该字在上述语料全部诗文中出现的次数。
- 生僻：字频低于阈值（默认 5），或语料中从未出现。
- 输出覆盖判定表（含多音字表）里出现的全部字；语料里但判定表没有的字不入表。

用法：python tools/build_char_stats.py
"""
import json
import os
import sys
import time
import unicodedata
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
CACHE = os.path.join(os.environ.get("TEMP", "."), "cp_corpus_cache")
API = "https://api.github.com/repos/chinese-poetry/chinese-poetry/contents/"
CDN = "https://cdn.jsdelivr.net/gh/chinese-poetry/chinese-poetry@master/"
FOLDERS = ["全唐诗", "宋词", "元曲", "五代诗词", "诗经", "楚辞", "四书五经", "论语", "蒙学",
           "纳兰性德", "曹操诗集", "幽梦影"]
THRESHOLD = 20


def q(url):
    return urllib.parse.quote(url, safe=":/?=&#%[]@!$&'()*+,;~")

def fetch_json(url):
    req = urllib.request.Request(q(url), headers={"User-Agent": "char-stats-builder"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def list_folder(folder):
    cache = os.path.join(CACHE, "_list_" + folder.replace("/", "_") + ".json")
    if os.path.exists(cache):
        return json.load(open(cache, encoding="utf-8"))
    data = fetch_json(API + urllib.parse.quote(folder))
    open(cache, "w", encoding="utf-8").write(json.dumps(data, ensure_ascii=False))
    return data


def download(folder):
    files = [x for x in list_folder(folder) if x.get("type") == "file" and
             x.get("name", "").lower().endswith(".json") and
             not x["name"].startswith(("authors", "README", "poet.song")) and
             (x.get("size") or 0) < 4 * 1024 * 1024]
    total = 0
    for i, f in enumerate(files):
        path = os.path.join(CACHE, folder + "__" + f["name"])
        if os.path.exists(path):
            continue
        try:
            url = CDN + urllib.parse.quote(folder) + "/" + urllib.parse.quote(f["name"])
            req = urllib.request.Request(url, headers={"User-Agent": "char-stats-builder"})
            with urllib.request.urlopen(req, timeout=60) as r, open(path, "wb") as w:
                w.write(r.read())
            total += 1
            time.sleep(0.05)
        except Exception as e:
            print("  SKIP", folder, f["name"], e)
    print("  %s: %d files (%d new)" % (folder, len(files), total), flush=True)


def walk_strings(obj):
    if isinstance(obj, str):
        yield obj
    elif isinstance(obj, list):
        for x in obj:
            yield from walk_strings(x)
    elif isinstance(obj, dict):
        for v in obj.values():
            yield from walk_strings(v)


def is_cjk(ch):
    return ("\u3400" <= ch <= "\u9fff") or ("\uf900" <= ch <= "\ufaff")


def main():
    os.makedirs(CACHE, exist_ok=True)
    print("== 下载/检查语料 ==")
    for folder in FOLDERS:
        download(folder)

    print("== 统计字频 ==")
    freq = {}
    for name in os.listdir(CACHE):
        if not name.endswith(".json") or name.startswith("_list_"):
            continue
        try:
            obj = json.load(open(os.path.join(CACHE, name), encoding="utf-8"))
        except Exception:
            continue
        for s in walk_strings(obj):
            for ch in s:
                if is_cjk(ch):
                    freq[ch] = freq.get(ch, 0) + 1
    print("  语料不同汉字：", len(freq))

    # 判定表里出现的字（含多音字表）
    chars = set()
    for fn in ["中古韵字判定表.csv", "中古多音字表.csv"]:
        with open(os.path.join(DATA, fn), encoding="utf-8-sig") as f:
            head = f.readline()
            for line in f:
                parts = line.split(",")
                if len(parts) > 1 and parts[1].strip():
                    chars.add(parts[1].strip())

    out = sorted(chars, key=lambda c: -freq.get(c, 0))
    path = os.path.join(DATA, "生僻字表.csv")
    with open(path, "w", encoding="utf-8-sig", newline="\n") as f:
        f.write("字,生僻,字频\n")
        rare_n = 0
        for ch in out:
            n = freq.get(ch, 0)
            rare = 1 if n < THRESHOLD else 0
            rare_n += rare
            f.write("%s,%d,%d\n" % (ch, rare, n))
    print("  写入 %s：%d 字（生僻 %d）" % (path, len(out), rare_n))


if __name__ == "__main__":
    main()