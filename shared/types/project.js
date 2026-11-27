/**
 * Canonical data model for a PhotoPrint Studio project.
 *
 * Every geometry field is stored in millimetres as a floating-point number.
 * Rounding happens only when producing raster pixels, PDF points for a writer,
 * or a formatted display string — never inside the stored model.
 *
 * @module shared/types
 */

/** @typedef {'mm'|'cm'|'in'|'px'} Unit */
/** @typedef {'portrait'|'landscape'} Orientation */
/** @typedef {'none'|'inside'|'center'|'outside'} BorderMode */
/** @typedef {'solid'|'dashed'|'dotted'} BorderStyle */
/** @typedef {'person'|'row'|'column'} ArrangementMode */
/** @typedef {'cover'|'contain'} FitMode */

/**
 * @typedef {Object} SizeMm
 * @property {number} widthMm
 * @property {number} heightMm
 */

/**
 * @typedef {Object} BoxMm
 * @property {number} xMm
 * @property {number} yMm
 * @property {number} widthMm
 * @property {number} heightMm
 */

/**
 * @typedef {Object} AdjustmentSet
 * @property {number} brightness -100..100, 0 is neutral
 * @property {number} contrast
 * @property {number} saturation
 * @property {number} exposure
 * @property {number} sharpness
 * @property {number} warmth
 * @property {number} grayscale 0..100 mix toward luminance
 */

/**
 * Non-destructive crop description. Coordinates are normalised 0..1 against
 * the original bitmap *after* rotation and flip have been applied, so the
 * source asset is never rewritten.
 *
 * @typedef {Object} CropParams
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {number} rotationDeg 0..360
 * @property {boolean} flipX
 * @property {boolean} flipY
 * @property {FitMode} fit
 */

/**
 * @typedef {Object} BorderParams
 * @property {BorderMode} mode
 * @property {number} thicknessMm
 * @property {string} color hex colour
 * @property {number} opacity 0..1
 * @property {BorderStyle} style
 */

/**
 * Text is authored against the photo frame in millimeters so the same values
 * drive the on-screen editor and the vector PDF renderer.
 *
 * @typedef {Object} TextObject
 * @property {string} id
 * @property {string} content
 * @property {string} fontFamily one of the PDF standard-14 families
 * @property {number} fontSizeMm
 * @property {boolean} bold
 * @property {boolean} italic
 * @property {boolean} underline
 * @property {string} color
 * @property {string} backgroundColor
 * @property {boolean} backgroundTransparent
 * @property {'left'|'center'|'right'} align
 * @property {number} xMm
 * @property {number} yMm
 * @property {number} widthMm
 * @property {number} rotationDeg
 * @property {number} paddingMm
 */

/**
 * An immutable uploaded source image. The binary handle lives in the client
 * asset registry, never in serialisable store state.
 *
 * @typedef {Object} PhotoAsset
 * @property {string} id
 * @property {string} name
 * @property {string} mimeType
 * @property {string} extension
 * @property {number} widthPx source width after EXIF orientation was applied
 * @property {number} heightPx
 * @property {number} byteSize
 * @property {boolean} hasAlpha
 * @property {number} [createdAt]
 */

/**
 * The editing instruction set applied to one asset. Kept separate from the
 * asset so the original stays untouched and exports are reproducible.
 *
 * @typedef {Object} PhotoEdits
 * @property {CropParams} crop
 * @property {AdjustmentSet} adjustments
 * @property {BorderParams} border
 * @property {TextObject[]} texts
 * @property {boolean} transparentBackground PNG alpha preserved when true
 */

/** @typedef {'photo'|'text'|'none'} ToolId */

/**
 * @typedef {Object} PhotoGroup
 * @property {string} id
 * @property {string} name
 * @property {boolean} enabled
 * @property {number} quantity copies to print
 * @property {number} widthMm
 * @property {number} heightMm
 * @property {string[]} assetIds
 * @property {Record<string, PhotoEdits>} editsByAsset
 * @property {PlacementOverride[]} overrides manual placements, in sheet order
 */

/**
 * @typedef {Object} PlacementOverride
 * @property {number} slotIndex
 * @property {number} xMm
 * @property {number} yMm
 * @property {number} [pageIndex]
 * @property {boolean} lockedPosition
 * @property {boolean} lockedSize
 */

/**
 * @typedef {Object} PaperSettings
 * @property {string} presetId
 * @property {number} widthMm
 * @property {number} heightMm
 * @property {Orientation} orientation
 * @property {{top:number,right:number,bottom:number,left:number}} marginsMm
 * @property {{horizontal:number,vertical:number}} spacingMm
 * @property {string} backgroundColor
 * @property {{horizontal:string,vertical:string}} alignment
 */

/**
 * @typedef {Object} Project
 * @property {string} id
 * @property {string} name
 * @property {number} updatedAt
 * @property {PaperSettings} paper
 * @property {number} dpi
 * @property {Unit} unit
 * @property {ArrangementMode} arrangementMode
 * @property {PhotoGroup[]} groups
 * @property {Record<string, PhotoAsset>} assets
 * @property {Record<string, PhotoEdits>} edits
 */

/**
 * Output of the layout engine: one entry per printed copy.
 *
 * @typedef {Object} LayoutPlacement
 * @property {string} key
 * @property {string} groupId
 * @property {string} assetId
 * @property {number} slotIndex
 * @property {number} pageIndex
 * @property {number} xMm left edge on the sheet
 * @property {number} yMm top edge on the sheet
 * @property {number} widthMm photo footprint excluding outside border
 * @property {number} heightMm
 * @property {number} footprintWidthMm
 * @property {number} footprintHeightMm
 * @property {number} row
 * @property {number} column
 * @property {boolean} manual
 */

/**
 * @typedef {Object} LayoutPage
 * @property {number} index
 * @property {number} widthMm
 * @property {number} heightMm
 * @property {LayoutPlacement[]} placements
 */

/**
 * @typedef {Object} LayoutResult
 * @property {LayoutPage[]} pages
 * @property {LayoutPlacement[]} placements
 * @property {number} pageCount
 * @property {number} placedCount
 * @property {number} requestedCount
 * @property {number} columns
 * @property {number} rowsPerColumn
 * @property {LayoutIssue[]} issues
 */

/**
 * @typedef {Object} LayoutIssue
 * @property {'error'|'warning'} severity
 * @property {string} code
 * @property {string} message
 * @property {string} [groupId]
 */
