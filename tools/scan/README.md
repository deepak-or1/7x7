# Measure the real roofs for the 3D map

`js/map3d/scan.js` holds how high each real building of San Francisco's core and of downtown Oakland stands and what is on its roof: its steps, its rooftop rooms, its ridges and vaults. It is measured in the laser scans of the [USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program): San Francisco's (project CA_SanFrancisco_B23, flown on April 20, 2023, about 100 points a square metre), and for Oakland that of Alameda County (project CA_AlamedaCounty_2021_B21: flown in 2019, and for the south edge in June and July 2021, both about 40 points a square metre). The scans are public domain; the survey asks to be acknowledged, and that anyone who changes the data says how. The shipped file is simplified, as below, and is not approved or endorsed by the survey.

Keep the data folders outside the repository, one an area; the tools refuse one inside it. They end at about 1 GB; no point of a scan goes into the repository.

```sh
python3 -m venv /tmp/scan && /tmp/scan/bin/pip install numpy scipy shapely rasterio laspy lazrs
/tmp/scan/bin/python -I tools/scan/measure.py --data /tmp/roofscan
/tmp/scan/bin/python -I tools/scan/shapes.py --data /tmp/roofscan
node tools/scan3d.js --data /tmp/roofscan

/tmp/scan/bin/python -I tools/scan/measure.py --data /tmp/roofscan-oakland --area oakland
/tmp/scan/bin/python -I tools/scan/shapes.py --data /tmp/roofscan-oakland
node tools/scan3d.js --data /tmp/roofscan-oakland
```

`shapes.py` and `scan3d.js` know the area by the sum of the outlines that were measured. `scan3d.js` makes that area again and leaves the other as `scan.js` has it.

- `measure.py` needs the network: 9.3 GB in tiles for San Francisco, 2.1 GB for Oakland, one request at a time, each deleted once it is reduced to half-metre cells. A tile that is not there (404) is named as it is met: nine of the 32 round Oakland's outlines are, squares that only one of its two flights covers. Two more, both flights' of its north-west corner, are named and skipped on purpose (`skip` in `measure.py`): only lower outlines reach there, and `scan.js` was made without them, so a new run gives the same. Taken off that list they are asked for, and the outlines there are measured with what they hold. Where a whole flight, or every tile of an outline, is missing it stops before measuring, as the address is then wrong. It stops at once at a folder that holds the other area's data. It measures every outline of `js/map3d/buildings.js`: the heights its flat parts lie at, the slopes, and how sure that is.
- `shapes.py` turns that into what the map draws: one height above the ground at the building's middle, and up to six masses, one gable, one roof sloping from every side, or up to twelve wings: the roof cut along its walls into stretches, each flat, of two slopes, a vault or one slope, so a ridge turns with an L or a cross and the bays of a shed lie side by side. A roof is drawn in wings only where that is far nearer the scan, and not on a tower whose roof is not clearly pitched. A court is left open if it is 60 m² or more, 4 m or more wide and 5 m or more deep as it would be drawn. A room of slanting sides is drawn as an oblong of its size.
- `scan3d.js` packs it, refuses a measurement made for other outlines than `buildings.js` has now, and holds back by hand what the scan cannot know: what was built after it.

The lists made by hand (`HAND` in `shapes.py`; `keep`, `under`, `park`, `take` and `walls` of `AREAS` in `scan3d.js`) are kept by area and go by an outline's place in `buildings.js`. Each file has the sum of the outlines an area's lists were made for (`SUM`, `sum`) and stops at any other: find each building again, then set it. A building of `HAND`, `take` or `walls` that the scan gives no height stops them too.

## Which heights are trusted

San Francisco, 10,522 outlines; Oakland's 3,386 by the same rules are below.

| Outlines | | |
| --- | --- | --- |
| 9,035 | taken | confidence of 0.6 or more (0.7 for a pitched roof), and at least 2.5 m over where the part starts |
| 443 | taken by the second rule | many levels and none of them most of the roof, or not sure enough, but the drawn roof is far nearer the scan than the old height was: the mean error, cell by cell, falls by 1 m or more to 0.6 of it or less, and ends either under 2.5 m with no more than 30% of the roof over 2 m off, or under 0.4 of what it was and 0.15 of the building's height. Both errors over the same cells: where the outline runs a little over the building next door, that one's edge is left out of both. Never a part covered by another outline, at the ground, without enough points or less than 5 m wide |
| 372 | taken by the third rule | many levels, or not sure enough, but what would be drawn is the scan's own roof: within 1 m of it on average, cell by cell, no more than 12% of the roof over 2 m off, and no further off than the old height was. The same cells, and the second rule's limits on what is covered, at the ground or narrow |
| 13 | taken by hand | left out by the rules, but the drawn shape was looked at beside the scan (`take` in `scan3d.js`) |
| 13 | roofs read by hand | domes, spires, crossed gables, a roof sunk in its screen, a glass roof in a court: what the rules cannot name (`HAND` in `shapes.py`) |
| 14 | set under the roof round them | an outline inside a larger one that hid it and turned out lower (`under`) |
| 7 | Oracle Park's parts | its light towers, clock tower and scoreboard, lattice to the scan, each to the top it finds (`park`); they show only without the park's own model |
| 625 | kept as they were | 412 unclear, 77 not sure enough, 129 covered by another outline, at the ground or without enough points, 7 the scan cannot know or no shape here comes near: not finished in 2023, a tree over a low house, the Cathedral of Saint Mary (`keep`) |

A second look at the heights is the City's own [building footprints](https://data.sfgov.org/d/ynuv-fyni) of 2010. Of the clear roofs of 40 m or more, the scan is within a fifth of the City's height for 96%, the outlines' own heights for 66%. Of the 372 the third rule takes, 333 have a height there: the scan's is within 0.5 m of it for half and 1.5 m for 95%; of the outlines the first two rules take that the third would take as well, 0.4 m and 2.0 m.

What is drawn is simpler than the scan: a part under 12 m² or less than 2.2 m over the roof round it is left out, a wing under 24 m², or one a slope explains little better than a flat roof, is flat at its middle height, and so is a ridge at a slant to the walls; and a dome or a spire is only as `HAND`, `js/map3d/heroes.js` or the landmark models have it.

## Oakland

The 3,386 outlines of downtown Oakland by the same rules: 3,050 take the scan's height, 336 keep theirs. The first 417, those of 15 m or taller, came first and are measured among themselves (`first` in `js/map3d/buildings.js`), so what the low ones round them are changes nothing of theirs: 352 take the scan's height, 65 keep theirs.

| Of the first 417 | |
| --- | --- |
| 283 | taken |
| 36, 1 | taken by the second rule, by the third |
| 10 | taken by hand (`take`): the pointed roofs of the Federal Building, the steps of one building at City Center and four small ones |
| 14 | roofs read by hand (`HAND`): City Hall's tower on its three floors, the glass walls of the Cathedral of Christ the Light, the Federal Building's pavilion, a building that shares its outline with the lower one behind it; four whose outline runs over the edge of a taller building next door, and one with the crane that built it; a roof garden, a garden and three courts, whose trees are no storeys |
| 8 | set to the roof round or under them (`under`): four parts of City Hall and two outlines drawn twice; the two towers of the Federal Building where their pointed roofs start |
| 6 | of those, faced by hand (`walls`), as the records do not say and the look their number gave them was another: City Hall and its parts in pale stone, the Cathedral of Christ the Light in pale glass, its leaning sides too |
| 65 | kept as they were: 19 at the ground (16 of them built after the plane passed; a terrace, an empty lot and a car park), 19 covered by another outline, 11 unclear or not sure enough, 9 without enough points, too narrow or no higher than where they start, 7 by hand (`keep`): six built since, and the roof that a storey over it stands on |

| Of the other 2,969 | |
| --- | --- |
| 1,953 | taken |
| 414, 193 | taken by the second rule, by the third |
| 138 | taken by hand (`take`): small houses with too few points for the rules, whose drawn roof comes within 1.2 m of the scan on average and a metre or more nearer than the old height; each looked at beside its scan and the photo |
| 271 | kept as they were: 221 unclear or not sure enough, 22 at the ground (gone, or built since), 16 without enough points (13 of them in the north-west corner, whose two tiles are skipped), 9 no higher than where they start, 2 covered by another outline, 1 by hand (`keep`: a tree over it) |

Most of these have no height in OpenStreetMap; `tools/buildings3d.js` gives them one by kind and size, the middle of what the scan found for such buildings, and that is what the ones kept as they were have. On 30 of them a tree beside the roof would have stood on it as a block: those parts are left out by hand (`TREES` in `shapes.py`).

The plane passed over downtown in 2019, so what was built since keeps the height the outline has. Which those are was read from the USDA's air photo of May 2024 beside the scan. There is no second survey of Oakland's heights as there is of San Francisco's; the outlines' own heights are the only other source. Of the 95 measured roofs that are 40 m or more in either, 71 are within a fifth of each other; each of the other 24 was looked at beside the photo.
