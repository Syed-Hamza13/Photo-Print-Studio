import { StandardFonts } from 'pdf-lib';

/**
 * Vector text in the PDF uses the PDF standard-14 fonts, which every reader has
 * built in. That keeps text sharp at any zoom without bundling a font binary and
 * without a fontkit dependency.
 *
 * Limitation stated honestly: only the Helvetica / Times / Courier families and
 * the WinAnsi (Latin) character set are available this way. A project that picks
 * another family prints in the closest standard family — the properties panel
 * exposes exactly the three real options rather than promising more.
 *
 * @module engines/pdf/fonts
 */

const FONT_MATRIX = {
  Helvetica: {
    '': StandardFonts.Helvetica,
    bold: StandardFonts.HelveticaBold,
    italic: StandardFonts.HelveticaOblique,
    'bold-italic': StandardFonts.HelveticaBoldOblique,
  },
  Times: {
    '': StandardFonts.TimesRoman,
    bold: StandardFonts.TimesBold,
    italic: StandardFonts.TimesItalic,
    'bold-italic': StandardFonts.TimesBoldItalic,
  },
  Courier: {
    '': StandardFonts.Courier,
    bold: StandardFonts.CourierBold,
    italic: StandardFonts.CourierOblique,
    'bold-italic': StandardFonts.CourierBoldOblique,
  },
};

/**
 * @param {string} family Helvetica | Times | Courier (aliases tolerated)
 * @param {boolean} [bold]
 * @param {boolean} [italic]
 * @returns {StandardFonts}
 */
export function resolveStandardFont(family, bold = false, italic = false) {
  const normalised = Object.keys(FONT_MATRIX).find(
    (key) => key.toLowerCase() === String(family ?? '').toLowerCase() || String(family ?? '').toLowerCase().startsWith(key.toLowerCase()),
  );
  const matrix = FONT_MATRIX[normalised ?? 'Helvetica'];
  return matrix[`${bold ? 'bold' : ''}${bold && italic ? '-' : ''}${italic ? 'italic' : ''}`];
}

/** @returns {string[]} the families a user may actually choose */
export function supportedFontFamilies() {
  return Object.keys(FONT_MATRIX);
}
