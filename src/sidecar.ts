import { writeFile } from "node:fs/promises";

const TOOL_VERSION = "0.1.0";

const IMG_EXT = /\.(png|jpg|jpeg|webp)$/i;

export function sidecarPathFor(outputPath: string): string {
  if (IMG_EXT.test(outputPath)) {
    return outputPath.replace(IMG_EXT, ".json");
  }
  return `${outputPath}.json`;
}

export type SidecarInput = {
  outputPath: string;
  cliArgs: Record<string, unknown>;
  resolvedPaths: Record<string, string>;
  warnings: string[];
};

export async function writeSidecar(input: SidecarInput): Promise<void> {
  const path = sidecarPathFor(input.outputPath);
  const json = {
    version: 1,
    timestamp: new Date().toISOString(),
    tool_version: TOOL_VERSION,
    cli_args: input.cliArgs,
    resolved_paths: input.resolvedPaths,
    warnings: input.warnings,
  };
  await writeFile(path, JSON.stringify(json, null, 2), "utf8");
}
