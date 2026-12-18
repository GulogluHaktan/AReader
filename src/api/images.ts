/** Fetch an image with the app's own network stack and return it as a data: URL (works even when the WebView's network can't). */
export function fetchAsDataUrl(url: string): Promise<string> {
  return fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.blob();
    })
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const fr = new FileReader();
          fr.onerror = () => reject(new Error('read failed'));
          fr.onload = () => resolve(String(fr.result));
          fr.readAsDataURL(blob);
        }),
    );
}
