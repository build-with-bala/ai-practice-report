export const CARD_FIELDS = ["name", "roles", "ledger", "band", "date"] as const;
export type CardField = (typeof CARD_FIELDS)[number];
const isField = (s: string): s is CardField => (CARD_FIELDS as readonly string[]).includes(s);

/** The fields a share card shows, in card order: those named, or by default the roles, the ledger and the month (and the name when one was given). */
export function parseCardFields(s: string | undefined, hasName: boolean): CardField[] | { error: string } {
  if (s === undefined) return CARD_FIELDS.filter((f) => f !== "band" && (f !== "name" || hasName));
  const given = s.split(",").map((x) => x.trim());
  if (!given.every(isField)) return { error: `--share-card takes ${CARD_FIELDS.join(", ")}` };
  if (given.includes("name") && !hasName) return { error: "--share-card=name needs --name" };
  return CARD_FIELDS.filter((f) => given.includes(f));
}
