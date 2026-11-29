/**
 * Web only in practice: photos captured in the browser are Blobs behind
 * `blob:` URLs. Screens pass the URL around like a native file uri; the
 * upload code looks the Blob back up here to send real bytes.
 */
const blobs = new Map<string, Blob>();

export function registerBlob(blob: Blob): string {
  const url = URL.createObjectURL(blob);
  blobs.set(url, blob);
  return url;
}

export function blobFor(url: string): Blob | undefined {
  return blobs.get(url);
}

export function releaseBlob(url: string): void {
  if (!blobs.delete(url)) return;
  URL.revokeObjectURL(url);
}
