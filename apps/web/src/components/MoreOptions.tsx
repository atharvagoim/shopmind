import { useEffect, useState } from "react";
import { format, linkText, Photo, stars, type Product } from "./product";

interface Details {
  verdict: string;
  points: { point: string; value: string; rating: "good" | "average" | "weak" | "unknown"; reason: string }[];
  pros: string[];
  cons: string[];
  chooseIf: string;
  skipIf: string;
  specsRead: boolean;
}

// Kept so that closing and reopening a product does not spend quota again.
const fetched = new Map<string, Details>();

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]{2,}/g) ?? []);

/** Closest results from the same search: shared title words first, then price, then rank. */
export function similarTo(target: Product, all: Product[], count = 4): Product[] {
  const wanted = words(target.name);
  const closeness = (p: Product) => {
    const have = words(p.name);
    const shared = [...have].filter((w) => wanted.has(w)).length / Math.max(1, Math.min(wanted.size, have.size));
    const price = Math.min(p.price, target.price) / Math.max(p.price, target.price);
    return shared + price + p.score / 200;
  };
  // Colour variants share a photo or the start of the title: show each product once.
  const model = (p: Product) => p.name.toLowerCase().split(/\(|,| - /)[0].trim();
  const seen = [target];
  return all
    .filter((p) => p !== target)
    .sort((a, b) => closeness(b) - closeness(a))
    .filter((p) => {
      if (seen.some((s) => model(s) === model(p) || (s.image && s.image === p.image))) return false;
      seen.push(p);
      return true;
    })
    .slice(0, count);
}

const RATING = { good: "✔ Good", average: "● Average", weak: "✖ Weak", unknown: "? Not known" };

interface Props {
  product: Product;
  similar: Product[];
  currency: string;
  needs: string;
  budget: string;
  isPicked: (p: Product) => boolean;
  onToggle: (p: Product) => void;
  onClose: () => void;
}

export default function MoreOptions({ product, similar, currency, needs, budget, isPicked, onToggle, onClose }: Props) {
  const key = `${product.url}|${product.price}|${needs}`;
  const [details, setDetails] = useState<Details | undefined>(() => fetched.get(key));
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (fetched.has(key)) return;
    const abort = new AbortController();
    setError("");
    // A short delay lets React's development double-run cancel before anything is sent.
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/tools/details", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: abort.signal,
          body: JSON.stringify({
            product: `${product.name} — ${format(product.price, currency)} — ${product.store} — rating ${stars(product)}`,
            link: product.linkVerified ? product.url : undefined,
            needs,
            budget,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Request failed");
        fetched.set(key, json.data);
        setDetails(json.data);
      } catch (err) {
        if (!abort.signal.aborted) setError(err instanceof Error ? err.message : "Something went wrong");
      }
    }, 100);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [key, attempt]);

  return (
    <section className="more">
      <div className="more-head">
        <h3>{product.name}</h3>
        <button type="button" className="remove" onClick={onClose}>Close</button>
      </div>

      {!details && !error && <p className="muted" role="status">Looking at this product…</p>}
      {error && (
        <div className="error">
          {error}{" "}
          <button type="button" className="remove" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      )}

      {details && (
        <div className="comparison">
          <div className="verdict-box"><h3>Is it worth it?</h3><p>{details.verdict}</p></div>
          <div className="scroll">
            <table>
              <thead><tr><th>Point</th><th>This product</th><th>Verdict</th><th>Why</th></tr></thead>
              <tbody>
                {details.points.map((p) => (
                  <tr key={p.point}><th>{p.point}</th><td>{p.value}</td><td className={`rate-${p.rating}`}>{RATING[p.rating]}</td><td>{p.reason}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="sides">
            <div className="side">
              {details.chooseIf && <p><strong>Choose this if:</strong> {details.chooseIf}</p>}
              <ul>{details.pros.map((x) => <li key={x} className="pro">{x}</li>)}</ul>
            </div>
            <div className="side">
              {details.skipIf && <p><strong>Skip this if:</strong> {details.skipIf}</p>}
              <ul>{details.cons.map((x) => <li key={x} className="con">{x}</li>)}</ul>
            </div>
          </div>
          <p className="muted">AI analysis of {details.specsRead ? "the listing and its product page" : "the listing only"}. Check anything important before buying.</p>
        </div>
      )}

      <h4>Similar products</h4>
      {similar.length === 0 ? <p className="muted">No other products in this search to suggest.</p> : (
        <div className="similar">
          {similar.map((p) => (
            <article key={p.url} className="product">
              <Photo product={p} />
              <h4 title={p.name}>{p.name}</h4>
              <p><strong>{format(p.price, currency)}</strong> · {p.store}</p>
              <p className="muted">{stars(p)}</p>
              <a href={p.url} target="_blank" rel="noreferrer">{linkText(p)}</a>
              <label className="pick"><input type="checkbox" checked={isPicked(p)} onChange={() => onToggle(p)} /> Compare</label>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
