# -*- coding: utf-8 -*-
"""在 data/中古音韵地位表.csv 增加「M法地位」列，并与《词韵/字表.xlsx》核对区分力。

M法地位 = 摄 + 韵系 + M式组 + 韵图等 + 开/合/唇
  M式组：幫/見/影→钝（幫组记「唇」，靠末位区分）；端/知/精（及以、來）→锐；莊/章（及日）→照。
  呼为空时按用户 2026-12-01 指定补末位（只影响 M法地位，不改呼列）：
    東（一、三）→開；冬/鍾/模→合；尤/侯→開；江全部→開。
    （原表東一标「合」，按用户指定改为「開」；江锐二/照二原表无开合，按用户指定取「開」。）

核对：把字表.xlsx（原表/改表）里每个「韵部+判定值」组内的字映射到判定表读音，
      统计是否存在同一 M法地位 跨多个 Excel 组（即 Excel 能分、M 分不了的合并）。
用法：python tools/build_mstatus.py
"""
import csv
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
STATUS = os.path.join(DATA, "中古音韵地位表.csv")
JUDGE = os.path.join(DATA, "中古韵字判定表.csv")
XLSX = r"D:\本科文件\新资料\词韵\字表.xlsx"

CLASS_OF = {"幫": "钝", "見": "钝", "影": "钝",
            "端": "锐", "知": "锐", "精": "锐",
            "莊": "照", "章": "照"}


def mclass(row):
    mu = (row.get("母") or "").strip()
    zi = (row.get("字母") or "").strip()
    zu = (row.get("組") or "").strip()
    if zi == "來" or mu == "以":
        return "锐"
    if zi == "日":
        return "照"
    if zu in CLASS_OF:
        return CLASS_OF[zu]
    if mu in ("幫", "滂", "並", "明", "見", "溪", "羣", "疑", "影", "曉", "匣", "云"):
        return "钝"
    if mu in ("端", "透", "定", "泥", "來", "知", "徹", "澄", "孃", "精", "清", "從", "心", "邪", "以"):
        return "锐"
    if mu in ("莊", "初", "崇", "生", "俟", "章", "昌", "常", "書", "船", "日"):
        return "照"
    return "?"


def hu_fix(row, cls):
    """呼为空时按用户指定补开合（仅用于 M法地位，不写回呼列）。"""
    hu = (row.get("呼") or "").strip()
    if hu:
        return hu
    yun = (row.get("韻") or "").strip()
    if yun == "東":
        return "開"
    if yun in ("冬", "鍾", "模"):
        return "合"
    if yun in ("尤", "侯", "江"):
        return "開"
    return "中"


def mlabel(row):
    zu = (row.get("組") or "").strip()
    cls = mclass(row)
    last = "唇" if zu == "幫" else hu_fix(row, cls)
    return (row.get("攝") or "") + (row.get("韻") or "") + cls + \
        (row.get("韻圖等") or "") + last


def load_csv(path):
    rows = list(csv.reader(open(path, encoding="utf-8-sig", newline="")))
    head = rows[0]
    objs = [dict(zip(head, r)) for r in rows[1:] if len(r) >= len(head)]
    return rows, head, objs


def add_column():
    rows, head, objs = load_csv(STATUS)
    if "M法地位" not in head:
        head.append("M法地位")
    idx = head.index("M法地位")
    out = [head]
    for r in rows[1:]:
        if len(r) < idx:
            r = r + [""] * (idx - len(r))
        row = dict(zip(head[:-1], r[:idx]))
        r[idx:] = [mlabel(row)]
        out.append(r)
    with open(STATUS, "w", encoding="utf-8-sig", newline="") as f:
        csv.writer(f).writerows(out)
    print("已写入 M法地位：%d 行" % (len(out) - 1))


def read_xlsx_groups():
    z = zipfile.ZipFile(XLSX)
    M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
    R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    rid = {r.get("Id"): r.get("Target") for r in rels}
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")):
            shared.append("".join(t.text or "" for t in si.iter(M + "t")))
    def cv(c):
        t = c.get("t"); v = c.find(M + "v")
        if t == "s" and v is not None:
            return shared[int(v.text)]
        if v is not None:
            return v.text
        isel = c.find(M + "is")
        return "".join(x.text or "" for x in isel.iter(M + "t")) if isel is not None else ""
    groups = {}
    CFG = {"原表": ("D", "C", "F"), "改表": ("B", "A", "D")}
    for name, target in [(s.get("name"), rid.get(s.get(R + "id"))) for s in wb.find(M + "sheets")]:
        if name not in CFG:
            continue
        label_col, jud_col, char_start = CFG[name]
        sh = ET.fromstring(z.read("xl/" + target))
        for row in sh.find(M + "sheetData"):
            cells = {re.match(r"[A-Z]+", c.get("r")).group(): cv(c) for c in row}
            label = (cells.get(label_col) or "").strip()
            jud = (cells.get(jud_col) or "").strip()
            if not label or "增删韵部" in label or jud not in ("A", "AQ", "N", "NQ", "Q"):
                continue
            for col, val in cells.items():
                if len(col) > 2 or col < char_start:
                    continue
                m = re.search(r"[\u3400-\u9fff]", val or "")
                if not m:
                    continue
                groups.setdefault((name, label, jud), set()).add(m.group())
    return groups


SHE = set("通江止遇蟹臻山效果假宕梗曾流深咸")
CLASS_TOKENS = ("钝", "锐", "照", "知")


def parse_label(label):
    """低止钝三开 → {she:{止}, cls:钝, deng:三, suf:开}；三C → cls:C。"""
    s = label
    if s and s[0] in "高低":
        s = s[1:]
    cls, pos = None, -1
    for t in CLASS_TOKENS:
        i = s.find(t)
        if i >= 0:
            cls, pos = t, i
            break
    if cls is None and "三C" in s:
        cls, pos = "C", s.find("三C")
    if pos < 0:
        return None
    shes = {ch for ch in s[:pos] if ch in SHE}
    rest = s[pos + len(cls) if cls != "C" else pos + 2:]
    deng = ""
    for ch in rest:
        if ch in "一二三四":
            deng = ch
            break
    idx = rest.find(deng) if deng else -1
    suf = rest[idx + 1:] if idx >= 0 else ""
    return {"shes": shes, "cls": cls, "deng": deng, "suf": suf}


def excel_class(o):
    mu = (o.get("母") or "").strip()
    zi = (o.get("字母") or "").strip()
    zu = (o.get("組") or "").strip()
    if zu == "知":
        return "知"
    if zu in ("幫", "見", "影"):
        return "钝"
    if zu in ("端", "精") or zi == "來" or mu == "以":
        return "锐"
    if zu in ("莊", "章") or zi == "日":
        return "照"
    return "?"


def match_group(parsed, ch, jud, by_char):
    out = set()
    for o in by_char.get((ch, jud), []):
        if parsed["shes"] and (o.get("攝") or "") not in parsed["shes"]:
            continue
        if parsed["deng"] and (o.get("韻圖等") or "") != parsed["deng"]:
            continue
        if parsed["cls"] == "C":
            if (o.get("類") or "") != "C":
                continue
        elif parsed["cls"] in ("钝", "锐", "照"):
            if excel_class(o) != parsed["cls"]:
                continue
        elif parsed["cls"] == "知":
            if (o.get("組") or "") != "知":
                continue
        suf = parsed["suf"]
        if suf == "唇" and (o.get("組") or "") != "幫":
            continue
        if suf == "开" and (o.get("呼") or "") not in ("開", ""):
            continue
        if suf == "合" and (o.get("呼") or "") != "合":
            continue
        out.add(mlabel(o))
    return out


def check():
    """验收标准（用户 2026-12-01）：除「特」外，原表「韵部」标签不同的两组，
    其字的 M法地位必须不同（同判定值内比较；多音字跳过取不唯一者）。
    不按组类过滤：以母按约定归锐四，与原表列在钝四的标签会如实撞出。"""
    _, _, judge = load_csv(JUDGE)
    by_char = {}
    for o in judge:
        by_char.setdefault(((o.get("字") or ""), (o.get("判定值") or "")), []).append(o)
    groups = read_xlsx_groups()

    gsets = {}      # (jud, label) -> set(M法地位)
    for (sheet, label, jud), chars in groups.items():
        if sheet != "改表":
            continue
        parsed = parse_label(label)
        if not parsed:
            continue
        ms = set()
        for ch in chars:
            if ch == "並":      # 原表把「並母」注记当单元格，核对时跳过
                continue
            cands = []
            for o in by_char.get((ch, jud), []):
                if parsed["shes"] and (o.get("攝") or "") not in parsed["shes"]:
                    continue
                if parsed["deng"] and (o.get("韻圖等") or "") != parsed["deng"]:
                    continue
                suf = parsed["suf"]
                ml = mlabel(o)
                if suf == "唇" and not ml.endswith("唇"):
                    continue
                if suf == "开" and not ml.endswith("開"):
                    continue
                if suf == "合" and not ml.endswith("合"):
                    continue
                cands.append(o)
            if len(cands) == 1:          # 多音歧义的字跳过，避免污染
                ms.add(mlabel(cands[0]))
        if ms:
            gsets[(jud, label)] = ms

    bad = []
    keys = list(gsets.keys())
    for i in range(len(keys)):
        for j in range(i + 1, len(keys)):
            (ji, la), (jj, lb) = keys[i], keys[j]
            if ji != jj or la == lb:
                continue
            if "特" in la or "特" in lb:
                continue
            inter = gsets[keys[i]] & gsets[keys[j]]
            if inter:
                bad.append((ji, la, lb, sorted(inter)[:3]))
    print("可比较组：%d；违反「韵部不同⇒M不同」（不含特）：%d 对" % (len(gsets), len(bad)))
    for ji, la, lb, ms in bad:
        print("  [%s] %s × %s ← %s" % (ji, la, lb, "、".join(ms)))
    return len(bad)


if __name__ == "__main__":
    add_column()
    check()