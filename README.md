# Magic Measure (roof auto-measure)

Type an address and get the roof edge (gutter line) in linear feet, the estimated structure linear feet and square feet, attic, roof surface, pitch and height. **Every measurement comes from USGS lidar and nothing else** (Devon, Dec 27 2026). Companion to the Property graph and Customer Notes Builder.

- **What Google still does:** finds the address, and draws the satellite map under the outline to look at. It is never asked about the building: no building outline, no roof size, no roof photo.
- The Google API key is typed into the page and saved only in that browser (localStorage). It is never in this repo. One Google address lookup per Measure (10,000 free a month; this device stops 100 short). Restrict the key to Geocoding API and Maps JavaScript API, and to the website address this page is served from.
- `lidar/read.js` reads only the small lidar files over the house, `lidar/core.js` measures the roof. `lidar/` is also a test page of its own; see `lidar/README.md`.

## How the outline is made

- **Lidar dates:** Morris, Passaic and Sussex were flown 2017 to 2018; Bergen, Essex, Hudson and Union in 2014. Every result shows the month. Anything built later isn't in it.
- **No roof in the lidar, no number.** The page says so. There is no other source to fall back to.
- **Walls** are 1.25 ft inside the roof edge until 3 houses measured from lidar have your on-site structure LF; then your houses set the distance. The score stops at 60 until then, 85 after.
- **Wrong building:** Lidar view › **Pick building**, then tap the right roof. The pick is remembered for that address.
- **Attached homes** are cut at the property line (New Jersey parcel map), which can be a few feet off. The score stops at 60.
- **Porch roofs** count as roof.
- **Houses measured from Google before lidar** are measured again. The lidar result replaces the Google one. Old Google numbers are never used and don't calibrate anything. **Delete old Google measurements** in the archive removes them all at once; what you typed on site stays.
- **Rule: every outline comes from lidar.** No other outline source, not even as a fallback. `test/lidar_only.test.js` checks it.

The version that measured a house is shown behind its score. When `app.js` changes, change `VER` in it and `?v=` in `index.html` together, so phones don't keep running the old file.

Tests: `python3 test/lidar_measure.py` (whole page, checks that Google is never asked about a building), `node test/lidar_core.test.js`, `python3 test/lidar_page.py`. `test/harness.py` is the shared setup. No key or network needed.

## Fixing the result

The roof edge isn't drawn over the house. It shows in yellow while Fix corners, Gutters on/off, Roof edge or Remove corner is on; tap the button again to hide it. Edges with no gutter stay marked in orange. Lidar view and Live map show the same outline: a fix in one is there in the other, in the archive, and when you measure the house again. Test: `python3 test/views.py`.

- **Fix corners:** drag a yellow corner; drag a white dot on an edge to add a corner; double-tap a corner to remove it. **Reset** goes back to the lidar outline.
- **Gutters on/off:** the roofline is the gutter line, so every roof edge counts to start with. Tap an edge to take it off (orange dashed), such as a gable end; Gutter LF then leaves it out. Houses saved before Dec 22 2026 hold guessed marks, so they reopen with every edge counted unless you had ticked "Gutter edges on the outline match the house".
- **Measure:** drag on the picture to read a distance in feet.

## Even numbers

Every measurement shown, copied or saved for the Prospector is the **low end of its likely range** (Devon, Dec 26 2026), and the full range is shown next to it. The lengths written on the outline are as drawn, and the archive keeps the measurement itself so calibration still works. Numbers you type are never lowered. Every number is also an even number: LF and sq ft go up to the next even number, and the lengths written on single sides (and the Measure tool) go to the nearest even foot. On-site numbers you type stay as typed, and the archive keeps the exact numbers so the matching below still learns from them. The outlines in "Copy for the graph" are exact too. Test: `python3 test/even_gutters.py`.

## Live map (Satellite + Map)

Tap **Live map** after a measure. The wall outline (white) sits on a live Google map. Tap **Roof edge** to see the roof outline (yellow) and match it to the roof on **Satellite**. The white line follows the roof edge as you drag it. To set the walls yourself, tap **Walls** and drag the white corners; from then on they stay where you put them and give structure LF and sq ft instead of the 1.25 ft estimate. Under the map a line says what each outline is and which version measured it. Gutters on/off, Remove corner and Measure work on the map too.

Lidar and the satellite picture can sit a few feet apart: tap **Move outline** and drag the whole outline onto the roof. The sizes stay the same, and in Lidar view the outline stays on the lidar roof. **Reset** goes back to the lidar outline.

The live map needs Maps JavaScript API enabled on the key.

## Address book

Open **Address book** and load the report files you use in the Prospector (.xlsx/.csv, or its saved-reports .json), or paste addresses. Then type a street, town or customer name in the address box to pick one. The address book is kept only in that browser (localStorage); it is never uploaded or stored in this repo.

## Archive and on-site numbers

Every measurement is saved in the browser's IndexedDB on this device (database `magic-measure`):

- `houses`: one record per address with lidar's first numbers ("auto"), the latest numbers and outline after your fixes ("final"), up to 20 past runs, and the on-site numbers you enter. Measuring the same address again reads the lidar again and puts back an outline you changed. Tick "Start over from lidar" to ignore it.
- `net`: Google's address answers, deleted after 30 days as Google's terms require.

To take back a wrong on-site number, clear the field and save. It leaves the archive and the test list, so nothing is learned from it (`python3 test/undo_actual.py`).

Attic sq ft is the lidar structure sq ft.

Basement/crawl sq ft is estimated as a share of the structure footprint. For basement/crawl you can also tap 100%, 75%, 50% or 25% of the foundation; the pick is saved with the house, and tapping it again goes back to the learned share. The share is learned from houses with on-site numbers: the same foundation and stories first, then the same foundation, then all houses. Until 3 houses have numbers, it defaults to 90%. The archive card shows the average miss for each item against your on-site numbers, with the last 10 houses compared to earlier ones. Houses whose walls you traced on the live map also feed the overhang calibration.

"Save archive file" exports `houses` as JSON, for a backup or to send to Claude. "Load archive file" merges a file back in. Safari can clear site data after about a week without a visit, unless the page is added to the Home Screen.

## Confidence score and auto-fill

Every measurement gets a score from 0 to 100 and a tier:

- **Auto-fill** (80+ by default): the numbers can fill the Property graph and notes without a site check.
- **Check on site** (55–79): fill, but verify one wall before quoting.
- **Measure by hand** (below 55): the graph does not fill; do not quote.

The score starts at 100 minus twice the structure error band, then known problems cap it: the building runs past the area that was read (30), a very small roof (40), trees over the roof edge (45 to 65), a very big roof (50), a pin beside the roof or a rough address (55), an attached home (60), sides that aren't square (60), walls not calibrated yet (60, then 85). Fixing the outline by hand clears all but the last. Turning a gutter off, moving walls or Move outline is not a fix of the roof edge, so those warnings stay.

The score is shown on the results card, written as a `Confidence:` line in "Copy for the notes", and sent as `conf` in the `MM-SHAPE` line of "Copy for the graph". Each saved house keeps its score. Once 8 houses have a score and an on-site structure LF, the accuracy report shows each tier's real miss and offers "Use suggested cut-offs" (saved on this device only).

Tests: `node test/confidence.test.js`

## Picture for the Property graph

"Copy for the graph" also carries an `MM-PHOTO` line: a small JPEG (60,000 characters at most) cut from the lidar view around the house, north up, in the same feet as `MM-SHAPE`, so the graph can put it under the roofline to scale. The live map's tiles can't be copied. "Copy for the notes" never has it.

Test: `python3 test/graph_picture.py`

## Pre-estimate all (batch quick measure for the Prospector)

In the Prospector, **Sell › Pre-estimates › Pre-estimate all** opens this page with every account address inside the link (`#pre=…&p=1/3&id=…`). The list is deflated and base64url, split into parts of at most ~30,000 characters because Safari refuses very long addresses; tap each part in the Prospector and the parts wait on this device until all are in. The part after `#` never leaves the browser, and it is wiped from the address bar as soon as it is read.

After you tap **Start**, each address gets the same lidar measure as the Measure button. **The list is free:** nothing goes to Google and no key is needed. Addresses come from New Jersey's free lookup, lidar from the USGS public copy. An average house reads about 5 MB, so use Wi-Fi. Best houses come first in the list.

- Three addresses at a time. Stop and continue whenever you like. If a free service is busy the list stops, and Continue picks up every house that is left (`python3 test/list_busy.py`). Results stay on this device for 30 days (`am-pre`) and never go to the archive. Results from before lidar are measured again.
- When it's done it saves **pre-estimates-lidar-YYYY-MM-DD.json** (also **Save results for the Prospector** at any time). In the Prospector: Sell › Pre-estimates › **Load results**.
- **Close this list** removes the list; results stay for 30 days.
