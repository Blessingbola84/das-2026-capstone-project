function normalizePath(pathname) {
  if (!pathname || pathname === '/') return '/';
  return pathname.length > 1 && pathname.endsWith('/')
    ? pathname.slice(0, -1)
    : pathname;
}

function splitSegments(pathname) {
  const normalized = normalizePath(pathname);
  if (normalized === '/') return [];
  return normalized.split('/').filter(Boolean);
}

export class Router {
  #routes = [];

  add(method, pattern, handler) {
    const upperMethod = method.toUpperCase();
    const segments = splitSegments(pattern);
    this.#routes.push({ method: upperMethod, pattern, segments, handler });
    return this;
  }

  get(pattern, handler) {
    return this.add('GET', pattern, handler);
  }

  post(pattern, handler) {
    return this.add('POST', pattern, handler);
  }

  put(pattern, handler) {
    return this.add('PUT', pattern, handler);
  }

  patch(pattern, handler) {
    return this.add('PATCH', pattern, handler);
  }

  delete(pattern, handler) {
    return this.add('DELETE', pattern, handler);
  }

  match(method, pathname) {
    const reqMethod = method.toUpperCase();
    const reqSegments = splitSegments(pathname);

    for (const route of this.#routes) {
      if (route.method !== reqMethod) continue;
      if (route.segments.length !== reqSegments.length) continue;

      const params = {};
      let matched = true;

      for (let i = 0; i < route.segments.length; i += 1) {
        const routeSeg = route.segments[i];
        const reqSeg = reqSegments[i];

        if (routeSeg.startsWith(':')) {
          const paramName = routeSeg.slice(1);
          params[paramName] = decodeURIComponent(reqSeg);
        } else if (routeSeg !== reqSeg) {
          matched = false;
          break;
        }
      }

      if (matched) {
        return { handler: route.handler, params };
      }
    }

    return null;
  }
}
