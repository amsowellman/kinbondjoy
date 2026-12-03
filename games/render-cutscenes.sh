#!/bin/bash
# Vinter Games cutscenes: 4 cutscenes x 2 grok-imagine clips (6s each, 720p 16:9)
# Style: children's crayon-drawing animation to match the family's drawings
set -u
T2V=/home/wing-rider/.openclaw-main/workspace/gta-pie/venice-t2v.py
OUT=/home/wing-rider/kinbondjoy-work/games/audio
mkdir -p "$OUT"
render() { # <outfile> <prompt>
  if [ -s "$1" ]; then echo "SKIP $1 (exists)"; return 0; fi
  echo "RENDER $1"
  python3 "$T2V" "$1" "$2" || echo "RENDER-FAIL $1"
}
# 1) North Pole -> Gig Harbor
render "$OUT/cut-1a.mp4" "Children's crayon drawing animation, charming wobble: a smiling snowman waves goodbye at the snowy North Pole village as a flying sleigh carrying a bunny with yellow duck feet, a round pink grumpy monster and a pumpkin-headed scarecrow lifts off into a bright sky full of hand-drawn circle snowflakes, gentle joyful motion"
render "$OUT/cut-1b.mp4" "Children's crayon drawing animation, charming wobble: the flying sleigh with three cute crayon creatures glides down over a cozy rainy Pacific Northwest harbor town with wooden docks, fishing boats, seagulls and a big snowy mountain behind, blue scribbled rain clouds, warm lights glowing"
# 2) Gig Harbor -> Frostbite Peaks
render "$OUT/cut-2a.mp4" "Children's crayon drawing animation, charming wobble: a bunny with duck feet, a round pink grumpy monster and a pumpkin-headed scarecrow march determinedly along a rainy wooden dock between fishing boats and glowing lanterns, seagulls wheeling overhead, crayon style"
render "$OUT/cut-2b.mp4" "Children's crayon drawing animation, charming wobble: tall purple mountains with pink snowy slopes rise ahead under scribbled blue clouds, hand-drawn circle snowflakes drifting down, small fluffy yeti silhouettes waving from the peaks, three tiny crayon heroes hiking upward"
# 3) Frostbite Peaks -> Workshop
render "$OUT/cut-3a.mp4" "Children's crayon drawing animation, charming wobble: a jolly silly Santa with a droopy red hat laughs heartily and hands a big golden key to a bunny with duck feet, a pink grumpy blob and a pumpkin-headed scarecrow on a snowy purple mountain summit, crayon style, sparkles"
render "$OUT/cut-3b.mp4" "Children's crayon drawing animation, charming wobble: a sleigh dives down toward a glowing cozy toy workshop in the snow, warm golden windows, candy-cane pillars, wreaths with red bows, elves waving, crayon style, twinkling stars"
# 4) Victory
render "$OUT/cut-4a.mp4" "Children's crayon drawing animation, charming wobble: a bunny with duck feet, a pink grumpy blob and a pumpkin-headed scarecrow carry colorful wrapped gift boxes into Santa's cozy workshop while little elves and toy soldiers cheer and confetti falls, crayon style"
render "$OUT/cut-4b.mp4" "Children's crayon drawing animation, charming wobble: hand-drawn star fireworks burst over a snowy village at night, Santa and three cute crayon creatures wave happily at the camera, the words MERRY CHRISTMAS written in wobbly crayon letters, joyful celebration"
echo "ALL CLIPS DONE"
