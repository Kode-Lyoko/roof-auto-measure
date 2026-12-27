# Magic Measure (roof auto-measure)

Type an address and get the roof edge (gutter line) in linear feet, the estimated structure linear feet and square feet, roof footprint, sloped roof area and pitch. Uses Google's Geocoding API (address + building outline) and Solar API (building insights + roof mask). Companion to the Property graph and Customer Notes Builder.

- The Google API key is typed into the page and saved only in that browser (localStorage). It is never in this repo.
- Restrict the key in Google Cloud to: Geocoding API, Solar API and Maps JavaScript API (for the live map), and to the website address this page is served from.
- Structure is estimated 1.25 ft inside the roof edge; verify one wall on site. The walls follow the roof on Satellite, never Google's map outline. That outline only says which building it is and checks the size. A quick pre-estimate has no photo, so there it still gives the walls; a photo check follows the roof like the Measure button.
- `vendor/geotiff-2.1.3.js` is geotiff.js (MIT, see `vendor/geotiff-LICENSE`).

## Which outline counts as the house

Google's Solar data can box just one corner of a big house. So the building outline (Geocoding API v4) decides what the house is, and the roof is traced inside it. If the trace misses part of the house, the outline plus overhang is used. With no outline, a box under 700 sq ft isn't trusted: the trace follows the roof past it, or the result is marked "Don't use this number yet".

Google draws that outline from its map, not from the photo, and on some houses it takes in yard or driveway or leaves out part of the roof. So once it is lined up with the photo (see Live map), it is checked against Google's height map: how much of it is open ground, and how much roof goes on more than 4 ft past it.

- **Together over 6% of the outline:** the outline isn't used. The roof in the photo is measured instead, the walls are 1.25 ft inside it, and the score stops at "Check on site". A tree over the house counts neither way; where one hides a corner, the corner is filled in.
- **The photo isn't clear either** (roof on less than 40% of the outline, or two houses in one outline): the outline plus overhang is shown, marked "Measure by hand".
- **A neighbor's roof** isn't traced. Roof past the outline counts as this house's only if it ends within 16 ft.
- **Ragged edges:** the roof edge is drawn as straight sides along the building, so a ragged roof image doesn't add feet. Jogs under 1.3 ft are left out on Fine detail, 2.3 ft on Normal and 4 ft on Rough.

With no usable height map the roof image alone decides: what lies outside the roof's own rectangle is not roof. A tree can fool that, so the score stops at 70 and says so. Where trees hide over a fifth of the house and nothing shows the outline is wrong, the outline is used, the score stops at 70 and the page gives the reason. A quick pre-estimate has no photo, so it can't see a wrong outline either and stops at 70; a photo check can.

The version that measured a house is shown behind its score. When `app.js` changes, change `VER` in it and `?v=` in `index.html` together, so phones don't keep running the old file.

Tests: `python3 test/partial_building.py`, `python3 test/photo_roof.py` (they fake Google, no key needed).

## Fixing the result

The roof edge isn't drawn over the house. It shows in yellow while Fix corners, Gutters on/off, Roof edge or Remove corner is on; tap the button again to hide it. Edges with no gutter stay marked in orange.

- **Fix corners:** drag a yellow corner; drag a white dot on an edge to add a corner; double-tap a corner to remove it. **Reset** goes back to Google's outline.
- **Gutters on/off:** the roofline is the gutter line, so every roof edge counts to start with. Tap an edge to take it off (orange dashed), such as a gable end; Gutter LF then leaves it out. Houses saved before Dec 22 2026 hold guessed marks, so they reopen with every edge counted unless you had ticked "Gutter edges on the outline match the house".
- **Measure:** drag on the picture to read a distance in feet.

## Even numbers

Every measurement shown, copied or saved for the Prospector is the **low end of its likely range** (Devon, Dec 26 2026), and the full range is shown next to it. The lengths written on the outline are as drawn, and the archive keeps the measurement itself so calibration still works. Numbers you type are never lowered. Every number is also an even number: LF and sq ft go up to the next even number, and the lengths written on single sides (and the Measure tool) go to the nearest even foot. On-site numbers you type stay as typed, and the archive keeps the exact numbers so the matching below still learns from them. The outlines in "Copy for the graph" are exact too. Test: `python3 test/even_gutters.py`.

## Live map (Satellite + Map)

Tap **Live map** after a measure. The wall outline (white) sits on a live Google map. Tap **Roof edge** to see the roof outline (yellow) and match it to the roof on **Satellite**. The white line follows the roof edge as you drag it. To set the walls yourself, tap **Walls** and drag the white corners; from then on they stay where you put them and give structure LF and sq ft instead of the 1.25 ft estimate. Under the map a line says what each outline is and which version measured it. Gutters on/off, Remove corner and Measure work on the map too.

Google draws building outlines from its map, not from the photo, so they can sit a few feet off the roof on Satellite. After a full measure the outline is slid (never resized, 10 ft at most) to where its sides meet the roof edges in Google's roof image and it takes in the least yard, if it clearly fits better there. In the middle of a row of attached houses there is no edge along the row to go by, and the live satellite picture can still differ a little from the roof image: tap **Move outline** and drag the whole outline onto the roof. The sizes stay the same. Test: `python3 test/line_up.py`.

The live map needs Maps JavaScript API enabled on the key.

## Address book

Open **Address book** and load the report files you use in the Prospector (.xlsx/.csv, or its saved-reports .json), or paste addresses. Then type a street, town or customer name in the address box to pick one. The address book is kept only in that browser (localStorage); it is never uploaded or stored in this repo.

## Archive and on-site numbers

Every measurement is saved in the browser's IndexedDB on this device (database `magic-measure`):

- `houses`: one record per address with Google's first numbers ("auto"), the latest numbers and outline after your fixes ("final"), up to 20 past runs, and the on-site numbers you enter (structure LF, gutter LF, attic and basement/crawl sq ft, foundation, stories, gutter edges checked). Measuring the same address again reopens your outline if you changed it; one you never changed is measured again. Where Google's outline is wrong, only what you fixed by hand comes back: the roof corners, or the walls if you moved them off Google's map outline. Tick "Ask Google again" to start over.
- `net`: Google's raw answers (address lookup, building outline, Solar roof data and images), reused so a repeat measure needs no Google calls. A saved roof answer is only reused while its images are saved too, because Google's image links die after an hour; otherwise the roof photo is asked for again. Google's Maps Platform terms allow caching these for at most 30 days, so they are deleted after 30 days. A saved outline you never fixed is dropped after 30 days too, but its numbers are kept.

Attic sq ft is Google's: the Google sq ft you typed for the house, else Google's roof size. With no Google size, or one far off the outline (another part of the building, or a neighbor too), it is the structure sq ft. It is in the copied text, where The Inspector reads it for attic prices. Test: `python3 test/attic_sqft.py`.

Basement/crawl sq ft is estimated as a share of the structure footprint. For basement/crawl you can also tap 100%, 75%, 50% or 25% of the foundation; the pick is saved with the house, and tapping it again goes back to the learned share. The share is learned from houses with on-site numbers: the same foundation and stories first, then the same foundation, then all houses. Until 3 houses have numbers, it defaults to 90%. The archive card shows the average miss for each item against your on-site numbers, with the last 10 houses compared to earlier ones. Houses whose walls you traced on the live map also feed the overhang calibration.

## Structure LF matched to your on-site LF

The overhang calibration only learns from houses whose walls were estimated inside the roof edge. When Google's building outline backs up the size of the walls, your on-site **Structure LF** is used instead: each house gives a ratio, your LF ÷ Magic Measure's LF, and once 3 such houses have one, the next house's structure LF is multiplied by the median ratio of your other houses. Like the sq ft match, it is only used when, checked house by house, it gets closer to your numbers; the archive card shows before and after, and the ± on structure LF becomes that measured miss, unless this house's own outline is more doubtful than that. Walls you traced on the live map are left as traced. Test: `python3 test/structure_lf.py`.

## Structure sq ft matched to Google

Type the house's sq ft as you measure it in Google Earth or Google Maps in **On-site numbers** (Google sq ft). Each house gives a ratio, Google sq ft ÷ Magic Measure's sq ft. Once 3 houses have one, the next house's structure sq ft is multiplied by the median ratio of your other houses (houses with the same wall source first: traced on the map, Google's building outline, or the overhang estimate). The ratio is only used when, checked house by house (each one left out in turn), it gets closer to Google than the raw number; the archive card shows the average miss before and after. The ± on structure sq ft becomes that measured miss, with the same exception. The basement/crawl share still uses the raw sq ft. Test: `python3 test/google_sqft.py`.

"Save archive file" exports `houses` as JSON, for a backup or to send to Claude. "Load archive file" merges a file back in. Safari can clear site data after about a week without a visit, unless the page is added to the Home Screen.

## Confidence score and auto-fill

Every measurement gets a score from 0 to 100 and a tier:

- **Auto-fill** (80+ by default): the numbers can fill the Property graph and notes without a site check.
- **Check on site** (55–79): fill, but verify one wall before quoting.
- **Measure by hand** (below 55): the graph does not fill; do not quote.

The score starts at 100 minus twice the structure error band, then known problems cap it: only part of the house outlined (20), roof not traced (40), building outline doesn't match the photo (40, or 70 when the roof in the photo was measured instead), part of the roof not visible in the photo (70), roof past Google's box (55), walls estimated from the overhang guess (60, or 85 once calibrated on your houses). Hand-fixing the outline clears all but the last.

The score is shown on the results card, written as a `Confidence:` line in "Copy for the notes", and sent as `conf` in the `MM-SHAPE` line of "Copy for the graph". Each saved house keeps its score. Once 8 houses have a score and an on-site structure LF, the accuracy report shows each tier's real miss and offers "Use suggested cut-offs" (saved on this device only).

Tests: `node test/confidence.test.js`

## Picture for the Property graph

"Copy for the graph" also carries an `MM-PHOTO` line: a small JPEG (60,000 characters at most) cut from the roof photo around the house, north up, in the same feet as `MM-SHAPE`, so the graph can put it under the roofline to scale. It comes from the Solar API roof image, not the live map, whose tiles can't be copied. If there is no roof image, the line is left out. "Copy for the notes" never has it.

Test: `python3 test/graph_picture.py`

## Pre-estimate all (batch quick measure for the Prospector)

In the Prospector, **Sell › Pre-estimates › Pre-estimate all** opens this page with every account address inside the link (`#pre=…&p=1/3&id=…`). The list is deflated and base64url, split into parts of at most ~30,000 characters because Safari refuses very long addresses; tap each part in the Prospector and the parts wait on this device until all are in. The part after `#` never leaves the browser, and it is wiped from the address bar as soon as it is read.

After you tap **Start**, each address gets a **quick measure**: one Geocoding call (address, map pin and Google's building outline together, Geocoding v4) and one Solar building-insights call. No roof image (Solar Data Layers), so a full list of about 6,500 houses fits in Google's free monthly amounts (10,000 Geocoding and 10,000 Building Insights). Walls are Google's building outline (with your structure LF and sq ft matching, when it's on); the roof edge is the outline plus the overhang; gutters are that same roof edge. Each result has the usual ± bands and confidence score, capped at 70 (check on site) because nobody looked at the roof photo; with no building outline it's a box of Google's roof size, capped at 40 (Measure by hand). Quick results are kept on this device for 30 days (`am-pre`) and never saved to the archive, so they don't change the calibration.

- Google calls that really go out (not the 30-day reuse) are counted per month on this device (`am-gcount`). The batch pauses 50 short of a free amount; **Continue** goes past it, and Google bills the account from there. Google counts per billing account, so set a daily quota in Google Cloud too.
- Three addresses at a time, at least 150 ms between calls to Google (under 400 a minute). The screen stays on while it runs where the browser allows it.
- When it's done it saves **pre-estimates-YYYY-MM-DD.json** (also **Save results for the Prospector** at any time). In the Prospector: Sell › Pre-estimates › **Load results**. A Claude artifact can't hear back from another website, so the file is the way back.
- **Close this list** removes the list; results stay for 30 days.

## Photo check (the full measure for the Prospector's best houses)

**Sell › Pre-estimates › Photo check** in the Prospector sends its best houses, best first, with `&photo=1` at the end of the link. After **Start**, each house gets the same full measure as the Measure button (`traceHouse`): Google's outline is checked against the roof photo and height map, and the roof in the photo is measured where the outline is wrong. The scores and caps are the same too.

- Each new house costs one roof photo call (Solar Data Layers). Google gives 1,000 of those free a month, then charges. The check stops at **950 a month** (`PHOTO_MAX`) and has no button to go past it. The month turns over at midnight Pacific, like Google's. Photos asked for on another device or in another app don't show in the count, so set a quota in Google Cloud too.
- Two houses at a time, in list order. A retry never pays twice for the same house. Roof images aren't stored on the device; results are, for 30 days.
- A house with only a quick result is measured again. The file is **photo-check-YYYY-MM-DD.json**, same format, with `ph: 1` on houses checked against the photo and `np: 1` where Google has no photo (70 at most).

Test: `python3 test/photo_batch.py`

Test: `python3 test/batch_quick.py`
