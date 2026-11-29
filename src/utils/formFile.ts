/** A local file to send in a multipart body. */
export interface FormFileInput {
  uri: string;
  name: string;
  type: string;
}

/** React Native's FormData takes the `{ uri, name, type }` object as-is. */
export function formFile(file: FormFileInput): Blob {
  return file as unknown as Blob;
}
