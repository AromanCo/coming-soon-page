import { readFileSync } from "node:fs";

/** From the environment, or from the file that `<name>_FILE` points to. */
export function readSecret(name: string) {
  const inlineValue = process.env[name]?.trim();
  if (inlineValue) return inlineValue;

  const secretFile = process.env[`${name}_FILE`]?.trim();
  if (!secretFile) return undefined;

  try {
    const fileValue = readFileSync(secretFile, "utf8").trim();
    return fileValue || undefined;
  } catch {
    return undefined;
  }
}
