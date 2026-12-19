/**
 * Reads the specs from an Amazon product page, only for products the user chose to compare.
 * The URL must be exactly an Amazon product page, so the server cannot be pointed elsewhere.
 * Same rule as the finder: identify honestly, and give up if Amazon refuses.
 */
const PRODUCT_URLS = [
  /^https:\/\/www\.amazon\.in\/dp\/[A-Z0-9]{10}$/,
  /^https:\/\/www\.flipkart\.com\/[\w%.-]+\/p\/itm[a-z0-9]+\?pid=[A-Z0-9]+$/i,
  /^https:\/\/www\.nykaa\.com\/[\w-]+\/p\/\d+$/,
];

const clean = (html: string) =>
  html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
    .replace(/&[#\w]+;/g, " ").replace(/\s+/g, " ").trim();

export function parseSpecs(html: string): string[] {
  const section = (id: string, length: number) => {
    const i = html.indexOf(`id="${id}"`);
    return i < 0 ? "" : html.slice(i, i + length).replace(/<(script|style)[\s\S]*?<\/\1>/g, " ");
  };
  const overview = section("productOverview_feature_div", 6000).split(/<\/table>/)[0];
  const rows = [
    ...[...overview.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => clean(m[1])),
    ...[...html.matchAll(/<th[^>]*prodDetSectionEntry[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/g)]
      .map((m) => `${clean(m[1])}: ${clean(m[2])}`),
  ];
  const bullets = ["feature-bullets", "productFactsDesktopExpander"].flatMap((id) =>
    [...section(id, 8000).split(/<\/ul>/)[0].matchAll(/<span class="a-list-item[^"]*">([\s\S]*?)<\/span>/g)].map((m) => clean(m[1])));
  // Paperwork that says nothing about the product and would crowd out real specs.
  const skip = /customer reviews|best sellers|asin|date first|see more|manufacturer|importer|packer|country of origin|age range|number of|net quantity|generic name/i;
  return [...new Set([...bullets, ...rows])].filter((s) => s.length > 3 && !skip.test(s));
}

/** Flipkart shows specs as label/value text after a "Specifications" or "Key Features" heading. */
export function parseFlipkartSpecs(html: string): string {
  const text = html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, " ").replace(/<(?:[^>"]|"[^"]*")*>/g, "|").replace(/\|[\s|]*/g, "|");
  return ["Key Features", "Specifications"].map((heading) => {
    const i = text.indexOf(`|${heading}|`);
    return i < 0 ? "" : clean(text.slice(i, i + 900).replace(/\|(Description|Warranty|Manufacturer info|Show More)(?=\|)/g, "").replace(/\|/g, "; "));
  }).filter(Boolean).join("; ").replace(/^[;\s]+/, "").replace(/(; )+/g, "; ");
}

/** Structured product description that many shop pages carry. */
function describedAs(html: string): string {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const d = [JSON.parse(m[1])].flat().find((x) => x?.["@type"] === "Product");
      if (d) return clean([d.brand?.name ?? d.brand, d.description, d.review?.description && `One buyer wrote: ${d.review.description}`].filter(Boolean).join("; "));
    } catch { /* not JSON we can use */ }
  }
  return "";
}

export async function readSpecs(url: string): Promise<string | null> {
  if (!PRODUCT_URLS.some((p) => p.test(url))) return null;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "SavvyLinkPreview/0.1", Accept: "text/html", "Accept-Language": "en" },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    const html = await res.text();
    if (!res.ok || html.includes("validateCaptcha")) return null;
    // Trimmed so that four products stay within the model's per-minute limit.
    const specs = url.includes("flipkart.com") ? parseFlipkartSpecs(html)
      : url.includes("nykaa.com") ? describedAs(html)
      : parseSpecs(html).join("; ");
    return specs.slice(0, 1200) || null;
  } catch {
    return null;
  }
}
