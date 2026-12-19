const WEB_SCHEMES = ['https:', 'http:'];

/** Sends the browser to the address the server named for the app, only when it is a web address (rulebook 4.3; F-138). */
export function followAppAddress(redirectTo: string, go: (href: string) => void = (href) => window.location.assign(href)) {
  const target = new URL(redirectTo);
  if (!WEB_SCHEMES.includes(target.protocol)) throw new Error('The app’s address is not a web address.');
  go(target.href);
}
