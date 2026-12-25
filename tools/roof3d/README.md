# Build the roofs' real colours for the 3D map

`roof3d.py` writes `js/map3d/roof.js`: one of 13 roof tones for each real building outline in `js/map3d/buildings.js`, seen in aerial photos. The photos are the [National Agriculture Imagery Program (NAIP)](https://catalog.data.gov/dataset/national-agriculture-imagery-program-naip-imagery) of the US Department of Agriculture, flown in May 2024 at 0.6 m a pixel, public domain by the USDA's own data.gov entry, read through [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com/dataset/naip) (whose own record says only "proprietary", its word for a licence not on its list). It is in Python, not Node like its neighbours, because the photos are GeoTIFFs read a window at a time.

Keep the data folder outside the repository; the tool refuses one inside it. Only the packed tones go in: no picture, address or name.

```sh
python3 -m venv /tmp/roof3d && /tmp/roof3d/bin/pip install numpy scipy rasterio shapely
/tmp/roof3d/bin/python -I tools/roof3d/roof3d.py sample --data /tmp/roofs
python3 -I tools/roof3d/roof3d.py pack --data /tmp/roofs
```

- `sample` needs the network and the four packages. For each area (`--area sf-core`, `sf`, `oakland` or `vegas`; all four without it) it downloads the blocks that hold an outline, one request at a time, and leaves `<area>-roof.json` (the colour, its spread and its pixels) and `<area>-roof-palette.json` (the tone and the warnings) in the data folder. Photos already there are not asked for again; it stops at photos that were fetched for other outlines and do not show all of these.
- `pack` needs only those two files an area, no network and no packages. The same files give the same `roof.js`, byte for byte. It stops, and leaves `roof.js` as it was, where one of an area's first outlines (`first` in `js/map3d/buildings.js`: the tall ones of Oakland and Las Vegas) would change its tone from the one in `roof.js`; to let it, take `roof.js` away first.

A photo is taken from one side, so a roof stands off its outline by up to about half its height. `sample` finds that lean from how the moved outlines land on the picture's own edges, works out which building is seen at each pixel, takes the middle colour of the roof's own pixels (only the lit ones where a neighbour shades it) and the nearest tone.

An outline keeps its neighbourhood's roof colour when it is over 60 m tall, was not seen, or carries a warning: `few` (under 30 pixels), `shadowed`, `green` (leaves over it), `mixed` (no one colour: half its pixels are over 20 levels of 255 from the middle one), `hidden` (over half of it behind a taller building) or `lean` (not sure where the roof is).

| Area | Outlines | With a colour of their own | Not seen | Over 60 m | With a warning |
| --- | --- | --- | --- | --- | --- |
| `sf-core` | 10,522 | 8,479 | 89 | 277 | 1,677 |
| `sf` | 75 | 30 | 9 | 8 | 28 |
| `oakland` | 3,386 | 2,772 | 24 | 60 | 530 |
| `vegas` | 1,396 | 975 | 12 | 139 | 270 |

The files behind the shipped `roof.js` were sampled on December 23, 2026, Oakland's and Las Vegas's on December 25: their first 417 and 432 outlines, the tall ones, are sampled among themselves (`first` in `js/map3d/buildings.js`), so theirs are as they were. A second `sample` of San Francisco's two areas from the same photos gave the same files exactly. The core's were made by an earlier version of the steps: sampled again with these, 98.6% of the roofs without a warning in either have the same tone, so a new `sample` of it changes some characters.

The colours the map draws are not the photo's: `ROOFC` in `js/map3d/real.js` has the painted version of each tone, in the same order. `?m3d-roof=0` draws the roofs as they were, to compare.
