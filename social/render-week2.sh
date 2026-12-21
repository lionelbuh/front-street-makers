#!/bin/bash
# Renders week 2 into out/week2/.
# First: npm run build, python3 fetch_makers.py, then the walk clips:
#   for c in chalet:foreveramber chalet:covetedcloth chalet:sydney chalet:breadyorknot inside:breadyorknot stroll; do node walk-clip.mjs $c; done
# then: bash render-week2.sh
set -e
cd "$(dirname "$0")"; W=out/week2; mkdir -p $W
e() { python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$1"; }
cover() { node record.mjs "$1" $W/tmp "$2"; ffmpeg -y -loglevel error -i "$W/tmp-$2.png" -q:v 2 "$3"; rm -f "$W/tmp-$2.png"; }
node record.mjs "type=newchalet&m=breadyorknot" $W/00-new-breadyorknot.mp4;   cover "type=newchalet&m=breadyorknot" 1.8 $W/00-new-breadyorknot-cover.jpg
node record.mjs "type=mtm&m=foreveramber" $W/01-mtm-foreveramber.mp4;          cover "type=mtm&m=foreveramber" 2 $W/01-mtm-foreveramber-cover.jpg
node record.mjs "type=story-explore&clip=stroll&kick=$(e 'Holiday shopping')&title=$(e 'Shop small this <em>Christmas</em>')" $W/02-story-stroll.mp4
node record.mjs "type=real&m=covetedcloth" $W/03-mtm-covetedcloth.mp4;         cover "type=real&m=covetedcloth" 1.2 $W/03-mtm-covetedcloth-cover.jpg
node record.mjs "type=story-products&m=foreveramber&kick=$(e 'Last-minute gift ideas')&lead=$(e 'Gifts from')" $W/04-story-gifts.mp4
node record.mjs "type=real&m=sydney" $W/05-mtm-sydney.mp4;                     cover "type=real&m=sydney" 1.2 $W/05-mtm-sydney-cover.jpg
node record.mjs "type=carousel&slide=cover&img=stroll/0150.jpg&title=$(e 'Three more<br>makers to <em style="color:var(--accent)">meet</em>')" $W/06-carousel-1.png
node record.mjs "type=carousel&m=aloha&n=1" $W/06-carousel-2.png
node record.mjs "type=carousel&m=popoff&n=2" $W/06-carousel-3.png
node record.mjs "type=carousel&m=radmags&n=3" $W/06-carousel-4.png
node record.mjs "type=carousel&slide=end" $W/06-carousel-5.png
node record.mjs "type=story-visit&clip=stroll&kick=$(e 'Merry Christmas')&title=$(e 'From all of us on <em>Front Street</em>')&sub=$(e 'Open every day · free to visit')&tap=$(e 'Tap the link to take a stroll')" $W/07-story-christmas.mp4
cp captions-week2.txt $W/captions.txt
echo done
