export const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
});

export function applySecurityHeaders(res, headers = SECURITY_HEADERS) {
  if (!res || res.headersSent || res.writableEnded) return;
  for (const [name, value] of Object.entries(headers)) {
    res.setHeader(name, value);
  }
}
