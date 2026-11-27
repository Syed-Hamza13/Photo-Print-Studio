import { round } from '../../../engines/measurement/index.js';
import { useProjectStore } from '../../../store/useProjectStore.js';
import { useSelectionStore } from '../../../store/useSelectionStore.js';

/**
 * One definition of what a new text box looks like, shared by the properties panel
 * and the tool rail so both produce the same starting geometry.
 *
 * Coordinates are millimetres from the photo's top-left corner, which is the frame
 * `drawTextObject` and the canvas preview both assume.
 *
 * @module features/text-editor/services/textService
 */
export const TEXT_DEFAULTS = Object.freeze({
  content: 'Name',
  fontSizeMm: 3.2,
  fontFamily: 'Helvetica',
  bold: true,
  italic: false,
  underline: false,
  align: 'center',
  color: '#111111',
  backgroundColor: '#ffffff',
  backgroundTransparent: true,
  paddingMm: 0.4,
  rotationDeg: 0,
});

/**
 * @param {{widthMm:number,heightMm:number}} photo print size the box is authored against
 * @param {Object} [overrides]
 * @returns {TextObject}
 */
export function newTextDraft(photo, overrides = {}) {
  return {
    ...TEXT_DEFAULTS,
    xMm: 0,
    yMm: round(photo.heightMm - photo.heightMm * 0.16, 2),
    widthMm: round(photo.widthMm, 2),
    ...overrides,
  };
}

/**
 * Adds a box to the group's first source photo and selects it, so the panel opens
 * on something editable instead of on an empty list.
 *
 * @returns {{assetId:string,textId:string}|null}
 */
export function addTextToGroup(group, overrides) {
  if (!group?.assetIds?.length) return null;
  const assetId = group.assetIds[0];
  const draft = newTextDraft({ widthMm: group.widthMm, heightMm: group.heightMm }, overrides);

  useProjectStore.getState().addText(assetId, draft);

  const texts = useProjectStore.getState().edits[assetId]?.texts ?? [];
  const created = texts[texts.length - 1];
  if (!created) return null;

  useSelectionStore.getState().selectText(group.id, assetId, created.id);
  return { assetId, textId: created.id };
}
