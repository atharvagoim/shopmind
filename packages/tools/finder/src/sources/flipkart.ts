/** Reads Flipkart's results page. Class names there change often, so only stable parts are used. */
import type { Listing } from "../rank";
import type { Store } from "../stores";
import { decode, readPage, toNumber } from "./page";

/** Electronics cards name the product on the image; clothing and shoe cards show brand then title. */
function nameOf(card: string, img: string, text: string, path: string): string {
  const alt = decode(img.match(/\salt="([^"]*)"/)?.[1] ?? "").trim();
  if (alt) return alt;
  // The link's title attribute has the full text; the web address is the last resort.
  const title = decode(card.match(/<a[^>]*\stitle="([^"]+)"/)?.[1] ?? path.split("/")[1]?.replace(/-/g, " ") ?? "").trim();
  const pieces = decode(text).split("|");
  const at = pieces.findIndex((p) => p.length > 8 && title.startsWith(p.replace(/\.\.\.$/, "")));
  const brand = at > 0 ? pieces[at - 1].trim() : "";
  const usable = brand && brand.length < 30 && !/sponsored|₹|off$/i.test(brand) && !title.toLowerCase().startsWith(brand.toLowerCase());
  return usable ? `${brand} ${title}` : title;
}

export function parseFlipkart(html: string, store: Store): Listing[] {
  return html.split(/(?=<div data-id=")/).slice(1).flatMap((card): Listing[] => {
    const href = card.match(/href="(\/[^"?]+\/p\/itm[a-z0-9]+)\?(?:[^"]*?&amp;)?pid=([A-Z0-9]+)/i);
    const img = card.match(/<img[^>]+src="https:\/\/rukmini[^>]*>/)?.[0]
      ?? card.match(/<img[^>]+alt="[^"]*"[^>]+src="https:\/\/rukmini[^>]*>/)?.[0] ?? "";
    // Visible text only, one "|" between pieces.
    const text = card.replace(/<(svg|style|script)[\s\S]*?<\/\1>/g, "").replace(/<(?:[^>"]|"[^"]*")*>/g, "|").replace(/\|[\s|]*/g, "|");
    // The selling price comes before the struck-through one.
    const price = toNumber(text.match(/₹\|?([\d,]+)/)?.[1]);
    const name = nameOf(card, img, text, href?.[1] ?? "");
    if (!href || !name || !price) return [];
    const rated = text.match(/\|([1-5](?:\.\d)?)\|(?:[^|₹]{0,3}\|)?\(?([\d,]+)\)?(?: Ratings)?/);
    return [{
      name,
      price,
      store,
      url: `https://www.flipkart.com${href[1]}?pid=${href[2]}`,
      image: img.match(/\ssrc="(https:\/\/[^"]+)"/)?.[1] ?? null,
      rating: toNumber(rated?.[1]),
      reviewCount: toNumber(rated?.[2]),
      source: "Flipkart page",
      linkVerified: true,
      priceSeen: true,
      matchConfirmed: true,
    }];
  });
}

export async function searchFlipkart(query: string, budget: number, store: Store): Promise<Listing[]> {
  const filter = `&p%5B%5D=${encodeURIComponent("facets.price_range.from=Min")}&p%5B%5D=${encodeURIComponent(`facets.price_range.to=${Math.floor(budget)}`)}`;
  const found = parseFlipkart(await readPage(store.search(query) + filter, store.name), store);
  if (!found.length) throw new Error("No listings could be read from Flipkart");
  return found;
}
