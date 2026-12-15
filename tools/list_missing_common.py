# -*- coding: utf-8 -*-
"""列出「字频一般及以上、但判定表没有」的字（2026-12-15 用户口径）。

用法：python tools/list_missing_common.py
依据：data/生僻字表.csv（全库字频）+ data/中古韵字判定表.csv
     + data/异体字表.csv、data/简繁词组.csv（判断能否经转换达到判定表已有字）
输出：控制台表格 + 产物缺失清单（可选写 data/缺字清单_一般及以上.csv）
"""
import csv, os, sys

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")

def load(name):
    with open(os.path.join(DATA, name), encoding="utf-8-sig") as f:
        return list(csv.reader(f))

jd = load("中古韵字判定表.csv")
h = jd[0]; zc = h.index("字")
known = {}
for r in jd[1:]:
    known.setdefault(r[zc], set()).add(r[h.index("音韻地位")])

# 异体/简繁邻接（用于判断可转换性）
adj = {}
yt = load("异体字表.csv")
for r in yt[1:]:
    base = r[0].strip()
    if not base:
        continue
    for cell in r[1:]:
        for c in cell.strip():      # 单元格内是多字连写（如「捲卷」），须逐字拆
            if c.strip():
                adj.setdefault(base, set()).add(c)
                adj.setdefault(c, set()).add(base)
jt = load("简繁词组.csv")
for r in jt[1:]:
    a, b = (r[0].strip(), r[1].strip())
    if len(a) == 1 and len(b) == 1:
        adj.setdefault(a, set()).add(b)
        adj.setdefault(b, set()).add(a)

def conv_to_known(ch):
    for t in adj.get(ch, ()):
        if t in known:
            return t
    return None

cls_of = lambda w, t: ("极常用" if (w >= 5000 and t >= 10000) else
                       "较常用" if (w >= 500 and t >= 1000) else
                       "一般" if (w >= 50 and t >= 100) else None)

sp = load("生僻字表.csv")
rows = []
for r in sp[1:]:
    if len(r) < 5:
        continue
    ch = r[0]
    w = int(r[2] or 0); t = int(r[4] or 0)
    c = cls_of(w, t)
    if not c or ch in known:
        continue
    tgt = conv_to_known(ch)
    rows.append((w, t, c, ch, tgt, len(known.get(tgt, ())) if tgt else 0))
rows.sort(key=lambda x: (-x[0], -x[1]))
print("一般及以上、判定表没有的字：%d 个" % len(rows))
print("字频(诗文/总)\t级别\t字\t可转换到\t目标读音数")
for w, t, c, ch, tgt, n in rows[:400]:
    print("%d/%d\t%s\t%s\t%s\t%d" % (w, t, c, ch, tgt or "—", n))
out = "D:/workspace/qita/产物/02-押韵项目/缺字清单_一般及以上.csv"
with open(out, "w", encoding="utf-8-sig", newline="\n") as f:
    f.write("字,诗文库字频,总字频,级别,可转换到,目标读音数\n")
    for w, t, c, ch, tgt, n in rows:
        f.write("%s,%d,%d,%s,%s,%d\n" % (ch, w, t, c, tgt or "", n))
print("已写", out)
