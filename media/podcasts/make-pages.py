#!/usr/bin/env python3
"""Generate media/podcasts/<slug>/index.html for every show in shows.json.

The episodes template (episodes-template.html) carries __FEED_KEY__, __SHOW_TITLE__,
__TAGLINE__ placeholders. Run from this directory:  python3 make-pages.py
A new podcast = one entry in shows.json + the matching slug in the worker's
PODCAST_FEEDS allowlist (doodle-alive src/index.js), then run this script and push.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))

with open(os.path.join(HERE, "shows.json"), encoding="utf-8") as f:
    shows = json.load(f)

with open(os.path.join(HERE, "episodes-template.html"), encoding="utf-8") as f:
    template = f.read()

for show in shows:
    html = (template
            .replace("__FEED_KEY__", show["feed"])
            .replace("__SHOW_TITLE__", show["title"])
            .replace("__TAGLINE__", show["tagline"]))
    outdir = os.path.join(HERE, show["slug"])
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)
    print("wrote", show["slug"] + "/index.html")

# also refresh the index page's cards from shows.json
with open(os.path.join(HERE, "index-template.html"), encoding="utf-8") as f:
    index_tpl = f.read()

cards = []
for show in shows:
    cards.append(
        '<a class="show-card" href="%s/">\n'
        '  <img src="%s" alt="%s artwork" loading="lazy">\n'
        '  <div class="info">\n'
        '    <h2>%s</h2>\n'
        '    <div class="tagline">%s</div>\n'
        '    <div class="listen">🎧 Listen to episodes →</div>\n'
        '  </div>\n'
        '</a>' % (show["slug"], show["artwork"], show["title"],
                  show["title"], show["tagline"])
    )
html = index_tpl.replace("<!--SHOW_CARDS-->", "\n".join(cards))
with open(os.path.join(HERE, "index.html"), "w", encoding="utf-8") as f:
    f.write(html)
print("wrote index.html (%d shows)" % len(shows))
