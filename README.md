# Roof auto-measure

Type an address and get the roof edge (gutter line) in linear feet, the estimated structure linear feet and square feet, roof footprint, sloped roof area and pitch. Uses Google's Geocoding API and Solar API (building insights + roof mask). Companion to the Property graph and Customer Notes Builder.

- The Google API key is typed into the page and saved only in that browser (localStorage). It is never in this repo.
- Restrict the key in Google Cloud to: Geocoding API and Solar API, and to the website address this page is served from.
- Structure is estimated 1.25 ft inside the roof edge; verify one wall on site.
- `vendor/geotiff-2.1.3.js` is geotiff.js (MIT, see `vendor/geotiff-LICENSE`).
