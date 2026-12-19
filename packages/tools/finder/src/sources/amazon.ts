/** Reads Amazon's results page. */
import type { Listing } from "../rank";
import type { Store } from "../stores";
import { decode, readPage, toNumber } from "./page";

export function parseAmazon(html: string, store: Store): Listing[] {
  return html.split(/(?=<div[^>]+data-component-type="s-search-result")/).slice(1).flatMap((card) => {
    const asin = card.match(/data-asin="([A-Z0-9]{10})"/)?.[1];
    const img = card.match(/<img[^>]+class="s-image"[^>]*>/)?.[0] ?? "";
    const titles = [img.match(/\salt="([^"]*)"/)?.[1], ...[...card.matchAll(/<h2[^>]*\saria-label="([^"]*)"/g)].map((m) => m[1])]
      .map((t) => decode(t ?? "").replace(/^Sponsored Ad\s*-\s*/i, "").trim())
      .sort((a, b) => b.length - a.length);
    // class="a-price" exactly: the struck-through list price has extra classes.
    const price = toNumber(card.match(/class="a-price"[^>]*><span class="a-offscreen">([^<]+)</)?.[1]);
    if (!asin || !titles[0] || !price) return [];
    return [{
      name: titles[0],
      price,
      store,
      url: `https://www.${store.domain}/dp/${asin}`,
      image: img.match(/\ssrc="(https:\/\/[^"]+)"/)?.[1] ?? null,
      rating: toNumber(card.match(/([0-9.]+) out of 5 stars/)?.[1]),
      reviewCount: toNumber(card.match(/aria-label="([\d,]+) ratings?"/)?.[1]),
      source: "Amazon page" as const,
      linkVerified: true,
      priceSeen: true,
      matchConfirmed: true,
    }];
  });
}

export async function searchAmazon(query: string, budget: number, store: Store, min = 0): Promise<Listing[]> {
  // p_36 is Amazon's price filter, in the smallest currency unit.
  const url = `${store.search(query)}&rh=${encodeURIComponent(`p_36:${min ? Math.floor(min * 100) : ""}-${Math.floor(budget * 100)}`)}`;
  const html = await readPage(url, store.name);
  const found = parseAmazon(html, store);
  if (!found.length) throw new Error(`No listings could be read from ${store.name}`);
  return found;
}
