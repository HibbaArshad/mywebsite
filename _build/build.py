#!/usr/bin/env python3
"""Builds the website: wraps every page in _build/pages with _build/layout.html.

Usage:  python3 _build/build.py        (Python 3.8 or later, nothing to install)

Each page starts with one comment that holds its settings as JSON:
  <!-- {"title": "...", "desc": "...", "scripts": ["calc", "tools"]} -->
Edit the files in _build/pages, never the .html files in the main folder.
"""
import json, re, pathlib
from html import escape

BASE = "https://hibbaarshad.github.io/mywebsite/"
here = pathlib.Path(__file__).resolve().parent
root = here.parent
layout = (here / "layout.html").read_text(encoding="utf-8")
urls = []

def settings_of(name):
    return json.loads(re.match(r"<!-- (\{.*?\}) -->\n", (here / "pages" / name).read_text(encoding="utf-8")).group(1))

def article_cards(group):
    """Cards for a group of articles. A name without a page stops the build, so no link can lead nowhere."""
    out = []
    for name in json.loads((here / "articles.json").read_text(encoding="utf-8"))[group]:
        s = settings_of(name)
        out.append(f'<li><a href="{name}">{escape(s["title"].split(" | ")[0])}</a><span>{escape(s["desc"])}</span></li>')
    return '<ul class="list areas">' + "".join(out) + "</ul>"

for page in sorted((here / "pages").glob("*.html")):
    settings, body = re.match(r"<!-- (\{.*?\}) -->\n(.*)", page.read_text(encoding="utf-8"), re.S).groups()
    s = json.loads(settings)
    url = BASE + ("" if page.name == "index.html" else page.name)
    math = "math" in s
    scripts = ("" if not math else '<script src="vendor/katex/katex.min.js"></script>\n') + "\n".join(f'<script src="js/{n}.js"></script>' for n in [*(["calc"] if s.get("scripts") else []), "site", "motion", *s.get("scripts", []), *(["math"] if math else [])])
    html = layout
    # Mark the current page in the menu; sub-pages mark their parent.
    parent = s.get("parent", page.name)
    html = re.sub(rf'(<a (?:class="cta" )?href="{re.escape(parent)}")(?=>)', r'\1 aria-current="page"', html)
    # Wide tables scroll sideways on phones: make them reachable with the keyboard.
    body = body.replace('<div class="scroll">', '<div class="scroll" role="group" aria-label="Table" tabindex="0">')
    html = re.sub(r'<details>(<summary>(?:(?!</details>).)*aria-current)', r'<details class="here">\1', html, flags=re.S)
    # <!-- articles:NAME --> becomes a list of the articles named in _build/articles.json
    body = re.sub(r"<!-- articles:([\w-]+) -->", lambda m: article_cards(m[1]), body)
    head = "\n" + s["head"] if s.get("head") else ""
    if math:
        head = '\n<link rel="stylesheet" href="vendor/katex/katex.min.css">' + head
    values = {"title": escape(s["title"]), "desc": escape(s["desc"]), "url": url, "base": BASE, "type": "article" if page.name.startswith("insight-") else "website", "head": head, "scripts": scripts, "body": body.strip()}
    html = re.sub(r"\{\{(\w+)\}\}", lambda m: values[m[1]], html)
    if page.name == "404.html":
        html = html.replace("<head>", f'<head>\n<base href="{BASE}">', 1).replace(f'<link rel="canonical" href="{url}">', '<meta name="robots" content="noindex">')
    else:
        urls.append(url)
    (root / page.name).write_text(html, encoding="utf-8")
(root / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{u}</loc></url>\n" for u in urls) + "</urlset>\n", encoding="utf-8")
print(f"Built {len(urls) + 1} pages")
