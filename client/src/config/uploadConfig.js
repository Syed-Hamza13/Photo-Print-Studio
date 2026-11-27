import { SUPPORTED_EXTENSIONS, SUPPORTED_MIME_TYPES, UPLOAD_LIMITS } from '@photoprint/shared';

/**
 * Upload UX configuration. The hard limits themselves stay in
 * `shared/constants/physical.js` so client, server and tests agree on one number.
 *
 * @module config/uploadConfig
 */

export const ACCEPT_ATTRIBUTE = Object.freeze(
  ['.jpg', '.jpeg', '.png', '.webp', 'image/jpeg', 'image/png', 'image/webp'].join(','),
);

export const ACCEPTED_MIME_TYPES = SUPPORTED_MIME_TYPES;

export const ACCEPTED_EXTENSIONS = SUPPORTED_EXTENSIONS;

export const MAX_BYTES_PER_FILE = UPLOAD_LIMITS.maxBytesPerFile;

export const MAX_FILES_PER_BATCH = UPLOAD_LIMITS.maxFilesPerBatch;

export const MAX_SOURCE_PIXELS = UPLOAD_LIMITS.maxSourcePixels;

export const DEFAULT_GROUP_NAME_PREFIX = 'Person';

/** A freshly uploaded batch lands in the group the user is working on. */
export const UPLOAD_BEHAVIOUR = Object.freeze({
  appendToActiveGroup: true,
  defaultQuantity: 8,
  autoCreateGroup: true,
});

export const UPLOAD_MESSAGES = Object.freeze({
  dropped: 'Drop photographs anywhere to add them',
  empty: 'No photographs uploaded yet',
  rejected: 'Some files were skipped',
});
