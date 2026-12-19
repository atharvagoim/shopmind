import { useState } from "react";

export interface Product {
  rank: number; name: string; price: number; store: string; url: string; image: string | null;
  source: string; linkVerified: boolean; priceSeen: boolean; matchConfirmed: boolean;
  rating: number | null; reviewCount: number | null; score: number;
}

export function Photo({ product }: { product: Product }) {
  const [broken, setBroken] = useState(false);
  return product.image && !broken
    ? <img className="photo" src={product.image} alt={product.name} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
    : <div className="photo missing">No photo</div>;
}

export const format = (amount: number, currency: string) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", { style: "currency", currency, maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(amount);

export const linkText = (p: Product) =>
  !p.linkVerified ? `Search ${p.store} →` : p.source === "Google Shopping" ? "View on Google Shopping →" : `View on ${p.store} →`;

export const stars = (p: Product) =>
  p.rating == null ? "—" : `★ ${p.rating}${p.reviewCount != null ? ` (${p.reviewCount.toLocaleString()})` : ""}`;
