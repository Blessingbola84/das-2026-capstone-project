import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DomainError } from '../domain/errors.js';
import { Router } from './router.js';
import { applySecurityHeaders } from './securityHeaders.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, statusCode, payload) {
  if (res.headersSent || res.writableEnded) return;
  applySecurityHeaders(res);
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function sendError(res, statusCode, code, message) {
  sendJson(res, statusCode, {
    error: {
      code,
      message,
    },
  });
}

function mapDomainErrorStatus(code) {
  switch (code) {
    case 'UNAUTHENTICATED':
    case 'INVALID_CREDENTIALS':
      return 401;
    case 'PAYMENT_DECLINED':
      return 402;
    case 'FORBIDDEN':
      return 403;
    case 'NOT_FOUND':
      return 404;
    case 'INVALID_TRANSITION':
    case 'INVALID_STATE':
    case 'SOLD_OUT':
    case 'EMAIL_TAKEN':
    case 'EVENT STARTED':
    case 'BOOKING_EXPIRED':
    case 'OFFER EXPIRED':
    case 'ALREADY_ON_WAITLIST':
    case 'DUPLICATE_SCAN':
      return 409;
    case 'RATE_LIMITED':
      return 429;
    case 'VALIDATION':
    case 'NOT_SOLD_OUT':
    case 'INVALID_TICKET':
    case 'WRONG_EVENT':
    default:
      return 400;
  }
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (raw === '') return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    throw new DomainError('INVALID_JSON', 'Request body must be valid JSON');
  }
}

function isWithinRoot(rootDir, candidatePath) {
  const rel = path.relative(rootDir, candidatePath);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

async function resolveStaticFile(resolvedRoot, relativePath) {
  const candidate = path.resolve(resolvedRoot, relativePath);
  if (!isWithinRoot(resolvedRoot, candidate)) {
    return null;
  }

  try {
    const stat = await fs.stat(candidate);
    if (stat.isFile()) {
      return { filePath: candidate, stat };
    }
  } catch (err) {
    if (!err || (err.code !== 'ENOENT' && err.code !== 'ENOTDIR')) {
      throw err;
    }
  }

  if (!path.extname(candidate)) {
    const htmlCandidate = `${candidate}.html`;
    if (!isWithinRoot(resolvedRoot, htmlCandidate)) {
      return null;
    }
    try {
      const htmlStat = await fs.stat(htmlCandidate);
      if (htmlStat.isFile()) {
        return { filePath: htmlCandidate, stat: htmlStat };
      }
    } catch (err) {
      if (!err || (err.code !== 'ENOENT' && err.code !== 'ENOTDIR')) {
        throw err;
      }
    }
  }

  return null;
}

async function tryServeStatic(req, res, publicDir, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return false;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendError(res, 404, 'NOT_FOUND', 'File not found');
    return true;
  }

  if (decodedPath.includes('\0')) {
    sendError(res, 404, 'NOT_FOUND', 'File not found');
    return true;
  }

  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const resolvedRoot = path.resolve(publicDir);
  const resolved = await resolveStaticFile(resolvedRoot, relativePath);

  if (!resolved) {
    return false;
  }

  const ext = path.extname(resolved.filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  applySecurityHeaders(res);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': resolved.stat.size,
  });
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  const content = await fs.readFile(resolved.filePath);
  res.end(content);
  return true;
}

export function createApp({ router = new Router(), publicDir = path.resolve('public') } = {}) {
  router.get('/health', async () => ({ status: 200, body: { status: 'ok' } }));

  return http.createServer(async (req, res) => {
    try {
      applySecurityHeaders(res);
      const parsedUrl = new URL(req.url || '/', 'http://localhost');
      const pathname = parsedUrl.pathname;

      const matched = router.match(req.method || 'GET', pathname);
      if (matched) {
        const hasBodyMethod = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH';
        const body = hasBodyMethod ? await readJsonBody(req) : undefined;
        const query = Object.fromEntries(parsedUrl.searchParams.entries());

        const outcome = await matched.handler({
          req,
          request: req,
          res,
          params: matched.params,
          query,
          body,
        });

        if (outcome && typeof outcome === 'object' && !res.headersSent && !res.writableEnded) {
          const statusCode = outcome.status ?? 200;
          if (outcome.body !== undefined) {
            sendJson(res, statusCode, outcome.body);
          } else {
            res.writeHead(statusCode);
            res.end();
          }
        }
        return;
      }

      if (pathname === '/api' || pathname.startsWith('/api/')) {
        sendError(res, 404, 'NOT_FOUND', 'API route not found');
        return;
      }

      const servedStatic = await tryServeStatic(req, res, publicDir, pathname);
      if (servedStatic) return;

      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
        await readJsonBody(req);
      }

      sendError(res, 404, 'NOT_FOUND', 'File not found');
    } catch (err) {
      if (err instanceof DomainError) {
        if (err.code === 'INVALID_JSON') {
          sendError(res, 400, 'INVALID_JSON', err.message);
          return;
        }
        sendError(res, mapDomainErrorStatus(err.code), err.code, err.message);
        return;
      }
      sendError(res, 500, 'INTERNAL_ERROR', 'Internal server error');
    }
  });
}

export const createAppServer = createApp;

    


