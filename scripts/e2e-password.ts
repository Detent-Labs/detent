/**
 * The suite account's password for `scripts/e2e.ts`. A fixed lowercase prefix
 * plus 24 hex digits with `e` removed: no draw can spell `e2e` or `operator`,
 * the name tokens of the suite account, and the result stays over the default
 * minimum length and off the common-password list.
 */
export function e2ePassword(): string {
  const alphabet = "0123456789abcdf";
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let tail = "";
  for (const b of bytes) tail += alphabet[b % alphabet.length];
  return `granite velvet ${tail}`;
}
