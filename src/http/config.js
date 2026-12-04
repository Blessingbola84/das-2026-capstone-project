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
