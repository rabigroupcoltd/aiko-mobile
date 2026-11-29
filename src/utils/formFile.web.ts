import { blobFor } from './webBlobs';

export interface FormFileInput {
  uri: string;
  name: string;
  type: string;
}

/** Browsers need real bytes in FormData, not a `{ uri }` object. */
export function formFile(file: FormFileInput): Blob {
  const blob = blobFor(file.uri);
  if (!blob) throw new Error('The photo is no longer available. Take it again.');
  return new File([blob], file.name, { type: file.type || blob.type });
}
