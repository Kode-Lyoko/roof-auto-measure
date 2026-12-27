# Lidar Search (test page)

Type a New Jersey address and get the roof edge, structure, height and pitch from public USGS lidar. Nothing to download: the phone reads only the points around that house. Magic Measure uses the same reader and math (`read.js`, `core.js`).

- **Address:** New Jersey Office of GIS address lookup. No Google and no key.
- **Lidar:** the USGS streaming copy on Amazon (`usgs-lidar-public`). Morris, Passaic and Sussex were flown 2017 to 2018; Bergen, Essex, Hudson and Union in 2014. Additions built later are not in it.
- **No lidar number, no number:** if no roof is found, the page says so. It never falls back to another source.
- **Walls are an estimate:** 1.25 ft inside the roof edge, the same start as Magic Measure. The score stops at 70 because of it.
- **Compare with your tape** saves your numbers in this browser only and shows the typical miss. "Copy results" leaves addresses out.

- **Known limits:** porch roofs count as roof. Attached homes are cut at the property line, which can be a few feet off.

First live check, Dec 27 2026, against sizes published in National Register nominations: Dey Mansion main block 52 x 35 ft, lidar walls 51.5 x 37.5 ft; Steuben House 67 ft long, lidar 68.5 ft.

Files: `core.js` (the math, no page or network code), `read.js` (reads one house), `page.js`, `index.html`, and `vendor/`: copc.js (MIT) with laz-perf (Apache 2.0), as shipped with Potree.

When `core.js` or `page.js` changes, change `VER` in `page.js` and `?v=` in `index.html` together. Saved results from an older `VER` are read again.

Tests: `node test/lidar_core.test.js` and `python3 test/lidar_page.py` (made-up houses, no network).
