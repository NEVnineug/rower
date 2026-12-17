"""Normalize scraped rower.in.ua catalog into src/data/products.json.

Usage: python3 tools/normalize.py
Reads src/data/raw/{prods_index,prods_detail}.json (produced by scrape_cats.py / scrape_prods.py).
"""
import html
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "src" / "data" / "raw"

idx = json.loads((RAW / "prods_index.json").read_text())
det = json.loads((RAW / "prods_detail.json").read_text())

# Product "type" = the primary category. Order matters: most specific first.
TYPE_ORDER = [
    "elektro-velosipedi", "fet-bajk", "velosipedi-bmx", "skladni-velosypedy",
    "trikolisni-velosypedy", "dityachi-velosypedy", "girski-velosypedy",
    "dorozhni-velosypedy", "veloaksesuari", "trenazheri-stepper", "zimovi-tovari",
]
WHEEL_CATS = {
    "velosipedi-na-20-kolesakh": "20", "velosipedi-na-24-kolesakh": "24",
    "velosipedi-na-26-kolesakh": "26", "velosipedi-na-27-5-kolesakh": "27.5",
    "velosipedi-na-28-kolesakh": "28", "velosipedi-na-29-kolesakh": "29",
}
NON_BIKE = {"veloaksesuari", "trenazheri-stepper", "zimovi-tovari"}


def clean(s):
    s = re.sub(r"<[^>]+>", " ", s or "")
    s = html.unescape(s).replace("\xa0", " ")
    return re.sub(r"\s+", " ", s).strip()


def price_int(p):
    digits = re.sub(r"[^\d]", "", p or "")
    return int(digits) if digits else 0


def parse_specs(desc_html):
    rows = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", desc_html, re.S):
        tds = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
        if len(tds) >= 2:
            k, v = clean(tds[0]), clean(tds[1])
            if k == "Тормоза":
                k = "Гальма"
            if k and v and v != "-" and not re.fullmatch(r"[A-Za-z]+", k):
                rows.append([k, v])
    return rows


def parse_paragraphs(desc_html):
    no_tables = re.sub(r"<table.*?</table>", " ", desc_html, flags=re.S)
    no_frames = re.sub(r"<iframe.*?(</iframe>|>)", " ", no_tables, flags=re.S)
    parts = re.split(r"</p>|<br\s*/?>", no_frames)
    out = [clean(p) for p in parts]
    return [p for p in out if len(p) > 2]


def parse_short(short):
    s = re.sub(r'\S*frameborder=.*', '', short or "")
    s = re.sub(r"<[^>]+>", " ", s)
    s = clean(s)
    cond = None
    m = re.match(r"Стан:\s*(новий|вживаний)\.?\s*", s, re.I)
    if m:
        cond = "new" if m.group(1).lower() == "новий" else "used"
        s = s[m.end():]
    return cond, s.strip()


def wheel_from_name(name):
    n = re.sub(r"(рама|frame)[\s\-–]*\d+([.,]\d)?", " ", name, flags=re.I)
    m = re.search(r'(?<![\d.,])(12|14|16|18|20|24|26|27[.,]5|28|29)(?=["”″\s/]|$)', n)
    if m:
        return m.group(1).replace(",", ".")
    return None


def frame_from(name, specs):
    m = re.search(r'(?:рама|frame)[\s\-–]*([0-9]{2}(?:[.,][0-9])?)\s*["”″]?', name, re.I)
    if m:
        return m.group(1).replace(",", ".") + '"'
    m = re.search(r'(?:рама|frame)[\s\-–]*(XXL|XL|XS|S|M|М|L)\b', name, re.I)
    if m:
        return m.group(1).upper().replace("М", "M")
    m = re.search(r"\b(XXL|XL|XS|S|M|L)\s+(?:[A-Z]{1,2}\d+|Air)\b", name)
    if m:
        return m.group(1)
    for k, v in specs:
        if k == "Рама":
            m = re.search(r'(\d{2}(?:[.,]\d)?)\s*["”″]', v)
            if m:
                return m.group(1).replace(",", ".") + '"'
            m = re.search(r"(\d{2})\s*см", v)
            if m:
                return m.group(1) + " см"
    return None


STOP_BRAND = {"AL", "ST", "MG", "SPACE", "Дитячий", "Електричний", "Підніжка", "Шолом",
              "Крiсло", "Крісло", "Резерв", "Снігокат", "Дитячий", "Велосипед", "Велосипеди",
              "Триколісний", "Біговел", "Самокат", "Тренажер", "Степ", "Електро"}
BRAND_FIX = {"СROSSRIDE": "Crossride", "CROSSRIDE": "Crossride", "Crossbike": "CrossBike",
             "CROSSBIKE": "CrossBike", "ARDIS": "Ardis", "BTtwin": "Btwin", "RockRider": "Rockrider",
             "LEON": "Leon", "DISCOVERY": "Discovery", "FORTE": "Forte", "CORSO": "Corso",
             "Bttwin": "Btwin"}


def brand_from(name):
    n = re.sub(r"^(Велосипед(?:и)?|Дитячий велосипед|Підлітковий велосипед|Електровелосипед|"
               r"Триколісний велосипед|Велосипед алюміній|Велосипед сталь)\s+", "", name, flags=re.I)
    n = re.sub(r"^(алюміній|сталь|AL|ST|MG)\s+", "", n, flags=re.I)
    n = re.sub(r'^\d+(?:[.,]\d)?["”]?\s+', "", n)
    n = re.sub(r"^(AL|ST|MG)\s+", "", n)
    tok = re.split(r"[\s\"«»,]+", n.strip())
    t = tok[0] if tok else ""
    if not t or t in STOP_BRAND or not re.match(r"^[A-Za-zА-Яа-яІіЇїЄє]{2,}", t):
        return None
    if re.search(r"[А-Яа-я]", t):
        return None
    if t == "Royal" and len(tok) > 1 and tok[1].lower() == "baby":
        t = "Royalbaby"
    if t == "Bmx" and len(tok) > 1:
        t = tok[1]
    t = BRAND_FIX.get(t, t)
    if t.isupper() and len(t) > 3:
        t = t.capitalize()
    return t


products = []
for slug, base in idx.items():
    d = det.get(slug, {})
    cats = base["cats"]
    ptype = next((c for c in TYPE_ORDER if c in cats), None)
    name = clean(d.get("name") or base["name"])
    # the model name is more reliable than the (sometimes mis-assigned) wheel category
    cat_wheel = next((WHEEL_CATS[c] for c in cats if c in WHEEL_CATS), None)
    wheel = wheel_from_name(name) or cat_wheel
    if cat_wheel and re.search(r"\d+V/", name):  # e-bike names list frame size & battery, not wheels
        wheel = cat_wheel
    if not ptype:
        ptype = "dorozhni-velosypedy" if wheel == "28" else "girski-velosypedy"
    specs = parse_specs(d.get("desc_html", ""))
    paras = parse_paragraphs(d.get("desc_html", ""))
    cond, note = parse_short(d.get("short", ""))
    imgs = d.get("images") or []
    if not imgs and base.get("thumb"):
        full = base["thumb"].replace("/resized/", "/").replace("_268x268", "")
        imgs = [full]
    # primary url category: the type category
    url_cat = ptype
    sid = re.sub(r"-+", "-", re.sub(r"%[0-9A-Fa-f]{2}", "", slug)).strip("-")
    products.append({
        "id": sid,
        "url": f"{url_cat}/{sid}/",
        "name": name,
        "price": price_int(d.get("price") or base.get("price")),
        "type": ptype,
        "bike": ptype not in NON_BIKE,
        "cats": cats,
        "wheel": wheel if ptype not in NON_BIKE else None,
        "cond": cond,
        "note": note,
        "frame": frame_from(name, specs) if ptype not in NON_BIKE else None,
        "brand": brand_from(name) if ptype not in NON_BIKE else None,
        "hub": "velo-na-planetartsi" in cats,
        "specs": specs,
        "text": paras,
        "images": imgs,
        "thumb": base.get("thumb"),
        "orig_url": base["url"],
    })

brands = Counter(p["brand"] for p in products if p["brand"])
for p in products:
    if p["brand"] and brands[p["brand"]] < 2:
        p["brand_rare"] = True

products.sort(key=lambda p: p["price"])
(ROOT / "src" / "data" / "products.json").write_text(json.dumps(products, ensure_ascii=False, indent=1))

print(len(products), "products")
print(Counter(p["type"] for p in products))
print(Counter(p["wheel"] for p in products))
print(Counter(p["cond"] for p in products))
print(Counter(p["frame"] for p in products).most_common(30))
print(brands.most_common(40))
print("no image:", [p["name"] for p in products if not p["images"]])
