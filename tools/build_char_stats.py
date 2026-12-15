# -*- coding: utf-8 -*-
"""构建 data/生僻字表.csv：字,生僻,诗文库字频,古籍库字频,总字频

语料权威（2026-11-30 起）：知识图谱网「开放数据包」
    诗文库  https://c.cnkgraph.com/data/cnkgraph.writings.zip（约 488 MB）
    古籍库  https://c.cnkgraph.com/kanripo.zip/GuJi.zip（约 2 GB）
只读本地包，不联网、不缓存语料副本。

- 诗文库字频：该字在第一个来源（诗文库）中的出现次数；
- 古籍库字频：该字在其余来源（古籍库）中的出现次数；
- 总字频：诗文库字频 + 古籍库字频（两库相加）；
- 生僻：诗文库字频低于阈值（默认 20）——新标准待定，先沿用该阈值。
输出覆盖语料库两库中出现的**全部**汉字（不再限于判定表覆盖的字），供字频分级与缺字排查使用。

用法：
    python tools/build_char_stats.py [诗文库路径] [古籍库路径...]
    不带参数时自动找语料库目录里的诗文库包；古籍库只在显式传入时统计。
"""
import codecs
import collections
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
THRESHOLD = 20

DOWNLOAD_DIR = os.path.join(os.path.expanduser("~"), "Downloads")
LIB_PACKAGES = r"D:\本科文件\新资料\诗文古籍库\cnkgraph\packages"

CJK_RE = re.compile(r"[\u3400-\u9fff\uf900-\ufaff]")
TEXT_EXT = {".json", ".txt", ".csv", ".xml", ".html", ".htm", ".md"}


def is_text_name(name):
    return os.path.splitext(name)[1].lower() in TEXT_EXT


def iter_text_streams(path):
    """逐个给出 (名字, 二进制流)；支持 zip 包、普通目录或单个文本文件。"""
    if os.path.isfile(path):
        with open(path, "rb") as f:
            yield path, f
        return
    if os.path.isdir(path):
        for dirpath, _, files in os.walk(path):
            for fn in sorted(files):
                if not is_text_name(fn):
                    continue
                full = os.path.join(dirpath, fn)
                with open(full, "rb") as f:
                    yield full, f
    elif zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            for info in z.infolist():
                if info.is_dir() or not is_text_name(info.filename):
                    continue
                with z.open(info) as f:
                    yield info.filename, f
    else:
        raise SystemExit("无法识别的语料来源：" + path)


def count_stream(f, counter):
    dec = codecs.getincrementaldecoder("utf-8")("ignore")
    while True:
        chunk = f.read(1 << 18)
        if not chunk:
            break
        counter.update(CJK_RE.findall(dec.decode(chunk)))
    counter.update(CJK_RE.findall(dec.decode(b"", final=True)))


def resolve_sources(argv):
    if argv:
        return argv[0], argv[1:]
    for d in (LIB_PACKAGES, DOWNLOAD_DIR):
        p = os.path.join(d, "cnkgraph.writings.zip")
        if os.path.exists(p):
            return p, []
    return None


def scan(src, counter):
    n_files = 0
    for name, f in iter_text_streams(src):
        count_stream(f, counter)
        n_files += 1
        if n_files % 500 == 0:
            print("   已扫 %d 个文件（累计汉字种类 %d）" % (n_files, len(counter)),
                  flush=True)
    print("  完成：%d 个文本文件" % n_files, flush=True)


def main():
    src = resolve_sources(sys.argv[1:])
    if not src:
        print("未找到诗文库语料包。请显式传入：")
        print("    python tools/build_char_stats.py <诗文库 zip 或目录> [古籍库 ...]")
        print("    语料库目录：" + LIB_PACKAGES)
        sys.exit(2)
    wsrc, more = src

    print("== 统计字频（cnkgraph 开放数据包） ==")
    wfreq = collections.Counter()
    print("  诗文库：" + wsrc, flush=True)
    scan(wsrc, wfreq)
    print("  诗文库不同汉字：%d" % len(wfreq))
    gfreq = collections.Counter()
    for m in more:
        print("  古籍库：" + m, flush=True)
        scan(m, gfreq)
    print("  古籍库不同汉字：%d" % len(gfreq))
    tfreq = collections.Counter(wfreq)
    tfreq.update(gfreq)
    print("  总库不同汉字：%d" % len(tfreq))

    # 语料中出现的全部字（不限于判定表；2026-12-15 用户口径）
    out = sorted(set(wfreq) | set(gfreq),
                 key=lambda c: (-wfreq.get(c, 0), -gfreq.get(c, 0), c))
    # 判定表收录情况（2026-12-15 用户口径：判定表查不到的标「无」）
    jd_chars = set()
    with open(os.path.join(DATA, "中古韵字判定表.csv"), encoding="utf-8-sig") as f:
        f.readline()
        for line in f:
            parts = line.split(",")
            if len(parts) > 1 and parts[1].strip():
                jd_chars.add(parts[1].strip())
    path = os.path.join(DATA, "生僻字表.csv")
    with open(path, "w", encoding="utf-8-sig", newline="\n") as f:
        f.write("字,生僻,诗文库字频,古籍库字频,总字频,判定表\n")
        rare_n = 0
        miss_n = 0
        for ch in out:
            w = wfreq.get(ch, 0)
            rare = 1 if w < THRESHOLD else 0
            rare_n += rare
            injd = "是" if ch in jd_chars else "无"
            if injd == "无":
                miss_n += 1
            f.write("%s,%d,%d,%d,%d,%s\n" % (ch, rare, w, gfreq.get(ch, 0), tfreq.get(ch, 0), injd))
    print("  写入 %s：%d 字（生僻 %d，判定表无 %d）" % (path, len(out), rare_n, miss_n))


if __name__ == "__main__":
    main()