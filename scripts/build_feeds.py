"""Build sitemap.xml, feed.xml, article SEO meta, normalized titles, and stock links from data/research.json.

Run after scripts/build_content_index.py. The script is idempotent: article heads
get a marked <!-- seo:start --> ... <!-- seo:end --> block that is replaced on
each run, titles are normalized with readable dates, and stock codes in table
first cells link to ../stock.html?symbol=<SYMBOL>.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from email.utils import format_datetime
from html import escape
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
SITE_URL = "https://lemonhouse.app"
SITE_NAME = "Lemon 美股手记"
SITE_DESC = "每周美股预测、AI 科技股复盘、支撑压力位与市场数据看板。公众号「东左耳清濛」网页归档。"
OG_IMAGE = f"{SITE_URL}/market-vlog-hero.png"
STATIC_PAGES = [
    ("", "daily", "1.0"),
    ("archive.html", "daily", "0.8"),
    ("simulator.html", "monthly", "0.8"),
    ("about.html", "monthly", "0.6"),
]
MIN_SITEMAP_SYMBOL_ARTICLES = 3
SEO_BLOCK = re.compile(r"\n?\s*<!-- seo:start -->.*?<!-- seo:end -->", re.S)
TABLE_FIRST_CELL_SYMBOL = re.compile(
    r"(<tr(?:\s[^>]*)?>\s*<(?:td|th)(?:\s[^>]*)?>\s*)(<strong>)([A-Z][A-Z0-9.-]*)(</strong>)"
)


def load_index() -> dict:
    return json.loads((ROOT / "data" / "research.json").read_text(encoding="utf-8"))


def load_articles(data: dict | None = None) -> list[dict]:
    payload = data if data is not None else load_index()
    return sorted(payload.get("articles", []), key=lambda a: a.get("date", ""), reverse=True)


def attr(value: str) -> str:
    return escape(value or "", quote=True)


def sitemap_symbols(data: dict) -> list[dict]:
    featured = set(data.get("featuredSymbols", []))
    selected = [
        item
        for item in data.get("symbols", [])
        if item.get("symbol")
        and item.get("symbol") != "SPX"
        and (item.get("articleCount", 0) >= MIN_SITEMAP_SYMBOL_ARTICLES or item.get("symbol") in featured)
    ]
    return sorted(selected, key=lambda item: (-item.get("articleCount", 0), item["symbol"]))


def build_sitemap(articles: list[dict], data: dict | None = None) -> str:
    latest = articles[0]["date"] if articles else datetime.now(timezone.utc).date().isoformat()
    rows = [
        f"  <url><loc>{SITE_URL}/{path}</loc><lastmod>{latest}</lastmod><changefreq>{freq}</changefreq><priority>{prio}</priority></url>"
        for path, freq, prio in STATIC_PAGES
    ]
    if data:
        symbol_lastmod: dict[str, str] = {}
        for article in articles:
            for symbol in article.get("symbols", []):
                symbol_lastmod.setdefault(symbol, article["date"])
        for item in sitemap_symbols(data):
            symbol = item["symbol"]
            lastmod = symbol_lastmod.get(symbol, latest)
            loc = f"{SITE_URL}/stock.html?symbol={quote(symbol, safe='')}"
            rows.append(
                f"  <url><loc>{loc}</loc><lastmod>{lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.6</priority></url>"
            )
    rows += [
        f"  <url><loc>{SITE_URL}/{a['url']}</loc><lastmod>{a['date']}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>"
        for a in articles
    ]
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(rows) + "\n</urlset>\n"


def rfc822(date: str) -> str:
    return format_datetime(datetime.fromisoformat(date).replace(hour=8, tzinfo=timezone.utc))


def build_feed(articles: list[dict]) -> str:
    items = []
    for a in articles[:30]:
        link = f"{SITE_URL}/{a['url']}"
        categories = "".join(f"<category>{escape(t)}</category>" for t in a.get("tags", []))
        items.append(
            "    <item>"
            f"<title>{escape(a['title'])}</title>"
            f"<link>{link}</link><guid isPermaLink=\"true\">{link}</guid>"
            f"<pubDate>{rfc822(a['date'])}</pubDate>"
            f"<description>{escape(a.get('description', ''))}</description>{categories}"
            "</item>"
        )
    build_date = rfc822(articles[0]["date"]) if articles else format_datetime(datetime.now(timezone.utc))
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n'
        f"    <title>{SITE_NAME}</title>\n    <link>{SITE_URL}/</link>\n"
        f"    <description>{escape(SITE_DESC)}</description>\n    <language>zh-CN</language>\n"
        f"    <lastBuildDate>{build_date}</lastBuildDate>\n"
        f'    <atom:link href="{SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />\n'
        + "\n".join(items)
        + "\n  </channel>\n</rss>\n"
    )


def seo_block(a: dict) -> str:
    url = f"{SITE_URL}/{a['url']}"
    title = a["title"]
    desc = a.get("description", "")
    ld = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": title,
        "description": desc,
        "datePublished": a["date"],
        "dateModified": a["date"],
        "inLanguage": "zh-CN",
        "url": url,
        "mainEntityOfPage": url,
        "image": OG_IMAGE,
        "keywords": ", ".join(a.get("tags", []) + a.get("symbols", [])),
        "author": {"@type": "Person", "name": "Lemon 清濛 · 东左耳清濛"},
        "publisher": {"@type": "Organization", "name": SITE_NAME, "logo": {"@type": "ImageObject", "url": f"{SITE_URL}/lemon.png"}},
    }
    lines = [
        "<!-- seo:start -->",
        f'<link rel="canonical" href="{url}" />',
        '<link rel="icon" type="image/png" href="../lemon-icon.png" />',
        f'<link rel="alternate" type="application/rss+xml" title="{SITE_NAME} RSS" href="{SITE_URL}/feed.xml" />',
        '<meta name="theme-color" content="#070b12" />',
        '<meta property="og:type" content="article" />',
        f'<meta property="og:site_name" content="{SITE_NAME}" />',
        '<meta property="og:locale" content="zh_CN" />',
        f'<meta property="og:url" content="{url}" />',
        f'<meta property="og:title" content="{attr(title)}" />',
        f'<meta property="og:description" content="{attr(desc)}" />',
        f'<meta property="og:image" content="{OG_IMAGE}" />',
        f'<meta property="article:published_time" content="{a["date"]}" />',
        '<meta name="twitter:card" content="summary_large_image" />',
        f'<meta name="twitter:title" content="{attr(title)}" />',
        f'<meta name="twitter:description" content="{attr(desc)}" />',
        f'<meta name="twitter:image" content="{OG_IMAGE}" />',
        '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("</", "<\\/") + "</script>",
        "<!-- seo:end -->",
    ]
    return "\n" + "\n".join("  " + line for line in lines)


def link_table_symbols(html: str, known_symbols: set[str]) -> str:
    def repl(match: re.Match[str]) -> str:
        prefix, open_strong, symbol, close_strong = match.groups()
        if symbol not in known_symbols or symbol == "SPX":
            return match.group(0)
        href = f"../stock.html?symbol={quote(symbol, safe='')}"
        return f'{prefix}<a class="symbol-link" href="{href}">{open_strong}{symbol}{close_strong}</a>'

    return TABLE_FIRST_CELL_SYMBOL.sub(repl, html)


def inject_article_meta(articles: list[dict], known_symbols: set[str] | None = None) -> int:
    changed = 0
    symbols = known_symbols or set()
    for a in articles:
        path = ROOT / a["url"]
        if not path.exists():
            continue
        html = path.read_text(encoding="utf-8")
        cleaned = SEO_BLOCK.sub("", html)
        normalized_title = f"<title>{escape(a['title'])}（{a['date']}） | {SITE_NAME}</title>"
        updated = re.sub(
            r"<title>.*?</title>",
            lambda _m: normalized_title + seo_block(a),
            cleaned,
            count=1,
            flags=re.S,
        )
        if symbols:
            updated = link_table_symbols(updated, symbols)
        updated = re.sub(r'href="\.\./index\.html(#[^"]*)?"', lambda m: f'href="/{m.group(1) or ""}"', updated)
        if updated != html:
            path.write_text(updated, encoding="utf-8")
            changed += 1
    return changed


def main() -> None:
    data = load_index()
    articles = load_articles(data)
    known_symbols = {item["symbol"] for item in data.get("symbols", []) if item.get("symbol")}
    (ROOT / "sitemap.xml").write_text(build_sitemap(articles, data), encoding="utf-8")
    (ROOT / "feed.xml").write_text(build_feed(articles), encoding="utf-8")
    changed = inject_article_meta(articles, known_symbols)
    print(f"sitemap.xml + feed.xml: {len(articles)} articles, {len(sitemap_symbols(data))} core stocks; article files updated: {changed}")


if __name__ == "__main__":
    main()
