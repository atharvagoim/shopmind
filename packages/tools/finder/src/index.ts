import { defineTool, z } from "@savvy/core";
import { meta } from "./meta";
import { MIN_RATING, rank, type Listing, type Ranked } from "./rank";
import { filterRelevant } from "./relevance";
import { searchAmazon } from "./sources/amazon";
import { searchFlipkart } from "./sources/flipkart";
import { searchNykaa } from "./sources/nykaa";
import { searchSerpApi } from "./sources/serpapi";
import { searchWeb } from "./sources/web";
import { CURRENCY, stores } from "./stores";

const input = z.object({
  product: z.string().min(2),
  budget: z.coerce.number().positive(),
  minBudget: z.coerce.number().min(0).default(0),
  mustHaves: z.string().optional(),
  depth: z.string().optional(),
});
type Input = z.infer<typeof input>;

export interface FinderResult {
  query: string;
  mustHaves: string;
  budget: number;
  summary: string;
  currency: string;
  products: Ranked[];
  trustedStores: { name: string; url: string }[];
  notes: string[];
}

const links = (q: string) => stores.map((s) => ({ name: s.name, url: s.search(q) }));
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

/** Gather real listings: the shopping API if configured, otherwise the stores' own results pages. */
async function gather(i: Input, notes: string[]): Promise<Listing[]> {
  const query = i.product;

  if (process.env.SERPAPI_KEY) {
    try {
      const found = await searchSerpApi(query, i.budget, stores, i.minBudget);
      if (found.length) return found;
      notes.push("The shopping API returned nothing from the listed stores, so the backup search was used.");
    } catch (e) {
      notes.push(`Shopping API failed, so the backup search was used. ${reason(e)}`);
    }
  }

  // Stores whose results pages can be read directly, with how many listings to take from each.
  const readers = [
    { domain: "amazon.", search: searchAmazon, take: 16 },
    { domain: "flipkart.com", search: searchFlipkart, take: 16 },
    { domain: "nykaa.com", search: searchNykaa, take: 8 },
  ].flatMap((r) => {
    const store = stores.find((x) => x.domain.startsWith(r.domain));
    return store ? [{ ...r, store }] : [];
  });
  const others = stores.filter((x) => !readers.some((r) => r.store === x));
  const useAI = i.depth?.startsWith("Also") ?? false;

  const [direct, web] = await Promise.all([
    Promise.allSettled(readers.map((r) => r.search(query, i.budget, r.store, i.minBudget))),
    Promise.allSettled([
      useAI
        ? searchWeb(query, i.budget, i.mustHaves, others)
        : Promise.resolve<Listing[]>([]),
    ]),
  ]);
  direct.forEach((d, k) => {
    if (d.status === "rejected") notes.push(`${readers[k].store.name} could not be read: ${reason(d.reason)}`);
  });
  if (web[0].status === "rejected") notes.push(`Search of the other stores failed: ${reason(web[0].reason)}`);

  return [
    ...direct.flatMap((d, k) => (d.status === "fulfilled" ? d.value.filter((l) => l.price >= i.minBudget && l.price <= i.budget).slice(0, readers[k].take) : [])),
    ...(web[0].status === "fulfilled" ? web[0].value : []),
  ];
}

async function run(i: Input): Promise<FinderResult> {
  const notes: string[] = [];
  let listings = (await gather(i, notes)).filter((l) => l.price >= i.minBudget && l.price <= i.budget).slice(0, 48);

  if (listings.length) {
    try {
      listings = await filterRelevant(listings, i.product, i.mustHaves);
    } catch (e) {
      listings = listings.map((l) => ({ ...l, matchConfirmed: false }));
      notes.push(`Results could not be checked against your request, so some may not match. ${reason(e)}`);
    }
  }

  const products = rank(listings, i.budget);
  notes.push(
    `Products rated below ${MIN_RATING} stars are hidden, and unrated ones too when enough rated results exist.`,
    "Prices and stock change often. Confirm on the store page before paying.",
    "Marketplaces host third-party sellers, so check the seller and warranty. A listed store does not guarantee a genuine item.",
    "Ratings marked “AI web search” are reported by the AI and are not independently checked.",
  );

  return {
    query: i.product,
    mustHaves: i.mustHaves ?? "",
    budget: i.budget,
    summary: products.length
      ? `${products.length} ${products.length === 1 ? "result" : "results"} between ₹${i.minBudget.toLocaleString("en-IN")} and ₹${i.budget.toLocaleString("en-IN")}`
      : "Nothing matching was found. Try a broader search or a higher budget, or search the stores directly below.",
    currency: CURRENCY,
    products,
    trustedStores: links(i.product),
    notes,
  };
}

export const finderTool = defineTool<any>({
  meta,
  input,
  output: z.any(),
  // Unused: this tool provides its own `run`.
  system: "",
  outputShape: "",
  buildPrompt: () => "",
  run,
  mock: (): FinderResult => ({
    query: "earbuds",
    mustHaves: "",
    budget: 3000,
    summary: "Demo mode: made-up sample products. Add GROQ_API_KEY for real search.",
    currency: CURRENCY,
    products: [1, 2].map((n) => ({
      rank: n, name: `Sample Earbuds ${n} (not a real product)`, price: 2000 + n * 200, store: "Croma", url: "https://www.croma.com",
      image: null, rating: 4.5 - n / 10, reviewCount: 100 * n, source: "AI web search" as const,
      linkVerified: false, priceSeen: false, matchConfirmed: false, score: 60 - n,
    })),
    trustedStores: links("earbuds"),
    notes: ["This is demo output."],
  }),
});
export { rangeTool } from "./range";
export { meta };
