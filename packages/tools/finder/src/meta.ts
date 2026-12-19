import type { ToolMeta } from "@savvy/core";

export const meta: ToolMeta = {
  id: "finder",
  name: "Product Finder",
  tagline: "Search any product within your budget, ranked, from trusted stores only.",
  icon: "🔎",
  features: [
    "Search any product within your budget",
    "Results only from a fixed list of established Indian stores",
    "Product links checked against real search results",
    "Ranked by store trust, rating, review count and how much could be checked",
  ],
  fields: [
    { name: "product", label: "What are you looking for?", type: "text", required: true, placeholder: "Wireless earbuds with noise cancellation" },
    { name: "budget", label: "Maximum budget (₹)", type: "number", required: true, placeholder: "3000" },
    { name: "mustHaves", label: "Must-have features (optional)", type: "textarea" },
    { name: "depth", label: "Where to search (Amazon, Flipkart and Nykaa by default)", type: "select", options: ["Store pages only (fast)", "Also try Croma and others with AI web search (slow, uses more Groq quota)"] },
  ],
};
