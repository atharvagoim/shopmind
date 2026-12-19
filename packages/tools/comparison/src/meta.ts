import type { ToolMeta } from "@savvy/core";

export const meta: ToolMeta = {
  id: "comparison",
  name: "Product Comparison Assistant",
  tagline: "Compare products side by side and get a personalised pick.",
  icon: "⚖️",
  features: [
    "Compare products point by point, even different types",
    "Explain why one is better, and when another would be",
    "Recommend the best product for your needs",
    "Identify which product offers better value",
    "Generate personalised buying recommendations",
  ],
  fields: [
    { name: "products", label: "Products (one per line: name, price, specs)", type: "textarea", required: true, placeholder: "Sony WH-1000XM5 — $349 — 30h battery, ANC, LDAC\nBose QC Ultra — $429 — 24h battery, ANC, spatial audio" },
    { name: "needs", label: "What matters to you?", type: "textarea", placeholder: "Daily commute, long flights, budget under $400" },
    { name: "budget", label: "Budget (optional)", type: "text", placeholder: "$400" },
  ],
};
