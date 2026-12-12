FRONT STREET MAKERS · INSTAGRAM KIT · how to make next week's posts

1. picks.json: one entry per maker you want this week
   "slug": {"name": exactly as on the site, "short": name for "Visit ___ at the Market",
            "line": a few words (what they make), "quote": ONE sentence copied from their listing,
            "photoOrder": which of their photos to use, first = main photo, "episode": Meet the Makers number}

2. python3 fetch_makers.py
   Reads the live market: real name, city, Instagram @, colours, photos, products.

3. node site-clip.mjs chalet:<slug>
   Films their chalet on the real street (3 s). Other clips: arch, glide, street, inside:<slug>.

4. node record.mjs "type=mtm&m=<slug>" out/week/<file>.mp4
   Formats: type=intro · type=mtm&m=<slug> · type=story-explore · type=story-products&m=<slug>
            type=story-visit · type=carousel&slide=cover · type=carousel&m=<slug>&n=1 · type=carousel&slide=end
   (render-week.sh does the whole week in one go)

5. captions.txt: same structure every week, change the @, the description and the quote.

Sizes: Reels and Stories 1080×1920 (9:16) · carousel 1080×1350 (4:5) · Reel covers 1080×1920, the
important part sits in the centre so the 3:4 profile-grid crop keeps it.
Text stays out of the top 250 px and bottom 400 px (Instagram buttons).
