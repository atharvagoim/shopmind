import type { ToolDef } from "@savvy/core";
import { comparisonTool, detailsTool } from "@savvy/tool-comparison";
import { finderTool, rangeTool } from "@savvy/tool-finder";

/** Server-side registry: everything here is mounted by the API at /api/tools/:id. */
export const tools: ToolDef<any>[] = [finderTool, rangeTool, comparisonTool, detailsTool];
export const toolById = new Map(tools.map((t) => [t.meta.id, t]));
