/** Only a web address that came from data may become a link (rulebook 4.3): `null` for anything else. */
export function webAddressOf(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}
