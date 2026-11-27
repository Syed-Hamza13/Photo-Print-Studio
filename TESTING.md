# Testing

Every claim this project makes about millimetres, DPI and PDF geometry is machine-checked.
This document says what is covered, how to run it, and — just as plainly — what is **not**
covered, so nobody mistakes a green suite for a printed sheet.

## 1. Running the suite

| Command | What it does |
| --- | --- |
| `npm test` | Runs all 136 tests once (`vitest run --config vitest.config.js`). |
| `npm run test:watch` | Same files in watch mode. |
| `npx vitest run --config vitest.config.js <path>` | One file, e.g. `client/src/engines/pdf/tests/pdfExport.test.js`. |
| `npm run lint` | ESLint flat config over `client`, `server`, `shared`, `scripts`. |
| `npm run build` | Production client build (also proves the module graph has no cycles). |

Current state: **136 tests in 14 files, all passing**, `npx eslint .` clean, `npm run build` clean.

Environment is `node` by default. Files that need a DOM carry
`// @vitest-environment jsdom` as their first line (the React component contract tests).
No test needs a browser, a printer, or a network.

## 2. Inventory

### Measurement — the foundation (35 tests)

`client/src/engines/measurement/tests/conversions.test.js` (12)

- `uses the exact inch definition` — 1 in = 25.4 mm, not 25 or 2.54 cm rounded.
- `converts centimetres without drift` — repeated cm↔mm stays inside float tolerance.
- `derives PDF points as mm x 72 / 25.4` — the constant is 2.83464567…, asserted at full precision.
- `round-trips points back to millimetres` — point→mm→point returns the original.
- `produces the spec target rasters at 300 and 600 DPI` — 35×45 mm → 413×531 px and 827×1063 px.
- `never returns a zero or negative raster dimension` — a sub-pixel print still allocates 1 px.
- `inverts pixel conversions at a reference DPI` — px→mm→px is stable at the DPI it claims.
- `treats pixels as unit-only when converting lengths` — px↔px needs no DPI and invents none.
- `throws for an unsupported unit instead of guessing` — `'feet'` is an error, never a silent 0.
- `keeps the physical value stable across a display-unit change` — mm→in→mm leaves the stored float untouched.
- `formats display strings without touching stored precision`
- `rounds predictably for display`

`client/src/engines/measurement/tests/dimensions.test.js` (15)

Border modes and printable-area arithmetic — the spec's "a border must never alter the
declared photo size":

- `reserves no extra area for no border`
- `keeps an inside border within the declared photo size` — footprint stays 35×45.
- `grows by half the thickness for a center-aligned border`
- `grows by the full thickness on each side for an outside border`
- `ignores a negative thickness`
- `subtracts margins exactly`
- `clamps a negative area to zero rather than returning nonsense` — margins larger than the sheet.
- `counts 5 columns x 5 rows of 35x45 on A4 with 10 mm margins and 2 mm gaps`
- `never assumes a hardcoded 6x6 grid` — the capacity is computed, and asserted not to be 36-by-default.
- `returns zero when a single cell cannot fit`
- `aligns within an area`, `covers and contains a frame`
- `detects overlap but not edge contact` — touching edges is legal, overlap is not.
- `detects overflow beyond an area`
- `reduces passport 35x45 to 7:9`

`client/src/engines/measurement/tests/dpi.test.js` (8)

The honest-DPI rule: the app may interpolate, but it may not pretend interpolation is detail.

- `computes effective DPI from pixels and printed width`
- `targets the raster size the exporter must produce`
- `reports the upscale factor honestly`
- `accepts a source that genuinely covers the export density`
- `warns when the export raster is interpolated, never claims added detail`
- `errors below the minimum printable density`
- `errors when there is no source at all`
- `converts a native raster back to its 300 DPI physical size`

### Layout engine (22 tests)

`client/src/engines/layout/tests/layoutEngine.test.js`

Pure and deterministic; the PDF exporter and the on-screen preview consume the same output.

- `is deterministic: identical input produces byte-identical geometry`
- `places a single photo at the margin origin when alignment is start`
- `places all requested copies of an identical group on one page`
- `centres the used area horizontally when space optimisation is off`
- `stretches a full-width row to the printable edge as space optimisation`
- `keeps each person contiguous in person-wise order`
- `starts a new shelf for every group in row-wise mode`
- `lays each group downward in columns in column-wise mode`
- `respects manual group reordering`
- `skips a disabled group entirely`
- `handles different photo dimensions in the same sheet`
- `accounts for an outside border in the reserved footprint`
- `does not let an outside border push a photo off the sheet`
- `shrinks the grid when margins grow`
- `reports an impossible sheet instead of placing nothing silently`
- `reports a photo larger than the printable area`
- `swaps the sheet for landscape and gains columns`
- `flows onto additional pages instead of clipping`
- `splits a group across pages at the block capacity`
- `handles an A3 sheet with two large groups`
- `stops at the page limit and warns about the remainder`
- `honours a locked position and flags the collision it creates`

Overlap and clipping are not asserted by eyeballing; every layout test runs through the
same validators the exporter uses, so "no overlap / nothing outside the printable area"
holds for the 22 cases above rather than for one hand-written example.

### Layout service — state to geometry (7 tests)

`client/src/features/auto-layout/services/layoutService.test.js`

The bridge every screen uses (`useProjectLayout`) — if this is wrong, the preview and the PDF
disagree while both engines are individually correct.

- `keeps a portrait sheet as authored`
- `swaps the edges for landscape instead of rotating values`
- `decorates each placement with the editing parameters the renderer needs` — asset id, name,
  border, texts, and the honest DPI (1200 px across 35 mm is 870.857, asserted as such).
- `honours a per-slot asset override` — swapping photo #2's source changes that slot's DPI only.
- `reports the space left on a single sheet` — 190 × 277 printable minus 8 × (35 × 45).
- `never lets one sheet report less than zero free area`
- `measures free area per sheet page and reports the tightest` — regression: subtracting all
  30 photos from one A4 reported 53.8 cm² free on a sheet that had 132.55 cm² free.

### Raster cache (4 tests)

`client/src/engines/image/rasterService.test.js` — the pipeline both the preview and the
exporter call, with the decoder, canvas and worker stubbed so the assertions are about the
cache rather than about image bytes.

- `shares one render between identical concurrent requests` — regression: eight mounted
  copies used to start eight renders, and each result's object URL was revoked by the next one
  to land in the cache, so seven of eight preview images rendered as broken images.
- `hands out bytes, not object URLs, so no consumer can revoke another`
- `caches by geometry and re-renders when the print size changes`
- `separates a PNG from a JPEG of the same photo`

### Raster pipeline key (6 tests)

`client/src/engines/image/pipeline.test.js`

- `keys a print-sized request by its physical size`
- `accepts a pixel-sized request that has no millimetres` — regression: the crop stage asks
  for a stage-sized raster and supplies no millimetres; reading `.toFixed` off `undefined`
  threw inside the cache key, so the request rejected and the crop stage stayed on
  "preparing image…" forever while the print-result thumbnail next to it rendered fine.
- `separates two pixel-sized requests by their pixels`
- `separates two crop rectangles of the same photo and size`
- `swaps the edges at a quarter turn`, `keeps the box at no rotation`

### PDF export (18 tests)

`client/src/engines/pdf/tests/pdfExport.test.js`

These decode the produced bytes with `pdf-lib` and measure the result — they do not check
that a function was called.

Page geometry (the spec's mandatory A4/A3 portrait + landscape set):

- `writes A4 portrait as 595.276 x 841.890 points`
- `writes A4 landscape as 841.890 x 595.276 points`
- `writes A3 portrait as 841.890 x 1190.551 points`
- `writes A3 landscape as 1190.551 x 841.890 points`
- `writes an arbitrary custom sheet exactly`

Raster requests (proves the exporter asks for print resolution, never the 96-DPI preview):

- `asks for 413 x 531 px for a 35 x 45 mm photo at 300 DPI`
- `asks for 827 x 1063 px for a 35 x 45 mm photo at 600 DPI`
- `requests the target raster size from the provider`

Encoding:

- `embeds a PNG so alpha survives, and reports true 300 DPI`
- `embeds JPEG for an opaque photo instead of converting everything to PNG`
- `renders vector text and a border without rasterising them`

Structure and self-validation:

- `produces one PDF page per layout page`
- `appends a calibration page when requested and counts it correctly`
- `draws crop marks without changing the page size`
- `keeps every crop mark out of the neighbouring photo at a 2 mm gutter` — decodes the page,
  walks the `q`/`cm`/`Do` graphics state and asserts no mark ink lies strictly inside another
  photo's footprint or outside the sheet, and that the surviving ticks are still 3 mm and 1 mm.
- `flags a page whose media box does not match the sheet`
- `refuses to export an empty layout`
- `summarises an export for the UI`

### Server (22 tests)

`server/src/tests/api.test.js` (8) — real HTTP. Each test starts the Express app on
`listen(0)` and talks to it with the global `fetch`; nothing is mocked.

- `answers health with its ceilings and no filesystem details`
- `reports unknown routes in the same error shape`
- `inspects a real upload and keeps no trace of it` — the scratch directory is empty afterwards.
- `never echoes a client filename back or into a log line` — `console.log` is captured during the request.
- `rejects an empty upload with a usable message`
- `publishes a processed file, serves it, and forgets it on request` — 200 → `no-store` GET → 204 → 404.
- `refuses a scratch reference that is not one it issued`
- `limits how often one address may ask for decoding`

`server/src/tests/security.test.js` (7) — Part 14 of the requirements as assertions.

- `accepts a bare token and rejects anything shaped like a path` — `''`, `.`, `..`,
  `../../etc/passwd`, `..\..\windows\system32`, `/`, `a/b.png`, `a\b.png`,
  `C:\Photos\me.jpg`, NUL, padded spaces, `..%2Fsecret`, uppercase.
- `refuses an upload part on the result route`
- `derives names from entropy, never from the upload` — `/^up-[0-9a-z]+-[0-9a-f]{16}$/`
- `maps only supported types to an extension`
- `sweeps expired scratch files and leaves everything else` — removes exactly the two stale
  scratch files; a fresh one and a non-scratch `notes.txt` survive.
- `borrows the shared upload ceilings instead of inventing its own`
- `keeps error payloads to a code and a message`

`server/src/tests/imageProcessor.test.js` (7) — real `sharp` decoding of images generated in-test.

- `reports the format and pixel size a decoder found`
- `refuses bytes that are not a supported image`
- `applies the project pixel ceiling, not a library default` — sizes the image to just exceed
  `LIMITS.maxSourcePixels` rather than trusting Sharp's own cap.
- `turns a decode into a per-file verdict instead of an exception`
- `bakes EXIF rotation into the result so width and height mean what they say` — 600×300 with
  orientation 6 comes back 300×600, and the published file reports orientation 1.
- `keeps transparency and refuses to hide it in a JPEG`
- `stops a runaway job instead of holding a worker forever` — `withTimeout` → 504.

### UI component contract (8 tests)

`client/src/components/tests/uiContract.test.jsx` — React Testing Library, jsdom.

- `displays millimetres in the requested unit without changing the stored value` — 35 mm shows `1.378` in inches.
- `converts an inch entry back to exact millimetres` — typing `2` emits `50.8`.
- `says why an out-of-range size is rejected` — sets `aria-invalid` and names the range.
- `reports every step of a drag but commits the undoable value only on release` — this is what
  keeps a drag from filling the undo stack with 60 entries.
- `offers a reset only when the value differs from its default`
- `renders a real icon component for every tool, never an unknown tag` — `EDITOR_TOOLS` once held
  icon *names* as strings, so `<MousePointer2/>` became an unknown element and the tool rail lost
  every glyph silently. The assertion counts `<svg>` nodes and checks no lowercase tag exists.
- `gives every wrapped control its label instead of swallowing it` — `PropertyField` destructured
  `label` and only re-rendered it for `type="tabs"`, so every select, checkbox, slider and text
  field built through it was anonymous. The export dialog's three Print-aid checkboxes rendered
  with no caption at all.
- `cannot be pressed while it is working` — `loading` implies `disabled`, `aria-busy`, no click.

### Wizard contract (8 tests)

`client/src/components/tests/wizardContract.test.jsx` — the three-step flow: navigation, not
measurement. A step must not be enterable before there is anything to do there, the properties
panel must only offer the controls belonging to the current step, and the capacity readout must
describe the layout the engine actually produced.

- `locks steps 2 and 3 until a photo group exists`, `marks the current step and walks forward only
  when the step is reachable`, `ends the last step on the export dialog instead of a dead Next button`
- `offers the photo controls while editing and the sheet controls while arranging` — step 2 shows
  Group/Photo/Text, step 3 shows Sheet/Group.
- `shows how many copies fit on one sheet at the current margins and gaps`
- `shows one card per photo with the size, copies and DPI it will print at`
- `does not crash on a photo whose bytes the registry never got` — a restored asset has metadata but
  no object URL and no group. The card must still render, marked `gone` and `Not on the sheet`, with
  Edit and Continue disabled rather than thrown.
- `carries a real preset id in every option so the sheet size actually changes` — `PAPER_PRESETS`
  key on `id`, `Select` reads `value`; passing them straight through made every option `value=""`,
  which is both the duplicate-key warning and a preset that silently did nothing. Choosing A3 must
  end up with `widthMm` 297 / `heightMm` 420.

### Viewport zoom (6 tests)

`client/src/store/useEditorStore.test.js` — pure arithmetic, no DOM.

This is the one place a screen measurement and a millimetre measurement meet, and it was wrong for
exactly the reason the mm-first rule warns about: `zoom` is a multiplier of `BASE_PIXELS_PER_MM`
(4 screen px per mm at zoom 1), not a pixel-per-millimetre value. The old fit code divided the
viewport pixels by the sheet millimetres and passed the result straight in as a zoom, so a 666 px
tall workspace fitted A4 at `zoom 2.13` — 213 %, four times too large, with the sheet running off
the screen.

- `returns a zoom multiplier, not a pixel-per-millimetre scale` — 666 px over 297 mm is 2.24 px/mm,
  i.e. zoom 0.53 after the 0.95 margin, and it must be below 1.
- `leaves the whole sheet inside the available box` — four window sizes, sheet px ≤ box px.
- `is limited by whichever edge runs out first` — a wide-short box fits less than a narrow-tall one.
- `never returns a zoom outside the toolbar range` and `falls back to 1 instead of dividing by zero`.
- `keeps the keyboard, wheel and fit paths on the same range` — one `clampZoom` now serves all three.

## 3. Mapping to the specification's mandatory tests

| Requirement | Where |
| --- | --- |
| Physical dimensions: 35×45, 50×50, custom, verified programmatically | `dimensions.test.js`, `pdfExport.test.js` (`writes an arbitrary custom sheet exactly`) |
| A4 and A3, portrait and landscape | `pdfExport.test.js` — four named tests, plus `layoutEngine.test.js` (`swaps the sheet for landscape…`, `handles an A3 sheet…`) |
| DPI: 413×531 @300 and 827×1063 @600 | `conversions.test.js`, `pdfExport.test.js` |
| Layout: no overlap, no clipping | `layoutEngine.test.js` (all 22) + validators in `dimensions.test.js` |
| Print calibration | `pdfExport.test.js` (`appends a calibration page…`, `draws crop marks…`, `keeps every crop mark out of the neighbouring photo…`), `PdfValidator` in `EXPORT_SPECIFICATION.md` §7 |
| Preview and PDF agree | `layoutService.test.js` — both screens call the same decorated placements, so the numbers in §2 of `ARCHITECTURE.md` have one source |
| Upload validation, traversal, cleanup, rate limits, no image logging | `security.test.js`, `api.test.js` |

## 4. What is not automated

Stated plainly, because a suite that hides its holes is worse than a shorter one.

1. **No browser end-to-end tests.** Playwright is not installed. The interaction paths —
   drag-to-position, crop modal, export click — are verified by the component contract tests,
   the pure engines, and manual runs in real browsers (see §5), not by an automated driver.
2. **No `supertest`.** Server tests use real sockets via `fetch`; that is stronger than a mocked
   request object but means headers are only asserted for what the tests ask about.
3. **Raster pixels are not compared.** The image pipeline (`pipeline.js`, `adjustments.js`)
   is exercised through the PDF tests via an injected raster provider. There is no
   golden-image test asserting "brightness +20 looks like this buffer".
4. **IndexedDB persistence** is not covered by an automated test; `jsdom` has no real
   IndexedDB. Manual: save, reload, confirm the project returns. §5.1 records the run done on
   2026-11-26 — it is what found the preview-image defect described there.
5. **Web Worker vs main-thread fallback** is verified only through the shared pipeline call
   path, not by forcing a worker failure in a test.
6. **CSS and print rendering are unverifiable in code.** A PDF page being 595.276 pt wide is
   provable; a printer producing 595.276 pt of paper is not. See §5.

## 5. Manual acceptance — the only test that involves paper

Run `npm run dev`, then in a real browser:

1. Upload a passport photo at least 413 px wide. Confirm the effective-DPI readout agrees with
   `width_px / 35 mm × 25.4` and that a small source warns instead of silently upscaling.
2. Set the group to 35×45 mm, quantity 8, A4 portrait, 10 mm margins. Confirm the status bar
   count equals the layout `placedCount` and the preview shows no touching or cut photos.
3. Export PDF at 300 DPI with crop marks and the calibration page.
4. **Measure the file back, do not trust the download name.** In Node:

   ```js
   import { PDFDocument } from 'pdf-lib';
   const doc = await PDFDocument.load(await readFile('export.pdf'));
   for (const p of doc.getPages()) console.log(p.getSize().width, p.getSize().height);
   ```

   Expected on A4: `595.2755905511811 841.8897637795276`. Tolerance 0.5 pt
   (`EXPORT_SPECIFICATION.md` §7).
5. Open in a PDF viewer, print at **Actual Size / 100 %** with *Fit to Page* off, choose the
   printer's "borderless" or "system" paper matching the sheet, and turn off any "shrink to fit".
6. Measure the printed output with a ruler:
   - passport photo width = 35 mm ± 0.5 mm;
   - 8 photos on the sheet occupy the layout's own reported bounding box;
   - the calibration reference reads its declared length.
7. Record the printer and driver. Deviation here is mechanical — paper feed, scaling defaults,
   bezel — and is **not** document error. `EXPORT_SPECIFICATION.md` §9 keeps the two claims
   separate for exactly this reason: the file can be proven accurate; the printer can only be
   measured.

If step 4 fails, that is a code bug. If step 6 fails but step 4 passed, that is a printer
setting. Never fix the second by changing the first.

## 5.1 The manual run that was actually performed (2026-11-26)

`npm run dev` in one terminal (client `http://localhost:5173`, API `127.0.0.1:8787`), the app in
a real browser, with generated fixtures in `%TEMP%\photoprint-e2e`:

| Fixture | Pixels | Bytes | Used for |
| --- | --- | --- | --- |
| `source.png` | 1200 x 1600 | 13,709 | 35 x 45 mm at 8 and 30 copies |
| `source.jpg` | 1200 x 1600 | 50,559 | JPEG encode path |
| `tiny.jpg` | 240 x 320 | 5,217 | the honest-upscale warning |
| `export.pdf` | — | 1,165,221 | 30 copies at 600 DPI, measured back with `pdf-lib` |

Measured, not assumed:

- Both sheets: media box `595.2755905511812 x 841.8897637795277 pt` = `210.000000 x 297.000000 mm`.
- 30 copies at 600 DPI produced 3 PDF pages (2 sheets + calibration) holding **30 rasters of
  827 x 1063 px**, drawn at **35.0000 x 45.0000 mm**; page 1 carried 25, page 2 carried 5.
  At 300 DPI the same sheet embedded 413 x 531 px.
- Placement geometry in the DOM matched the PDF: `#1 at 10 mm, 10 mm`, next column
  `48.8 mm`, last column right edge `200 mm` — the printable edge.
- `source.png` reported **870.86 DPI** (`1200 / 35 x 25.4`); `tiny.jpg` reported **174.17**
  in `text-danger` and the export dialog said, verbatim, `tiny #1 would print 1.72x larger
  than its 240 px of detail` while still allowing the export.
- Free area for the 30-copy sheet read **132.6 cm²** — the tightest page, not the whole job.
- Reopening a saved project after a reload restored 30 copies, 2 pages, the same positions and
  all 25 page-1 previews decoding.

Four defects came out of this run, each fixed and then re-measured:

1. **Crop marks crossed into the neighbouring photo.** Fixed tick length (3 mm) plus a 1 mm gap
   overshot a 2 mm gutter, so marks landed inside the next photo's area. `drawCropMarks` now
   clamps every tick to the free room between footprints and the sheet edge.
   Before: 42 of 64 segments overlapped a photo area; after: **0**, with ticks still 3 mm and 1 mm.
2. **Free area counted the whole job against one sheet.** See `describeLayout` above.
3. **Seven of eight preview images rendered broken.** The raster cache revoked an object URL as
   soon as an identical request displaced it, killing URLs still mounted in `<img>` elements.
   The cache now holds bytes only and each consumer owns its URL (§ Raster cache). Before:
   1 decoded / 7 broken; after: **8 decoded / 0 broken** and **25 / 25** on the 30-copy sheet.

Also found here: `npm run dev` itself was broken — `spawn('npm.cmd', …)` throws `EINVAL` on
Windows under the CVE-2024-27980 hardening, so `scripts/dev.mjs` now spawns Node against the
Vite and server entry points directly.

**4. The crop stage never showed the photograph** (found from a real 1600 × 793 office photo,
2026-11-27). The modal read `preparing image…` with no `<img>` in the stage while the
print-result thumbnail beside it decoded normally. Cause and proof are in the pipeline test
above. After the fix, measured in the same modal: stage image `248 x 330` decoded, 4 corner
handles, caption `1200 x 1600 of 1200 x 1600 source px`; setting the rectangle to 60 % and
dragging it to the lower-right clamped to `left 40 / top 40` — `720 x 960 of 1200 x 1600
source px` — and the verdict recomputed to `522.51 DPI effective`, which is `720 / 35 × 25.4`.

#### 5.1.1 The wizard run (2026-11-27)

Same dev server and browser, with `wide.jpg` (1600 x 793, 36,771 bytes) as the fixture, walking the
new three-step flow end to end: upload → auto-advance to edit → crop modal → back to the cards →
edit → grid → export.

Measured:

- Step 1 card read `1600 x 793 px`, `35 mm x 45 mm · 8 copies`, `~1161 DPI at this size`
  (`1600 / 35 × 25.4 = 1161.14`) and rendered with **no sidebars**; step 2 restored Group/Photo/Text,
  step 3 Sheet/Group only.
- Crop stage decoded `420 x 208` for this wide source, print-result preview `132 x 170`; all 8 sheet
  thumbnails decoded at `21 x 27`.
- Capacity readout on step 3: `wide — 5 x 5 = 25`, then `At 10 mm margins with 2 mm gaps, 35 mm x
  45 mm photos need 1 page for 8 copies. One more row needs 3 mm of extra room: take 1.5 mm off each
  top and bottom margin.` Setting both to 8.5 mm moved it to `5 x 6 = 30` and switched the hint to
  columns; restoring 10 mm reverted both.
- Export from step 3 verified the page box again: `595.276 x 841.89 pt` = `210 x 297 mm`.

Three defects surfaced, all pre-existing and all silent:

1. **The tool rail had no icons.** `EDITOR_TOOLS` declared `icon` as a string (`'MousePointer2'`),
   and `LeftSidebar` rendered `<Icon/>` from it, so React created six unknown custom elements. The
   rail looked merely plain. `editorConfig.js` now imports the components; the contract test counts
   `<svg>` nodes and asserts no lowercase tag name survives.
2. **Paper presets did nothing.** `PaperPanel` passed `PAPER_PRESETS` (keyed on `id`) straight into
   `Select` (reads `value`), so every `<option>` had `value=""`, React warned about duplicate keys,
   and `applyPaperPreset('')` matched no preset. Choosing A3 now yields `widthMm` 297 / `heightMm` 420.
3. **`PropertyField` swallowed its `label`.** It destructured `label` and re-rendered it only for
   `type="tabs"`, so every select, checkbox, slider, text, number and colour field built through it
   had no caption and no accessible name — most visibly the three Print-aid checkboxes in the export
   dialog, which rendered as bare boxes next to their descriptions. `label` is now forwarded to the
   control that owns it, and `Input` derives an `id` from the label so the `<label for>` binds.

**Known gap, not fixed:** `Tabs` renders `role="tablist"` with no accessible name, so a
`type="tabs"` row is still announced as "tab list" with no caption attached. It is visible and
correct on screen; only the assistive-tech name is missing.

#### 5.1.2 The fit-to-window run (2026-11-27)

Reported from a real screen: the sheet ran off the workspace, `zoom 213 %` in the toolbar, while the
print measurements were correct. That is the bug the section above describes, and the arithmetic
matches the screenshot — a ~750 px tall workspace fitted A4 at `0.95 × (750−84)/297 = 2.13`.

Measured live in the running app (workspace forced to 493 × 616 px, A4 at 10 mm margins):

| State | Zoom | Sheet on screen | Overflow |
| --- | --- | --- | --- |
| Before the fix (old formula) | 213 % | 1789 × 2531 px | far outside the pane |
| After, A4 | 43.7 % | 367 × 519 px | 0 × 0 |
| After, manual Zoom in | 52.4 % | 440 × 622 px | 49 × 86 (user's choice) |
| Fit button pressed again | 43.7 % | 367 × 519 px | 0 × 0 |
| Preset changed to A3 | 31 % | refits | 0 × 0 |
| Preset back to A4 | 43.7 % | refits | 0 × 0 |

The `aria-pressed` state of *Fit sheet to window* now tracks the mode: it is pressed while the sheet
is being fitted, released by any manual zoom, and re-armed by pressing it. Previously the fit effect
called `setZoom`, which set `fitToScreen: false` in the same action that applied the fit — so fit mode
cancelled itself and nothing ever refitted on a window resize or a paper change.

Not observable here: the `ResizeObserver` delivery itself. The in-app automation panel reports
`document.visibilityState === "hidden"`, which freezes `requestAnimationFrame`, and RO callbacks are
delivered on frames — a fresh observer attached in that state received 0 deliveries. The chain was
confirmed once when the panel reported `visible` (workspace 97 → 493 px, store viewport followed to
493 × 616, zoom refitted to 0.4366 with zero overflow), and the user's own window resize is the
remaining case, which needs a visible screen.

### 5.2 What fits on a sheet — the arithmetic, since it is often asked

For 35 × 45 mm passport copies, computed with the real layout engine rather than estimated:

| Sheet | Margins | Gap | Columns × Rows | Per sheet |
| --- | --- | --- | --- | --- |
| A4 portrait | 10 mm | 2 mm | 5 × 5 | 25 |
| A4 portrait | 10 mm | 1 mm | 5 × 6 | 30 |
| A4 portrait | 8 mm | 2 mm | 5 × 6 | 30 |
| A4 portrait | 5 mm | 1 mm | 5 × 6 | 30 |
| A3 portrait | 10 mm | 2 mm | 7 × 8 | 56 |
| A3 portrait | 3 mm | 1 mm | 8 × 9 | 72 |

Six columns of 35 mm need 210 mm — the entire width of an A4 sheet — so **6 × 6 = 36 cannot
fit 35 × 45 mm photos on A4 at any margin or gap**; 5 × 6 = 30 is the ceiling, and it needs
margins of 8 mm or less with a 1 mm–2 mm gap. 6 × 6 fits on A3 with room to spare. This is
paper arithmetic, not a software limit: the engine reports the same numbers the PDF places.

Not measured, and therefore not claimed: anything on paper. No printer was involved.

### 5.3 The calibration-page flag probe (2026-11-27)

A user reported that the extra calibration page always arrived in the exported PDF. The export
dialog does offer an "Add the calibration page" checkbox, so the question was whether the checkbox
was missing or whether it was not believed. It is not believed, and the proof is a flag matrix run
against the real engine (`createPdf` with the test raster provider), through a temporary probe test
file that was deleted afterwards:

| `calibration` | `printGuide` | `pdf.getPageCount()` | sheet pages |
| --- | --- | --- | --- |
| false | false | 1 | 1 |
| **false** | **true** | **2** | 1 |
| true | false | 2 | 1 |
| true | true | 2 | 1 |

`PdfDocument.js` appends the page when `printGuide || calibration`, and both settings default to
`true` in `useSettingsStore`. So unchecking the calibration checkbox alone changes nothing — the
instructions checkbox still asks for the page. The second row is the reported case.

A secondary defect, found while reading the option plumbing: `exportModel.js` coerces `printGuide`
with `Boolean(...)` but leaves `calibration` as `input.options?.calibration ?? 0`, so the same flag
arrives at the writer as a number in one path and a boolean in another. Harmless today because both
are falsy/truthy respectively, but it is why the two rows of the matrix are not obviously identical
in code.

Decision recorded here because it was deliberate: the behaviour was documented in
[README.md](README.md) §8 and §9 rather than changed, on the user's instruction to leave it. The
existing test at `pdfExport.test.js` "appends a calibration page when requested" sets `printGuide`
and expects 2 pages, which is exactly the coupling above — if that pair is ever decoupled, that
assertion must be rewritten first, not left to fail.

### 5.4 Documentation pass (2026-11-27)

README was rewritten as the single entry point a newcomer can read end to end: the problem the tool
solves, a numbered first job, a glossary of the terms the other four documents use, what the app
promises about print accuracy versus what a driver does to it, the known limitations list, the API
route table, and a troubleshooting table. Claims were re-derived from the code rather than copied
forward — the test count was stale at 96 and is now 136, and the paper presets, upload ceilings
(25 MB / 40 files / 60 MP), autosave delay (1.2 s), history depth (60), default margins (10 mm) and
gaps (2 mm) were read from `shared/constants/physical.js`.

Verified again after the edit: `npm test` → 136 passed in 14 files, `npx eslint .` → no output,
`npm run build` → clean.

## 6. Adding a test here

- Geometry or layout: assert in **millimetres first**, convert only in the expected value. A
  test written in pixels cannot tell a DPI bug from a units bug.
- PDF: decode the bytes and measure them. Asserting that a function was called proves the
  call graph, not the paper.
- Never loosen an assertion to make a test pass. If the expected value is wrong, the value in
  the spec document is the referee; if the spec is wrong, say so in the commit.
- Full-precision literals (`2.834645669291339`, `595.2755905511811`) are intentional. The test
  file disables `no-loss-of-precision` because rounding the literal rounds away the defect
  being tested.
