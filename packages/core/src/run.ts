import type { Evidence, RunResult, ToolDef } from "./types";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
// Used when the main text model has hit its rate or daily limit.
const BACKUP_MODEL = "openai/gpt-oss-20b";
const DATA_URL = /^data:image\/(?:png|jpeg|gif|webp);base64,.+$/;

// Override any of these in .env
const TEXT_MODEL = () => process.env.GROQ_MODEL ?? "openai/gpt-oss-120b";
const VISION_MODEL = () => process.env.GROQ_VISION_MODEL ?? "qwen/qwen3.8-27b";
const SEARCH_MODEL = () => process.env.GROQ_SEARCH_MODEL ?? "openai/gpt-oss-120b"; // needs browser_search support

type ImagePart = { type: "image_url"; image_url: { url: string } };

export class ToolOutputError extends Error {
  constructor(message: string, public raw: string) {
    super(message);
  }
}

function extractJson(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/g, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new ToolOutputError("Model did not return JSON", text);
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new ToolOutputError("Model returned malformed JSON", text);
  }
}

function collectEvidence(message: any): Evidence {
  const calls: any[] = message?.executed_tools ?? [];
  return {
    links: calls.flatMap((c) => c.search_results?.results ?? []).map((r: any) => ({ url: String(r.url), title: String(r.title ?? "") })),
    text: calls.map((c) => String(c.output ?? "")).join("\n"),
  };
}

/** One Groq call that must answer with a JSON object. */
export async function askModel(opts: { system: string; prompt: string; images?: ImagePart[]; webSearch?: boolean; model?: string }) {
  const { system, prompt, images = [], webSearch = false } = opts;
  const model = opts.model ?? (images.length ? VISION_MODEL() : webSearch ? SEARCH_MODEL() : TEXT_MODEL());
  const body: Record<string, unknown> = {
    model,
    temperature: 0.3,
    max_completion_tokens: 4096,
    messages: [
      { role: "system", content: system },
      { role: "user", content: images.length ? [{ type: "text", text: prompt }, ...images] : prompt },
    ],
  };
  if (!images.length && model.startsWith("openai/gpt-oss")) body.reasoning_effort = "low";
  if (!images.length && webSearch) {
    body.tools = [{ type: "browser_search" }];
    body.tool_choice = "required";
  }
  // JSON mode isn't supported alongside web search or images.
  if (!images.length && !webSearch) body.response_format = { type: "json_object" };

  const send = () => fetch(GROQ_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify(body),
  });
  let res = await send();
  // Plain text calls the caller did not pin to a model can move to the backup.
  if (res.status === 429 && !opts.model && !images.length && !webSearch && model !== BACKUP_MODEL) {
    body.model = BACKUP_MODEL;
    body.reasoning_effort = "low";
    res = await send();
  }
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Groq API error ${res.status}: ${json?.error?.message ?? res.statusText}`);

  const message = json.choices?.[0]?.message;
  // Drop the 【0†source】 citation markers that browser search leaves in the text.
  const text: string = (message?.content ?? "").replace(/【[^】]*】/g, "");
  return { json: extractJson(text), text, evidence: collectEvidence(message) };
}

export async function runTool(tool: ToolDef, rawInput: unknown): Promise<RunResult> {
  const input = tool.input.parse(rawInput) as Record<string, unknown>;

  if (!process.env.GROQ_API_KEY) return { mode: "mock", data: tool.mock() };
  if (tool.run) return { mode: "live", data: await tool.run(input) };

  // Pull base64 images out of the input so they go to the model as vision parts.
  const images: ImagePart[] = [];
  const textInput: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (typeof v === "string" && DATA_URL.test(v)) {
      images.push({ type: "image_url", image_url: { url: v } });
      textInput[k] = "[image attached]";
    } else textInput[k] = v;
  }

  const prompt =
    `${tool.buildPrompt(textInput)}

` +
    `Respond with ONLY a single JSON object (no markdown, no commentary) matching this shape:
${tool.outputShape}`;

  const { json, text } = await askModel({ system: tool.system, prompt, images, webSearch: tool.webSearch });
  const parsed = tool.output.safeParse(json);
  if (!parsed.success) throw new ToolOutputError(parsed.error.message, text);
  return { mode: "live", data: parsed.data };
}
