#!/usr/bin/env node
// Flood depth evaluation harness.
//
// Reads a CSV of labeled photos and reports:
//   - mean absolute error (cm) of the range midpoint
//   - share of estimates within +/- 10 cm and +/- 20 cm
//   - share of rows that returned "Unable to estimate"
//
// CSV columns (first row is the header):
//   image_path,true_depth_cm,reference_object,box_x,box_y,box_width,box_height,waterline_y
// Only image_path and true_depth_cm are required. The last six columns are
// optional human markings from the photo (fractions of the image, 0 to 1).
// Rows without them count as "Unable to estimate". See src/flood/eval/README.md.
//
// Run: npm run flood:eval            (reads src/flood/eval/labels.csv)
//      npm run flood:eval -- path.csv
//
// No accuracy numbers are printed when the CSV has no labeled rows.

import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const OBS_COLUMNS = ['box_x', 'box_y', 'box_width', 'box_height', 'waterline_y']

function parseLine(line) {
  const cells = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') {
        quoted = false
      } else {
        cur += c
      }
    } else if (c === '"') {
      quoted = true
    } else if (c === ',') {
      cells.push(cur)
      cur = ''
    } else {
      cur += c
    }
  }
  cells.push(cur)
  return cells.map((c) => c.trim())
}

function parseCsv(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'))
  if (lines.length === 0) return []
  const headers = parseLine(lines[0]).map((h) => h.toLowerCase())
  return lines.slice(1).map((line) => {
    const cells = parseLine(line)
    const row = {}
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? ''
    })
    return row
  })
}

const csvPath = resolve(process.argv[2] ?? 'src/flood/eval/labels.csv')
let text
try {
  text = await readFile(csvPath, 'utf8')
} catch {
  console.error(`Could not read ${csvPath}. Copy labels.example.csv to labels.csv and add real labeled photos (see src/flood/eval/README.md).`)
  process.exit(1)
}

const { estimateDepth } = await import('../src/flood/estimateDepth.ts')
const { computeEvalMetrics } = await import('../src/flood/metrics.ts')
const { REFERENCE_OBJECTS } = await import('../src/flood/referenceObjects.ts')

const rows = parseCsv(text)
const samples = []
let skipped = 0

for (const row of rows) {
  const trueDepth = Number(row.true_depth_cm)
  if (!row.true_depth_cm || !Number.isFinite(trueDepth) || trueDepth < 0) {
    skipped++
    continue
  }
  let observations = []
  const type = row.reference_object
  if (type && REFERENCE_OBJECTS[type] && OBS_COLUMNS.every((k) => row[k] !== '' && Number.isFinite(Number(row[k])))) {
    observations = [
      {
        type,
        boundingBox: {
          x: Number(row.box_x),
          y: Number(row.box_y),
          width: Number(row.box_width),
          height: Number(row.box_height),
        },
        waterlineY: Number(row.waterline_y),
      },
    ]
  }
  samples.push({ trueDepthCm: trueDepth, estimate: estimateDepth(observations) })
}

if (samples.length === 0) {
  console.log(`No labeled rows yet in ${csvPath}. Add real labeled photos (see src/flood/eval/README.md). No accuracy numbers are reported until then.`)
  process.exit(0)
}

const m = computeEvalMetrics(samples)
const pct = (v) => (v == null ? 'n/a' : `${(v * 100).toFixed(1)}%`)

console.log(`Flood eval: ${csvPath}`)
console.log(`Labeled rows: ${m.total}${skipped ? ` (skipped ${skipped} rows without a valid true_depth_cm)` : ''}`)
console.log(`Rows with an estimate: ${m.estimated}`)
console.log(`Unable to estimate: ${m.unable} (${pct(m.unable_rate)})`)
console.log(`Mean absolute error (range midpoint): ${m.mae_cm == null ? 'n/a' : `${m.mae_cm.toFixed(1)} cm`}`)
console.log(`Within +/- 10 cm (of rows with an estimate): ${pct(m.within_10cm_rate)}`)
console.log(`Within +/- 20 cm (of rows with an estimate): ${pct(m.within_20cm_rate)}`)
