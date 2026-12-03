#!/usr/bin/env python3
"""Vinter Games voice lines via ElevenLabs (through Venice API). Output: games/audio/vo-*.mp3"""
import json, os, sys, urllib.request

KEY = None
for line in open(os.path.expanduser("~/venice.env")):
    if line.strip().startswith("VENICE_API_KEY="):
        KEY = line.split("=", 1)[1].strip().strip('"')
if not KEY: sys.exit("no key")

OUT = "/home/wing-rider/kinbondjoy-work/games/audio"
os.makedirs(OUT, exist_ok=True)

NARRATOR = "21m00Tcm4TlvDq8ikWAM"   # Rachel - warm storyteller
SANTA    = "pNInz6obpgDQGcFmaJgB"   # Adam - deep jolly
GRUMP    = "onwK4e9ZLuTAKqWW03F9"   # Daniel - grumpy older

LINES = [
    ("vo-select",      NARRATOR, "Choose your hero!"),
    ("vo-intro-l1",    NARRATOR, "The North Pole sleeps under fresh snow... but Grumbles the Grump has stolen Santa's presents! Follow those boot prints, little heroes!"),
    ("vo-intro-l2",    NARRATOR, "You made it to Gig Harbor, Washington! Careful... those dock planks are slippery when wet!"),
    ("vo-intro-l3",    NARRATOR, "Frostbite Peaks! The yetis are extra grumpy today... and someone is giggling at the summit. Ho ho ho?"),
    ("vo-intro-l4",    NARRATOR, "Santa's Workshop! Grumbles is inside with ALL the presents. Get them back, and save Christmas!"),
    ("vo-santa-intro", SANTA,    "Ho ho ho! Well hello, little heroes! Care to dance? Ho ho ho ho!"),
    ("vo-santa-lose",  SANTA,    "Ho ho... okay, okay, you win! The workshop key is yours! Ho ho ho! Off you go!"),
    ("vo-grump-intro", GRUMP,    "GRRRR! These presents are MINE now! All mine! And nobody, NOBODY, takes my presents! Waaah!"),
    ("vo-grump-lose",  GRUMP,    "Waaah! FINE! Take the silly presents! I never liked them anyway! Hmph! I'm going back to bed!"),
    ("vo-victory",     NARRATOR, "Christmas is saved! Every present returned, every smile restored. You are the champions of the Vinter Games! Hooray!"),
    ("vo-disco",       NARRATOR, "Disco party! Everybody dance!"),
]
for name, voice, text in LINES:
    path = f"{OUT}/{name}.mp3"
    if os.path.exists(path) and os.path.getsize(path) > 5000:
        print("skip", name); continue
    body = json.dumps({"model": "tts-elevenlabs-turbo-v2-5", "input": text, "voice": voice}).encode()
    req = urllib.request.Request("https://api.venice.ai/api/v1/audio/speech", data=body,
        headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    try:
        data = urllib.request.urlopen(req, timeout=60).read()
        if len(data) > 5000 and data[:3] == b"ID3" or data[:2] == b"\xff\xfb":
            open(path, "wb").write(data)
            print("ok", name, len(data))
        else:
            print("BAD", name, len(data), data[:80])
    except Exception as e:
        print("ERR", name, e)
print("VOICE LINES DONE")
