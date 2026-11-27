export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((byte, i) => bytes[offset + i] === byte);

/**
 * Decides the type from the file's contents, never its name or claimed type.
 * SVG is deliberately not accepted: it can carry scripts.
 */
export function sniffImage(bytes: Uint8Array) {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { type: "image/png", extension: "png" };
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { type: "image/jpeg", extension: "jpg" };
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return { type: "image/gif", extension: "gif" };
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return { type: "image/webp", extension: "webp" };
  }
  return null;
}

const zipBased: Record<string, string> = {
  zip: "application/zip",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/**
 * Session materials: PDF, images, and ZIP-based files. The contents decide; the name only
 * chooses between formats that are all ZIP files inside.
 */
export function sniffMaterial(bytes: Uint8Array, name: string) {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { type: "application/pdf", extension: "pdf" };
  }
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    const claimed = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
    const extension = Object.hasOwn(zipBased, claimed) ? claimed : "zip";
    return { type: zipBased[extension]!, extension };
  }
  return sniffImage(bytes);
}
