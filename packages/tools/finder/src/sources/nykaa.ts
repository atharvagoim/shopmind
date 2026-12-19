/** Reads the product data embedded in Nykaa's results page (mostly beauty and personal care). */
import type { Listing } from "../rank";
import type { Store } from "../stores";
import { readPage } from "./page";

/** Cuts the JSON array that starts at `start` out of a larger script. */
function readArray(s: string, start: number): unknown[] {
  let depth = 0;
  let inString = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "[" || c === "{") depth++;
    else if ((c === "]" || c === "}") && --depth === 0) return JSON.parse(s.slice(start, i + 1));
  }
  return [];
}

export function parseNykaa(html: string, store: Store): Listing[] {
  const key = '"products":';
  const at = html.indexOf(`${key}[{`);
  if (at < 0) return [];
  let products: any[];
  try {
    products = readArray(html, at + key.length);
  } catch {
    return [];
  }
  return products.flatMap((p): Listing[] => {
    if (!p?.name || !p.price || !p.slug || p.inStock === false || !/^[\w-]+\/p\/\d+/.test(p.slug)) return [];
    return [{
      name: String(p.name),
      price: Number(p.price),
      store,
      url: `https://www.nykaa.com/${String(p.slug).split("?")[0]}`,
      image: typeof p.imageUrl === "string" && p.imageUrl.startsWith("https://") ? p.imageUrl : null,
      rating: Number(p.rating) || null,
      reviewCount: Number(p.ratingCount) || null,
      source: "Nykaa page",
      linkVerified: true,
      priceSeen: true,
      matchConfirmed: true,
    }];
  });
}

export async function searchNykaa(query: string, _budget: number, store: Store): Promise<Listing[]> {
  // Nykaa often has nothing for non-beauty searches: that is not an error.
  return parseNykaa(await readPage(store.search(query), store.name), store);
}
