# -*- coding: utf-8 -*-
"""校验 data/中古音韵地位表.csv 的「M法地位」列（2026-12-16 定稿：504 组）。

历史说明：
- 2026-12-01 初版按「摄+韵系+M式组+韵图等+开合唇」生成 M法地位（313 组）。
- 之后经 503→518→502 组细分；2026-12-16 定稿 504 组：
  原照三 35 组改称「章三」，原照二按等拆成「庄二」（29 组）/「庄三」（30 组）
  ——原 梗庚照二開 → 梗庚庄二開 + 梗庚庄三開，梗陌照二開 → 梗陌庄二開 + 梗陌庄三開。
- 504 组名由当日重做直接写入 CSV（按五时代「介音+韵母」组合 + 母组细分），
  旧的 mlabel 重算规则已废弃；本脚本不再改写该列，只做校验，防止旧规则覆盖。

用法：python tools/build_mstatus.py    退出码 0=通过，1=失败
"""
import collections
import csv
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATUS = os.path.join(ROOT, "data", "中古音韵地位表.csv")

EXPECT_TOTAL = 504
EXPECT_PREFIX = {"章三": 35, "庄二": 29, "庄三": 30}


def load_status():
    with open(STATUS, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def check():
    rows = load_status()
    errs = []
    vals = [(o.get("M法地位") or "").strip() for o in rows]
    empty = sum(1 for v in vals if not v)
    if empty:
        errs.append("M法地位 为空: %d 行" % empty)
    zhao = sorted({v for v in vals if "照" in v})
    if zhao:
        errs.append("仍有旧名「照」: %s" % zhao[:5])
    c = collections.Counter(vals)
    if len(c) != EXPECT_TOTAL:
        errs.append("组数 %d，应为 %d" % (len(c), EXPECT_TOTAL))
    for p, n in EXPECT_PREFIX.items():
        got = sum(1 for k in c if p in k)
        if got != n:
            errs.append("%s 组数 %d，应为 %d" % (p, got, n))
    print("  行数 %d；M法地位 %d 组（章三 %d / 庄二 %d / 庄三 %d）" % (
        len(rows), len(c),
        sum(1 for k in c if "章三" in k),
        sum(1 for k in c if "庄二" in k),
        sum(1 for k in c if "庄三" in k)))
    for e in errs:
        print("  ✗ " + e)
    return len(errs)


if __name__ == "__main__":
    print("M法地位 校验（定稿 504 组；本脚本只校验，不改写 CSV）")
    sys.exit(1 if check() else 0)
