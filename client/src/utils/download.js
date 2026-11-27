/**
 * Triggers a browser download for bytes produced by the export engines.
 *
 * @module utils/download
 * @param {Uint8Array|Blob} data
 * @param {string} filename
 * @param {string} mimeType
 */
export function downloadBytes(data, filename, mimeType) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  // Give the download a moment to start before the URL disappears.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);

  return { size: blob.size, filename };
}
