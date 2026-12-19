import type { ZodTypeAny } from "zod";

export type FieldType = "text" | "textarea" | "number" | "image" | "select";

export interface Field {
  name: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  options?: string[];
  required?: boolean;
  help?: string;
}

/** Client-safe description of a tool (no prompts, no schemas). */
export interface ToolMeta {
  id: string;
  name: string;
  tagline: string;
  icon: string;
  features: string[];
  fields: Field[];
}

/** Server-side tool definition. */
export interface ToolDef<O = unknown> {
  meta: ToolMeta;
  input: ZodTypeAny;
  output: ZodTypeAny;
  system: string;
  /** Human-readable JSON shape the model must return. */
  outputShape: string;
  buildPrompt: (input: any) => string;
  /** Allow the model to use web search (manufacturer sources, alternatives…). */
  webSearch?: boolean;
  /** Replaces the default single model call in live mode. */
  run?: (input: any) => Promise<O>;
  /** Demo output used when no GROQ_API_KEY is configured. */
  mock: () => O;
}

/** What the web search really returned, independent of what the model wrote. */
export interface Evidence {
  links: { url: string; title: string }[];
  text: string;
}

export const defineTool = <O>(t: ToolDef<O>): ToolDef<O> => t;

export interface RunResult<O = unknown> {
  mode: "live" | "mock";
  data: O;
}
