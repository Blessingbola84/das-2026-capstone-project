import crypto from 'node:crypto';

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(segment) {
  if (typeof segment !== 'string' || segment.length === 0) return null;
  try {
    return Buffer.from(segment, 'base64url');
  } catch {
    return null;
  }
}

function resolveSecret(secret) {
  const key = secret ?? process.env.TICKET_SECRET;
  if (typeof key !== 'string' || key.trim() === '') {
    throw new Error('TICKET_SECRET must be set to sign or verify ticket tokens');
  }
  return key;
}

function computeHmac(encodedPayload, secret) {
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest();
}

export function signTicketToken(reference, { secret, now = Date.now } = {}) {
  if (typeof reference !== 'string' || reference.trim() === '') {
    throw new Error('Booking reference is required to sign a ticket token');
  }
  const key = resolveSecret(secret);
  const payload = {
    ref: reference.trim().toUpperCase(),
    iat: Math.floor(now() / 1000),
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = computeHmac(encodedPayload, key).toString('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyTicketToken(token, { secret } = {}) {
  if (typeof token !== 'string' || token.length === 0) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  let key;
  try {
    key = resolveSecret(secret);
  } catch {
    return null;
  }

  const providedSig = base64UrlDecode(encodedSig);
  const rawPayload = base64UrlDecode(encodedPayload);
  if (!providedSig || !rawPayload) return null;

  const expectedSig = computeHmac(encodedPayload, key);
  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  let parsed;
  try {
    parsed = JSON.parse(rawPayload.toString('utf8'));
  } catch {
    return null;
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed) ||
    typeof parsed.ref !== 'string' ||
    parsed.ref.length === 0 ||
    typeof parsed.iat !== 'number' ||
    !Number.isFinite(parsed.iat)
  ) {
    return null;
  }

  return {
    reference: parsed.ref,
    issuedAt: parsed.iat,
  };
}
