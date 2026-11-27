import { useEffect, useRef } from 'react';
import { convertLength, fromMillimetres } from '../../engines/measurement/index.js';

const THICKNESS = 18;
const MAJOR_TEXT = '#5b6570';
const MINOR_LINE = '#c7ced7';
const MAJOR_LINE = '#8a949f';
const BACKGROUND = '#f6f7f9';

/**
 * Physical rulers along the sheet, in the active unit.
 *
 * Tick spacing is derived from `pixelsPerMm`, so zooming moves the marks without
 * changing what they say — the measurement on screen stays true to the paper.
 *
 * @module components/common/SheetRulers
 */
export function SheetRulers({ lengthMm, breadthMm, pixelsPerMm, unit = 'mm', orientation = 'horizontal', scroll = 0, className }) {
  const canvas = useRef(null);

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;

    const isHorizontal = orientation === 'horizontal';
    const runLength = (lengthMm + 20) * pixelsPerMm;
    const dpr = window.devicePixelRatio || 1;

    node.width = Math.ceil((isHorizontal ? runLength : THICKNESS) * dpr);
    node.height = Math.ceil((isHorizontal ? THICKNESS : runLength) * dpr);
    node.style.width = `${isHorizontal ? runLength : THICKNESS}px`;
    node.style.height = `${isHorizontal ? THICKNESS : runLength}px`;

    const context = node.getContext('2d');
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = BACKGROUND;
    context.fillRect(0, 0, node.width, node.height);
    context.font = '9px ui-sans-serif, system-ui, sans-serif';
    context.textBaseline = isHorizontal ? 'top' : 'alphabetic';
    context.textAlign = isHorizontal ? 'left' : 'right';

    const majorMm = pickMajorStepMm(pixelsPerMm, unit);
    const minorMm = majorMm / 5;
    const totalMm = isHorizontal ? lengthMm : breadthMm;
    const tickCount = Math.floor(totalMm / minorMm);

    for (let index = 0; index <= tickCount; index += 1) {
      const mm = index * minorMm;
      const offset = mm * pixelsPerMm - scroll;
      if (offset < -1 || offset > runLength + 1) continue;

      const isMajor = index % 5 === 0;
      context.strokeStyle = isMajor ? MAJOR_LINE : MINOR_LINE;
      context.lineWidth = 1;
      context.beginPath();

      if (isHorizontal) {
        context.moveTo(Math.round(offset) + 0.5, isMajor ? 6 : 12);
        context.lineTo(Math.round(offset) + 0.5, THICKNESS);
      } else {
        context.moveTo(isMajor ? 12 : 6, Math.round(offset) + 0.5);
        context.lineTo(THICKNESS, Math.round(offset) + 0.5);
      }
      context.stroke();

      if (isMajor && mm > 0) {
        const label = formatTick(mm, unit);
        context.fillStyle = MAJOR_TEXT;
        if (isHorizontal) context.fillText(label, offset + 2, 1);
        else context.fillText(label, THICKNESS - 2, offset - 2);
      }
    }
  }, [lengthMm, breadthMm, pixelsPerMm, unit, orientation, scroll]);

  return <canvas ref={canvas} aria-hidden className={className} />;
}

/**
 * A major tick every 10 mm at normal zoom, coarsening when the sheet is zoomed
 * out so labels never collide.
 */
function pickMajorStepMm(pixelsPerMm, unit) {
  const base = unit === 'in' ? convertLength(0.5, 'in', 'mm') : unit === 'cm' ? 1 : 10;
  const ladder = unit === 'in' ? [12.7, 25.4, 127, 254] : [base, base * 2, base * 5, base * 10];
  return ladder.find((step) => step * pixelsPerMm >= 46) ?? ladder[ladder.length - 1];
}

function formatTick(mm, unit) {
  const value = fromMillimetres(mm, unit, { dpi: 300 });
  if (unit === 'in') return Number.isInteger(value) ? `${value}"` : `${value.toFixed(1)}"`;
  if (unit === 'cm') return `${Math.round(value)}`;
  return `${Math.round(mm)}`;
}
