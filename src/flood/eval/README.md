# Flood depth evaluation

This folder holds labels for checking the depth estimate against real photos.
**No accuracy numbers are claimed yet.** Results stay empty until real labeled
photos exist.

## Files

- `labels.example.csv` — the header only. Copy it to `labels.csv` (not committed
  with personal photos) and add real rows.
- `scripts/flood-eval.mjs` — reads the CSV and prints mean absolute error, the
  share of estimates within +/- 10 cm and +/- 20 cm, and the share of
  "Unable to estimate" results.

## How to collect labeled photos

1. **Safety first.** Never stand in or enter floodwater to take a photo. Shoot
   from a safe place (a porch, a window, a vehicle on dry ground, or higher
   ground).
2. **Only your own photos.** Use photos you took yourself or photos with clear
   permission. Do not include faces, license plates, house numbers, or anything
   that identifies a person or address. Do not commit personal photos to the
   repo; keep `labels.csv` and photos local.
3. **Pick a reference object** from the four supported types: a passenger-car
   tire, a stop sign face, a standing adult, or a street curb. The object must
   stand upright and the waterline must cross it so part is above water and part
   is below.
4. **Measure the true depth** at that object with a ruler, yardstick, or marked
   stick, from the road/ground surface up to the water surface. Record it in cm.
   Write it down at the time; do not guess from memory later.
5. **Mark the photo** (optional helper columns) with fractions of the image from
   0 to 1:
   - `box_x`, `box_y`, `box_width`, `box_height`: a box around the **whole**
     object's expected outline, including the part under water.
   - `waterline_y`: the Y position where the water meets the object.
6. Add a row per photo:

```csv
image_path,true_depth_cm,reference_object,box_x,box_y,box_width,box_height,waterline_y
photos/driveway-tire-01.jpg,32,car_tire,0.32,0.25,0.30,0.45,0.52
```

Rows without the optional marking columns count as "Unable to estimate".

## Run

```bash
npm run flood:eval
npm run flood:eval -- path/to/your.csv
```

Definitions:
- **Unable to estimate rate** = unable rows / all labeled rows.
- **MAE** and **within +/- 10 / 20 cm** use the midpoint of the estimated range,
  over rows that returned an estimate.
- Estimates are rough and advisory only. The app always shows:
  "Do not drive or walk through floodwater. This estimate may be wrong."
