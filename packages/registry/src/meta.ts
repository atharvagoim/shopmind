import type { ToolMeta } from "@savvy/core";
import { meta as finder } from "@savvy/tool-finder/meta";

/** Client-safe metadata for what the web app shows. */
export const toolMetas: ToolMeta[] = [finder];
