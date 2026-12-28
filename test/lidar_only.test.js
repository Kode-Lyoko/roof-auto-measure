// Devon, Dec 27 2026: "Make sure all magic measure outlines are from lidar". Fails if another outline source gets into the code.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['app.js', 'index.html', 'lidar/index.html', 'lidar/core.js', 'lidar/read.js', 'lidar/page.js']; let bad = 0;
const ok = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++ };
// the services the pages use: address lookup, map picture, lidar, property lines
const USED = ['https://maps.googleapis.com/maps/api/geocode/json', 'https://maps.googleapis.com/maps/api/js', 'https://geo.nj.gov/arcgis/rest/services/Tasks/NJ_Geocode/', 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/', 'https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/ArcGIS/rest/services/Parcels_Composite_NJ_WM/'];
for (const f of files) {
  const s = read(f), other = (s.match(/https?:\/\/[a-z0-9.-]*(?:googleapis|arcgis|amazonaws|nj\.gov|openstreetmap|overpass|mapbox|microsoft|bing)[^'"`\s?<)]*/gi) || []).filter(u => !USED.some(a => u.startsWith(a)));
  ok(f + ': only the address lookup, map, property lines and lidar', !other.length, other);
  const w = s.match(/solar\.googleapis|buildingInsights|dataLayers|building_outlines|overpass/gi); ok(f + ': no other outline source', !w, w);
}
const a = read('app.js'), i = a.indexOf('async function listMeasure('), list = a.slice(i, a.indexOf('\n}\n', i));
ok('the measurement comes from LidarRead.house', i > 0 && a.includes('LidarRead.house(') && a.includes('res.ld = {'));
ok('the list never asks Google', list.includes('LidarRead.findAddress(') && !/geocode\(|googleapis/.test(list));
ok('outlines that leave the page are stamped lidar', a.includes("src: 'lidar', conf }") && a.includes('S && S.res.ld ? shapeFt()'));
ok('an outline from before lidar is never put back', a.includes('!s || !s.ld'));
if (bad) { console.log(bad + ' failed'); process.exit(1) } console.log('ALL OK');
