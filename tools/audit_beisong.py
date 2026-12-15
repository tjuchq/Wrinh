# -*- coding: utf-8 -*-
"""按用户 196 行值表（北宋）审计 中古拟音表.csv 的北宋韵母。

规则：每个「韻(+等)(+呼)(+入)」允许的韵母词干集合＝值表里该行的各形式去掉
前缀介音 ʲ/j/ɥ/w（韵母列不含介音）。数据里北宋韵母去声调后必须落在集合内。

用法：python tools/audit_beisong.py
"""
import csv, io, os, re, sys, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")

SPEC = """东一 uŋ
东三 juŋ; uŋ
冬 uŋ
钟 ɥuŋ; uŋ
江 aŋ; waŋ
支 ʲi; i; ɨ; jɨ
支合 ʲyj; yj; wɨ
脂 ʲi; i; ɨ; jɨ
脂合 ʲyj; yj; wɨ
之 i; ɨ; jɨ
微 i; ʲi
微合 yj
鱼 jɯ; ɯ
虞 ɥu; u
模 u
齐 ʲi; i
齐合 ʲyj
祭 ʲi; i; ɨ
祭合 ʲyj; yj; wɨ
泰 ɑj; aj
泰合 uj
佳 aj; a
佳合 waj; wa
皆 aj
皆合 waj
夬 aj
夬合 waj; wa
灰 uj
咍 ɑj; aj
废 i; ʲi
废合 yj
真 ʲin; in; ɨn
真合 ʲyn; yn; wɨn
殷 in
文 yn; un
魂 un
痕 ɨn
元 jɛn; an
元合 ɥɛn
寒 ɑn; an
寒合 wɑn
删 an
删合 wan
山 an
山合 wan
先 ʲjɛn; jɛn
先合 ʲɥɛn; ɥɛn
仙 ʲjɛn; jɛn; an
仙合 ʲɥɛn; ɥɛn; wan
萧 ʲjɛw; jɛw
宵 ʲjɛw; jɛw; aw
肴 aw
豪 ɑw
歌一 ʌ
歌一合 wʌ
歌三 ja
歌三合 ɥa
麻二 a
麻二合 wa
麻三 ja
麻三合 ɥa
阳 jɑŋ; ɑŋ
阳合 ɥɑŋ
唐 ɑŋ
唐合 wɑŋ
庚二 iˤŋ
庚二合 wiˤŋ
庚三清 ʲiŋ; iŋ
庚三清合 ʲyjŋ; yjŋ
耕 iˤŋ
耕合 wiˤŋ
青 ʲiŋ; iŋ
青合 ʲyjŋ; yjŋ
蒸 iŋ; iˤŋ
蒸合 yjŋ; wiˤŋ
登 ɨjŋ
登合 wɨjŋ
尤 iw; ɨw
侯 ɨw
幽 ʲiw; iw
侵 ʲim; im; ɨm
覃 ɑm; am
谈 ɑm; am
盐 ʲjɛm; jɛm; am
添 ʲjɛm; jɛm
咸 am
衔 am
严凡 jɛm; am
东一入 uk
东三入 juk; uk
冬入 uk
钟入 ɥuk; uk
江入 awk; wawk
真入 ʲit; it; ɨt
真合入 ʲyt; yt; wɨt
殷入 it
文入 yt; ut
魂入 ut
元入 jɛt; at
元合入 ɥɛt
寒入 ɑt; at
寒合入 wɑt
删入 at
删合入 wat
山入 at
山合入 wat
先入 ʲjɛt; jɛt
先合入 ʲɥɛt; ɥɛt
仙入 ʲjɛt; jɛt; at
仙合入 ʲɥɛt; ɥɛt; wat
阳入 jɑwk; ɑwk
阳合入 ɥɑwk
唐入 ɑwk
唐合入 wɑwk
庚二入 iˤk
庚二合入 wiˤk
庚三清入 ʲik; ik
庚三清合入 ʲyjk; yjk
耕入 iˤk
耕合入 wiˤk
青入 ʲik; ik
青合入 ʲyjk; yjk
蒸入 ik; iˤk
蒸合入 yjk; wiˤk
登入 ɨjk
登合入 wɨjk
侵入 ʲip; ip; ɨp
覃入 ɑp; ap
谈入 ɑp; ap
盐入 ʲjɛp; jɛp; ap
添入 ʲjɛp; jɛp
咸入 ap
衔入 ap
严凡入 jɛp; ap"""

TONE = re.compile(r"[˥˦˧˨˩]+")

def stems(val):
    out = set()
    for part in val.split(";"):
        s = re.sub(r"（[^）]*）", "", part).strip()
        if not s:
            continue
        while s and s[0] in "ʲjɥw":
            s = s[1:]
        if s:
            out.add(s)
    return out

# 解析 spec
table = {}   # label -> (rhyme, he?, deng, ru, allowed)
for line in SPEC.strip().split("\n"):
    label, val = line.split(" ", 1)
    ru = label.endswith("入")
    name = label[:-1] if ru else label
    he = name.endswith("合")
    if he:
        name = name[:-1]
    deng = ""
    m = re.match(r"^(.*)（?([一二三四])$", name)
    if name in ("东一", "东三"):
        deng, name = name[-1], "东"
    elif name in ("歌一", "歌三"):
        deng, name = name[-1], "歌"
    elif name in ("麻二", "麻三"):
        deng, name = name[-1], "麻"
    elif name in ("庚二", "庚三清"):
        deng = name[-1] if name.startswith("庚三") else "二"
        name = "庚"
    table[(name, he, deng, ru)] = stems(val)

# 数据行
jd = {}
for o in csv.DictReader(io.open(os.path.join(DATA, "中古韵字判定表.csv"), encoding="utf-8-sig", newline="")):
    jd.setdefault(o["音韻地位"], o)
rows = list(csv.DictReader(io.open(os.path.join(DATA, "中古拟音表.csv"), encoding="utf-8-sig", newline="")))

def lookup(yun, he, deng, ru):
    cands = []
    y = {"嚴": "严凡", "凡": "严凡", "臻": "真", "清": "庚", "殷": "殷"}.get(yun, yun)
    if y == "庚" and deng == "三":
        cands.append(("庚", he, "三", ru))
    cands += [(y, he, deng, ru), (y, he, "", ru)]
    if not he:
        cands += [(y, False, "", ru), (y, False, deng, ru)]
    for key in cands:
        if key in table:
            return table[key]
    return None

# 声母允许值（按字母；含 云/以合记「喻」、书=審、章=照、昌=穿、常=禪 等别名）
SM = {
 "帮": {"p","pʲ","f"}, "滂": {"pʰ","pʲʰ","f"}, "並": {"b","bʲ","v","bʰ","bʲʰ"},
 "明": {"m","mʲ","ʋ"},
 "端": {"t"}, "透": {"tʰ"}, "定": {"d","dʰ"}, "泥": {"n"},
 "知": {"tɹ"}, "徹": {"tɹʰ"}, "彻": {"tɹʰ"}, "澄": {"dɹ","dɹʰ"}, "娘": {"n"},
 "精": {"ts"}, "清": {"tsʰ"}, "從": {"dz","dzʰ"}, "从": {"dz","dzʰ"},
 "心": {"s"}, "邪": {"z"},
 "莊": {"tʃ"}, "庄": {"tʃ"}, "初": {"tʃʰ"}, "崇": {"dʒ","dʒʰ"},
 "生": {"ʃ"}, "俟": {"ʒ"},
 "章": {"tʃ"}, "照": {"tʃ"}, "昌": {"tʃʰ"}, "穿": {"tʃʰ"},
 "常": {"ʒ","dʒʰ"}, "禪": {"ʒ","dʒʰ"}, "禅": {"ʒ","dʒʰ"},
 "書": {"ʃ"}, "书": {"ʃ"}, "審": {"ʃ"}, "审": {"ʃ"}, "船": {"ʒ"},
 "見": {"k","kʲ"}, "见": {"k","kʲ"}, "溪": {"kʰ","kʲʰ"},
 "群": {"g","gʲ","gʰ","gʲʰ"}, "羣": {"g","gʲ","gʰ","gʲʰ"},
 "疑": {"ŋ","ŋʲ"}, "影": {"ʔ","ʔʲ"}, "曉": {"x","xʲ"}, "晓": {"x","xʲ"},
 "云": {"w"}, "匣": {"ɣ","ɣʲ"}, "以": {"j"}, "喻": {"w","j"},
 "來": {"l"}, "来": {"l"}, "日": {"ɹ"},
}
bad = collections.Counter()
samples = collections.defaultdict(list)
for r in rows:
    o = jd.get(r["音韻地位"])
    if not o:
        continue
    he = o.get("呼") == "合"
    yun = o["韻"]
    deng = o["等"]
    ru = o["聲"] == "入"
    allowed = lookup(yun, he, deng, ru)
    if allowed is None:
        continue
    raw = r["北宋韵母"] or ""
    if " / " in raw:
        continue      # 两读（部分流等）是值表之外的两读约定，另计
    stem = TONE.sub("", raw)
    if yun in ("皆", "夬") and stem == "a":
        continue      # 部分蟹开归麻（源开关），值表未逐字列
    if stem not in allowed:
        key = (o["韻"], o.get("呼", ""), deng, "入" if ru else "舒")
        bad[key] += 1
        if len(samples[key]) < 4:
            samples[key].append((r["字"], r["音韻地位"], r["北宋拟音"], r["北宋韵母"]))

smbad = collections.Counter()
smsamples = collections.defaultdict(list)
for r in rows:
    o = jd.get(r["音韻地位"])
    if not o:
        continue
    letter = o.get("字母", "")
    allowed_sm = SM.get(letter)
    if letter in ("云", "喻") and o.get("音韻地位", "").startswith("云") and r["字"] in ("雄", "熊"):
        allowed_sm = set(allowed_sm or []) | {"ɣ"}   # 云通舒声→匣三记 ɣ（韵图沿用，用户确认）
    sm = r["北宋声母"] or ""
    if allowed_sm and sm not in allowed_sm:
        smbad[letter] += 1
        if len(smsamples[letter]) < 3:
            smsamples[letter].append((r["字"], r["音韻地位"], r["北宋声母"]))

if smbad:
    print("北宋声母不符合项：")
    for k, n in sorted(smbad.items()):
        print(f"  {k}：{n} 行（允许 {sorted(SM.get(k, []))}）；样例 {smsamples[k]}")
else:
    print("北宋声母：全部符合值表。")

if not bad:
    print("北宋韵母：全部符合 196 行值表。")
else:
    print("发现不符合项：")
    for key, n in sorted(bad.items()):
        yun, hu, deng, ru = key
        allowed = lookup(yun, hu == "合", deng, ru == "入") or set()
        print(f"  {yun}{'合' if hu == '合' else ''} 等{deng}{ru}：{n} 行 → 允许 {sorted(allowed)}；样例 {samples[key]}")
sys.exit(1 if bad else 0)