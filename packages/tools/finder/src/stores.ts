/**
 * The only stores results may come from. This is a hand-picked list: edit it to taste.
 * trust: 3 = brand-authorised electronics chain or major first-party retailer,
 *        2 = large marketplace or specialist (third-party sellers possible).
 */
export interface Store {
  name: string;
  domain: string;
  trust: 2 | 3;
  search: (q: string) => string;
}

const store = (name: string, domain: string, trust: 2 | 3, path: string): Store => ({
  name, domain, trust, search: (q) => `https://www.${domain}${path}${encodeURIComponent(q)}`,
});

/** Savvy searches India only: prices are in rupees. */
export const CURRENCY = "INR";

export const stores: Store[] = [
  store("Croma", "croma.com", 3, "/searchB?q="),
  store("Reliance Digital", "reliancedigital.in", 3, "/products?q="),
  store("Vijay Sales", "vijaysales.com", 3, "/search-listing?q="),
  store("Amazon India", "amazon.in", 2, "/s?k="),
  store("Flipkart", "flipkart.com", 2, "/search?q="),
  store("Myntra", "myntra.com", 2, "/"),
  store("Nykaa", "nykaa.com", 2, "/search/result/?q="),
  store("Tata CLiQ", "tatacliq.com", 2, "/search/?searchCategory=all&text="),
];
