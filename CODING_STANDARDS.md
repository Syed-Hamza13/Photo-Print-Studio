# Coding Standards

The rules this repository actually follows. Where a rule has a linter behind it,
the command is given — `npx eslint .` is part of the build being green, not
aspiration.

---

## 1. Structure

**Feature-first above, engine-first below.** Anything that only draws pixels,
packs rectangles or converts units lives in `client/src/engines/` and imports no
React. Anything that only arranges JSX and reads stores lives in
`client/src/features/<feature>/{components,services}/`.

```
components/ui        primitives, one file each, all re-exported from ui/index.js
components/common    composite widgets used by more than one feature
components/layout    shell regions (toolbar, sidebars, workspace, status bar)
engines/*            pure logic: measurement, layout, image, render, pdf
features/*           a slice of the product: its panels and its services
hooks/               React bindings that read stores or engines
store/               Zustand slices
services/            browser facilities (IndexedDB)
workers/             Web Worker entry points
```

One module, one responsibility, one `@module` tag in its file comment. If a file
needs two responsibilities, it is two files.

## 2. Naming

| Thing | Convention | Example |
| --- | --- | --- |
| Module files | `camelCase.js` | `layoutEngine.js`, `rasterService.js` |
| React components | `PascalCase.jsx` | `SheetPreview.jsx`, `ExportDialog.jsx` |
| Hooks | `useX.js`, exports `useX` | `useProjectLayout.js` |
| PDF engine classes | `PascalCase.js` | `PdfPageBuilder.js` |
| Tests | `x.test.js` beside or under `tests/` | `dpi.test.js` |
| Constants | `SCREAMING_SNAKE`, frozen | `MEASUREMENT_LIMITS`, `NUDGE_MM` |
| Unit-suffixed values | always carry the unit | `widthMm`, `sizePt`, `widthPx`, `maxBytesPerFile` |
| Booleans | `is`/`has`/`show` prefix | `isUploading`, `showSafeArea` |

The unit suffix is not decoration: `widthMm` versus `widthPx` is the single most
common way a print tool goes wrong, so a bare `width` is not accepted in this
codebase's interfaces.

## 3. Millimetres, and where the boundary is

- State, engine parameters, layout, PDF geometry: **float millimetres.**
- Pixels exist only at two boundaries: `mmToPixels(mm, dpi)` when a raster is
  produced, and `pixelsPerMm` when the DOM is sized for the screen.
- PDF points are derived (`mmToPoints`), never stored, never rounded.
- Round late and only for the thing you are rounding: integers for raster pixels,
  1–2 decimals for on-screen mm labels, nothing for PDF coordinates.
- Crop and fit parameters are dimensionless fractions (`0..1`) of the oriented
  image; `DEFAULT_CROP` documents the identity case.

If a function needs a value in another unit, the caller converts. A function does
not accept "mm or px, we'll figure it out".

## 4. Imports

- Absolute workspace imports only for shared: `@photoprint/shared`.
- Inside `client`, relative paths stay honest (`../../engines/measurement/index.js`);
  the `@` alias resolves to `client/src` and is reserved for the Vite config.
- Import the engine barrel (`measurement/index.js`), not individual files inside it,
  when you need several related functions.
- No import from `client` into `server` or vice versa. Nothing in `shared` may touch
  `window`, `document`, `localStorage`, `fetch` or `require` — that is enforced:
  `no-restricted-globals` in [eslint.config.js](eslint.config.js).

## 5. Pure logic, explicit effects

Engines are pure and total: same input → same output, no `Date.now()`, no
randomness, no DOM, and an impossible situation returns an `issues[]` entry rather
than throwing or silently clamping. Effects (canvas, IndexedDB, fetch, timers) live
in services, hooks and stores.

Derived values are computed and memoised, never stored. `useProjectLayout` recomputes
the layout from the document instead of caching it in state, because a second copy of
a derived value is a second source of truth and it will drift.

Async work that must not overlap is sequential on purpose, and the line says so —
`no-await-in-loop` is enabled, so every waiver carries a reason.

## 6. Errors

- User-facing failures are named classes in
  [client/src/utils/errors.js](client/src/utils/errors.js) /
  [server/src/errors.js](server/src/errors.js), each with a `userMessage` a panel can
  show and, on the server, an HTTP `status` and machine `code`.
- Validators return `{valid, message, value}` — they report, they do not throw, so a
  form can render the reason inline.
- Engines throw only genuinely programmer-level faults (`PdfExportError`), never for
  bad user input.
- The server's error handler is the only place an error becomes JSON, and a 500
  response never includes a stack, a path or a filename.
- A `catch` that swallows must be justified in the line above it — e.g. the
  scratch sweep ignoring a file that vanished mid-listing.

## 7. React

- Function components only; `forwardRef` where a parent needs the node.
- Props are declared, defaults are destructured — no `propTypes`, no `any`-style
  prop bags.
- A component reads exactly the store slices it renders (selector-per-slice), so an
  unrelated edit does not re-render the sheet.
- Lists are keyed by stable ids (`placement.key`), never by array index.
- Every button, tab and toggle must perform the action its label or tooltip claims;
  a control that does nothing is a defect, not a placeholder.
- No inline style objects for anything that varies by state — that goes through
  `cn()` or Tailwind classes. Physical positioning (`left/top/width/height` in px
  derived from mm) is the one legitimate inline style.

## 8. UI primitives

Feature code never re-implements chrome. If a `components/ui` primitive cannot do
what a panel needs, the primitive is extended (or a new one added), not bypassed
with raw `<button>` markup — except where a genuinely different control is required
and that is stated in the file comment.

## 9. Comments and JSDoc

- Default to no comment. Write one when the *why* is invisible: a hidden constraint,
  an invariant, a workaround, a decision a reader would otherwise undo.
- Every exported function gets a JSDoc block with `@param`/`@returns` types (the
  project is JS, not TS, so those annotations are the type system).
- Module-level comments state responsibility and the reasoning behind the split.
- No comments that restate the code, no task references, no "used by X" notes that
  rot the moment a caller changes.

## 10. Configuration

All tunables are in `shared/constants/` or `client/src/config/`. A number that
affects output — a DPI, a tolerance, a margin default, a limit — is never inline in
a component. The spec's "do not hardcode a 6 × 6 grid" is the same rule: capacity is
computed from the sheet, presets are data.

## 11. Testing

- Vitest; engine tests are pure and instant, server tests use real `sharp` decodes
  and real HTTP against an app instance.
- Test names state the behaviour, not the function: *"bakes EXIF rotation into the
  result so width and height mean what they say"*.
- Physical claims are asserted with exact numbers (A4 = 595.2755905511811 pt), and
  test files are the one place a full-precision float literal is expected.
- Tests are silent: no audio, no browser window, no network beyond `127.0.0.1`.
- Never loosen an assertion to make a run pass. A failing physical test means the
  print is wrong.

See [TESTING.md](TESTING.md) for coverage and commands.

## 12. State, history and privacy details that are easy to get wrong

- Undo snapshots the document; a live interaction writes with `{history: false}` and
  commits once on release.
- Selection and viewport are not undoable and are not persisted in the document.
- Original image bytes never enter Zustand state — they live in `assetRegistry` and
  IndexedDB, and the document keeps ids only.
- Autosave writes a debounced document plus any new blobs; opening a project clears
  the raster cache so a stale frame cannot be reused.
- No log line, toast, error message or URL anywhere in the project carries image
  bytes or image content. Names are fine; pixels are not.

## 13. Definition of done for a change

1. `npx eslint .` — clean
2. `npm test` — all pass, and any new physical guarantee has a test asserting it
3. `npm run build` — succeeds
4. The affected flow exercised in a real browser, with what was observed reported
5. Docs updated when a contract changed (`EXPORT_SPECIFICATION.md` for anything that
   reaches the paper)
