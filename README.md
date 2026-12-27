# Magic Measure (roof auto-measure)

Type an address and get the roof edge (gutter line) in linear feet, the estimated structure linear feet and square feet, roof footprint, sloped roof area and pitch. **Every measurement comes from public lidar surveys** (Devon, Dec 27 2026: "I want strictly use lidar records they are the most accurate"). Companion to the Property graph and Customer Notes Builder.

- Google only finds the address and draws the pictures. No Google length, size, roof outline or height is used, and there is no fallback: where lidar can't measure a house, the page gives the reason and the survey date, shows no number, and asks for a measurement by hand.
- The Google API key is typed into the page and saved only in that browser (localStorage). It is never in this repo. Restrict it in Google Cloud to Geocoding API (address), Maps JavaScript API (live map) and Solar API (roof photo), and to the website address this page is served from.
- The survey files are public and free and need no key. The page asks only for the pieces of the map around the house; the address itself is never sent there.
- `vendor/geotiff-2.1.3.js` is geotiff.js (MIT, see `vendor/geotiff-LICENSE`), for the roof photo. `vendor/laz-perf-0.0.7.js` and `.wasm` are laz-perf (Apache 2.0, see `vendor/laz-perf-LICENSE`), which unpacks the survey points.

## How lidar measures a house (`lidar.js`)

A plane fires laser pulses at the ground; each one records where it landed and how high. USGS publishes the points (3DEP), and copies on Amazon's open data store can be read a piece at a time, about 2 to 8 MB a house.

| Survey | Flown | Counties |
| --- | --- | --- |
| NJ northwest | Apr 2017 to Apr 2018 | Morris, Sussex, Warren, Passaic, Hunterdon, Somerset |
| NJ northeast (Sandy) | 2014 | Hudson, Bergen, Essex and nearby |

The 2017-18 survey is used first where both cover a house. A newer one (2023 to 2025, about four times as dense) covers Bergen, Essex, Hudson, Middlesex, Monmouth, Union and Somerset, but USGS only offers it as large files this page can't read a piece at a time.

1. **Yard and roof:** the yard's level comes from the survey's ground points. Points well above it that lie on a flat or sloped plane are roof; scattered ones are trees.
2. **Which roof:** the one at the address. Google's outline of the building only says which roof is meant and where this building ends, so an attached neighbor is noticed. With no outline, it is the roof at the pin, and the score stops at 60.
3. **Edge:** straight sides are placed where they best part roof from yard. Jogs under 3 ft are left out on Fine detail, 4.3 ft on Normal and 6.6 ft on Rough.
4. **Pitch and sloped surface** come from the roof's planes.

What lidar can't see is worked out from the roof edge:

- **Walls, structure LF and sq ft:** 1.25 ft inside the roof edge, or the overhang learned from your own houses.
- **Gutters:** every roof edge, until you turn one off.
- **Attic sq ft:** the area inside the walls. **Basement/crawl:** a share of it.
- **Decks:** a low flat part next to a taller roof is left out, and the page says so.

**No number** is given for a roof that runs on into a neighbor's (row houses, many two-families), a very large building, a house mostly hidden by trees, a house built or changed after the flight, or where no survey covers the address.

**How close it is** (Dec 27 2026): on 411 random addresses in seven counties, 295 got a number: Morris 61 of 70, Passaic 41 of 50, Bergen 67 of 80, Warren 32 of 40, Sussex 46 of 60, Essex 36 of 50, Hudson 12 of 61. The roof edge was within 5% of public building outlines on 64% of them and within 10% on 81%; where they were far apart, the 2025 state aerial photo usually sided with lidar. On 79 houses flown in both surveys the two agreed within 3.8% on 68% and within 11.7% on 90%. It has not been checked against tape measurements yet. Your on-site numbers will do that.

The version that measured a house is shown behind its score. When `app.js` or `lidar.js` changes, change `VER` in `app.js` and both `?v=` in `index.html` together, so phones don't keep running the old file.

Tests: `node test/lidar.test.js` (made-up points of known size), `node test/page.test.js` (the whole page with a made-up survey and Google faked; needs jsdom).

## Fixing the result

The roof edge isn't drawn over the house. It shows in yellow while Fix corners, Gutters on/off, Roof edge or Remove corner is on; tap the button again to hide it. Edges with no gutter stay marked in orange.

- **Fix corners:** drag a yellow corner; drag a white dot on an edge to add a corner; double-tap a corner to remove it. **Reset** goes back to the lidar outline.
- **Gutters on/off:** the roofline is the gutter line, so every roof edge counts to start with. Tap an edge to take it off (orange dashed), such as a gable end; Gutter LF then leaves it out.
- **Measure:** drag on the picture to read a distance in feet.

## Even numbers

Every measurement shown, copied or saved for the Prospector is the **low end of its likely range** (Devon, Dec 26 2026), and the full range is shown next to it. The lengths written on the outline are as drawn, and the archive keeps the measurement itself so calibration still works. Numbers you type are never lowered. Every number is also an even number: LF and sq ft go up to the next even number, and the lengths written on single sides (and the Measure tool) go to the nearest even foot. On-site numbers you type stay as typed, and the archive keeps the exact numbers so the calibration still learns from them. The outlines in "Copy for the graph" are exact too.

## Live map (Satellite + Map)

Tap **Live map** after a measure. The wall outline (white) sits on a live Google map. Tap **Roof edge** to see the roof outline (yellow) and match it to the roof on **Satellite**. The white line follows the roof edge as you drag it. To set the walls yourself, tap **Walls** and drag the white corners; from then on they stay where you put them and give structure LF and sq ft instead of the 1.25 ft estimate. Under the map a line says what each outline is and which version measured it. Gutters on/off, Remove corner and Measure work on the map too.

The survey and Google's satellite picture are lined up from different sources and can sit a foot or two apart: tap **Move outline** and drag the whole outline onto the roof. The sizes stay the same. If the house changed since the lidar flight, fix the roof edge by hand.

The live map needs Maps JavaScript API enabled on the key.

## Address book

Open **Address book** and load the report files you use in the Prospector (.xlsx/.csv, or its saved-reports .json), or paste addresses. Then type a street, town or customer name in the address box to pick one. The address book is kept only in that browser (localStorage); it is never uploaded or stored in this repo.

## Archive and on-site numbers

Every measurement is saved in the browser's IndexedDB on this device (database `magic-measure`):

- `houses`: one record per address with lidar's first numbers ("auto"), the latest numbers and outline after your fixes ("final"), up to 20 past runs, and the on-site numbers you enter (structure LF, gutter LF, attic and basement/crawl sq ft, foundation, stories, gutter edges checked). Measuring the same address again reopens your outline if you changed it; one you never changed is measured again. Tick "Start over" to ignore what's saved. A house measured before Dec 27 2026 used Google: its old outline is not brought back, and its old numbers move to `preLidar` in the record when you measure it again. Accuracy and calibration count only houses measured by lidar.
- `net`: Google's raw answers (address lookup, building outline, roof photo), reused so a repeat measure needs no Google calls. The roof photo is only reused while the image itself is saved, because Google's image links die after an hour. Google's Maps Platform terms allow caching these for at most 30 days, so they are deleted after 30 days.

Attic sq ft is the area inside the walls. It is in the copied text, where The Inspector reads it for attic prices.

Basement/crawl sq ft is estimated as a share of the structure footprint. For basement/crawl you can also tap 100%, 75%, 50% or 25% of the foundation; the pick is saved with the house, and tapping it again goes back to the learned share. The share is learned from houses with on-site numbers: the same foundation and stories first, then the same foundation, then all houses. Until 3 houses have numbers, it defaults to 90%. The archive card shows the average miss for each item against your on-site numbers, with the last 10 houses compared to earlier ones. Houses whose walls you traced on the live map also feed the overhang calibration.

"Save archive file" exports `houses` as JSON, for a backup or to send to Claude. "Load archive file" merges a file back in. Safari can clear site data after about a week without a visit, unless the page is added to the Home Screen.

## Confidence score and auto-fill

Every measurement gets a score from 0 to 100 and a tier:

- **Auto-fill** (80+ by default): the numbers can fill the Property graph and notes without a site check.
- **Check on site** (55–79): fill, but verify one wall before quoting.
- **Measure by hand** (below 55): the graph does not fill; do not quote.

The score starts at 100 minus twice the structure error band, then known problems cap it: no building outline to confirm the house, part of the roof past the building, or lidar showing a roof on only part of it (60); trees along over half the edge (65) or over 30% (75); a deck left out (75); lidar older than 10 years, which today is every 2014 house (75); walls estimated from the overhang guess (75, or 85 once calibrated on 3 of your houses). Hand-fixing the outline clears all but the last two. So until 3 lidar houses have your on-site structure LF, no estimate goes past "Check on site".

The score is shown on the results card, written as a `Confidence:` line in "Copy for the notes", and sent as `conf` in the `MM-SHAPE` line of "Copy for the graph". Each saved house keeps its score. Once 8 houses have a score and an on-site structure LF, the accuracy report shows each tier's real miss and offers "Use suggested cut-offs" (saved on this device only).

Tests: `node test/confidence.test.js`

## Picture for the Property graph

"Copy for the graph" also carries an `MM-PHOTO` line: a small JPEG (60,000 characters at most) cut from the roof photo around the house, north up, in the same feet as `MM-SHAPE`, so the graph can put it under the roofline to scale. It comes from the Solar API roof image, not the live map, whose tiles can't be copied. If there is no roof image, the line is left out. "Copy for the notes" never has it.

## Pre-estimate all (batch quick measure for the Prospector)

In the Prospector, **Sell › Pre-estimates › Pre-estimate all** opens this page with every account address inside the link (`#pre=…&p=1/3&id=…`). The list is deflated and base64url, split into parts of at most ~30,000 characters because Safari refuses very long addresses; tap each part in the Prospector and the parts wait on this device until all are in. The part after `#` never leaves the browser, and it is wiped from the address bar as soon as it is read.

After you tap **Start**, each address gets the same lidar measure as the Measure button, without the picture: one Geocoding call to find the house (address, map pin and building outline together), then the survey. A house lidar can't measure goes into the file with the reason and no numbers. Results are kept on this device for 30 days (`am-pre`) and never saved to the archive, so they don't change the calibration. Results from before Dec 27 2026 used Google and are measured again.

- **Use Wi-Fi:** each new house reads about 3 MB, so a full list of 6,500 is around 20 GB. Houses close together share pieces.
- The Prospector's **Photo check** list (`&photo=1`) gets the same measure. It no longer asks for roof photos.
- Google calls that really go out (not the 30-day reuse) are counted per month on this device (`am-gcount`). The batch pauses 50 short of the 10,000 free address lookups; **Continue** goes past it, and Google bills the account from there. Google counts per billing account, so set a daily quota in Google Cloud too.
- If the survey or Google stops answering, the batch pauses instead of marking houses as not measurable.
- Three addresses at a time, at least 150 ms between calls to Google (under 400 a minute). The screen stays on while it runs where the browser allows it.
- When it's done it saves **pre-estimates-YYYY-MM-DD.json** (also **Save results for the Prospector** at any time). In the Prospector: Sell › Pre-estimates › **Load results**. A Claude artifact can't hear back from another website, so the file is the way back.
- **Close this list** removes the list; results stay for 30 days.
