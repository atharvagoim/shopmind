/** Deterministic ranking: sources and models propose listings, this code orders them. */
import type { Store } from "./stores";

export interface Listing {
  name: string;
  price: number;
  store: Store;
  url: string;
  image: string | null;
  rating: number | null;
  reviewCount: number | null;
  /** Where the data was read from. */
  source: "Amazon page" | "Flipkart page" | "Nykaa page" | "Google Shopping" | "AI web search";
  /** url leads to this product (not just a store search). */
  linkVerified: boolean;
  /** price was read from the source, or at least appears in the search results. */
  priceSeen: boolean;
  /** false when the title does not show the shopper's requirements. */
  matchConfirmed: boolean;
}

export interface Ranked extends Omit<Listing, "store"> {
  rank: number;
  store: string;
  score: number;
}

const words = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];

function score(l: Listing): number {
  const rating = l.rating != null && l.rating > 0 && l.rating <= 5 ? l.rating : null;
  // Pull ratings with few reviews towards a neutral 3.5. Unrated counts as 3.
  const n = l.reviewCount ?? 0;
  const adjusted = rating == null ? 3 : (rating * n + 3.5 * 50) / (n + 50);
  // Ratings the model reported are not read from a source, so they weigh less.
  const ratingPoints = (adjusted / 5) * (l.source === "AI web search" ? 40 : 50);
  // More reviews means a more dependable rating: up to 10 points at 10,000+.
  const volume = l.source === "AI web search" ? 0 : Math.min(10, Math.log10(n + 1) * 2.5);
  const checked = (l.linkVerified ? 10 : 0) + (l.priceSeen ? 10 : 0);
  return Math.round(ratingPoints + volume + (l.store.trust / 3) * 20 + checked + (l.matchConfirmed ? 10 : 0));
}

/** Poorly rated products are never shown, however cheap. Unrated ones stay, ranked low. */
export const MIN_RATING = 3;
/** With this many rated results, unrated listings (often no-name copies) are left out too. */
const ENOUGH_RATED = 8;

/** Places held for each store's best items, so one large store cannot crowd out the others. */
const PER_STORE = 4;

export function rank(listings: Listing[], budget: number, limit = 20): Ranked[] {
  const seen = new Set<string>();
  const affordable = listings.filter((l) => l.price > 0 && l.price <= budget);
  const ratedOnly = affordable.filter((l) => l.rating != null && l.rating >= MIN_RATING).length >= ENOUGH_RATED;
  const ordered = affordable
    .filter((l) => (l.rating == null ? !ratedOnly : l.rating >= MIN_RATING))
    .map((l) => ({ ...l, store: l.store.name, score: score(l) }))
    .sort((a, b) => b.score - a.score || a.price - b.price)
    .filter((l) => {
      // Colour variants usually share a title up to the bracket or dash: keep the best one.
      const key = `${words(l.name.split(/\(|,| - /)[0]).join(" ")}|${l.store}|${l.price}`;
      return seen.has(key) ? false : Boolean(seen.add(key));
    });

  const taken: Record<string, number> = {};
  const reserved = new Set(ordered.filter((l) => (taken[l.store] = (taken[l.store] ?? 0) + 1) <= PER_STORE));
  const rest = ordered.filter((l) => !reserved.has(l)).slice(0, Math.max(0, limit - reserved.size));
  const kept = new Set([...reserved, ...rest]);
  return ordered.filter((l) => kept.has(l)).slice(0, limit).map((l, i) => ({ ...l, rank: i + 1 }));
}
