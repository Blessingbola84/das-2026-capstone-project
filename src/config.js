import path from 'node:path';

export function loadConfig(env = process.env) {
  const rawPort = env.PORT;
  const parsedPort = rawPort === undefined || rawPort === '' ? 3000 : Number(rawPort);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 3000;

  return {
    port,
    publicDir: path.resolve('public'),
  };
}

export const PORT = loadConfig().port;
export const DATABASE_PATH = process.env.DATABASE_PATH || './data/app.db';
export const AUTH_SECRET = process.env.AUTH_SECRET || 'dev-secret-change-me';
