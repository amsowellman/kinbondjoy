#!/usr/bin/env python3
"""Build clean narration scripts for Lantern Fox episodes 1-7, 9 from extracted slide text."""
import re, os

SRC = "/home/wing-rider/kinbondjoy-work/fox-src"
TITLES = {
    1: "The Lantern Fox",
    2: "The Night the Screens Went Dark",
    3: "The Pumpkin Patch in the Park",
    4: "The Dreamland Adventure",
    5: "Luna and the Wishing Star",
    6: "The Island of Names",
    7: "The Way of the Gentle Paw",
    9: "The Great Zoo Search",
}

def clean_pdf(n):
    raw = open(f"{SRC}/lf{n}.txt").read()
    # drop page-break artifacts, standalone page numbers
    lines = [l.strip() for l in raw.split("\x0c")]
    paras = []
    for chunk in lines:
        c = chunk.strip()
        if not c:
            continue
        paras.append(c)
    text = "\n\n".join(paras)
    return text

def tidy(text, n):
    # remove standalone page numbers
    text = re.sub(r"(?m)^\s*\d+\s*$", "", text)
    # remove trailer lines like "Lantern Fox book N ..."
    text = re.sub(r"(?m)^Lantern Fox book .*$", "", text)
    # cut discussion/vocab sections
    for marker in [
        r"Words we learned!.*$", r"Talk about it.*$", r"Questions.*$",
        r"Lantern Talk.*$", r"THE FIVE LANTERNS.*$",
        r"(?m)^1\..*?$[\s\S]*$",  # numbered question blocks at end
    ]:
        m = re.search(marker, text, re.S)
        # only cut trailing blocks
    # simpler: find first line that starts a known non-story section
    cut_markers = ["Words we learned", "Talk about it", "Questions to", "Lantern Talk",
                   "THE FIVE LANTERNS", "Discussion"]
    for cm in cut_markers:
        idx = text.find(cm)
        if idx != -1:
            text = text[:idx]
    # remove numbered question lines and bullet question lines
    text = re.sub(r"(?m)^\s*\d+\.\s.*$", "", text)
    text = re.sub(r"(?m)^\s*•.*$", "", text)
    # collapse whitespace
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"[ \t]+", " ", text)
    return text.strip()

for n in [1, 2, 3, 4, 5, 6, 7, 9]:
    if n in (7, 9):
        raw = open(f"{SRC}/lf{n}.txt").read()
        # pptx: lines joined per slide with trailing slide numbers
        raw = re.sub(r"(?m)\s(\d+)\s*$", "", raw, flags=re.M)
        # remove book title header lines
        raw = re.sub(r"THE LANTERN FOX AND[^\n]*", "", raw)
        raw = re.sub(r"Book \d+:[^\n]*", "", raw)
        raw = re.sub(r"(?m)^1\s*$", "", raw)
        text = raw
    else:
        text = clean_pdf(n)
        # drop the title page header block
        if n == 1:
            text = text.replace("The Lantern Fox\nA story for Max & Riley", "", 1)
        text = tidy(text, n)
    # intro + outro
    script = f"The Lantern Fox. Book {n}: {TITLES[n]}.\n\n" + text + "\n\nThe End."
    out = f"{SRC}/narration-{n}.txt"
    open(out, "w").write(script)
    words = len(script.split())
    first = script.split("\n\n")[1][:80] if "\n\n" in script else ""
    last = [l for l in script.strip().split("\n") if l.strip()][-3:]
    print(f"LF{n}: {words} words | starts: {first!r}")
    print(f"   ends: ...{' | '.join(x[:60] for x in last[-2:])}")
