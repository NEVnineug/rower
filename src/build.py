#!/usr/bin/env python3
"""Static site generator for the Rower.in.ua redesign.

    python3 src/build.py            # builds into ./docs (GitHub Pages ready)

All internal links are relative, so the output works from a domain root
(https://rower.in.ua/) or from a sub-path (https://<user>.github.io/rower/).
"""
import html
import os
import json
import math
import re
import shutil
from collections import Counter, OrderedDict
from datetime import date
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape
from markupsafe import Markup

SRC = Path(__file__).resolve().parent
ROOT = SRC.parent
OUT = ROOT / "docs"
STATIC = SRC / "static"

# --------------------------------------------------------------------------
# Site facts — every value below is taken from the current rower.in.ua
# --------------------------------------------------------------------------
SITE = {
    "name": "Rower.in.ua",
    "tagline": "Інтернет-магазин велосипедів",
    "url": "https://rower.in.ua/",           # canonical domain
    "img_base": "https://rower.in.ua",       # product gallery photos are served from the shop's server
    "phone": "096-74-08-181",
    "phone_href": "tel:+380967408181",
    "phone_intl": "380967408181",
    "phone2": "063-07-63-772",               # wholesale page
    "phone2_href": "tel:+380630763772",
    "phone_hours": "з 10:00 до 22:00 без вихідних",
    "email": "info@rower.in.ua",
    "facebook": "https://www.facebook.com/velosypedy",
    "instagram": "https://www.instagram.com/rower.in.ua",
    "viber": "viber://chat?number=%2B380967408181",
    # Telegram / WhatsApp buttons existed on the old product page but were hidden.
    # Turn them on here once the number is confirmed in those messengers.
    "telegram": "",   # e.g. "https://t.me/+380967408181"
    "whatsapp": "",   # e.g. "https://wa.me/380967408181"
    "stores": [
        {
            "tag": "Веломагазин · Львів",
            "title": "Львів, вул. Зелена, 253",
            "map": "https://g.co/kgs/TkbUfqu",
            "locality": "Львів", "street": "вул. Зелена, 253", "region": "Львівська обл.",
        },
        {
            "tag": "Веломагазин, склад і сервіс · Куликів",
            "title": "смт Куликів, вул. Львівська, 20",
            "note": "Львівська обл., Львівський р-н. Тут же — сервісний центр і самовивіз зі знижкою.",
            "map": "https://g.co/kgs/b5Avr2",
            "locality": "Куликів", "street": "вул. Львівська, 20", "region": "Львівська обл.",
        },
    ],
    "store_hours": [("Понеділок – субота", "10:00 – 19:00"), ("Неділя", "10:00 – 17:00")],
    "gtm": "",  # original container: GTM-TBD7QW7J — enable on the production domain only
}

# frame size table (from the original FAQ / product pages)
SIZE_TABLE = [
    (13, "130–145", "33", "XS"), (14, "135–155", "35,6", "XS"), (15, "145–160", "38,1", "S"),
    (16, "150–165", "40,6", "S"), (17, "156–170", "43,2", "M"), (18, "165–178", "45,7", "M"),
    (19, "170–180", "48,3", "L"), (20, "178–185", "50,8", "L"), (21, "180–190", "53,3", "XL"),
    (22, "185–195", "55,9", "XL"), (23, "190–200", "58,4", "XXL"), (24, "195–210", "61", "XXL"),
]

CITIES = OrderedDict([
    ("lviv", "Львів"), ("kiev", "Київ"), ("kharkov", "Харків"), ("odessa", "Одеса"),
    ("dnepropetrovsk", "Дніпро"), ("zaporozhe", "Запоріжжя"), ("vinnitsa", "Вінниця"),
    ("ternopil", "Тернопіль"), ("lutsk", "Луцьк"), ("rivne", "Рівне"),
    ("ivano-frankivsk", "Івано-Франківськ"), ("khmelnitsk", "Хмельницький"), ("zhitomir", "Житомир"),
    ("poltava", "Полтава"), ("sumy", "Суми"), ("chernigov", "Чернігів"), ("nikolaev", "Миколаїв"),
    ("kremenchug", "Кременчук"), ("krivoj-rog", "Кривий Ріг"), ("kirovograd", "Кропивницький"),
])

# Categories: slug -> meta. "match" says how products are selected (original category membership).
CATS = OrderedDict()


def cat(slug, **kw):
    CATS[slug] = dict(slug=slug, **kw)


cat("velosypedy-bu", nav="Усі велосипеди", h1="Велосипеди з Європи — нові та вживані", kind="all",
    lead="Усі велосипеди в наявності: вживані з Німеччини та Європи і нові моделі. Кожен перед продажем проходить обслуговування та налаштування майстром.",
    title="Купити велосипед бу та новий з Європи — каталог з цінами")
cat("girski-velosypedy", nav="Гірські", h1="Гірські велосипеди", kind="type",
    lead="Для лісу, бездоріжжя і наших доріг: хардтейли з амортизаційною вилкою та двопідвіси. Вживані з Європи й нові.",
    blurb="Ліс, бездоріжжя, місто", title="Гірські велосипеди бу та нові — купити з доставкою по Україні")
cat("dorozhni-velosypedy", nav="Дорожні та міські", h1="Дорожні й міські велосипеди", kind="type",
    lead="Комфортні велосипеди для міста, роботи й прогулянок: багажник, крила, зручна посадка. Більшість — з Німеччини та Нідерландів.",
    blurb="Місто, робота, прогулянки", title="Міські та дорожні велосипеди з Німеччини — купити в Україні")
cat("dityachi-velosypedy", nav="Дитячі та підліткові", h1="Дитячі та підліткові велосипеди", kind="type",
    lead="Від перших 12″ до підліткових 24–26″. Допоможемо підібрати розмір під зріст дитини.",
    blurb="12″ – 26″, під зріст дитини", title="Дитячі та підліткові велосипеди — купити недорого")
cat("velo-na-planetartsi", nav="На планетарці", h1="Велосипеди з планетарною втулкою", kind="feature",
    lead="Передачі сховані у втулці заднього колеса: перемикання навіть на місці, мінімум догляду. Найчастіше — Shimano Nexus 7/8.",
    blurb="Shimano Nexus — мінімум догляду", title="Велосипеди на планетарній втулці Shimano Nexus — купити")
cat("elektro-velosipedi", nav="Електровелосипеди", h1="Електровелосипеди та електронабори", kind="type",
    lead="Електровелосипеди та набори для переобладнання звичайного велосипеда.",
    blurb="Електровелосипеди та набори", title="Електровелосипеди та електронабори — купити в Україні")
cat("skladni-velosypedy", nav="Складні", h1="Складні велосипеди", kind="type",
    lead="Компактні велосипеди, які поміщаються в багажник авто та громадський транспорт.",
    title="Складні велосипеди — купити новий чи бу")
cat("fet-bajk", nav="Фетбайки", h1="Фетбайки", kind="type", lead="Велосипеди на широких шинах для снігу, піску й бездоріжжя.",
    title="Фетбайк — купити велосипед на широких колесах")
cat("velosipedi-bmx", nav="BMX", h1="Велосипеди BMX", kind="type", lead="Компактні міцні BMX для трюків і катання у місті.",
    title="Велосипеди BMX — купити бу та нові")
cat("trikolisni-velosypedy", nav="Триколісні", h1="Триколісні велосипеди", kind="type",
    lead="Стійкі триколісні моделі: на них легко навчитися їздити, бо не треба тримати рівновагу.",
    title="Триколісні велосипеди — купити")
cat("veloaksesuari", nav="Аксесуари", h1="Велоаксесуари", kind="other", lead="Дитячі крісла, шоломи, підніжки та інше. Більше аксесуарів — у наших магазинах.",
    title="Велоаксесуари — дитячі крісла, шоломи, підніжки")
cat("trenazheri-stepper", nav="Тренажери", h1="Тренажери степпер", kind="other",
    lead="Компактні степпери з Німеччини для тренувань удома.", title="Тренажер степпер з Німеччини — купити")
cat("zimovi-tovari", nav="Зимові товари", h1="Зимові товари", kind="other", lead="Снігокати та інші зимові товари для дітей.",
    title="Снігокати — зимові товари для дітей")
for w, label, lead in [
    ("20", "20", "Дитячі та підліткові велосипеди на 20″ колесах — орієнтовно для зросту 120–140 см."),
    ("24", "24", "Підліткові велосипеди на 24″ колесах."),
    ("26", "26", "Класичний розмір гірських і міських велосипедів."),
    ("27-5", "27.5", "Сучасний стандарт гірських велосипедів: баланс накату й маневреності."),
    ("28", "28", "Дорожні, міські та туристичні велосипеди — найкращий накат на асфальті."),
    ("29", "29", "Найнери: великі колеса легше долають перешкоди й тримають швидкість."),
]:
    cat(f"velosipedi-na-{w}-kolesakh", nav=f"{label}″", h1=f"Велосипеди на {label}″ колесах", kind="wheel", wheel=label,
        lead=lead, title=f"Велосипеди на {label}\" колесах — купити з доставкою по Україні")

TYPE_NAMES = {
    "girski-velosypedy": "Гірський", "dorozhni-velosypedy": "Дорожній", "dityachi-velosypedy": "Дитячий",
    "elektro-velosipedi": "Електро", "skladni-velosypedy": "Складний", "fet-bajk": "Фетбайк",
    "velosipedi-bmx": "BMX", "trikolisni-velosypedy": "Триколісний", "veloaksesuari": "Аксесуар",
    "trenazheri-stepper": "Тренажер", "zimovi-tovari": "Зимові товари",
}

# Real customer quotes (verbatim, shortened with “…”) from the screenshots on /vidguki
QUOTES = [
    ("Роман У.", "Дуже вдячний ровером та обслуговуванням. Надійшов через день, отримав, сів і поїхав… ціна-якість відповідає, все як на фото."),
    ("Ліля К.", "Дякуєм за велосипед, мені сподобався, я пів дня вже катаюсь з друзями, моїм батькам теж сподобався. Ціна хороша і доставка швидка, дуже вам дякую!"),
    ("Юля Ш.", "Дякую за класний велосипед! Доставка і справді дуже оперативна! Чудовий продавець!!! Дякую за консультацію."),
    ("Оля П.", "Дякую за велосипед! Залишилась дуже задоволеною як велосипедом так і доставкою. Рекомендую."),
    ("Ангеліна Г.", "Покупкою задоволені, все якісно, велосипед без пошкоджень. Рекомендую."),
    ("Даша М.", "Дякуємо! Дуже чудовий велосипед придбали!!! Доставка оперативна! Все влаштовує!"),
]

# --------------------------------------------------------------------------
# Data
# --------------------------------------------------------------------------
products = json.loads((SRC / "data" / "products.json").read_text())
raw_cats = json.loads((SRC / "data" / "raw" / "cats.json").read_text())
brand_icons = json.loads((SRC / "data" / "brand_icons.json").read_text())


def fmt_price(n):
    return f"{n:,}".replace(",", "\u202f")


def img_date(p):
    for src in (p["images"][:1] + [p.get("thumb") or ""]):
        m = re.search(r"/(?:IMG_)?(20\d{6})_", src or "")
        if m:
            return int(m.group(1))
    return 0


def thumb_of(path):
    m = re.match(r"(.*/product/)([^/]+)\.(\w+)$", path)
    if not m:
        return path
    return f"{m.group(1)}resized/{m.group(2)}_268x268.{m.group(3)}"


for p in products:
    p["date"] = img_date(p)
    p["img"] = f"img/p/{p['id']}.webp"
    p["price_fmt"] = fmt_price(p["price"])
    chips = []
    if p.get("wheel"):
        chips.append(f"{p['wheel']}″")
    if p.get("frame"):
        f = p["frame"].replace('"', "″")
        chips.append(f"Рама {f}")
    if p.get("hub"):
        chips.append("Планетарка")
    elif p["type"] in TYPE_NAMES and p["type"] not in ("dityachi-velosypedy",):
        chips.append(TYPE_NAMES[p["type"]])
    p["chips"] = chips[:3]
    p["gallery"] = [{"full": SITE["img_base"] + i, "thumb": SITE["img_base"] + thumb_of(i)} for i in p["images"]]
    if p.get("bike") and p.get("cond") not in ("new", "used"):
        p["cond"] = "new"  # not listed in the original used-bikes category
    p["cond_label"] = {"new": "Новий", "used": "Вживаний"}.get(p["cond"], "")
    p["type_name"] = TYPE_NAMES.get(p["type"], "")

by_id = {p["id"]: p for p in products}
bikes = [p for p in products if p["bike"]]


def in_cat(p, slug):
    c = CATS[slug]
    if c["kind"] == "all":
        return p["bike"]
    if c["kind"] == "wheel":
        return p.get("wheel") == c["wheel"]
    return slug in p["cats"]


for slug, c in CATS.items():
    c["items"] = [p for p in products if in_cat(p, slug)]
    c["count"] = len(c["items"])
    d = raw_cats["desc"].get(slug, {}).get("desc", "")
    c["seo_html"] = sanitize = None
    if d:
        s = re.sub(r"<(/?)h1", r"<\1h2", d)
        s = re.sub(r"\s(style|class|id|align)=\"[^\"]*\"", "", s)
        s = re.sub(r"<(/?)(span|div|font|a)[^>]*>", "", s)
        s = re.sub(r"<img[^>]*>", "", s)
        s = s.replace("&nbsp;", " ")
        s = re.sub(r"<p>\s*</p>", "", s)
        c["seo_html"] = Markup(s.strip())

stats = {
    "bikes": len(bikes),
    "used": sum(1 for p in bikes if p["cond"] == "used"),
    "new": sum(1 for p in bikes if p["cond"] == "new"),
    "min_price": min(p["price"] for p in bikes if p["price"]),
    "brands": sorted({p["brand"] for p in bikes if p["brand"] and not p.get("brand_rare")}),
}
EURO_BRANDS = [b for b in ["Batavus", "Gazelle", "Sparta", "Giant", "Cube", "Trek", "Scott", "Specialized",
                           "Merida", "Focus", "Ghost", "Haibike", "Bergamont", "Conway", "Univega", "Winora",
                           "Kalkhoff", "Raleigh", "Canyon", "Stevens", "Bulls", "Koga", "Union", "Qwic"]
               if any(p["brand"] == b for p in products)]
stats["euro_brands"] = EURO_BRANDS
stats["used_min"] = min((p["price"] for p in bikes if p["cond"] == "used" and p["price"]), default=0)
stats["new_min"] = min((p["price"] for p in bikes if p["cond"] == "new" and p["price"]), default=0)

newest = sorted(bikes, key=lambda p: (p["date"], p["price"]), reverse=True)


def similar(p, n=4):
    def near(lst):
        return sorted(lst, key=lambda q: abs(q["price"] - p["price"]))
    others = [q for q in products if q["id"] != p["id"] and q.get("bike") == p.get("bike")]
    same_t = [q for q in others if q["type"] == p["type"]]
    same_tw = [q for q in same_t if q.get("wheel") == p.get("wheel")]
    out = near(same_tw if len(same_tw) >= n else same_t)[:n]
    if len(out) < n:  # top up with same wheel size, then nearest price
        seen = {q["id"] for q in out}
        extra = [q for q in others if q["id"] not in seen and q.get("wheel") == p.get("wheel")] or \
                [q for q in others if q["id"] not in seen]
        out += near(extra)[:n - len(out)]
    return out


def cover_for(slug, prefer_used=True):
    items = CATS[slug]["items"]
    cands = sorted(items, key=lambda q: (q["cond"] != "used" if prefer_used else 0, -q["date"]))
    return cands[0]["img"] if cands else "img/shop/hall-1-sm.webp"


# hand-picked covers for the main category tiles (real stock photos)
def pick_cover(slug, name_hint=None):
    for p in CATS[slug]["items"]:
        if name_hint and name_hint.lower() in p["name"].lower():
            return p["img"]
    return cover_for(slug)


# --------------------------------------------------------------------------
# Icons (inline sprite)
# --------------------------------------------------------------------------
ICONS = {
    "phone": '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    "search": '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    "menu": '<path d="M4 7h16M4 12h16M4 17h16"/>',
    "close": '<path d="M6 6l12 12M18 6 6 18"/>',
    "arrow": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    "arrow-up-right": '<path d="M7 17 17 7M8 7h9v9"/>',
    "chev": '<path d="m6 9 6 6 6-6"/>',
    "chev-l": '<path d="m15 18-6-6 6-6"/>',
    "chev-r": '<path d="m9 18 6-6-6-6"/>',
    "check": '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "truck": '<path d="M3 6h11v10H3zM14 9h4l3 3.5V16h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
    "shield": '<path d="M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6z"/><path d="m8.8 12 2.2 2.2 4.4-4.4"/>',
    "wallet": '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16" height="11" rx="2"/><path d="M16 13.5h.01"/>',
    "wrench": '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 0-2-2z" transform="translate(-2 -1)"/>',
    "tag": '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/>',
    "store": '<path d="M4 10v10h16V10M3 6l2-3h14l2 3v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/><path d="M10 20v-5h4v5"/>',
    "pin": '<path d="M12 21s-7-6-7-11.5A7 7 0 0 1 19 9.5C19 15 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    "box": '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
    "star": '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    "ruler": '<path d="m3 17 14-14 4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
    "bike": '<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5 9 9h7l2.5 7.5M9 9l3.5 7.5h-7M15 6h2.5"/>',
    "users": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
    "percent": '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
    "mail": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
    "filter": '<path d="M4 6h16M7 12h10M10 18h4"/>',
    "info": '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    "camera": '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    "card": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
    "repeat": '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
    "zoom": '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/>',
    "sparkle": '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    "chat": '<path d="M4 5h16v11H9l-5 4z"/>',
    "copy": '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
}


def sprite():
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">']
    for k, v in ICONS.items():
        parts.append(f'<symbol id="i-{k}" viewBox="0 0 24 24">{v}</symbol>')
    for k, d in brand_icons.items():
        parts.append(f'<symbol id="b-{k}" viewBox="0 0 24 24"><path d="{d}"/></symbol>')
    parts.append("</svg>")
    return Markup("".join(parts))


def wheel_svg(size=120, spokes=24, stroke=None, cls="", style=""):
    """Spoked wheel — the 'O' of the Rower logo, reused as a graphic motif."""
    r = 50
    lines = []
    for i in range(spokes):
        a = 2 * math.pi * i / spokes
        lines.append(f"M50 50L{50 + 44 * math.cos(a):.2f} {50 + 44 * math.sin(a):.2f}")
    return Markup(
        f'<svg class="{cls}" style="{style}" viewBox="0 0 100 100" width="{size}" height="{size}" fill="none" stroke="currentColor" aria-hidden="true">'
        f'<circle cx="50" cy="50" r="{r - 3}" stroke-width="{stroke or 4}"/>'
        f'<circle cx="50" cy="50" r="{r - 8}" stroke-width="1" opacity=".5"/>'
        f'<path d="{" ".join(lines)}" stroke-width=".7"/><circle cx="50" cy="50" r="4.5" fill="currentColor" stroke="none"/></svg>')


# --------------------------------------------------------------------------
# Rendering
# --------------------------------------------------------------------------
env = Environment(loader=FileSystemLoader(SRC / "templates"), autoescape=select_autoescape(["html"]),
                  trim_blocks=True, lstrip_blocks=True)
env.globals.update(SITE=SITE, CATS=CATS, stats=stats, wheel_svg=wheel_svg, CITIES=CITIES,
                   SIZE_TABLE=SIZE_TABLE, TYPE_NAMES=TYPE_NAMES, year=date.today().year, fmt_price=fmt_price)
env.filters["price"] = fmt_price
env.filters["json"] = lambda o: Markup(json.dumps(o, ensure_ascii=False).replace("</", "<\\/"))

PAGES = []  # for sitemap


def render(template, path, depth=None, **ctx):
    """path: output dir relative to OUT ('' for home). Writes path/index.html."""
    depth = 0 if path == "" else path.strip("/").count("/") + 1
    root = "./" if depth == 0 else "../" * depth
    page_url = SITE["url"] + (path.strip("/") + "/" if path else "")
    ctx.setdefault("canonical", page_url)
    html_out = env.get_template(template).render(root=root, path=path, sprite=sprite(), **ctx)
    html_out = re.sub(r"\n\s*\n+", "\n", html_out)
    dest = OUT / path / "index.html" if path else OUT / "index.html"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(html_out)
    if not ctx.get("noindex"):
        PAGES.append(page_url)


def catalog_json():
    type_keys = list(TYPE_NAMES.keys())
    cat_keys = list(CATS.keys())
    rows = []
    for p in products:
        rows.append({
            "i": p["id"], "u": p["url"], "n": p["name"], "p": p["price"],
            "t": type_keys.index(p["type"]), "w": p.get("wheel") or "", "c": {"new": 1, "used": 2}.get(p["cond"], 0),
            "f": (p.get("frame") or "").replace('"', "″"), "b": p.get("brand") or "", "h": 1 if p["hub"] else 0,
            "d": p["date"], "k": [cat_keys.index(c) for c in p["cats"] if c in CATS], "x": p["chips"],
            "bk": 1 if p["bike"] else 0,
        })
    return {"types": [[k, TYPE_NAMES[k]] for k in type_keys], "cats": cat_keys, "items": rows}


def build():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    # static assets
    shutil.copytree(STATIC, OUT / "assets")
    (OUT / "assets" / "data").mkdir(exist_ok=True)
    (OUT / "assets" / "data" / "catalog.json").write_text(json.dumps(catalog_json(), ensure_ascii=False, separators=(",", ":")))
    (OUT / ".nojekyll").write_text("")

    main_cats = ["girski-velosypedy", "dorozhni-velosypedy", "dityachi-velosypedy", "velo-na-planetartsi", "elektro-velosipedi"]
    tiles = []
    hints = {"girski-velosypedy": "Cube", "dorozhni-velosypedy": "Gazelle", "dityachi-velosypedy": "Royal",
             "velo-na-planetartsi": "Batavus", "elektro-velosipedi": "Flyer"}
    for s in main_cats:
        tiles.append(dict(CATS[s], cover=pick_cover(s, hints.get(s))))
    minor = [CATS[s] for s in ["skladni-velosypedy", "fet-bajk", "velosipedi-bmx", "trikolisni-velosypedy",
                               "veloaksesuari", "trenazheri-stepper", "zimovi-tovari"] if CATS[s]["count"]]
    wheel_cats = [c for c in CATS.values() if c["kind"] == "wheel"]
    guide_cards = [
        dict(tag="Хардтейл", title="Гірський з амортизаційною вилкою",
             text="Золота середина і найпопулярніший вибір: і по лісу, і по місту. З нашими дорогами амортизаційна вилка стане у пригоді.",
             cat="girski-velosypedy", img=pick_cover("girski-velosypedy", "Cube")),
        dict(tag="Двопідвіс", title="Гірський з двома амортизаторами",
             text="Найкраще підходить для поїздок по бездоріжжю та природі.",
             cat="girski-velosypedy", img=pick_cover("girski-velosypedy", "Ghost")),
        dict(tag="Дорожній", title="Міський і туристичний",
             text="Переважно без амортизаторів, кілька передач — для рівних доріг міста, роботи й прогулянок.",
             cat="dorozhni-velosypedy", img=pick_cover("dorozhni-velosypedy", "Gazelle")),
        dict(tag="Рігід", title="Жорсткий, без амортизаторів",
             text="Схожий на гірський, але без амортизаторів: для траси й міста. Для бездоріжжя — затвердий.",
             cat="velosypedy-bu", img=pick_cover("girski-velosypedy", "Specialized")),
    ]

    # ---------------- home
    render("home.html", "", title="Велосипеди з Німеччини купити недорого — веломагазин Rower.in.ua",
           description=f"Купити велосипед з Німеччини та Європи: {stats['bikes']} нових і вживаних велосипедів у наявності. Відрегульовані майстром, гарантія 90 днів, доставка Новою поштою, оплата при отриманні. Магазини у Львові та Куликові.",
           tiles=tiles, minor=minor, wheel_cats=wheel_cats, newest=newest[:8], guide=guide_cards, quotes=QUOTES,
           page="home")

    # ---------------- catalog + categories
    for slug, c in CATS.items():
        items = sorted(c["items"], key=lambda p: (-p["date"], p["price"])) if c["kind"] != "all" else sorted(c["items"], key=lambda p: (-p["date"], p["price"]))
        siblings = [CATS[s] for s in CATS if CATS[s]["kind"] == c["kind"] and CATS[s]["count"]] if c["kind"] in ("type", "wheel") else []
        if c["kind"] == "feature":
            siblings = []
        render("catalog.html", slug, title=f"{c['title']} | Rower.in.ua",
               description=f"{c['h1']}: {c['count']} шт. в наявності, ціни від {fmt_price(min([p['price'] for p in c['items']] or [0]))} грн. {c['lead']} Доставка по Україні, оплата при отриманні.",
               c=c, first=items[:24], total=c["count"], siblings=siblings, page="catalog")
    # search page
    render("catalog.html", "poshuk", title="Пошук велосипедів | Rower.in.ua", description="Пошук по каталогу велосипедів Rower.in.ua",
           c=dict(slug="poshuk", nav="Пошук", h1="Пошук по каталогу", kind="search", lead="Введіть модель, бренд або розмір колеса.", count=len(products), seo_html=None),
           first=newest[:24], total=len(products), siblings=[], page="catalog", noindex=True)
    # parts (no products published — true to original)
    render("page_parts.html", "velozapchastini", title="Велозапчастини та ремонт велосипедів | Rower.in.ua",
           description="Запчастини, аксесуари та ремонт велосипедів у веломагазинах Rower.in.ua у Львові та Куликові.", page="parts")

    # ---------------- products
    for p in products:
        catm = CATS[p["type"]]
        render("product.html", p["url"].strip("/"),
               title=f"{p['name']} — купити за {p['price_fmt']} грн | Rower.in.ua",
               description=f"{p['name']}. {('Стан: ' + p['cond_label'].lower() + '. ') if p['cond_label'] else ''}Ціна {p['price_fmt']} грн, в наявності. Доставка по Україні Новою поштою, оплата при отриманні, гарантія 90 днів.",
               p=p, catm=catm, similar=similar(p), og_image=SITE["img_base"] + p["images"][0] if p["images"] else None,
               page="product")

    # ---------------- info pages
    info = [
        ("dostavka-ta-oplata", "page_delivery.html", "Доставка та оплата велосипедів по Україні",
         "Доставка велосипедів Новою поштою в коробці — коробку оплачуємо ми. Вартість доставки 300–1200 грн. Оплата на картку або при отриманні після завдатку. Самовивіз зі знижкою."),
        ("garantijne-obslugovuvannya", "page_warranty.html", "Гарантія 90 днів, повернення та обмін",
         "Гарантія на велосипеди 90 днів з дня покупки. Сервісний центр у смт Куликів. Умови гарантії, повернення та обміну."),
        ("aktsiji-na-velosipedi", "page_promo.html", "Акції та знижки на велосипеди",
         "Знижка до 1000 грн при покупці двох і більше велосипедів та до 300 грн при самовивозі зі складу в Куликові."),
        ("vidguki", "page_reviews.html", "Відгуки покупців", "Реальні відгуки покупців веломагазину Rower.in.ua."),
        ("kontakty", "page_contacts.html", "Контакти — веломагазини у Львові та Куликові",
         "Телефон 096-74-08-181. Веломагазини: Львів, вул. Зелена 253; смт Куликів, вул. Львівська 20. Пн–Сб 10:00–19:00, Нд 10:00–17:00."),
        ("optovi-prodazhi", "page_wholesale.html", "Оптові продажі бу велосипедів з Європи",
         "Продаж бу велосипедів з Європи та Німеччини оптом. Асортимент на сайті, поповнення щонеділі ввечері."),
        ("faq", "page_guide.html", "Як обрати велосипед",
         "Як обрати велосипед: гірський, дорожній чи хардтейл. Таблиця ростовок — розмір рами під ваш зріст. Калькулятор розміру."),
        ("politika-konfidentsijnosti-noindex", "page_privacy.html", "Політика конфіденційності", "Політика конфіденційності Rower.in.ua"),
        ("pogodzhennya-koristuvachiv-noindex", "page_terms.html", "Погодження користувачів: гарантія, повернення та обмін", "Умови гарантії, повернення та обміну Rower.in.ua"),
    ]
    for slug, tpl, title, desc in info:
        render(tpl, slug, title=f"{title} | Rower.in.ua", description=desc, page=slug, h1=title,
               noindex=slug.endswith("noindex"), guide=guide_cards, newest=newest[:4], quotes=QUOTES)
    # old FAQ sub-page → guide (same content)
    render("page_guide.html", "yak-vibrati-velosiped-po-rostu", title="Як вибрати велосипед по росту — таблиця ростовок | Rower.in.ua",
           description="Підбір велосипеда по росту: таблиця розмірів рами в дюймах, сантиметрах та умовних одиницях, калькулятор.",
           page="faq", h1="Як вибрати велосипед по росту", guide=guide_cards, canonical=SITE["url"] + "faq/")

    # ---------------- city pages + brand
    for slug, city in CITIES.items():
        render("page_city.html", slug, title=f"Велосипеди з Німеччини бу та нові — {city} | Rower.in.ua",
               description=f"Купити велосипед з Німеччини з доставкою: {city}. {stats['bikes']} велосипедів у наявності, доставка Новою поштою, оплата при отриманні, гарантія 90 днів.",
               city=city, slug=slug, newest=newest[:8], tiles=tiles, page="city")
    giant = [p for p in products if p.get("brand") == "Giant"]
    render("page_brand.html", "velosypedy-giant", title="Велосипеди Giant — купити в Україні | Rower.in.ua",
           description="Велосипеди Giant бу та нові з доставкою по Україні. Оплата при отриманні, гарантія 90 днів.",
           items=giant, page="brand")

    # ---------------- 404, robots, sitemap
    env.get_template("404.html")
    base_path = os.environ.get("BASE_PATH", "/rower/")  # GitHub Pages project path; use "/" on own domain
    html404 = env.get_template("404.html").render(root=base_path, path="404", sprite=sprite(),
                                                  title="Сторінку не знайдено | Rower.in.ua", description="", page="404",
                                                  canonical=SITE["url"], noindex=True, newest=newest[:4])
    (OUT / "404.html").write_text(html404)
    (OUT / "robots.txt").write_text(f"User-agent: *\nDisallow: /poshuk/\nSitemap: {SITE['url']}sitemap.xml\n")
    today = date.today().isoformat()
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u in PAGES:
        sm.append(f"<url><loc>{html.escape(u)}</loc><lastmod>{today}</lastmod></url>")
    sm.append("</urlset>")
    (OUT / "sitemap.xml").write_text("\n".join(sm))
    print(f"built {len(PAGES)} indexable pages, {len(products)} products -> {OUT}")


if __name__ == "__main__":
    build()
