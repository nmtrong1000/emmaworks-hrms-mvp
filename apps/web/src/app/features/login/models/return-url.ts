/** A return URL inside the app; anything else (another site, a missing value) goes home. */
export function safeReturnUrl(url: string | undefined): string {
  return url !== undefined &&
    url.startsWith('/') &&
    !url.startsWith('//') &&
    !url.startsWith('/login')
    ? url
    : '/';
}
