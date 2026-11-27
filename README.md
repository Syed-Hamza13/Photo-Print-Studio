# PhotoPrint Studio

A browser-based passport-photo editor and print-sheet layout tool. Upload face
photos, arrange them on A4 or A3 at exact millimetres, and export a print-ready
PDF whose 35 × 45 mm photo measures 35 × 45 mm when the paper comes out.

No registration, no login, no account, no database of your photos. The files never leave the
machine unless you deliberately start the optional local API.

**This README is the entry point.** It answers, in order: what the tool does, how to run it, how
to do a real job in it, the words the rest of the documentation uses, what it promises about print
accuracy, and what it does not do. If you read one file, read this one; read
[ARCHITECTURE.md](ARCHITECTURE.md) before changing code.

---

## 1. Quick start

```bash
npm install          # one install for all three workspaces
npm run dev          # client on :5173, optional API on :8787
npm run dev -- --no-server   # client only — the editor is fully usable without the API
npm test             # 136 tests across 14 files
npm run lint         # eslint over the whole workspace
npm run build        # production bundle in client/dist
npm run preview      # serve the built bundle
```

Requires Node ≥ 20.11. Open [http://localhost:5173](http://localhost:5173). Nothing else to
configure — there is no `.env`, no database to create and no key to obtain. The editor works with
the API switched off; the backend is an optional service for validating and re-encoding files
outside the browser (§12).

## 2. The problem it solves

A passport-photo shop needs N copies of one person's face at a legally fixed size, on paper a
customer will cut apart. General photo tools fail at this in three specific ways: they lay out in
pixels, so the printed size drifts; they export what is on screen, so the print inherits the
preview's resolution; and they cannot tell you whether a crop still carries enough detail to print.
PhotoPrint Studio is organised around those three failures — see §10.

## 3. A first job, start to finish

1. **Upload** — drop JPG/PNG/WebP files (max 25 MB per file, 40 per batch). Each accepted file
   becomes a *group* named after the file, with one *copy* placed on the sheet.
2. **Edit** — pick a photo, press `C` for the crop tool, and frame the face. The crop is stored as
   fractions of the original, so the original file is never rewritten. Adjust brightness, contrast,
   saturation, exposure, sharpness, warmth or grayscale in the same step.
3. **Grid** — choose the paper, set margins and gaps, set how many copies each person needs, and
   pick an arrangement mode. The capacity readout tells you `columns × rows` per group and exactly
   how many millimetres one more row or column would need.
4. **Export** — the last button opens the export dialog. Choose PDF, pick a DPI, and read the
   "What the printer receives" table before pressing Export PDF. The page box is verified against
   the millimetres you typed before the file downloads.
5. **Print** — in the printer dialog select **Actual Size** or **100 %**, never "Fit to Page". §8
   explains why that one setting matters more than everything else in this app.

Everything autosaves to this browser 1.2 s after you stop typing. `Ctrl/⌘ + Z` walks back through
the last 60 document changes; zooming and tool changes are not document changes and never enter
that history.

## 4. What you get

| Area | Behaviour |
| --- | --- |
| Sizes | Passport 35 × 45 mm is the **default preset, not the limit**. Visa 51 × 51, US 2 × 2 in, ID 25 × 35, stamp 20 × 25, PAN 35 × 25 and any custom size from 5 mm to 500 mm. |
| Paper | A4, A3, A5, US Letter or custom from 50 mm to 1200 mm, portrait or landscape, with per-edge margins and independent horizontal/vertical gaps. |
| Units | mm, cm, in, px everywhere a size is entered or shown. Stored in millimetres, converted at the edge, never mixed. |
| Editing | Crop, rotate, flip, fit, brightness, contrast, saturation, exposure, sharpness, warmth, grayscale. All non-destructive: originals are never rewritten. |
| Groups | One group per person: name, quantity, photo size, individual edits, duplicate, delete, reorder, enable/disable. |
| Layout | Person-wise, row-wise, column-wise or manual placement, with deterministic auto-fill across as many pages as needed. No fixed grid. |
| Text & borders | Names, dates or ID numbers as vector text (Helvetica/Times/Courier), and inside, centered or outside borders in millimetres. |
| Export | Print-ready PDF at 300 or 600 DPI, plus a PNG of any single page. Independent render path — the preview canvas is never the print source. |
| Print aids | Crop marks, a 50 mm calibration bar, and printed instructions on an extra page (§8). |
| Save | Projects persist to IndexedDB in your browser, with autosave. Nothing is uploaded. |
| On screen | The sheet fits the window by itself and refits when you resize the window or change the paper. Zoom is screen scale only — it never touches a millimetre, and the print size you typed is what the PDF gets. |

## 5. Three steps, then the full editor

The step bar above the canvas walks the job in the order a shop actually does it, and every
control stays reachable — Back returns to any earlier step, and the toolbar is never disabled:

| Step | Screen | What you do |
| --- | --- | --- |
| 1 | **Upload photos** | One card per photo with its pixel size, print size, copies and the honest DPI it will print at. Remove or Edit from the card. Nothing is accepted until a file arrives. |
| 2 | **Edit photos** | Crop, rotate, flip, size in mm/cm/in/px and the adjustment sliders. Properties panel shows Group · Photo · Text. |
| 3 | **Grid & export** | Sheet, margins, gaps, arrangement and copies, with a live `columns × rows = capacity` readout per group and the exact millimetres one more row or column needs. Properties panel shows Sheet · Group; the last button opens the export dialog. |

Steps 2 and 3 stay locked until there is a photo group, so a step can never open on an empty screen.

## 6. Layout of the editor

```
┌──────────────────────────── top toolbar ─────────────────────────────┐
│ new · upload · undo · redo · zoom · preview · export image · export  │
├───────────────────── step bar: 1 · 2 · 3 · Back · Next ──────────────┤
├──────────┬──────────────────────────────────────────┬────────────────┤
│  tools   │            sheet preview                 │  properties    │
│  sidebar │  rulers, grid, safe area, center guides, │  photo / text  │
│          │  drag, nudge, selection outline          │  paper         │
├──────────┴──────────────────────────────────────────┴────────────────┤
│ status bar: zoom, sheet, DPI, placed/requested, pages, free area,     │
│             lowest effective DPI, selection size and position         │
└──────────────────────────────────────────────────────────────────────┘
```

### Keyboard

`Ctrl/⌘ + Z` undo · `Ctrl/⌘ + Shift + Z` or `Ctrl/⌘ + Y` redo · `Ctrl/⌘ + S` save ·
`Ctrl/⌘ + E` export · `Ctrl/⌘ + N` new project · `Esc` deselect ·
`Delete`/`Backspace` remove selection · arrows nudge 1 mm (`Shift` 5 mm, `Alt` 0.1 mm) ·
`V C T B F L` tools · `+ -` zoom · `0` reset zoom · `P` preview · `Ctrl/⌘ + scroll` zoom.

Every shortcut above is bound in
[client/src/hooks/useKeyboardShortcuts.js](client/src/hooks/useKeyboardShortcuts.js)
and every toolbar button performs the action its tooltip claims.

## 7. Words this project uses

Reading the other documents is much easier with these defined once.

| Term | Meaning |
| --- | --- |
| **mm-primary** | Millimetres are the only stored unit for geometry. Pixels and PDF points are derived at the moment they are needed (`mm × 72 / 25.4`). |
| **Group** | One person: their source photo(s), print size, copy count and their own edits. Placement, export and the capacity readout all work per group. |
| **Placement** | One printed rectangle on one page — a group's photo at a specific `xMm, yMm` with a specific width and height. |
| **Crop** | Fractions (0–1) of the source image, plus rotation, flip and fit. Stored, never baked into pixels, so the original stays untouched and the crop is reversible. |
| **Footprint** | The space a placement really occupies on the sheet, including its border. Layout reserves the footprint, not the photo. |
| **Safe area** | A guide (3 mm inside the paper by default) showing where ink survives trimming. |
| **Arrangement mode** | `person-wise` (all of person A, then person B), `row-wise`, `column-wise` or `manual`. Same input always produces the same sheet — that determinism is what makes the layout testable. |
| **Effective DPI** | The detail a crop can actually support at the printed size: source pixels inside the crop ÷ printed inches. This is what the warnings quote, not the export DPI you picked. |
| **Zoom** | Screen scale only — a multiplier of 4 screen pixels per millimetre. It changes nothing about the print. |
| **Calibration page** | An optional extra PDF page with a ruled 50 mm line and a 35 × 45 mm frame, to measure with a ruler after printing (§8). |

## 8. Print accuracy: what this app can and cannot promise

Two separate things decide whether a print is the right size:

1. **Document accuracy** — is the PDF's page box exactly 210 × 297 mm, and is the photo exactly
   35 × 45 mm inside it? This app controls that, verifies it and tests it. Every exported page is
   re-read from the written bytes and its MediaBox compared against the millimetres you typed
   ([EXPORT_SPECIFICATION.md](EXPORT_SPECIFICATION.md)).
2. **Printer accuracy** — does the printer reproduce what the PDF says? No software can promise
   that. Drivers silently rescale, and most printers shrink the printable area to protect their own
   margins.

So the app offers proof rather than a promise: enable the calibration page, print it, and measure
the bar with a ruler. Exactly 50 mm → this printer is honest. Anything else → the printer is
rescaling, and no layout tool can fix that from the document side.

**Current behaviour of the two export checkboxes.** The extra page is added when *either* "Add the
calibration page" or "Write the print instructions on that page" is on, and both default to on. To
get a PDF containing only sheet pages, uncheck **both**. That coupling is measured, documented here
and listed in §9 rather than papered over.

## 9. Known limitations

Stated plainly, because a tool that hides its own edges is not trustworthy:

- **The two calibration checkboxes are coupled**, as described in §8 — one checkbox alone cannot
  remove the page.
- **Very narrow windows squeeze the canvas.** The two side panels are fixed-width (16.5 rem +
  17 rem); at roughly 633 px CSS width the workspace is left about 97 px, where even the minimum
  zoom (0.15) still overflows. The panels do not collapse responsively yet.
- **The `Tabs` control's tablist has no accessible name.** Screen readers announce the individual
  tabs but not the group they belong to. Every other control in the dialog is correctly named.
- **One paper size per project.** A sheet cannot mix A4 and A3 pages.
- **No cloud sync, no sharing link, no cross-device history.** Projects live in one browser
  profile's IndexedDB. Clearing site data removes them; there is no server copy to restore from.
- **Font support is the PDF standard-14 families** (Helvetica, Times, Courier). A custom font is
  not embedded.
- **JPEG/PNG/WebP only**, with a 60 megapixel ceiling per source image.

## 10. The three rules this codebase is organised around

1. **Millimetres are the truth.** Geometry is stored and computed in float
   millimetres; pixels appear only when a raster is produced, and PDF points are
   derived (`mm × 72 / 25.4`), never typed in. See
   [ARCHITECTURE.md](ARCHITECTURE.md#3-measurement-engine).
2. **One render path.** Preview, PNG and PDF all call the same
   `renderPhoto` pipeline at different densities, so the sheet you edit is the
   sheet that prints. See [EXPORT_SPECIFICATION.md](EXPORT_SPECIFICATION.md).
3. **Report quality honestly.** If a crop leaves a photo below 300 DPI, the UI
   says so and says that resampling cannot invent detail.

## 11. Repository layout

```
shared/     constants, runtime validators, document types — used by client and server
client/     React + Vite + Tailwind editor
  engines/  measurement · layout · image · render · pdf  (no React inside)
  features/ upload · photo-groups · image-editing · text-editor · paper-settings
            · auto-layout · pdf-export · projects
  store/    Zustand: project (undoable) · editor · selection · settings · toasts
server/     optional Express API: validate, inspect, re-encode
scripts/    dev launcher
```

The `engines/` folders contain no React and no DOM access, which is why their maths runs in plain
Node tests. UI never computes a measurement; it asks an engine and displays the answer.

## 12. The optional API

`npm run dev` also starts an Express service on `:8787` with four route groups:

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Feature flags, size limits, DPI options. |
| `POST /api/images/inspect` | Decode a file and report its real dimensions and type. |
| `POST /api/images/process` | Re-encode outside the browser, for a file too big for the tab. |
| `POST /api/scratch` | Temporary upload, deleted before the response is sent. |

The editor does not need it. If the API is unreachable the client says so and keeps working
locally — this is not a thin client around a server.

## 13. Privacy

Photos are decoded and rendered in the browser tab and kept in IndexedDB
(`photoprint-projects`) on your machine. The optional API stores uploads only as scratch files
with random names, deletes them before responding, and sweeps anything older than five minutes;
its logger records an id, a route, a status and a byte count — never a filename, a path or image
content. There is no analytics, no telemetry and no outbound request from the editor.

## 14. Tests and quality gates

```bash
npm test        # 136 tests, 14 files — pure maths in Node, components in jsdom
npm run lint    # clean
npm run build   # clean
```

[TESTING.md](TESTING.md) lists what each file covers, records every verification run with the
numbers actually measured in a real browser, and is explicit about what could not be proven
automatically.

## 15. Documentation index

| Document | Read it when |
| --- | --- |
| [README.md](README.md) | You want to understand or run the product. This file. |
| [ARCHITECTURE.md](ARCHITECTURE.md) | You are about to change code: modules, data flow, state rules, and the deliberate deviation from the spec's Fabric.js requirement. |
| [CODING_STANDARDS.md](CODING_STANDARDS.md) | You are writing code that must look like the rest: naming, units, comments, error handling, store rules. |
| [EXPORT_SPECIFICATION.md](EXPORT_SPECIFICATION.md) | You need the PDF contract with numbers: page boxes, raster densities, text, borders, validation. |
| [TESTING.md](TESTING.md) | You want to know what is covered, what was measured in a real browser, and what is still unproven. |

## 16. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Printed photo is bigger or smaller than typed | The printer rescaled. Choose Actual Size / 100 % in the print dialog, then verify with the calibration page. |
| Sheet runs off the screen while editing | Screen scale, not physical size. Press the fit button in the toolbar; it re-arms automatic fitting. |
| Export button is disabled | The layout has errors (nothing fits, or a size is out of bounds). The status bar and export dialog name the problem. |
| "would be enlarged beyond their source detail" | The crop is too small for the printed size. Use a larger original or print smaller — resampling cannot invent detail. |
| Photos vanished after a restart | Projects are per browser profile. A different browser, a different profile, or cleared site data is a different store. |
| API errors in the console | The optional backend is not running. The editor is designed to work anyway; start it with `npm run dev` if you want server-side re-encoding. |

## 17. License

MIT — see [LICENSE](LICENSE).
