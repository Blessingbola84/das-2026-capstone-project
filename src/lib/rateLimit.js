import { DomainError } from '../domain/errors.js';

export function createRateLimiter({ maxAttempts = 20, windowMs = 60_000, now = Date.now } = {}) {
  const buckets = new Map();

  function prune(bucket, currentTime) {
    const cutoff = currentTime - windowMs;
    while (bucket.length > 0 && bucket[0] <= cutoff) {
      bucket.shift();
    }
  }

  function consume(key) {
    const currentTime = now();
    const bucketKey = String(key || 'unknown');
    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = [];
      buckets.set(bucketKey, bucket);
    }
    prune(bucket, currentTime);

    if (bucket.length >= maxAttempts) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket[0] + windowMs - currentTime) / 1000));
      throw new DomainError('RATE_LIMITED', 'Too many requests. Try again shortly.', { retryAfterSeconds });
    }

    bucket.push(currentTime);
    return {
      remaining: Math.max(0, maxAttempts - bucket.length),
    };
  }

  function reset() {
    buckets.clear();
  }

  return { consume, reset };
}
