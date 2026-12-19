import { useEffect, useRef, useState, type FormEvent } from "react";
import FinderResults, { type FinderData } from "./components/FinderResults";
import Effects from "./components/Effects";
import Hero from "./components/Hero";
import Loader from "./components/Loader";
import PriceSlider, { DEFAULT_PRICE, type Range } from "./components/PriceSlider";

const CONFETTI = Array.from({ length: 36 }, (_, n) => n);

// Wait for a pause in typing before asking what the product usually costs.
const TYPING_PAUSE_MS = 900;

const ranges = new Map<string, Promise<Range | null>>();

/** The usual price range for a product, or null if it cannot be worked out. */
function rangeFor(product: string): Promise<Range | null> {
  const key = product.toLowerCase();
  let found = ranges.get(key);
  if (!found) {
    found = fetch("/api/tools/range", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product }),
      signal: AbortSignal.timeout(8000),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("no range");
        return ((await res.json()).data ?? null) as Range | null;
      })
      .catch(() => {
        // Ask again next time rather than remembering a failure.
        ranges.delete(key);
        return null;
      });
    ranges.set(key, found);
  }
  return found;
}

// Voice typing is built into some browsers only (Chrome, Edge, Safari).
const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;

export default function App() {
  const [query, setQuery] = useState("");
  const [price, setPrice] = useState(DEFAULT_PRICE);
  const [suggested, setSuggested] = useState(DEFAULT_PRICE);
  // Which ends the shopper has set themselves: those are left alone for this search.
  const chosen = useRef({ min: false, max: false });
  const rangedFor = useRef("");
  const priceNow = useRef(price);
  priceNow.current = price;
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState("");
  const [burst, setBurst] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ mode: string; data: FinderData; id: number; searched: Range } | null>(null);
  // Set only when the shopper moves the slider while results are showing.
  const [filter, setFilter] = useState<Range | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLElement>(null);
  const busy = useRef(false);
  // The results have their own copy of the price bar: only one of the two is ever on screen.
  const [topBarSeen, setTopBarSeen] = useState(true);

  useEffect(() => {
    const topBar = document.querySelector(".front .price");
    if (!topBar) return;
    const watch = new IntersectionObserver(([entry]) => setTopBarSeen(entry.isIntersecting));
    watch.observe(topBar);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (result || error) results.current?.scrollIntoView({ behavior: "smooth" });
  }, [result, error]);

  /** Moves the slider to suit the product, keeping any end the shopper set. */
  async function fitPrice(product: string, stillWanted: () => boolean = () => true): Promise<Range | null> {
    const key = product.toLowerCase();
    const full = () => chosen.current.min && chosen.current.max;
    if (full() || rangedFor.current === key) return null;
    const usual = await rangeFor(product);
    if (!usual || full() || !stillWanted()) return null;
    const mine = chosen.current;
    const next = { min: mine.min ? priceNow.current.min : usual.min, max: mine.max ? priceNow.current.max : usual.max };
    // If the shopper's end crosses the usual one, move the other end out of its way.
    if (next.min >= next.max) {
      if (mine.max) next.min = Math.floor(next.max / 4);
      else next.max = next.min * 4;
    }
    rangedFor.current = key;
    priceNow.current = next;
    setSuggested(next);
    setPrice(next);
    return next;
  }

  function pickPrice(r: Range) {
    if (r.min !== priceNow.current.min) chosen.current.min = true;
    if (r.max !== priceNow.current.max) chosen.current.max = true;
    priceNow.current = r;
    setPrice(r);
  }

  // With results on screen the slider filters them, and is not a setting for the next product.
  function filterPrice(r: Range) {
    priceNow.current = r;
    setPrice(r);
    setFilter(r);
  }

  const wider = result && filter && (filter.min < result.searched.min || filter.max > result.searched.max);

  function searchWider() {
    if (!result) return;
    rangedFor.current = result.data.query.toLowerCase();
    window.scrollTo({ top: 0, behavior: "smooth" });
    search(result.data.query);
  }

  useEffect(() => {
    const product = query.trim();
    if (product.length < 3) return;
    let current = true;
    const timer = setTimeout(() => fitPrice(product, () => current), TYPING_PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  async function search(text: string) {
    const product = text.trim();
    if (product.length < 2) {
      setNotice("Type what you are looking for first.");
      input.current?.focus();
      return;
    }
    if (busy.current) return;
    busy.current = true;
    setLoading(true); setError(null); setResult(null); setFilter(null); setBurst((n) => n + 1);
    try {
      // Searching before the slider has moved: get this product's range first.
      const range = (await fitPrice(product)) ?? priceNow.current;
      const res = await fetch("/api/tools/finder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product, minBudget: range.min, budget: range.max }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Request failed");
      setResult({ ...json, id: Date.now(), searched: range });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      // The next product gets its own range again.
      chosen.current = { min: false, max: false };
      rangedFor.current = product.toLowerCase();
      busy.current = false;
      setLoading(false);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    search(query);
  };

  function listen() {
    if (!Recognition) return setNotice("Voice search is not supported in this browser.");
    if (listening) return;
    const mic = new Recognition();
    mic.lang = "en-IN";
    mic.onresult = (e: any) => setQuery(e.results[0][0].transcript);
    mic.onerror = () => setNotice("Could not hear you. Check microphone permission.");
    mic.onend = () => { setListening(false); input.current?.focus(); };
    setListening(true);
    mic.start();
  }

  return (
    <>
      <Effects />
      <div className="front">
        <header>
          <h1 className="logo" aria-label="savvy">
            {[..."savvy"].map((letter, n) => <span key={n} aria-hidden="true" style={{ animationDelay: `${n * 90}ms` }}>{letter}</span>)}
          </h1>
          <button type="button" className="signin" aria-label="Log in" title="Log in" onClick={() => setNotice("Log in is coming soon. You can search without it.")}>
            <svg viewBox="228 227 524 524" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="56" strokeLinejoin="round">
              <path d="M525 279H610C668 279 695 310 695 368V612C695 670 668 701 610 701H525" strokeLinecap="round" />
              <path d="M448 373 565 490 448 607" strokeLinecap="round" />
              <path d="M256 490H550" />
            </svg>
          </button>
          <button type="button" className="save" aria-label="Saved items" title="Saved items" onClick={() => setNotice("Saved items are coming soon.")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z" fill="none" stroke="currentColor" strokeWidth="2.57" strokeLinejoin="round" /></svg>
          </button>
        </header>

        <Hero searching={loading} onPick={(q) => { setQuery(q); search(q); }} />

        <form className="searchbar" onSubmit={submit} role="search">
          <input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products and features" aria-label="Search products and features" enterKeyHint="search" />
          <button type="button" className={`mic${listening ? " on" : ""}`} onClick={listen} aria-label="Search by voice">
            <svg viewBox="0 0 24 32" aria-hidden="true">
              <rect x="6" y="1" width="12" height="20" rx="6" />
              <path d="M2.5 13v2a9.5 9.5 0 0 0 19 0v-2M12 25v4M6 29.5h12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </button>
          <button type="submit" className={`go${loading ? " flying" : ""}`} disabled={loading} aria-label="Search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22V3M4 11l8-8 8 8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {burst > 0 && (
            <span className="confetti" key={burst} aria-hidden="true">
              {CONFETTI.map((n) => <i key={n} style={{ "--a": `${n * 10}deg`, "--d": `${70 + (n * 53) % 130}px`, "--h": (n * 47) % 360 } as React.CSSProperties} />)}
            </span>
          )}
        </form>

        <PriceSlider value={price} suggested={suggested} onChange={result ? filterPrice : pickPrice} />

        {loading && <Loader />}
      </div>

      {(result || error) && (
        <main ref={results}>
          {/* Stays at the top of the results, so a new search never needs a scroll back up. */}
          <div className="resultbar">
            <button type="button" className="home" aria-label="Back to the start" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>savvy</button>
            <form onSubmit={submit} role="search">
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search again" aria-label="Search again" enterKeyHint="search" />
              <button type="submit" aria-label="Search">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V4M5 11l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            </form>
          </div>
          {error && <div className="error">{error}</div>}
          {result && (
            <section className="result">
              {result.mode === "mock" && <div className="notice">Demo mode — add GROQ_API_KEY to .env for real results.</div>}
              <FinderResults key={result.id} data={result.data} range={filter} />
            </section>
          )}
        </main>
      )}

      {result && result.data.products.length > 0 && !topBarSeen && (
        <div className="filterbar">
          <PriceSlider value={price} suggested={suggested} onChange={filterPrice} />
          {wider && (
            <button type="button" className="wider" onClick={searchWider}>Search this wider range</button>
          )}
        </div>
      )}

      {notice && <div className="toast" role="status">{notice}</div>}
    </>
  );
}
