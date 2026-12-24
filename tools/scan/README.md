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
- `shapes.py` turns that into what the map draws: one height above the ground at the building's middle, and up to six masses or one gable.
- `scan3d.js` packs it, and holds back by hand what a scan of 2023 cannot know.

## Which heights are trusted

| Outlines | | |
| --- | --- | --- |
| 9,042 | taken | confidence of 0.6 or more (0.7 for a pitched roof), and at least 2.5 m over where the part starts |
| 88 | taken by hand | left out by the rule, most for having many levels and none of them most of the roof, but the drawn shape was looked at beside the scan (`TAKE` in `scan3d.js`) |
| 4 | set under the roof round them | an outline inside a larger one that turned out lower (`UNDER`) |
| 1,388 | kept as they were | 1,004 unclear, 243 not sure enough, 141 covered by another outline, at the ground, not finished in 2023 (`KEEP`) or without enough points |

A second look at the heights is the City's own [building footprints](https://data.sfgov.org/d/ynuv-fyni) of 2010. Of the clear roofs of 40 m or more, the scan is within a fifth of the City's height for 96%, the outlines' own heights for 66%.

What is drawn is simpler than the scan: a part under 12 m² or less than 2.2 m over the roof round it is left out, a slope that is not one gable is flat at its middle height, and a dome or a spire is only as `js/map3d/heroes.js` or the landmark models have it.
