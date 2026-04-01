const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { DB_FILE, SalonDatabase } = require('./db.cjs');

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE = 'veloura_admin_session';
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS'
};
const DIST_DIRS = [
  path.join(__dirname, '..', 'dist', 'hotel-reservation-app', 'browser'),
  path.join(__dirname, '..', 'dist', 'hotel-reservation-app')
];
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

const database = new SalonDatabase();

function parseCookies(cookieHeader) {
  return String(cookieHeader || '')
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((cookies, pair) => {
      const separatorIndex = pair.indexOf('=');
      if (separatorIndex === -1) {
        return cookies;
      }
      const key = pair.slice(0, separatorIndex);
      const value = pair.slice(separatorIndex + 1);
      cookies[key] = decodeURIComponent(value);
      return cookies;
    }, {});
}

function buildSessionCookie(token, maxAgeSeconds) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function buildClearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

async function readJsonBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON.');
  }
}

function sendJson(response, statusCode, body, extraHeaders = {}) {
  response.writeHead(statusCode, { ...JSON_HEADERS, ...extraHeaders });
  response.end(JSON.stringify(body));
}

function sendEmpty(response, statusCode = 204, extraHeaders = {}) {
  response.writeHead(statusCode, { ...JSON_HEADERS, ...extraHeaders });
  response.end();
}

function getAdminSessionFromRequest(request) {
  const cookies = parseCookies(request.headers.cookie);
  return database.getAdminSession(cookies[SESSION_COOKIE]);
}

function requireAdmin(request) {
  const session = getAdminSessionFromRequest(request);
  if (!session) {
    throw new HttpError(401, 'Admin sign-in required.');
  }
  return session;
}

function toKnownError(error) {
  if (error instanceof HttpError) {
    return error;
  }

  if (typeof error?.statusCode === 'number') {
    return new HttpError(error.statusCode, error.message || 'Request failed.');
  }

  return new HttpError(500, 'Internal server error.');
}

async function handleApiRequest(request, response, url) {
  if (request.method === 'OPTIONS') {
    sendEmpty(response);
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/health') {
    sendJson(response, 200, { status: 'ok', database: DB_FILE });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/catalog') {
    sendJson(response, 200, database.getCatalog());
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/availability') {
    const date = url.searchParams.get('date') || '';
    sendJson(response, 200, database.getAvailability(date));
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/bookings') {
    const body = await readJsonBody(request);
    sendJson(response, 201, database.createBooking(body));
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/admin/session') {
    const session = getAdminSessionFromRequest(request);
    sendJson(response, 200, session || { authenticated: false });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/admin/login') {
    const body = await readJsonBody(request);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const { token, session } = database.loginAdmin(username, password);

    sendJson(response, 200, session, {
      'Set-Cookie': buildSessionCookie(token, 60 * 60 * 24)
    });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/api/admin/logout') {
    const cookies = parseCookies(request.headers.cookie);
    database.logoutAdmin(cookies[SESSION_COOKIE]);
    sendEmpty(response, 204, { 'Set-Cookie': buildClearSessionCookie() });
    return;
  }

  requireAdmin(request);

  if (request.method === 'GET' && url.pathname === '/api/admin/overview') {
    const date = url.searchParams.get('date') || '';
    sendJson(response, 200, database.getAdminOverview(date));
    return;
  }

  if (request.method === 'PATCH' && /^\/api\/admin\/services\/[^/]+$/.test(url.pathname)) {
    const serviceId = url.pathname.split('/').pop();
    const body = await readJsonBody(request);
    sendJson(response, 200, database.updateService(serviceId, body));
    return;
  }

  if (request.method === 'PATCH' && /^\/api\/admin\/specialists\/[^/]+$/.test(url.pathname)) {
    const specialistId = url.pathname.split('/').pop();
    const body = await readJsonBody(request);
    sendJson(response, 200, database.updateSpecialist(specialistId, body));
    return;
  }

  if (request.method === 'PATCH' && /^\/api\/admin\/bookings\/[^/]+$/.test(url.pathname)) {
    const bookingId = url.pathname.split('/').pop();
    const body = await readJsonBody(request);
    sendJson(response, 200, database.updateBookingStatus(bookingId, body.status));
    return;
  }

  if (request.method === 'PATCH' && url.pathname === '/api/admin/availability') {
    const body = await readJsonBody(request);
    sendJson(response, 200, database.updateAvailability(body));
    return;
  }

  throw new HttpError(404, 'API route was not found.');
}

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

async function resolveStaticFile(pathname) {
  const requestPath = decodeURIComponent(pathname);
  const hasExtension = path.extname(requestPath) !== '';

  for (const distDir of DIST_DIRS) {
    const assetCandidate = path.join(distDir, requestPath);
    if (hasExtension && (await fileExists(assetCandidate))) {
      return assetCandidate;
    }

    const indexCandidate = path.join(distDir, 'index.html');
    if (await fileExists(indexCandidate)) {
      return indexCandidate;
    }
  }

  return null;
}

async function handleStaticRequest(response, url) {
  const filePath = await resolveStaticFile(url.pathname === '/' ? '/index.html' : url.pathname);

  if (!filePath) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Build the Angular app first with "npm run build", or run the frontend dev server separately.');
    return;
  }

  const extension = path.extname(filePath);
  const contentType = MIME_TYPES[extension] || 'application/octet-stream';
  const content = await fs.readFile(filePath);

  response.writeHead(200, {
    'Content-Type': contentType,
    'Access-Control-Allow-Origin': '*'
  });
  response.end(content);
}

async function requestListener(request, response) {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);

  try {
    if (url.pathname.startsWith('/api')) {
      await handleApiRequest(request, response, url);
      return;
    }

    await handleStaticRequest(response, url);
  } catch (error) {
    const knownError = toKnownError(error);
    if (knownError.statusCode >= 500) {
      console.error(error);
    }
    sendJson(response, knownError.statusCode, { message: knownError.message });
  }
}

function startServer(port = PORT) {
  const server = http.createServer(requestListener);
  server.listen(port, () => {
    const address = server.address();
    const activePort = typeof address === 'object' && address ? address.port : port;
    console.log(`Veloura API listening on http://localhost:${activePort}`);
  });
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  requestListener,
  startServer
};
