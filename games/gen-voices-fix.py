#!/usr/bin/env python3
"""One-off: regenerate corrected Vinter Games voice lines (Krampus story) + new GIRTY lines."""
import json, os, sys, urllib.request

KEY = None
for line in open(os.path.expanduser("~/venice.env")):
    if line.strip().startswith("VENICE_API_KEY="):
        KEY = line.split("=", 1)[1].strip().strip('"')
if not KEY: sys.exit("no key")

OUT = "/home/wing-rider/kinbondjoy-work/games/audio"

NARRATOR = "21m00Tcm4TlvDq8ikWAM"   # Rachel - warm storyteller
SANTA    = "pNInz6obpgDQGcFmaJgB"   # Adam - deep jolly
GRUMP    = "onwK4e9ZLuTAKqWW03F9"   # Daniel - grumpy older
GIRTY    = "pNInz6obpgDQGcFmaJgB"   # Adam - deep, works as a big bubbly octopus

LINES = [
    ("vo-intro-l1",  NARRATOR, "The North Pole sleeps under fresh snow... but the Krampus has stolen Santa's presents! Follow those boot prints, little heroes!"),
    ("vo-intro-l4",  NARRATOR, "Santa's Workshop! The Krampus is inside with ALL the presents. Get them back, and save the holidays!"),
    ("vo-girty-intro", GIRTY,  "Blub blub blub! I am GIRTY! My tidal waves will wash you off this mountain! Bluuub!"),
    ("vo-girty-lose",  GIRTY,  "Blub! Okay, okay, you win! The summit is yours! Glub blub... I need a towel."),
]
for name, voice, text in LINES:
    path = f"{OUT}/{name}.mp3"
    body = json.dumps({"model": "tts-elevenlabs-turbo-v2-5", "input": text, "voice": voice}).encode()
    req = urllib.request.Request("https://api.venice.ai/api/v1/audio/speech", data=body,
        headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    try:
        data = urllib.request.urlopen(req, timeout=60).read()
        if len(data) > 5000 and (data[:3] == b"ID3" or data[:2] == b"\xff\xfb"):
            open(path, "wb").write(data)
            print("ok", name, len(data))
        else:
            print("FAIL", name, len(data), data[:80])
    except Exception as e:
        print("FAIL", name, str(e)[:120])
