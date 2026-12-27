/** Decodes GitHub's base64 file contents as UTF-8 (atob alone garbles anything but ASCII). */
export function decodeBase64(content) {
  const bytes = Uint8Array.from(atob(content.replace(/\n/g, '')), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
