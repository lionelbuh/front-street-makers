#!/bin/bash
# Renders the whole week into out/week/.
# First: npm run build (normal build), python3 fetch_makers.py, then the site clips:
#   for c in arch glide street chalet:wildbloom chalet:magnuson chalet:saltymagnolia inside:meringue; do node site-clip.mjs $c; done
# then: bash render-week.sh
set -e
cd "$(dirname "$0")"; W=out/week; mkdir -p $W
cover() { node record.mjs "$1" $W/tmp "$2"; ffmpeg -y -loglevel error -i "$W/tmp-$2.png" -q:v 2 "$3"; rm -f "$W/tmp-$2.png"; }
node record.mjs "type=intro" $W/00-intro-reel.mp4;                         cover "type=intro" 2 $W/00-intro-cover.jpg
node record.mjs "type=mtm&m=wildbloom" $W/01-mtm-wildbloom.mp4;            cover "type=mtm&m=wildbloom" 2 $W/01-mtm-wildbloom-cover.jpg
node record.mjs "type=story-explore" $W/02-story-explore.mp4
node record.mjs "type=mtm&m=magnuson" $W/03-mtm-magnuson.mp4;              cover "type=mtm&m=magnuson" 2 $W/03-mtm-magnuson-cover.jpg
node record.mjs "type=story-products&m=meringue" $W/04-story-products.mp4
node record.mjs "type=mtm&m=saltymagnolia" $W/05-mtm-saltymagnolia.mp4;    cover "type=mtm&m=saltymagnolia" 2 $W/05-mtm-saltymagnolia-cover.jpg
node record.mjs "type=carousel&slide=cover" $W/06-carousel-1.png
node record.mjs "type=carousel&m=tcc&n=1" $W/06-carousel-2.png
node record.mjs "type=carousel&m=prepplate&n=2" $W/06-carousel-3.png
node record.mjs "type=carousel&m=cuterie&n=3" $W/06-carousel-4.png
node record.mjs "type=carousel&slide=end" $W/06-carousel-5.png
node record.mjs "type=story-visit" $W/07-story-visit.mp4
cp captions-week1.txt $W/captions.txt
echo done
