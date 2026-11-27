# Architecture

PhotoPrint Studio is an npm-workspaces monorepo with three packages and one
dependency direction: `client → shared ← server`. Neither client nor server imports
the other, and nothing in `shared` may reference the DOM, React or Node built-ins.

```
shared/   physical constants, units, runtime validators, document types
client/   React editor: engines (framework-free) + features + stores
server/   optional Express API for validation and re-encoding
```

The product's ordering of priorities is fixed by the specification and is visible
in which layers are pure and tested first: **measurement accuracy → image quality
preservation → correct PDF → reliable layout → editing experience → UI →
performance and privacy.**

---

## 1. Document model

One serialisable object describes an entire sheet
([shared/types/project.js](shared/types/project.js)):

```
ProjectDocument
├── name, revision, savedAt
├── paper   { presetId, widthMm, heightMm, orientation,
│             marginsMm{top,right,bottom,left}, spacingMm{horizontal,vertical},
│             backgroundColor, alignment }
├── assets[] { id, name, widthPx, heightPx, mime, bytes }   ← metadata only
├── edits   { [assetId]: { crop, adjustments, border, text[] } }
├── groups[] { id, name, assetIds[], widthMm, heightMm, quantity,
│              enabled, override? }
├── arrangementMode  'person' | 'row' | 'column'
└── dpi     300 | 600
```

Two rules make this safe:

- **Binary data never enters the document.** Originals live in a module-level
  registry ([client/src/engines/image/assetRegistry.js](client/src/engines/image/assetRegistry.js))
  and in IndexedDB as `Blob`s. The document stays small enough to snapshot for
  undo and to `JSON.stringify` for autosave.
- **Everything is millimetres.** `paper`, `groups`, `crop` fractions and text
  boxes are all declared in mm or as dimensionless fractions.

`getDocument()` / `loadDocument()` on the project store are the only ways the
shape moves in and out, so a persisted project cannot drift into a half-valid state.

## 2. State

| Store | Undoable | Holds |
| --- | --- | --- |
| `useProjectStore` | yes (60 steps) | the document above |
| `useEditorStore` | no | zoom, pan, active tool, preview mode, wizard `step`, busy/export stage |
| `useSelectionStore` | no | kind (`photo`/`text`/`none`), groupId, assetId, slotIndex, textId |
| `useSettingsStore` | no | unit, guides, export options — persisted to `localStorage` |
| `useToastStore` | no | transient notifications |

Undo is a snapshot stack of the *document*, not a diff log, which keeps every
action reversible for free and makes the 60-entry cap easy to reason about. During
a continuous interaction (slider drag, live nudge) actions pass `{history: false}`
and a single committed step is written on release, so one drag is one undo.

Selection is deliberately outside the document: selecting a photo must not mark
the project dirty or pollute history. The wizard `step` (`upload` / `edit` / `grid`)
is view state for the same reason — moving between steps changes nothing in the
document, and every step reads the one store, so going Back cannot lose work.

## 3. Measurement engine

[client/src/engines/measurement/](client/src/engines/measurement/) is the only
place unit conversion happens. It is pure arithmetic with no canvas, no React and
no rounding policy other than "round at the end".

Exact definitions, from [shared/constants/physical.js](shared/constants/physical.js):

```
1 in = 25.4 mm          (definition, not 25.40001)
1 pt = 1/72 in          (PDF spec)
POINTS_PER_MM = 72 / 25.4 = 2.83464567…
```

| Function | Contract |
| --- | --- |
| `toMillimetres(value, unit)` / `fromMillimetres` | the only door between the UI's unit and the engine's mm |
| `mmToPixels(mm, dpi)` | `round(mm / 25.4 × dpi)` — pixels exist only here |
| `mmToPoints(mm)` | `mm × 72 / 25.4`, returned as a float; PDF geometry is never rounded |
| `assessResolution(sourcePx, printedMm, dpi)` | `{dpi, level, upscale, message}` — effective DPI *after* crop and scale |
| `fitBox`, `photoFootprintMm` | contain/cover placement and the true footprint including an outside border |

Consequences that the rest of the code relies on: A4 is 595.276 × 841.890 pt and
A3 is 841.890 × 1190.551 pt because they are computed from 210 × 297 mm and
297 × 420 mm; a 35 × 45 mm frame is 413 × 531 px at 300 DPI and 827 × 1063 px at
600 DPI. No dimension in the codebase is a hand-typed constant that could drift.

Validation lives in [shared/schemas/validation.js](shared/schemas/validation.js)
and returns `{valid, message, value}` instead of throwing, so a form can show the
reason. `validatePaperConfig` additionally rejects margins that leave no printable
area, before the layout engine ever runs.

## 4. Layout engine

[client/src/engines/layout/layoutEngine.js](client/src/engines/layout/layoutEngine.js)
exposes one function, `computeLayout(input)`, and is total and pure: same input,
same output, no clock, no randomness, no `Date`, no DOM.

```
computeLayout({ paper, groups, edits, assets, arrangementMode, dpi })
  → { pages[], placements[], pageCount, placedCount, requestedCount,
      columns, rowsPerColumn, capacityPerPage, area, page, issues[] }
```

`issues[]` is how an impossible request is reported instead of silently truncated —
"only 12 of 40 copies fit", "photo is wider than the printable area".

`placement.key = `${groupId}:${slotIndex}:${pageIndex}`` is the identity used by
selection, the preview and the export model, which is why selecting a photo survives
paging.

Steps: `slots.js` derives the printable area from margins → `pack.js` fits columns
and rows for the group's footprint (which includes any *outside* border) →
`layoutEngine` sequences groups per `arrangementMode`, spills to new pages, applies
manual `override` positions, and returns the result. Capacity comes from the
arithmetic of the sheet, not from a hardcoded 6 × 6.

`useProjectLayout()` memoises this per render pass rather than caching it in the
store, because a derived value stored in state is a second source of truth.

## 5. Image pipeline

[client/src/engines/image/](client/src/engines/image/) turns an immutable asset
plus stored edit parameters into raster bytes. Fixed operation order, and the crop
rectangle is defined *in the oriented space* so it selects identical pixels at any
density:

```
flip → rotate → crop (normalised rect) → fit into the physical frame → adjustments
```

- `pipeline.js` — `renderPhoto(request)` does the drawing; `rotatedBounds` and
  `cropRectangleInPixels` are its geometry; `rasterCacheKey` includes mm size, crop,
  orientation, fit, adjustments signature and background.
- `adjustments.js` — the tone curve as pure functions over an RGBA buffer
  (Rec. 709 luma, fixed order), plus a 3×3 unsharp mask that leaves alpha alone.
- `rasterService.js` — the single entry point. Runs `renderPhoto` in a Web Worker
  when available and on the main thread when not, and keeps an LRU of 24 rendered
  frames. `provideExportRaster` is what the PDF module calls.
- `canvas.js` / `workers/imageWorker.js` — the environment shim and the worker body.

**This is the most important structural decision in the project.** Preview (96 DPI),
PNG export and PDF export (300/600 DPI) all reach pixels through `renderRaster`, so
the editor cannot drift from the print and the print never samples the on-screen
canvas. `CropModal` shows its stage through the same call for the same reason.

## 6. Render model and PDF

[client/src/engines/render/exportModel.js](client/src/engines/render/exportModel.js)
converts a layout into an explicit export document: page size in mm, placements
with mm rectangles, borders, text, print aids, and the raster request for each
photo. `choosePlacementFormat` decides per image whether bytes go in as PNG
(transparency present) or JPEG (opaque, quality setting) — never a blanket format.

[client/src/engines/pdf/](client/src/engines/pdf/) consumes that model and knows
nothing about React, the DOM or Fabric:

| Module | Responsibility |
| --- | --- |
| `PdfDocument.js` | `createPdf()` — page tree, resource lifecycle, output bytes |
| `PdfPageBuilder.js` | one page: background, photos, borders, text, print aids |
| `PdfImageRenderer.js` | embeds a raster at an exact mm rect (`expectedRasterSize` guards the density) |
| `PdfTextRenderer.js` | vector text via PDF standard-14 fonts, mm font sizes, alignment, plate background |
| `PdfBorderRenderer.js` | inside/center/outside borders and crop marks as vector paths |
| `PdfValidator.js` | reopens the finished bytes and asserts page sizes and photo rects |
| `color.js`, `fonts.js` | hex/rgb → PDF colour, standard-font resolution (no font binary bundled) |

The raster bytes arrive through an **injected async provider**, so the whole PDF
engine runs in Node with no canvas — that is how
[pdfExport.test.js](client/src/engines/pdf/tests/pdfExport.test.js) can export a
document and measure it back. See [EXPORT_SPECIFICATION.md](EXPORT_SPECIFICATION.md).

## 7. Sheet preview — the Fabric deviation

The specification asked for Fabric.js 6 as the canvas layer. **This build does not
use it**, and `fabric` has been removed from
[client/package.json](client/package.json) rather than left as dead weight.

The preview is DOM: [SheetPreview.jsx](client/src/components/common/SheetPreview.jsx)
renders one div whose `width`/`height` are `page.widthMm × pixelsPerMm`, so the
aspect ratio is the paper's real ratio at every zoom level, with each placement an
absolutely-positioned element at `xMm × pixelsPerMm`. Rulers and grid are separate
mm-derived layers
([SheetRulers.jsx](client/src/components/common/SheetRulers.jsx)).

`pixelsPerMm` is always `BASE_PIXELS_PER_MM × zoom`, and `zoom` is a dimensionless
multiplier of that base — never a pixel-per-millimetre value. Any code that measures
the viewport in screen pixels and the sheet in millimetres has to divide by both,
which is what `zoomToFitSheet` in
[useEditorStore.js](client/src/store/useEditorStore.js) exists to do in one place.
The workspace keeps the fitted value live: a `ResizeObserver` writes the measured
viewport into the store, and the fit effect refits from it while `fitToScreen` is on.
Manual zoom (`+`, `-`, Ctrl + scroll) turns that mode off; the fit button turns it back on.

Why the substitution is the better engineering answer here:

1. **Preview and print share one source of truth.** A Fabric scene keeps its own
   object transforms, filters and pixel cache. The moment the preview owns a second
   image transform, it can disagree with the print — the exact failure the spec's
   top priorities forbid. With DOM positioning, the *only* pixel-producing code is
   `renderPhoto`, which the PDF also uses.
2. **Fabric's image filters cannot express the tone curve honestly.** The pipeline's
   fixed-order, alpha-preserving adjustments must be applied at export density by the
   same function that produced the preview; a scene-graph filter stack would be a
   second implementation of `adjustments.js`.
3. **The interaction surface needed is small and is fully covered:** selection,
   drag, keyboard nudge, snap-to-grid, zoom and pan. Fabric's cost is a 300 kB-class
   dependency plus a coordinate system that must be kept in sync with mm.

What this means in practice: dragging a photo writes `setGroupOverride(...,
{lockedPosition: true})`, and selection state lives in `useSelectionStore`. The
"adapter layer" the spec asked for is `SheetPreview` + `useProjectLayout` — feature
code above it passes data and never touches positioning maths. Reintroducing a
canvas library would be a rendering-backend swap inside
`components/common/`, not a rewrite.

## 8. Features

`client/src/features/` holds UI-facing slices; each is components + a thin service,
and any rule that affects output lives in an engine:

- `upload` — file intake, decode via `imageMetadata`, `validateImageFile`
- `photo-groups` — per-person groups, quantity, order, enable/disable
- `image-editing` — `PhotoPanel` (transform + adjustments), `CropModal`
- `text-editor` — `TextPanel`, `textService` for new-box geometry
- `paper-settings` — size, margins, spacing, alignment, background
- `auto-layout` — `layoutService.js` adapts a project into `computeLayout` input
- `pdf-export` — `ExportDialog`, `usePdfExport`, `pdfExportService`
- `projects` — IndexedDB save/open via `persistence.js`

## 9. Optional API

[server/](server/) is a small Express 5 app that the browser does not need.

```
GET    /api/health              ceilings: bytes, files, pixels, timeout, scratch lifetime
POST   /api/images/inspect      decode-authoritative verdicts per file
POST   /api/images/process      EXIF-baked, alpha-preserving re-encode → scratch reference
GET    /api/scratch/:name       fetch a result (no-store)
DELETE /api/scratch/:name       forget it now
```

Security posture (Part 14 of the specification), all covered by tests:

- an upload's stored name comes from `crypto.randomBytes`; the client's filename is
  never used, so traversal is unreachable at write time
- a reference name on read is **allow-listed** against the exact shape this module
  generates (`up-…` / `img-….png|jpg|webp`), so encoded traversal, drive letters and
  surprises fail before a filesystem call
- multer limits bound bytes and file count before anything is buffered; the pixel
  budget is enforced by the project's own check with its own message
- every job runs under `withTimeout` (default 30 s) → 504
- upload parts are deleted *before* the response is sent; results expire with a
  sweeper (`startScratchSweeper`) that also runs at boot
- rate limits are per application instance (30/min process, 120/min validate)
- [utils/logger.js](server/src/utils/logger.js) prints id, method, route, status,
  ms and bytes. Not a filename, not a path, not a byte of image content.

Errors are named classes carrying `{status, code, details}`
([server/src/errors.js](server/src/errors.js)); the error handler is the only place
they become JSON, and a 500 never leaks a stack.

## 10. Persistence

[persistence.js](client/src/services/persistence.js) is a thin IndexedDB wrapper
(`photoprint-projects` for documents, `photoprint-assets` for blobs) with
`isPersistenceAvailable()` for private-window fallback. `useAutosave` debounces a
save of the document plus any new asset blobs; opening a project re-registers blobs
and clears the raster cache so no stale frame can be reused.

## 11. Extension points

Deliberately narrow, because the seams are where correctness lives:

- **New paper or photo preset** → add to `PHOTO_PRESETS` / `PAPER_PRESETS` in
  `shared/constants/physical.js`. Layout, validation and export follow automatically.
- **New adjustment** → one entry in `ADJUSTMENT_FIELDS` + `ADJUSTMENT_RANGES`, plus
  its maths in `adjustments.js`. Sliders, cache keys and export inherit it.
- **New arrangement mode** → `ARRANGEMENT_MODE` plus a sequencing branch in
  `pack.js`; nothing upstream needs to know.
- **New export target** → build it from `buildExportDocument`; do not add a second
  way to obtain pixels.
