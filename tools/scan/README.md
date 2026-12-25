# Measure the real roofs for the 3D map

`js/map3d/scan.js` holds how high each real building of San Francisco's core stands and what is on its roof: its steps, its rooftop rooms, its gable. It is measured in the laser scan of the city by the [USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program) (project CA_SanFrancisco_B23, flown on April 20, 2023, about 100 points a square metre). The scan is public domain; the survey asks to be acknowledged, and that anyone who changes the data says how. The shipped file is simplified, as below, and is not approved or endorsed by the survey.

Keep the data folder outside the repository; the tools refuse one inside it. It ends at about 1 GB; no point of the scan goes into the repository.

```sh
python3 -m venv /tmp/scan && /tmp/scan/bin/pip install numpy scipy shapely rasterio laspy lazrs
/tmp/scan/bin/python -I tools/scan/measure.py --data /tmp/roofscan
/tmp/scan/bin/python -I tools/scan/shapes.py --data /tmp/roofscan
node tools/scan3d.js --data /tmp/roofscan
```

- `measure.py` needs the network: 9.3 GB in tiles, one request at a time, each deleted once it is reduced to half-metre cells. It measures every outline of `js/map3d/buildings.js`: the heights its flat parts lie at, the slopes, and how sure that is.
- `shapes.py` turns that into what the map draws: one height above the ground at the building's middle, and up to six masses, one gable or one roof sloping from every side. A court is left open if it is 60 m² or more, 4 m or more wide and 5 m or more deep as it would be drawn. A room of slanting sides is drawn as an oblong of its size.
- `scan3d.js` packs it, refuses a measurement made for other outlines than `buildings.js` has now, and holds back by hand what a scan of 2023 cannot know.

The lists made by hand (`HAND` in `shapes.py`; `KEEP`, `UNDER` and `TAKE` in `scan3d.js`) go by an outline's place in `buildings.js`. Each file has the sum of the outlines its lists were made for (`SUM`) and stops at any other: find each building again, then set it. A building of `HAND` or `TAKE` that the scan gives no height stops them too.

## Which heights are trusted

| Outlines | | |
| --- | --- | --- |
| 9,039 | taken | confidence of 0.6 or more (0.7 for a pitched roof), and at least 2.5 m over where the part starts |
| 382 | taken by the second rule | many levels and none of them most of the roof, or not sure enough, but the drawn roof is far nearer the scan than the old height was: the mean error, cell by cell, falls by 1 m or more to 0.6 of it or less, and ends either under 2.5 m with no more than 30% of the roof over 2 m off, or under 0.4 of what it was and 0.15 of the building's height. Never a part covered by another outline, at the ground, without enough points or less than 5 m wide |
| 16 | taken by hand | left out by both rules, but the drawn shape was looked at beside the scan (`TAKE` in `scan3d.js`) |
| 6 | roofs read by hand | a dome, spires and crossed gables the rules cannot name (`HAND` in `shapes.py`) |
| 11 | set under the roof round them | an outline inside a larger one that hid it and turned out lower (`UNDER`) |
| 1,068 | kept as they were | 718 unclear, 212 not sure enough, 132 covered by another outline, at the ground or without enough points, 6 the scan cannot know: not finished in 2023, or a tree over a low house (`KEEP`) |

A second look at the heights is the City's own [building footprints](https://data.sfgov.org/d/ynuv-fyni) of 2010. Of the clear roofs of 40 m or more, the scan is within a fifth of the City's height for 96%, the outlines' own heights for 66%.

What is drawn is simpler than the scan: a part under 12 m² or less than 2.2 m over the roof round it is left out, a slope that is neither one gable nor the same from every side is flat at its middle height, and a dome or a spire is only as `HAND`, `js/map3d/heroes.js` or the landmark models have it.
