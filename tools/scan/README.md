# Measure the real roofs for the 3D map

`js/map3d/scan.js` holds how high each real building of San Francisco's core stands and what is on its roof: its steps, its rooftop rooms, its ridges and vaults. It is measured in the laser scan of the city by the [USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program) (project CA_SanFrancisco_B23, flown on April 20, 2023, about 100 points a square metre). The scan is public domain; the survey asks to be acknowledged, and that anyone who changes the data says how. The shipped file is simplified, as below, and is not approved or endorsed by the survey.

Keep the data folder outside the repository; the tools refuse one inside it. It ends at about 1 GB; no point of the scan goes into the repository.

```sh
python3 -m venv /tmp/scan && /tmp/scan/bin/pip install numpy scipy shapely rasterio laspy lazrs
/tmp/scan/bin/python -I tools/scan/measure.py --data /tmp/roofscan
/tmp/scan/bin/python -I tools/scan/shapes.py --data /tmp/roofscan
node tools/scan3d.js --data /tmp/roofscan
```

- `measure.py` needs the network: 9.3 GB in tiles, one request at a time, each deleted once it is reduced to half-metre cells. It measures every outline of `js/map3d/buildings.js`: the heights its flat parts lie at, the slopes, and how sure that is.
- `shapes.py` turns that into what the map draws: one height above the ground at the building's middle, and up to six masses, one gable, one roof sloping from every side, or up to twelve wings: the roof cut along its walls into stretches, each flat, of two slopes, a vault or one slope, so a ridge turns with an L or a cross and the bays of a shed lie side by side. A roof is drawn in wings only where that is far nearer the scan, and not on a tower whose roof is not clearly pitched. A court is left open if it is 60 m² or more, 4 m or more wide and 5 m or more deep as it would be drawn. A room of slanting sides is drawn as an oblong of its size.
- `scan3d.js` packs it, refuses a measurement made for other outlines than `buildings.js` has now, and holds back by hand what a scan of 2023 cannot know.

The lists made by hand (`HAND` in `shapes.py`; `KEEP`, `UNDER`, `PARK` and `TAKE` in `scan3d.js`) go by an outline's place in `buildings.js`. Each file has the sum of the outlines its lists were made for (`SUM`) and stops at any other: find each building again, then set it. A building of `HAND` or `TAKE` that the scan gives no height stops them too.

## Which heights are trusted

| Outlines | | |
| --- | --- | --- |
| 9,035 | taken | confidence of 0.6 or more (0.7 for a pitched roof), and at least 2.5 m over where the part starts |
| 443 | taken by the second rule | many levels and none of them most of the roof, or not sure enough, but the drawn roof is far nearer the scan than the old height was: the mean error, cell by cell, falls by 1 m or more to 0.6 of it or less, and ends either under 2.5 m with no more than 30% of the roof over 2 m off, or under 0.4 of what it was and 0.15 of the building's height. Both errors over the same cells: where the outline runs a little over the building next door, that one's edge is left out of both. Never a part covered by another outline, at the ground, without enough points or less than 5 m wide |
| 372 | taken by the third rule | many levels, or not sure enough, but what would be drawn is the scan's own roof: within 1 m of it on average, cell by cell, no more than 12% of the roof over 2 m off, and no further off than the old height was. The same cells, and the second rule's limits on what is covered, at the ground or narrow |
| 13 | taken by hand | left out by the rules, but the drawn shape was looked at beside the scan (`TAKE` in `scan3d.js`) |
| 13 | roofs read by hand | domes, spires, crossed gables, a roof sunk in its screen, a glass roof in a court: what the rules cannot name (`HAND` in `shapes.py`) |
| 14 | set under the roof round them | an outline inside a larger one that hid it and turned out lower (`UNDER`) |
| 7 | Oracle Park's parts | its light towers, clock tower and scoreboard, lattice to the scan, each to the top it finds (`PARK`); they show only without the park's own model |
| 625 | kept as they were | 412 unclear, 77 not sure enough, 129 covered by another outline, at the ground or without enough points, 7 the scan cannot know or no shape here comes near: not finished in 2023, a tree over a low house, the Cathedral of Saint Mary (`KEEP`) |

A second look at the heights is the City's own [building footprints](https://data.sfgov.org/d/ynuv-fyni) of 2010. Of the clear roofs of 40 m or more, the scan is within a fifth of the City's height for 96%, the outlines' own heights for 66%. Of the 372 the third rule takes, 333 have a height there: the scan's is within 0.5 m of it for half and 1.5 m for 95%; of the outlines the first two rules take that the third would take as well, 0.4 m and 2.0 m.

What is drawn is simpler than the scan: a part under 12 m² or less than 2.2 m over the roof round it is left out, a wing under 24 m², or one a slope explains little better than a flat roof, is flat at its middle height, and so is a ridge at a slant to the walls; and a dome or a spire is only as `HAND`, `js/map3d/heroes.js` or the landmark models have it.
