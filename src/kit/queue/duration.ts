/** Parse "30s" | "10m" | "2h" | "1d" | number(seconds) into seconds. */
export function toSeconds(input: number | string): number {
  if (typeof input === "number") return input;
  const match = /^(\d+)\s*(s|m|h|d)?$/.exec(input.trim());
  if (!match) throw new Error(`Invalid duration: "${input}"`);
  const n = Number(match[1]);
  const unit = match[2] ?? "s";
  return n * { s: 1, m: 60, h: 3600, d: 86400 }[unit as "s" | "m" | "h" | "d"];
}
