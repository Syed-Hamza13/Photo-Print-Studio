/**
 * Application error types. Each carries a short `userMessage` that is safe to
 * show directly, while `detail` holds the technical context for the console.
 *
 * @module utils/errors
 */

export class PhotoPrintError extends Error {
  constructor(message, { code = 'unknown', userMessage, detail } = {}) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.userMessage = userMessage ?? message;
    this.detail = detail;
  }
}

export class InvalidImageError extends PhotoPrintError {
  constructor(message, options) {
    super(message, { code: 'invalid-image', ...options });
  }
}

export class UnsupportedFormatError extends PhotoPrintError {
  constructor(message, options) {
    super(message, { code: 'unsupported-format', ...options });
  }
}

export class InvalidDimensionsError extends PhotoPrintError {
  constructor(message, options) {
    super(message, { code: 'invalid-dimensions', ...options });
  }
}

export class InsufficientResolutionError extends PhotoPrintError {
  constructor(message, options) {
    super(message, { code: 'insufficient-resolution', ...options });
  }
}

export class LayoutOverflowError extends PhotoPrintError {
  constructor(message, options) {
    super(message, { code: 'layout-overflow', ...options });
  }
}

export class PdfExportError extends PhotoPrintError {
  constructor(message, options) {
    super(message, { code: 'pdf-export', ...options });
  }
}

export class ServerProcessingError extends PhotoPrintError {
  constructor(message, options) {
    super(message, { code: 'server-processing', ...options });
  }
}

/** Turns anything thrown into a PhotoPrintError with a message we can display. */
export function toPhotoPrintError(error, fallbackMessage) {
  if (error instanceof PhotoPrintError) return error;
  return new PhotoPrintError(error?.message ?? fallbackMessage, {
    code: 'unexpected',
    userMessage: fallbackMessage,
    detail: error,
  });
}
