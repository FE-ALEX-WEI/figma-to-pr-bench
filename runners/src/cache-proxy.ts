import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { join } from 'node:path';

export interface FigmaCacheProxyOptions {
  cacheDir: string;
  upstreamOrigin?: string;
}

export interface FigmaCacheProxyHandle {
  server: Server;
  baseUrl: string;
  getStats: () => { hits: number; misses: number };
  close: () => Promise<void>;
}

interface CachedResponseEntry {
  status: number;
  contentType: string;
  body: string;
  cachedAt: string;
}

export async function startFigmaCacheProxy(
  opts: FigmaCacheProxyOptions,
): Promise<FigmaCacheProxyHandle> {
  const upstreamOrigin = (opts.upstreamOrigin ?? 'https://api.figma.com').replace(/\/+$/, '');
  mkdirSync(opts.cacheDir, { recursive: true });

  let hits = 0;
  let misses = 0;

  const handler = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const method = (req.method ?? 'GET').toUpperCase();
    const urlPath = req.url ?? '/';

    if (method !== 'GET' || (!urlPath.startsWith('/v1/files') && !urlPath.startsWith('/v1/images'))) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Read-only Figma cache proxy only allows GET /v1/files/* and /v1/images/*' }));
      return;
    }

    // Key strictly on path + query (NEVER persist X-Figma-Token / Authorization headers)
    const cacheKey = createHash('sha256').update(urlPath).digest('hex');
    const cacheFile = join(opts.cacheDir, `${cacheKey}.json`);

    if (existsSync(cacheFile)) {
      hits += 1;
      const entry = JSON.parse(readFileSync(cacheFile, 'utf8')) as CachedResponseEntry;
      res.writeHead(entry.status, {
        'Content-Type': entry.contentType,
        'X-Bench-Cache': 'HIT',
      });
      res.end(entry.body);
      return;
    }

    misses += 1;
    const forwardHeaders: Record<string, string> = {};
    if (typeof req.headers['x-figma-token'] === 'string') {
      forwardHeaders['X-Figma-Token'] = req.headers['x-figma-token'];
    }
    if (typeof req.headers.authorization === 'string') {
      forwardHeaders.Authorization = req.headers.authorization;
    }

    try {
      const upstreamRes = await fetch(`${upstreamOrigin}${urlPath}`, {
        method: 'GET',
        headers: forwardHeaders,
      });
      const body = await upstreamRes.text();
      const contentType = upstreamRes.headers.get('content-type') ?? 'application/json';
      const outHeaders: Record<string, string> = {
        'Content-Type': contentType,
        'X-Bench-Cache': 'MISS',
      };

      const retryAfter = upstreamRes.headers.get('retry-after');
      if (retryAfter) outHeaders['Retry-After'] = retryAfter;
      const rateType = upstreamRes.headers.get('x-figma-rate-limit-type');
      if (rateType) outHeaders['X-Figma-Rate-Limit-Type'] = rateType;

      if (upstreamRes.ok) {
        const toCache: CachedResponseEntry = {
          status: upstreamRes.status,
          contentType,
          body,
          cachedAt: new Date().toISOString(),
        };
        writeFileSync(cacheFile, JSON.stringify(toCache), 'utf8');
      }

      res.writeHead(upstreamRes.status, outHeaders);
      res.end(body);
    } catch (error) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
    }
  };

  const server = createServer((req, res) => {
    void handler(req, res);
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.on('error', rejectListen);
    server.listen(0, '127.0.0.1', () => resolveListen());
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind Figma cache proxy port');
  }

  return {
    server,
    baseUrl: `http://127.0.0.1:${addr.port}`,
    getStats: () => ({ hits, misses }),
    close: () =>
      new Promise<void>((resolveClose) => {
        server.close(() => resolveClose());
      }),
  };
}
