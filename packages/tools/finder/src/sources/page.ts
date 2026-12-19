/**
 * Fetches one store results page per user search. The app identifies itself honestly: if a
 * store refuses or shows a CAPTCHA page we give up, and do not disguise the request.
 * These stores' terms restrict automated reading, so this is for personal use only.
 */
export const decode = (s: string) =>
  s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

export const toNumber = (s: string | undefined) => (s ? Number(s.replace(/[^\d.]/g, "")) || null : null);

export async function readPage(url: string, storeName: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "SavvyLinkPreview/0.1", Accept: "text/html", "Accept-Language": "en" },
    signal: AbortSignal.timeout(15000),
  });
  const html = await res.text();
  if (!res.ok || html.includes("validateCaptcha")) throw new Error(`${storeName} refused the request (${res.status})`);
  return html;
}
