export function getSafeReturnUrl(url: string | undefined): string {
  return url !== undefined &&
    url.startsWith('/') &&
    !url.startsWith('//') &&
    !url.startsWith('/login')
    ? url
    : '/';
}
