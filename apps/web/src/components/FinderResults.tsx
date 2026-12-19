import { Fragment, useEffect, useState, type CSSProperties, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import MoreOptions, { similarTo } from "./MoreOptions";
import { format, linkText, Photo, stars, type Product } from "./product";
import ComparisonView, { type ComparisonData } from "./ComparisonView";

export interface FinderData {
  query: string;
  mustHaves: string;
  budget: number;
  summary: string;
  currency: string;
  products: Product[];
  trustedStores: { name: string; url: string }[];
  notes: string[];
}

const MAX_COMPARE = 4;
const SAVED = "savvy.compare";

// Ticked products are kept for this browser tab, so items from different searches can be compared.
type Picked = Product & { currency: string };
const idOf = (p: Product) => `${p.store}|${p.name}|${p.price}`;
const loadPicked = (): Picked[] => {
  try {
    return JSON.parse(sessionStorage.getItem(SAVED) ?? "[]");
  } catch {
    return [];
  }
};

// Wait this long after the last tick, so choosing several products makes one request, not several.
const SETTLE_MS = 1500;
// Explanations already fetched, so searching again does not spend quota on the same selection.
const explained = new Map<string, { data: ComparisonData; mode: string }>();

/** Lets the cards glide to their new places, where the browser can do it. */
function glide(change: () => void) {
  const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
  if (!doc.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  doc.startViewTransition(() => flushSync(change));
}

/** Tells the card under the mouse where the mouse is, for its moving light. */
function spotlight(e: PointerEvent<HTMLDivElement>) {
  const card = (e.target as HTMLElement).closest<HTMLElement>(".product");
  if (!card) return;
  const box = card.getBoundingClientRect();
  card.style.setProperty("--x", `${e.clientX - box.left}px`);
  card.style.setProperty("--y", `${e.clientY - box.top}px`);
  if (e.pointerType !== "mouse") return;
  card.style.setProperty("--tilt-x", `${(0.5 - (e.clientY - box.top) / box.height) * 7}deg`);
  card.style.setProperty("--tilt-y", `${((e.clientX - box.left) / box.width - 0.5) * 9}deg`);
}

const sorters = {
  "Best ranked": (a: Product, b: Product) => a.rank - b.rank,
  "Price: low to high": (a: Product, b: Product) => a.price - b.price,
  "Price: high to low": (a: Product, b: Product) => b.price - a.price,
  "Highest rated": (a: Product, b: Product) => (b.rating ?? 0) - (a.rating ?? 0) || (b.reviewCount ?? 0) - (a.reviewCount ?? 0),
};

export default function FinderResults({ data, range }: { data: FinderData; range: { min: number; max: number } | null }) {
  const [sort, setSort] = useState<keyof typeof sorters>("Best ranked");
  const [picked, setPicked] = useState<Picked[]>(loadPicked);
  const [verdict, setVerdict] = useState<{ error?: string; data?: ComparisonData; mode?: string; for?: string }>({});
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [shop, setShop] = useState("");
  useEffect(() => sessionStorage.setItem(SAVED, JSON.stringify(picked)), [picked]);

  const inRange = range ? data.products.filter((p) => p.price >= range.min && p.price <= range.max) : data.products;
  const shops = [...new Set(data.products.map((p) => p.store))];
  const visible = shop ? inRange.filter((p) => p.store === shop) : inRange;
  const chosen = picked;
  const selection = chosen.map(idOf).join("\n");
  const isPicked = (p: Product) => chosen.some((c) => idOf(c) === idOf(p));
  const oneCurrency = new Set(chosen.map((p) => p.currency)).size === 1;
  const cheapest = Math.min(...chosen.map((p) => p.price));
  const topRating = Math.max(...chosen.map((p) => p.rating ?? 0));
  // An answer for an earlier selection is never shown against a new one.
  const cached = explained.get(selection);
  const current: typeof verdict = cached ?? (verdict.for === selection ? verdict : {});

  const toggle = (p: Product) =>
    setPicked((s) => (s.some((c) => idOf(c) === idOf(p))
      ? s.filter((c) => idOf(c) !== idOf(p))
      : s.length < MAX_COMPARE ? [...s, { ...p, currency: data.currency }] : s));

  // Explain automatically whenever the selection has two or more products.
  useEffect(() => {
    if (chosen.length < 2 || explained.has(selection)) return;
    setVerdict({});
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/tools/comparison", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: abort.signal,
          body: JSON.stringify({
            products: chosen.map((p) => `${p.name.replace(/\s+/g, " ")} — ${format(p.price, p.currency)} — ${p.store} — rating ${stars(p)}`).join("\n"),
            links: chosen.map((p) => (p.linkVerified ? p.url : "-")).join("\n"),
            needs: [data.query, data.mustHaves].filter(Boolean).join(". "),
            budget: `${data.budget} ${data.currency}`,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Request failed");
        explained.set(selection, { data: json.data, mode: json.mode });
        setVerdict({ data: json.data, mode: json.mode, for: selection });
      } catch (err) {
        if (!abort.signal.aborted) setVerdict({ error: err instanceof Error ? err.message : "Something went wrong", for: selection });
      }
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
    // Only a changed selection or a retry should ask again, not a new search with the same ticks.
  }, [selection, attempt]);

  const rows: [string, (p: Picked) => React.ReactNode][] = [
    ["Photo", (p) => <Photo product={p} />],
    ["Price", (p) => <span className={oneCurrency && p.price === cheapest ? "best" : ""}>{format(p.price, p.currency)}</span>],
    ["Rating", (p) => <span className={p.rating != null && p.rating === topRating ? "best" : ""}>{stars(p)}</span>],
    ["Store", (p) => p.store],
    ["Score", (p) => p.score],
    ["Matches request", (p) => (p.matchConfirmed ? "✔ Shown in title" : "⚠ Check details")],
    ["Data from", (p) => p.source],
    ["Link", (p) => <a href={p.url} target="_blank" rel="noreferrer">{linkText(p)}</a>],
  ];

  return (
    <>
      <h2 className="result-title" aria-label={data.query}>
        {data.query.split(/\s+/).map((word, n) => (
          <span key={n} aria-hidden="true" style={{ animationDelay: `${n * 90}ms` }}>{n === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word} </span>
        ))}
      </h2>
      <p className="result-count" role="status">
        {range
          ? `Showing ${visible.length} of ${data.products.length} between ${format(range.min, data.currency)} and ${format(range.max, data.currency)}`
          : shop ? `Showing ${visible.length} of ${data.products.length} from ${shop}` : data.summary}
      </p>
      {data.products.length > 0 && visible.length === 0 && <p className="empty">Nothing matches. Widen the price bar or show all stores.</p>}

      {data.products.length > 0 && (
        <div className="toolbar">
          {shops.length > 1 && (
            <div className="chips" role="group" aria-label="Store">
              {["", ...shops].map((name) => (
                <button key={name} type="button" aria-pressed={shop === name} onClick={() => glide(() => setShop(name))}>
                  {name || "All stores"}<small>{name ? inRange.filter((p) => p.store === name).length : inRange.length}</small>
                </button>
              ))}
            </div>
          )}
          <div className="chips sort" role="group" aria-label="Sort by">
            {Object.keys(sorters).map((name) => (
              <button key={name} type="button" aria-pressed={sort === name} onClick={() => glide(() => setSort(name as keyof typeof sorters))}>{name}</button>
            ))}
          </div>
        </div>
      )}

      {/* Stays on screen, so ticking a product far down the page has a visible effect. */}
      {chosen.length > 0 && (
        <div className="tray" role="status">
          <span>{chosen.length} selected{chosen.length < 2 && " — tick one more"}</span>
          {chosen.length >= 2 && (
            <button type="button" className="view" onClick={() => document.querySelector(".compare")?.scrollIntoView({ behavior: "smooth" })}>View comparison</button>
          )}
          <button type="button" className="clear" onClick={() => setPicked([])}>Clear</button>
        </div>
      )}

      {chosen.length >= 2 && (
        <section className="compare">
          <h3>Comparison</h3>
          <div className="scroll">
            <table>
              <thead>
                <tr><th />{chosen.map((p) => <th key={idOf(p)}>{p.name}<br /><button type="button" className="remove" onClick={() => toggle(p)}>Remove</button></th>)}</tr>
              </thead>
              <tbody>
                {rows.map(([title, cell]) => (
                  <tr key={title}><th>{title}</th>{chosen.map((p) => <td key={idOf(p)}>{cell(p)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          {!current.data && !current.error && <p className="muted" role="status">Working out which is better…</p>}
          {current.error && (
            <div className="error">
              {current.error}{" "}
              <button type="button" className="remove" onClick={() => { setVerdict({}); setAttempt((n) => n + 1); }}>Try again</button>
            </div>
          )}
          {current.data && (
            <div className="verdict">
              {current.mode === "mock" && <p className="notice">Demo mode: sample text.</p>}
              <ComparisonView data={current.data} />
            </div>
          )}
        </section>
      )}

      <div className="products" onPointerMove={spotlight}>
        {[...visible].sort(sorters[sort]).map((p) => (
          <Fragment key={p.rank}>
          <article className={`product${isPicked(p) ? " picked" : ""}`} style={{ viewTransitionName: `card-${p.rank}` } as CSSProperties}>
            <div className="shot">
              <Photo product={p} />
              <span className="rank">#{p.rank}</span>
              <span className="score" title="Ranking score out of 100">{p.score}</span>
            </div>
            <p className="store">{p.store}</p>
            <h4 title={p.name}>{p.name}</h4>
            <p className="priceline"><strong>{format(p.price, data.currency)}</strong><span>{stars(p)}</span></p>
            {/* Only what needs attention: everything else was checked. */}
            {(!p.matchConfirmed || !p.linkVerified || !p.priceSeen) && (
              <p className="warn">
                {[!p.matchConfirmed && "May not meet all requirements", !p.linkVerified && "Product page not confirmed", !p.priceSeen && "Price not confirmed"].filter(Boolean).join(" · ")}
              </p>
            )}
            <a className="shop" href={p.url} target="_blank" rel="noreferrer">{linkText(p)}</a>
            <div className="actions">
              <button type="button" className="more-button" aria-expanded={open === p.rank} onClick={() => setOpen(open === p.rank ? null : p.rank)}>
                {open === p.rank ? "Close" : "Details"}
              </button>
              <button type="button" className="compare-button" aria-pressed={isPicked(p)} disabled={!isPicked(p) && chosen.length >= MAX_COMPARE} onClick={() => toggle(p)}>
                {isPicked(p) ? "✓ Added" : "Compare"}
              </button>
            </div>
          </article>
          {open === p.rank && (
            <MoreOptions
              product={p}
              similar={similarTo(p, visible)}
              currency={data.currency}
              needs={[data.query, data.mustHaves].filter(Boolean).join(". ")}
              budget={`${data.budget} ${data.currency}`}
              isPicked={isPicked}
              onToggle={toggle}
              onClose={() => setOpen(null)}
            />
          )}
          </Fragment>
        ))}
      </div>

      <h3 className="stores-title">Search the trusted stores yourself</h3>
      <p className="stores">
        {data.trustedStores.map((s) => <a key={s.name} href={s.url} target="_blank" rel="noreferrer">{s.name}</a>)}
      </p>
      <ul className="fine">{data.notes.map((n) => <li key={n}>{n}</li>)}</ul>
    </>
  );
}
