// Flood situation: one large button that opens the phone dialer (live mode)
// and adds the existing emergency alert for the caregiver/captain (local-first,
// works offline). Demo mode never dials. After the tap, show large-text flood
// guidance and an OPTIONAL on-device photo depth estimate. The photo step is
// skippable at any time, never blocks the call/alert, and never uploads photos.

import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Banner, Button, Card, SectionTitle } from '../../components/ui'
import {
  detectReferenceObjects,
  hasOnDeviceFloodDetector,
  type DetectorCandidate,
} from '../../flood/detector'
import { floodAlertNote, floodDepthNote } from '../../flood/alertMessages'
import {
  estimateDepth,
  formatDepthRangeCm,
  referenceObjectLabel,
  SAFETY_WARNING,
  UNABLE_TO_ESTIMATE,
  type Box,
  type DepthEstimate,
  type ReferenceObservation,
} from '../../flood/estimateDepth'
import { sanitizePhoto, type SanitizedPhoto } from '../../flood/imageSafety'
import { REFERENCE_OBJECTS, REFERENCE_OBJECT_TYPES, type ReferenceObjectType } from '../../flood/referenceObjects'
import { EMERGENCY_CALL_TARGET, triggerEmergency } from '../../lib/emergency'
import { useIsDemo } from '../../state/demoContext'
import type { ViewCtx } from '../../state/viewContext'

interface Draft {
  type: ReferenceObjectType | null
  box: Box | null
  submergedPct: number
}

const EMPTY_DRAFT: Draft = { type: null, box: null, submergedPct: 50 }

function normalizeBox(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}

function boxStyle(b: Box) {
  return {
    left: `${b.x * 100}%`,
    top: `${b.y * 100}%`,
    width: `${b.width * 100}%`,
    height: `${b.height * 100}%`,
  }
}

function draftObservation(d: Draft): ReferenceObservation | null {
  if (!d.type || !d.box) return null
  const waterlineY = d.box.y + d.box.height * (1 - d.submergedPct / 100)
  return { type: d.type, boundingBox: d.box, waterlineY }
}

const floodButtonCls =
  'flex min-h-16 w-full flex-col items-center justify-center rounded-xl bg-red-600 px-5 py-3 font-bold text-white hover:bg-red-500'

export function FloodSituation({ ctx }: { ctx: ViewCtx }) {
  const demo = useIsDemo()
  const household = ctx.me.household_id ? ctx.data.households.find((h) => h.id === ctx.me.household_id) : undefined

  const [open, setOpen] = useState(false)
  const [demoNote, setDemoNote] = useState(false)
  const loggedRef = useRef(false)
  const fileRequest = useRef(0)
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null)

  const [photoDeclined, setPhotoDeclined] = useState(false)
  const [photo, setPhoto] = useState<SanitizedPhoto | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [detectedCount, setDetectedCount] = useState(0)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [dragBox, setDragBox] = useState<Box | null>(null)
  const dragRef = useRef<{ x: number; y: number } | null>(null)
  const [saved, setSaved] = useState<ReferenceObservation[]>([])
  const [estimate, setEstimate] = useState<DepthEstimate | null>(null)
  const [usedObservations, setUsedObservations] = useState<ReferenceObservation[]>([])
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)

  const takeInputRef = useRef<HTMLInputElement>(null)
  const pickInputRef = useRef<HTMLInputElement>(null)

  // The sanitized photo lives only in memory. Revoke its object URL when replaced or closed.
  useEffect(() => () => { fileRequest.current++ }, [])

  useEffect(() => {
    if (!photo) return
    return () => URL.revokeObjectURL(photo.previewUrl)
  }, [photo])

  if (!household) return null
  const base = { group_id: household.group_id, household_id: household.id, actor_member_id: ctx.me.id }

  const onFlood = () => {
    setOpen(true)
    if (demo) setDemoNote(true)
    if (!loggedRef.current) {
      loggedRef.current = true
      // Fire and forget: the alert is local-first and must never block the dial link.
      void triggerEmergency(ctx.db, base, floodAlertNote(demo))
        .then(() => setAlertFeedback(demo ? 'Simulated emergency report saved.' : 'Emergency report saved on this device. Sync is required for others to see it.'))
        .catch(() => {
          loggedRef.current = false
          setAlertFeedback('Could not save the emergency report. You can still use the phone dialer.')
        })
    }
  }

  const resetPhoto = () => {
    fileRequest.current++
    setPhoto(null)
    setDraft(EMPTY_DRAFT)
    setSaved([])
    setEstimate(null)
    setUsedObservations([])
    setSent(false)
    setPhotoError(null)
    setPhotoBusy(false)
    setDetectedCount(0)
    setDragBox(null)
    dragRef.current = null
  }

  const closeAll = () => {
    resetPhoto()
    setPhotoDeclined(false)
    setDemoNote(false)
    setOpen(false)
    setAlertFeedback(null)
    loggedRef.current = false
  }

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const request = ++fileRequest.current
    setPhotoBusy(true)
    setPhotoError(null)
    try {
      // Re-encode on a canvas: this strips EXIF/GPS and keeps the photo on this device.
      const clean = await sanitizePhoto(file)
      let candidates: DetectorCandidate[] = []
      if (hasOnDeviceFloodDetector()) {
        try {
          const bitmap = await createImageBitmap(clean.blob)
          try {
            candidates = await detectReferenceObjects(bitmap, clean.width, clean.height)
          } finally {
            bitmap.close()
          }
        } catch {
          candidates = []
        }
      }
      if (request !== fileRequest.current) {
        URL.revokeObjectURL(clean.previewUrl)
        return
      }
      setPhoto(clean)
      setSaved([])
      setEstimate(null)
      setUsedObservations([])
      setSent(false)
      setDetectedCount(candidates.length)
      const first = candidates[0]
      if (first && first.boundingBox.height > 0) {
        const b = first.boundingBox
        const frac = (b.y + b.height - first.waterlineY) / b.height
        const pct = Math.min(95, Math.max(5, Math.round((frac * 100) / 5) * 5))
        setDraft({ type: first.type, box: b, submergedPct: pct })
      } else {
        setDraft(EMPTY_DRAFT)
      }
    } catch {
      if (request === fileRequest.current) setPhotoError('Could not use that photo. Try another, or skip this step. The call and alert are not affected.')
    } finally {
      if (request === fileRequest.current) setPhotoBusy(false)
    }
  }

  const pointFromEvent = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    }
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!photo) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const pt = pointFromEvent(e)
    dragRef.current = pt
    setDragBox({ x: pt.x, y: pt.y, width: 0, height: 0 })
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = dragRef.current
    if (!start) return
    setDragBox(normalizeBox(start, pointFromEvent(e)))
  }

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = dragRef.current
    if (!start) return
    dragRef.current = null
    const b = normalizeBox(start, pointFromEvent(e))
    setDragBox(null)
    if (b.width >= 0.04 && b.height >= 0.04) {
      setDraft((d) => ({ ...d, box: b }))
      setEstimate(null)
    }
  }

  const adjustBox = (axis: 'x' | 'y' | 'width' | 'height', amount: number) => {
    setDraft((current) => {
      if (!current.box) return current
      const box = { ...current.box }
      const limits = { x: 1 - box.width, y: 1 - box.height, width: 1 - box.x, height: 1 - box.y }
      box[axis] = Math.max(axis === 'width' || axis === 'height' ? 0.04 : 0, Math.min(limits[axis], box[axis] + amount))
      return { ...current, box }
    })
    setEstimate(null)
  }

  const currentObs = draftObservation(draft)
  const canEstimate = saved.length > 0 || currentObs != null

  const runEstimate = () => {
    const observations = currentObs ? [...saved, currentObs] : saved
    if (observations.length === 0) return
    setEstimate(estimateDepth(observations))
    setUsedObservations(observations)
    setSent(false)
  }

  const addAnother = () => {
    if (!currentObs) return
    setSaved((list) => [...list, currentObs])
    setDraft(EMPTY_DRAFT)
    setEstimate(null)
  }

  const sendToContacts = async () => {
    if (!estimate) return
    setSending(true)
    setPhotoError(null)
    try {
      // Same in-app alert mechanism as the other emergency buttons. No SMS is sent.
      await triggerEmergency(ctx.db, base, floodDepthNote(estimate))
      setSent(true)
    } catch {
      setPhotoError('Could not add the estimate to your alert. Call 911 is not affected.')
    } finally {
      setSending(false)
    }
  }

  const visibleBox = dragBox ?? draft.box

  return (
    <section className="space-y-3" aria-label="Flood emergency">
      {demo ? (
        <button type="button" onClick={onFlood} className={floodButtonCls}>
          <span className="text-2xl font-extrabold">Flood</span>
        </button>
      ) : (
        <a href={EMERGENCY_CALL_TARGET} onClick={onFlood} className={floodButtonCls}>
          <span className="text-2xl font-extrabold">Flood</span>
          <span>Opens 911 in your phone dialer</span>
        </a>
      )}
      {demo && demoNote && open && (
        <p role="status" className="rounded-lg bg-night-800 p-2 text-center text-sm text-night-200">
          Demo: this would open your phone's dialer with 911 and alert your contacts. This demo records a simulated report.
        </p>
      )}

      {open && (
        <div className="space-y-3">
          {alertFeedback && <p role="status">{alertFeedback}</p>}
          <Banner tone="danger">
            <h2 className="text-2xl font-extrabold">Flood: what to do now</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-xl font-semibold">
              <li>Move to higher ground now.</li>
              <li>Do not walk or drive through floodwater. Turn Around, Don&apos;t Drown.</li>
              <li>Stay away from downed power lines and electrical wires.</li>
              <li>Winter: if a frozen pipe burst, shut off the water at the main valve if you can reach it without going into standing water.</li>
              <li>Stay on the line with 911 until they tell you what to do.</li>
            </ul>
            <Button className="mt-3 w-full" onClick={closeAll}>
              Close
            </Button>
          </Banner>

          {photoError && (
            <Banner tone="warn">
              <p>{photoError}</p>
            </Banner>
          )}

          {!photo && !photoDeclined && (
            <Card>
              <SectionTitle>Add a flood photo (optional)</SectionTitle>
              <p className="text-night-200">
                To estimate water depth, this uses your camera or photo library. The photo stays on this phone, is not uploaded
                anywhere, and is deleted when you close this screen.
              </p>
              <p className="mt-2 text-sm text-night-400">
                This step is optional. It works without a signal and never delays the call or your alert.
              </p>
              <div className="mt-3 grid gap-2">
                <Button variant="primary" size="xl" className="w-full" disabled={photoBusy} onClick={() => takeInputRef.current?.click()}>
                  {photoBusy ? 'Preparing photo…' : 'Take a photo'}
                </Button>
                <Button size="xl" className="w-full" disabled={photoBusy} onClick={() => pickInputRef.current?.click()}>
                  Choose a photo
                </Button>
                <Button variant="ghost" onClick={() => setPhotoDeclined(true)}>
                  Skip this step
                </Button>
              </div>
              <input
                ref={takeInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => void onFile(e)}
              />
              <input
                ref={pickInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => void onFile(e)}
              />
            </Card>
          )}

          {photo && !estimate && (
            <Card>
              <SectionTitle>Flood photo</SectionTitle>
              <p className="text-sm text-night-400">The photo stays on this device. Nothing is uploaded.</p>
              {detectedCount > 0 && (
                <p className="mt-1 text-sm text-emerald-300">
                  The on-device detector found {detectedCount} suggestion{detectedCount === 1 ? '' : 's'}. Check the box before you
                  estimate.
                </p>
              )}
              <div className="relative mt-2 overflow-hidden rounded-xl border border-night-700">
                <img src={photo.previewUrl} alt="Flood photo for depth estimate" className="block w-full select-none" draggable={false} />
                <div
                  className="absolute inset-0 cursor-crosshair touch-none"
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerEnd}
                  onPointerCancel={onPointerEnd}
                >
                  {visibleBox && (
                    <div
                      className="pointer-events-none absolute border-4 border-amber-300 bg-amber-300/20"
                      style={boxStyle(visibleBox)}
                    />
                  )}
                  {draft.box && draft.type && !dragBox && (
                    <div
                      className="pointer-events-none absolute left-0 right-0 border-t-4 border-sky-300"
                      style={{ top: `${(draft.box.y + draft.box.height * (1 - draft.submergedPct / 100)) * 100}%` }}
                    />
                  )}
                </div>
              </div>
              <p className="mt-2 text-lg font-semibold">
                {draft.box
                  ? 'Box placed. Drag on the photo to redraw it.'
                  : 'Drag a box around the whole reference object, including the part under water.'}
              </p>
              <Button
                className="mt-2 w-full"
                onClick={() => {
                  setDraft((d) => ({ ...d, box: { x: 0.3, y: 0.3, width: 0.4, height: 0.4 } }))
                  setEstimate(null)
                }}
              >
                Use a box in the center
              </Button>

              {draft.box && (
                <details className="mt-2">
                  <summary className="cursor-pointer">Adjust box with buttons</summary>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Button onClick={() => adjustBox('x', -0.03)}>Move left</Button>
                    <Button onClick={() => adjustBox('x', 0.03)}>Move right</Button>
                    <Button onClick={() => adjustBox('y', -0.03)}>Move up</Button>
                    <Button onClick={() => adjustBox('y', 0.03)}>Move down</Button>
                    <Button onClick={() => adjustBox('width', -0.03)}>Narrower</Button>
                    <Button onClick={() => adjustBox('width', 0.03)}>Wider</Button>
                    <Button onClick={() => adjustBox('height', -0.03)}>Shorter</Button>
                    <Button onClick={() => adjustBox('height', 0.03)}>Taller</Button>
                  </div>
                </details>
              )}
              <p className="mt-4 font-semibold">1. Reference object</p>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {REFERENCE_OBJECT_TYPES.map((t) => (
                  <Button
                    key={t}
                    variant={draft.type === t ? 'primary' : 'secondary'}
                    aria-pressed={draft.type === t}
                    onClick={() => {
                      setDraft((d) => ({ ...d, type: t }))
                      setEstimate(null)
                    }}
                  >
                    {REFERENCE_OBJECTS[t].label}
                  </Button>
                ))}
              </div>
              {draft.type && (
                <p className="mt-2 text-sm text-night-200">
                  {REFERENCE_OBJECTS[draft.type].measureHint}{' '}
                  <span className="text-night-400">{REFERENCE_OBJECTS[draft.type].note}</span>
                </p>
              )}

              {draft.box && draft.type && (
                <label className="mt-4 block font-semibold">
                  2. How much of the object is under water?{' '}
                  <span className="text-porch-200">{draft.submergedPct}%</span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    step={5}
                    value={draft.submergedPct}
                    onChange={(e) => {
                      setDraft((d) => ({ ...d, submergedPct: Number(e.target.value) }))
                      setEstimate(null)
                    }}
                    className="mt-2 h-12 w-full accent-amber-400"
                    aria-label="Percent of the reference object under water"
                  />
                </label>
              )}

              {saved.length > 0 && (
                <p className="mt-3 text-sm text-night-200">
                  Added {saved.length} object{saved.length === 1 ? '' : 's'} to combine:{' '}
                  {saved.map((o) => REFERENCE_OBJECTS[o.type].label).join(', ')}.
                </p>
              )}

              <div className="mt-4 grid gap-2">
                <Button variant="primary" size="xl" className="w-full" disabled={!canEstimate} onClick={runEstimate}>
                  Estimate depth
                </Button>
                {currentObs && (
                  <Button className="w-full" onClick={addAnother}>
                    Add another object
                  </Button>
                )}
                <Button variant="ghost" onClick={resetPhoto}>
                  Choose a different photo
                </Button>
                <Button variant="ghost" onClick={() => setPhotoDeclined(true)}>
                  Skip this step
                </Button>
              </div>
            </Card>
          )}

          {photo && estimate && (
            <Card className="border-amber-500">
              <SectionTitle>Flood depth estimate</SectionTitle>
              <div className="relative overflow-hidden rounded-xl border border-night-700">
                <img
                  src={photo.previewUrl}
                  alt="Flood photo with the reference object highlighted"
                  className="block w-full"
                />
                <div className="pointer-events-none absolute inset-0">
                  {usedObservations.map((o, i) => (
                    <div key={i}>
                      <div className="absolute border-4 border-amber-300 bg-amber-300/10" style={boxStyle(o.boundingBox)}>
                        <span className="absolute left-0 top-0 rounded-br bg-amber-300 px-1 text-xs font-bold text-night-950">
                          {REFERENCE_OBJECTS[o.type].label}
                        </span>
                      </div>
                      <div
                        className="absolute left-0 right-0 border-t-4 border-sky-300"
                        style={{ top: `${o.waterlineY * 100}%` }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {estimate.depth_min_cm != null && estimate.depth_max_cm != null ? (
                <p className="mt-3 text-2xl font-extrabold text-porch-200">Estimated water depth: {formatDepthRangeCm(estimate)}</p>
              ) : (
                <p className="mt-3 text-2xl font-extrabold text-amber-200">{UNABLE_TO_ESTIMATE}</p>
              )}
              <p className="mt-1 text-lg">
                Reference quality: <span className="font-bold capitalize">{estimate.confidence}</span>
              </p>
              <p className="text-lg">
                Reference object: <span className="font-bold">{referenceObjectLabel(estimate)}</span>
              </p>
              {estimate.notes.filter((n) => n !== SAFETY_WARNING && n !== UNABLE_TO_ESTIMATE).length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-night-200">
                  {estimate.notes
                    .filter((n) => n !== SAFETY_WARNING && n !== UNABLE_TO_ESTIMATE)
                    .map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                </ul>
              )}
              <div role="alert" className="mt-3 rounded-xl border-2 border-red-400 bg-red-950 p-3 text-lg font-bold text-red-50">
                {SAFETY_WARNING}
              </div>

              <div className="mt-3 grid gap-2">
                <Button variant="primary" size="xl" className="w-full" disabled={sending || sent} onClick={() => void sendToContacts()}>
                  {sent ? 'Estimate saved' : sending ? 'Saving…' : 'Add estimate to report'}
                </Button>
                {sent && (
                  <p role="status" className="text-center text-sm text-emerald-300">
                    {demo ? 'Simulated estimate saved.' : 'Estimate saved on this device. It appears in Porchlight after sync.'}
                  </p>
                )}
                <Button className="w-full" onClick={resetPhoto}>
                  Choose another photo
                </Button>
                <Button variant="ghost" onClick={closeAll}>
                  Close
                </Button>
              </div>
            </Card>
          )}

          {photoDeclined && (
            <p className="text-sm text-night-400">
              Photo step skipped. You can still use the phone dialer.
            </p>
          )}
        </div>
      )}
    </section>
  )
}
