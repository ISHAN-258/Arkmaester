UPDATE 4 - smarter phone detection (4 files)

KEEP Arkmaester-update3.zip: if this version is worse, re-apply update 3 the same way.

1. Copy the "src" folder from this zip into Desktop\Arkmaester-Work\Arkmaester, choose Replace.
2. In CMD in that folder:
     npm test
     npm run build
     git add -A
     git commit -m "Zoomed second pass, tilt-tolerant shape rule, 3-of-5 voting"
     git push
3. When Vercel says Ready: Ctrl+Shift+R on the site, open Focus Tracker, press START.

What changed:
- ZOOM: the detector now also looks at a close-up crop around your face and hands every second.
  The model shrinks each frame to 320x320, so in the full frame a phone is tiny; in the crop it
  is 2-3x bigger, which gives clearer, higher scores for real phones.
- TILT: confident detections (60%+) are accepted at any angle; only medium-confidence boxes
  must be phone-shaped (hands only ever get medium/low scores).
- VOTING: a phone must appear in 3 of the last 5 seconds (was 4 seconds in a row, where one
  flicker restarted the count). It switches off when it is seen in fewer than 2 of the last 5.
