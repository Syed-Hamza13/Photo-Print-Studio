# Export Specification

What the PDF must contain, why each rule exists, and how the build proves it. This
is the contract a reviewer or a print shop can check with a ruler and
`pdf-lib`.

---

## 1. The export is not the preview

The interactive sheet in the workspace is positioned in millimetres on screen and
rasterised at 96 DPI. **No byte of it reaches the PDF.**

Both paths call the same function — `renderPhoto` in
[client/src/engines/image/pipeline.js](client/src/engines/image/pipeline.js) — with
different density arguments:

```
preview : renderPhoto({ asset, crop, adjustments, widthMm, heightMm, dpi: 96 })
export  : renderPhoto({ asset, crop, adjustments, widthMm, heightMm, dpi: 300 | 600 })
```

Same flip → rotate → crop → fit → adjustments order, same crop rectangle in the
oriented space, same tone curve. So "what I edited" and "what printed" cannot
silently diverge, and a low-resolution preview can never be smuggled into a print
file.

The PDF module receives pixels through an **injected async `rasterProvider`** and
never imports a canvas, which is what lets the same engine run under Node in tests.

## 2. Page geometry

Points are derived, never typed:

```
pt = mm × 72 / 25.4        POINTS_PER_MM = 2.83464567…
```

| Sheet | mm | pt (what `MediaBox` must read) |
| --- | --- | --- |
| A4 portrait | 210 × 297 | **595.276 × 841.890** |
| A4 landscape | 297 × 210 | 841.890 × 595.276 |
| A3 portrait | 297 × 420 | **841.890 × 1190.551** |
| A3 landscape | 420 × 297 | 1190.551 × 841.890 |
| A5 | 148 × 210 | 419.528 × 595.276 |
| US Letter | 215.9 × 279.4 | 612.000 × 792.000 |

`pdf.addPage([mmToPoints(widthMm), mmToPoints(heightMm)])` is the only page-size
call. A photo is placed with the origin conversion PDF requires:

```
x = mmToPoints(xMm)
y = mmToPoints(pageHeightMm − yMm − photoHeightMm)     // PDF origin is bottom-left
width  = mmToPoints(widthMm)
height = mmToPoints(heightMm)
```

The frame is the *declared* photo size. An inside or center border draws on top of
it; an outside border grows the footprint the layout engine reserved, so the photo
still prints at exactly 35 × 45 mm.

## 3. Raster density

`expectedRasterSize(placement, dpi)` = `mmToPixels(mm, dpi)` =
`round(mm / 25.4 × dpi)`.

| Printed frame | 300 DPI | 600 DPI |
| --- | --- | --- |
| 35 × 45 mm (passport) | **413 × 531 px** | 827 × 1063 px |
| 51 × 51 mm (visa) | 602 × 602 px | 1205 × 1205 px |
| 25 × 35 mm (ID) | 295 × 413 px | 591 × 827 px |

Effective DPI of what actually went in is reported per image as
`raster.widthPx / mmToInches(placement.widthMm)`. When a source has fewer usable
pixels than the frame demands at the chosen density, the raster is *not* padded to
look compliant: the export reports the real density and says the source has no more
detail to give. Resampling can redistribute pixels; it cannot invent detail.

## 4. Image encoding

Per placement, by [choosePlacementFormat](client/src/engines/render/exportModel.js):

| Condition | Bytes embedded |
| --- | --- |
| Transparency matters (`preserveAlpha`) | PNG — alpha survives |
| Opaque source | JPEG at the quality slider (default 0.95) |
| Caller forces `png` / `jpeg` | that format |

There is no blanket JPEG conversion. PNG is chosen when it is the only format that
keeps the image correct, JPEG when it is the only one that keeps the file sane, and
`pdf.save({ useObjectStreams: true })` trims the container.

## 5. Text, borders, marks

- **Text is vector.** `PdfTextRenderer` writes real PDF text with standard-14 fonts
  (Helvetica, Times, Courier — no bundled font binary), so a name strip stays sharp
  at any printer resolution and stays searchable. Font size is authored in mm and
  converted through `mmToPoints`.
- **Borders are vector paths** (`PdfBorderRenderer`), in mm, with the mode
  (`inside` / `center` / `outside`) deciding which edge is the declared photo edge.
- **Crop marks** are optional per-photo corner ticks drawn outside the printable
  area.
- **Colour** goes through `parseColour`, which accepts hex or `rgb()` and produces
  PDF components — no permissive string pass-through.

## 6. Print-accuracy page

Optional, and the reason the export is useful at all. When enabled, one extra page
is appended containing:

- a ruled reference bar of exactly **50 mm** (`CALIBRATION_REFERENCE_MM`) with 2 mm
  end ticks and 0.3 mm stroke, plus its inch equivalent (1.969 in)
- an outlined **35 × 45 mm** check frame with a 0.25 mm stroke
- these instructions, printed in the document:

  > Print this document using Actual Size or 100% scale. Do not select Fit to Page.
  >
  > Measure the reference line with a ruler. If it is not 50 mm, the printer is rescaling.
  >
  > Drivers can shrink the printable area, so document accuracy and printer accuracy are separate.

The same sentence — `PRINT_ACCURACY_WARNING` from
[client/src/config/exportConfig.js](client/src/config/exportConfig.js) — is shown in
the export dialog before download and on the status strip. A PDF cannot force a
driver into 1:1 scaling; the document can only state the requirement and give the
operator a way to verify what came out. **Document accuracy is provable here;
printer accuracy is not.**

## 7. Post-build validation

`createPdf` re-opens its own bytes with `PDFDocument.load` and measures them
([PdfValidator.js](client/src/engines/pdf/PdfValidator.js)). Tolerance: **0.5 pt**,
because half a point is already a visible defect on a passport sheet.

| Check | Code | Severity |
| --- | --- | --- |
| PDF re-opens at all | `pdf-unreadable` | error |
| page count = sheets (+1 when print aids on) | `pdf-page-count` | error |
| every `MediaBox` equals the requested mm in points | `pdf-media-box` | error |
| each image's placed width within 0.5 pt of its mm frame | `image-placement` | error |
| embedded density below 150 DPI | `image-dpi-low` | error |
| embedded density below the requested DPI | `image-dpi-interpolated` | warning |

Issues are returned to the UI rather than swallowed, and `describeExport` turns the
report into the plain lines shown after an export: page count and mm size, number of
embedded photos at the target DPI, vector text lines, vector borders, and whether
validation passed.

## 8. PNG target

The same export document can be flattened to a single PNG page through
`renderPageToCanvas`, at the chosen DPI, for callers who want an image rather than a
print file. It shares the raster pipeline, so the density rules above still apply —
but a PNG carries no physical size metadata guarantee, which is why PDF remains the
recommended target for printing.

## 9. Manual acceptance (once per printer, not per build)

1. Export A4 portrait, 3 passport copies, 300 DPI, print aids on.
2. Print with scaling set to **Actual Size / 100 %**.
3. Ruler on the reference line → 50.0 mm. Ruler on a photo frame → 35 × 45 mm.
4. If either is short, the driver rescaled — fix the driver setting, not the file.

Automated equivalents of steps 1–2 and the document side of step 3 live in
[client/src/engines/pdf/tests/pdfExport.test.js](client/src/engines/pdf/tests/pdfExport.test.js);
see [TESTING.md](TESTING.md).
