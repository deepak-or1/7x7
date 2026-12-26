# Build the San Francisco garden map assets

This tool uses the [DataSF Streets (Active and Retired) dataset](https://data.sf.gov/Geographic-Locations-and-Boundaries/Streets-Active-and-Retired/3psu-pn9h). Keep the raw export outside the repository. Supply a Socrata JSON array with `cnn`, `streetname`, `classcode`, `layer`, `active` and `line` fields. The build uses active `STREETS` LineStrings from classes 2–5, ordered by numeric centerline ID within the local and major road groups. The reference snapshot had `data_as_of` set to December 13, 2026 at 03:55 and yielded 14,002 class 3–5 segments and 198 class 2 segments. The JSON export had SHA-256 `ea6d97caaf6cc1a136b4de1c744e0681496db67313d231d8886cb1845c9ff44a`.

For a fresh export, use the public endpoint. The endpoint serves current data, so regenerating the same streets requires an export from the reference snapshot.

```sh
curl --fail --silent --show-error --location --get 'https://data.sfgov.org/resource/3psu-pn9h.json' \
  --data-urlencode '$select=cnn,streetname,classcode,layer,active,line,data_as_of' \
  --data-urlencode '$where=active=true AND line IS NOT NULL' \
  --data-urlencode '$order=cnn' \
  --data-urlencode '$limit=50000' \
  --output /tmp/sf-centerlines.json
```

From the repository root with Node.js 24, build into a temporary directory and check coverage with the same export. Both commands use only Node built-ins. The asset directory defaults to `js/map3d`.

```sh
assets=$(mktemp -d)
node tools/garden3d/build.cjs /tmp/sf-centerlines.json "$assets"
node tools/garden3d/check.cjs /tmp/sf-centerlines.json "$assets"
for file in avenues.js garden.js garden-worker.js pavement.deflate; do
  cmp "$assets/$file" "js/map3d/$file"
done
```

- `avenues.js` contains 808 street-bounded blocks in the five western neighborhoods. The class 2 centerline endpoints on 19th Avenue through CNN 927201, Crossover Drive and Park Presidio Boulevard close faces along State Route 1.
- `garden.js` contains 23,701 packed frontage lots for the other 30 built neighborhoods. `garden-worker.js` combines the packed class 3–5 segments with `paint.js` to paint the street distance field and, in a second pass, the road paint on the big streets (`?m3d-marks`). Class 2 roads have separate meshes. The lots use those centerlines for clearance.
- `pavement.deflate` contains a 1,152 × 1,152 distance field for the city core. It uses the OpenStreetMap building footprints already in `js/map3d/buildings.js`. Regenerating it with another compression library version may change the compressed bytes. Byte-for-byte verification used Node v24.21.0 with zlib 1.3.2.1-motley-8002e91.

The reference flat-ground check covered 27,434 generated building footprints in 35 neighborhoods with zero centerline intersections. It fails if a centerline crosses a main building box or a built neighborhood emits no buildings. It omits runtime terrain, park, landmark, road mesh and surveyed building exclusions. The public data describes street alignment and omits some street types, lane widths and sidewalk widths. The generated houses, gardens and pavement widths are illustrative. The check covers main footprints and treats projecting details, sidewalks and street widths as outside its scope.

It also unpacks every row of houses in `rowdata.js` (written by `tools/rows3d.js`) and fails if a row carries no size its kind of building could have, if a centerline crosses one, or if two stand more than 2 m into each other; and if there are fewer than 50,000, fewer than the file has letters for, or the middle house is not as wide, deep and high as San Francisco's are. The finished file has 71,160 rows and none of these.

`garden-worker.js` paints every street of a class as wide as the next. The map gives it the small streets that are narrower in life after the `#` of its address (`narrow` in `rowdata.js`), and it paints those about 3 m narrower on each side. After those come the streets of Treasure Island and Yerba Buena (`isles` in `rowdata.js`), and then the two bores of the Broadway Tunnel, which it leaves unpainted between the portals (`BORES` in `js/map3d/fabric.js`).
