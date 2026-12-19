/**
 * Saves CSV text as a file, starting with a byte order mark: Excel reads a
 * CSV without one in the system's legacy encoding, which garbles every
 * non-Latin name. The server's file has one, but reading the response as
 * text drops it, so it is put back here.
 */
export function download(text: string, fileName: string): void {
  const url = URL.createObjectURL(
    new Blob([text.startsWith('\uFEFF') ? text : `\uFEFF${text}`], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}
