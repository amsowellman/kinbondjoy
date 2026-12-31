#!/usr/bin/env python3
"""Generate 4 kid-art samples for the Doodle Alive event flyer via local ComfyUI (SDXL)."""
import json, urllib.request, urllib.parse, time, sys, os

HOST = "http://127.0.0.1:8188"
OUT = "/home/wing-rider/kinbondjoy-work/games/flyer-art"
os.makedirs(OUT, exist_ok=True)

POS_BASE = ("joyful children's crayon drawing style illustration: {subject}, "
            "bright cheerful colors, white paper background, playful hand-drawn doodles, "
            "warm storybook feel, kids art class poster art, clean composition, no text")
NEG = "text, letters, words, watermark, signature, scary, dark, realistic photo, blurry, deformed hands"

VARIANTS = [
    ("s1_kids_table", "a group of happy cartoon kids drawing together at a big table while their doodles pop to life above the paper as cute friendly monsters"),
    ("s2_monster_party", "cute purple blob monsters and a friendly robot dancing with crayon doodles of stars and rainbows"),
    ("s3_drawing_alone", "one happy kid holding up a crayon drawing of a smiling monster that is magically coming to life out of the page"),
    ("s4_tablet_play", "a happy kid holding a tablet showing a colorful doodle game while crayon characters celebrate around them"),
]

def submit(graph):
    req = urllib.request.Request(HOST + "/prompt", data=json.dumps({"prompt": graph, "client_id": "bob-flyer"}).encode(),
                                 headers={"content-type": "application/json"})
    return json.load(urllib.request.urlopen(req))["prompt_id"]

def wait(pid, timeout=600):
    t0 = time.time()
    while time.time() - t0 < timeout:
        h = json.load(urllib.request.urlopen(HOST + "/history/" + pid))
        if pid in h:
            st = h[pid].get("status", {})
            if st.get("status_str") == "error":
                raise RuntimeError("ComfyUI error: " + json.dumps(st)[:500])
            if st.get("completed"):
                return h[pid]["outputs"]
        time.sleep(3)
    raise TimeoutError("generation timed out")

for name, subject in VARIANTS:
    graph = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": "sd_xl_base_1.0.safetensors"}},
        "2": {"class_type": "CLIPTextEncode", "inputs": {"text": POS_BASE.format(subject=subject), "clip": ["1", 1]}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": NEG, "clip": ["1", 1]}},
        "4": {"class_type": "EmptyLatentImage", "inputs": {"width": 1216, "height": 832, "batch_size": 1}},
        "5": {"class_type": "KSampler", "inputs": {"seed": abs(hash(name)) % 2**31, "steps": 26, "cfg": 6.5,
              "sampler_name": "dpmpp_2m", "scheduler": "karras", "denoise": 1.0,
              "model": ["1", 0], "positive": ["2", 0], "negative": ["3", 0], "latent_image": ["4", 0]}},
        "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
        "7": {"class_type": "SaveImage", "inputs": {"images": ["6", 0], "filename_prefix": "flyer_" + name}},
    }
    pid = submit(graph)
    outs = wait(pid)
    for node_id, out in outs.items():
        for img in out.get("images", []):
            q = urllib.parse.urlencode({"filename": img["filename"], "subfolder": img.get("subfolder", ""), "type": img.get("type", "output")})
            data = urllib.request.urlopen(HOST + "/view?" + q).read()
            path = os.path.join(OUT, name + ".png")
            open(path, "wb").write(data)
            print("saved", path, len(data), "bytes")
print("DONE")
