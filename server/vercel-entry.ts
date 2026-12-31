import type { Request, Response } from 'express';
import { app, initializeBackend } from '../server';
import { flushSupabaseSync } from '../server/supabaseStore';

const LIGHTWEIGHT_PATHS = new Set([
  '/api/supabase/config',
  '/api/supabase/health',
  '/api/storage/status',
  '/api/payments/status',
]);

export default async function handler(req: Request, res: Response) {
  const urlPath = (req.originalUrl || req.url || '').split('?')[0];

  if (!LIGHTWEIGHT_PATHS.has(urlPath)) {
    try {
      await initializeBackend();
    } catch (err) {
      console.error('Vercel backend init warning:', err);
    }
  }

  const method = (req.method || 'GET').toUpperCase();
  const isMutating = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';

  if (!isMutating) {
    return app(req, res);
  }

  // Ensure any Supabase write-through sync completes before Vercel freezes the serverless container
  const authHeader = String(req.headers.authorization || '');
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const originalEnd = res.end.bind(res);
  let flushing = false;

  res.end = ((...args: Parameters<typeof res.end>) => {
    if (flushing) {
      return originalEnd(...args);
    }
    flushing = true;
    void flushSupabaseSync(bearerToken).finally(() => {
      originalEnd(...args);
    });
    return res;
  }) as typeof res.end;

  return app(req, res);
}
