/** Physical unit identifiers supported by the UI and the measurement engine. */
export const UNIT = Object.freeze({
  MM: 'mm',
  CM: 'cm',
  INCH: 'in',
  PIXEL: 'px',
});

export const UNIT_LABELS = Object.freeze({
  [UNIT.MM]: 'Millimetres',
  [UNIT.CM]: 'Centimetres',
  [UNIT.INCH]: 'Inches',
  [UNIT.PIXEL]: 'Pixels',
});

/** Ordered list used by unit selectors so the UI never hardcodes options. */
export const UNIT_OPTIONS = Object.freeze(
  Object.entries(UNIT_LABELS).map(([value, label]) => ({ value, label })),
);

/** Print orientation of a sheet. */
export const ORIENTATION = Object.freeze({
  PORTRAIT: 'portrait',
  LANDSCAPE: 'landscape',
});

/**
 * Where a border sits relative to the declared photo edge.
 * `outside` grows the footprint the layout engine must reserve.
 */
export const BORDER_MODE = Object.freeze({
  NONE: 'none',
  INSIDE: 'inside',
  CENTER: 'center',
  OUTSIDE: 'outside',
});

export const BORDER_MODE_OPTIONS = Object.freeze([
  { value: BORDER_MODE.NONE, label: 'No border' },
  { value: BORDER_MODE.INSIDE, label: 'Inside border' },
  { value: BORDER_MODE.CENTER, label: 'Center-aligned border' },
  { value: BORDER_MODE.OUTSIDE, label: 'Outside border' },
]);

export const BORDER_STYLE = Object.freeze({
  SOLID: 'solid',
  DASHED: 'dashed',
  DOTTED: 'dotted',
});

export const BORDER_STYLE_OPTIONS = Object.freeze([
  { value: BORDER_STYLE.SOLID, label: 'Solid' },
  { value: BORDER_STYLE.DASHED, label: 'Dashed' },
  { value: BORDER_STYLE.DOTTED, label: 'Dotted' },
]);

/** How the layout engine sequences photo groups across the sheet. */
export const ARRANGEMENT_MODE = Object.freeze({
  PERSON_WISE: 'person',
  ROW_WISE: 'row',
  COLUMN_WISE: 'column',
});

export const ARRANGEMENT_MODE_OPTIONS = Object.freeze([
  { value: ARRANGEMENT_MODE.PERSON_WISE, label: 'Person-wise (fill page by group)' },
  { value: ARRANGEMENT_MODE.ROW_WISE, label: 'Row-wise (each group starts a new row)' },
  { value: ARRANGEMENT_MODE.COLUMN_WISE, label: 'Column-wise (each group starts a new column)' },
]);

export const FIT_MODE = Object.freeze({
  COVER: 'cover',
  CONTAIN: 'contain',
});

export const ALIGNMENT = Object.freeze({
  LEFT: 'left',
  CENTER: 'center',
  RIGHT: 'right',
});

export const VALIGN = Object.freeze({
  TOP: 'top',
  MIDDLE: 'middle',
  BOTTOM: 'bottom',
});

/** PDF page sizes in points per ISO 216 — derived, never hand-typed. */
export const PDF_STANDARD = Object.freeze({
  A4: { widthMm: 210, heightMm: 297 },
  A3: { widthMm: 297, heightMm: 420 },
  A5: { widthMm: 148, heightMm: 210 },
  LETTER: { widthMm: 215.9, heightMm: 279.4 },
});
