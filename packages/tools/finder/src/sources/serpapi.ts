/** Google Shopping results through SerpAPI (https://serpapi.com/google-shopping-api). */
import type { Listing } from "../rank";
import type { Store } from "../stores";

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Match Google's seller label ("Amazon.in - Seller", "Flipkart") to a trusted store. */
export function storeForSource(source: string, stores: Store[]): Store | undefined {
  const label = squash(source.split(" - ")[0]);
  return stores.find((s) => [s.name, s.domain, s.domain.split(".")[0]].map(squash).includes(label));
}

export async function searchSerpApi(
  query: string, budget: number,
  stores: Store[],
  min = 0,
): Promise<Listing[]> {
  const params = new URLSearchParams({
    engine: "google_shopping", q: query, gl: "in", hl: "en", google_domain: "google.co.in",
    max_price: String(Math.floor(budget)), min_price: String(Math.floor(min)), api_key: process.env.SERPAPI_KEY!,
  });
  const res = await fetch(`https://serpapi.com/search.json?${params}`, { signal: AbortSignal.timeout(30000) });
  const json: any = await res.json().catch(() => ({}));
  // Never include the request URL in errors: it carries the API key.
  if (!res.ok || json.error) throw new Error(`SerpAPI: ${json.error ?? res.status}`);

  return (json.shopping_results ?? []).flatMap((r: any): Listing[] => {
    const store = storeForSource(String(r.source ?? ""), stores);
    const url = String(r.product_link ?? "");
    if (!store || r.second_hand_condition || !r.title || !r.extracted_price || !url.startsWith("https://")) return [];
    return [{
      name: String(r.title),
      price: Number(r.extracted_price),
      store,
      url,
      image: typeof r.thumbnail === "string" ? r.thumbnail : null,
      rating: Number(r.rating) || null,
      reviewCount: Number(r.reviews) || null,
      source: "Google Shopping",
      linkVerified: true,
      priceSeen: true,
      matchConfirmed: true,
    }];
  });
}
