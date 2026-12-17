# Magic Measure (roof auto-measure)

Type an address and get the roof edge (gutter line) in linear feet, the estimated structure linear feet and square feet, roof footprint, sloped roof area and pitch. Uses Google's Geocoding API (address + building outline) and Solar API (building insights + roof mask). Companion to the Property graph and Customer Notes Builder.

- The Google API key is typed into the page and saved only in that browser (localStorage). It is never in this repo.
- Restrict the key in Google Cloud to: Geocoding API, Solar API and Maps JavaScript API (for the live map), and to the website address this page is served from.
- Structure comes from Google's building outline when there is one, otherwise it's estimated 1.25 ft inside the roof edge; verify one wall on site.
- `vendor/geotiff-2.1.3.js` is geotiff.js (MIT, see `vendor/geotiff-LICENSE`).

## Which outline counts as the house

Google's Solar data can box just one corner of a big house. So the building outline (Geocoding API v4) decides what the house is, and the roof is traced inside it. If the trace misses part of the house, the outline plus overhang is used. With no outline, a box under 700 sq ft isn't trusted: the trace follows the roof past it, or the result is marked "Don't use this number yet".

Test: `python3 test/partial_building.py` (fakes Google, no key needed).

## Fixing the result

- **Fix corners:** drag a green corner; drag a white dot on an edge to add a corner; double-tap a corner to remove it. **Reset** goes back to Google's outline.
- **Gutters on/off:** tap a roof edge to mark it as having no gutter (orange dashed), such as a gable end. Gutter LF counts only the green edges.
- **Measure:** drag on the picture to read a distance in feet.

## Live map (Satellite + Map)

Tap **Live map** after a measure. The roof outline (green) and wall outline (white) sit on a live Google map. Match the green line to the roof edge on **Satellite**, and the white line to the gray building outline on **Map** view; the white line then gives structure LF and sq ft instead of the 1.25 ft estimate. Gutters on/off, Remove corner and Measure work on the map too. Needs Maps JavaScript API enabled on the key.

## Address book

Open **Address book** and load the report files you use in the Prospector (.xlsx/.csv, or its saved-reports .json), or paste addresses. Then type a street, town or customer name in the address box to pick one. The address book is kept only in that browser (localStorage); it is never uploaded or stored in this repo.
