/**
 * Named API errors. Every error carries the HTTP status and a message that is safe
 * to show a caller — never a filesystem path, never image content.
 *
 * @module server/errors
 */

export class ApiError extends Error {
  constructor(message, { status = 500, code = 'internal', details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  toJSON() {
    return { error: { code: this.code, message: this.message, details: this.details } };
  }
}

export class ValidationError extends ApiError {
  constructor(message, details) {
    super(message, { status: 400, code: 'validation_failed', details });
    this.name = 'ValidationError';
  }
}

export class PayloadTooLargeError extends ApiError {
  constructor(message = 'File exceeds the accepted size limit.') {
    super(message, { status: 413, code: 'payload_too_large' });
    this.name = 'PayloadTooLargeError';
  }
}

export class UnsupportedMediaTypeError extends ApiError {
  constructor(message = 'Only JPEG, PNG and WEBP images are accepted.') {
    super(message, { status: 415, code: 'unsupported_media_type' });
    this.name = 'UnsupportedMediaTypeError';
  }
}

export class ProcessingTimeoutError extends ApiError {
  constructor(message = 'Processing took too long and was cancelled.') {
    super(message, { status: 504, code: 'processing_timeout' });
    this.name = 'ProcessingTimeoutError';
  }
}

/** A client-supplied filename that tries to escape the scratch directory. */
export class PathTraversalError extends ApiError {
  constructor(message = 'Rejected: the supplied name is not a safe file reference.') {
    super(message, { status: 400, code: 'path_rejected' });
    this.name = 'PathTraversalError';
  }
}
