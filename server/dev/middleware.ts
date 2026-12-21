import type { Connect } from 'vite';
import { startThrone, turnThrone } from './throne.js';

const routes = new Map([
  ['POST /api/dev/throne/start', startThrone],
  ['POST /api/dev/throne/turn', turnThrone],
]);

export const devApi: Connect.NextHandleFunction = async (req, res, next) => {
  const handler = routes.get(`${req.method} ${req.url}`);
  if (!handler) return next();
  try {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 16384) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const result = await handler(
      new Request(`http://localhost${req.url}`, {
        method: req.method,
        headers: {
          authorization: req.headers.authorization ?? '',
          'content-type': req.headers['content-type'] ?? '',
        },
        body: size ? Buffer.concat(chunks) : undefined,
      }),
    );
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(await result.text());
  } catch {
    res.writeHead(503).end();
  }
};
