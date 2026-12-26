/** Send the file with the phone's share sheet when it can take files; otherwise download it. Returns what happened. */
export async function shareOrDownload(data: BlobPart, type: string, name: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    const file = new File([data], name, { type });
    if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], title: name });
      return 'shared';
    }
  } catch (e) {
    // the person closed the share sheet: nothing to do. Any other failure falls back to a download.
    if ((e as Error).name === 'AbortError') return 'cancelled';
  }
  download(data, type, name);
  return 'downloaded';
}

function download(data: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
