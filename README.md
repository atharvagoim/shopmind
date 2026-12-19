# 🛍️ Savvy

Search any product in India within your budget (₹), see ranked results with photos from several stores, compare them, and get more detail on any one.

```
apps/api                 Express API: POST /api/tools/{finder,comparison,details}, GET /api/health
apps/web                 React + Vite single search page
packages/core            Groq calls, JSON handling, mock mode
packages/registry        Lists what the API mounts
packages/tools/finder    Search, relevance filter, ranking (store list in src/stores.ts)
packages/tools/comparison  Comparison and single-product details
```

## Quick start
```bash
npm install
npm run dev     # API :4100 + web :5173
```
Settings go in `.env`: `GROQ_API_KEY` (empty = demo mode) and, optionally, `SERPAPI_KEY` for Google Shopping results.

## Where results come from
- With `SERPAPI_KEY`: Google Shopping through SerpAPI, limited to the listed stores.
- Without it: the results pages of Amazon, Flipkart and Nykaa (India only). Product pages are read when you compare or open "More options".
- Optionally, AI web search for Croma and other stores. It gives no photos and often finds little.

These stores' terms restrict automated reading: keep this to personal use. If a store refuses, the app reports it and does not try to get around it.

An AI step only filters real listings against your request and writes the explanations, which can be wrong. A listed store does not guarantee a genuine item.
