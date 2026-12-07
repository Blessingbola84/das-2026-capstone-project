export function createClock(initialNow = () => Date.now()) {
  let currentMs = typeof initialNow === 'function' ? initialNow() : new Date(initialNow).getTime();

  return {
    nowMs() {
      return currentMs;
    },
    now() {
      return new Date(currentMs);
    },
    nowIso() {
      return new Date(currentMs).toISOString();
    },
    setNow(value) {
      currentMs = typeof value === 'number' ? value : new Date(value).getTime();
      return currentMs;
    },
    advanceBy(ms) {
      currentMs += ms;
      return currentMs;
    },
  };
}
