/**
 * Checks an upload's first bytes against the type the browser declared. The declared
 * type is just a label the client picks, so without this a file of any content could be
 * stored and later served back as "a PDF" or "an image".
 */
function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((byte, i) => bytes[offset + i] === byte);
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}

const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1", "heif"]);

export function contentMatchesType(bytes: Uint8Array, declared: string): boolean {
  switch (declared) {
    case "application/pdf":
      return ascii(bytes, 0, 5) === "%PDF-";
    case "image/jpeg":
      return startsWith(bytes, [0xff, 0xd8, 0xff]);
    case "image/png":
      return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "image/webp":
      return ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP";
    case "image/heic":
    case "image/heif":
      return ascii(bytes, 4, 8) === "ftyp" && HEIF_BRANDS.has(ascii(bytes, 8, 12));
    case "application/msword":
      // The old binary Word format is an OLE compound file.
      return startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      // .docx is a zip archive.
      return startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]);
    default:
      return false;
  }
}

/**
 * Headers for serving a stored upload. Anything but a PDF gets a sandbox CSP, which stops
 * scripts and same-origin access even if a crafted file is opened in the browser. PDFs
 * skip it because Chrome refuses to show a PDF in a sandboxed page.
 */
export function fileResponseHeaders(mimeType: string, fileName: string, inline: boolean): Record<string, string> {
  const safeName = fileName.replace(/[^\w.\- ]/g, "_");
  const headers: Record<string, string> = {
    "Content-Type": mimeType,
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safeName}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (mimeType !== "application/pdf") {
    headers["Content-Security-Policy"] = "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'";
  }
  return headers;
}
