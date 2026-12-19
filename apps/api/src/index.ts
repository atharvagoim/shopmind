import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { ZodError } from "zod";
import { ToolOutputError, runTool } from "@savvy/core";
import { toolById, tools } from "@savvy/registry";

const app = express();
app.use(cors());
app.use(express.json({ limit: "15mb" })); // image uploads arrive as base64

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, mode: process.env.GROQ_API_KEY ? "live" : "mock", tools: tools.length });
});

app.get("/api/tools", (_req, res) => res.json(tools.map((t) => t.meta)));

app.post("/api/tools/:id", async (req, res, next) => {
  const tool = toolById.get(req.params.id);
  if (!tool) return res.status(404).json({ error: `Unknown tool "${req.params.id}"` });
  try {
    res.json(await runTool(tool, req.body));
  } catch (err) {
    next(err);
  }
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) return res.status(400).json({ error: "Invalid input", issues: err.issues });
  if (err instanceof ToolOutputError) return res.status(502).json({ error: err.message, raw: err.raw });
  console.error(err);
  res.status(500).json({ error: err instanceof Error ? err.message : "Internal error" });
});

const port = Number(process.env.PORT ?? 4100);
app.listen(port, () => console.log(`Savvy API on http://localhost:${port} (${process.env.GROQ_API_KEY ? "live" : "mock"} mode)`));
