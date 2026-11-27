import type { ApiErrorBody } from '@/api/dto/common';
import { getDb, saveDb, type PersonRecord, type SessionRecord } from './db';
import { HttpError, unauthorized } from './http';

/**
 * The simulated backend. `handleMockRequest` accepts the same {method, url, body, params} that the
 * real HTTP client sends and answers with {data} or {error: {status, data}}. Handlers live in
 * ./handlers/*; each registers its routes with `route()`.
 */

export interface RequestCtx {
  method: string;
  path: string;
  query: Record<string, string>;
  params: Record<string, string>;
  body: unknown;
  token: string | null;
  device: { name: string; platform: string };
  now: number;
}

type Handler = (ctx: RequestCtx) => unknown | Promise<unknown>;

interface Route {
  method: string;
  parts: string[];
  handler: Handler;
}

const routes: Route[] = [];

export function route(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', pattern: string, handler: Handler): void {
  routes.push({ method, parts: pattern.split('/').filter(Boolean), handler });
}

function match(method: string, path: string): { route: Route; params: Record<string, string> } | null {
  const segs = path.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.method !== method || r.parts.length !== segs.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    r.parts.forEach((p, i) => {
      const s = segs[i] ?? '';
      if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(s);
      else if (p !== s) ok = false;
    });
    if (ok) return { route: r, params };
  }
  return null;
}

/* ---------- latency ---------- */

let latency: [number, number] = parseLatency(import.meta.env?.VITE_MOCK_LATENCY as string | undefined);

function parseLatency(raw: string | undefined): [number, number] {
  if (!raw) return [250, 700];
  const [a, b] = raw.split(',').map((n) => Number(n.trim()));
  const min = Number.isFinite(a) ? (a as number) : 250;
  const max = Number.isFinite(b) ? (b as number) : min;
  return [min, Math.max(min, max)];
}

export function setMockLatency(min: number, max = min): void {
  latency = [min, Math.max(min, max)];
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Dev tool: the next request fails with this error (for testing error states). */
let failNext: HttpError | null = null;
export function failNextRequest(error: HttpError | null): void {
  failNext = error;
}

/* ---------- entry point ---------- */

export interface MockRequest {
  url: string;
  method?: string;
  body?: unknown;
  params?: Record<string, unknown>;
  token?: string | null;
  device?: { name: string; platform: string };
}

export type MockResponse = { data: unknown } | { error: { status: number; data: ApiErrorBody } };

export async function handleMockRequest(req: MockRequest): Promise<MockResponse> {
  const [min, max] = latency;
  if (max > 0) await sleep(min + Math.random() * (max - min));
  const method = (req.method ?? 'GET').toUpperCase();
  const path = req.url.split('?')[0] ?? req.url;
  const query: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.params ?? {})) if (v !== undefined && v !== null) query[k] = String(v);

  try {
    if (failNext) {
      const err = failNext;
      failNext = null;
      throw err;
    }
    const found = match(method, path);
    if (!found) throw new HttpError(404, 'NOT_FOUND', `No route for ${method} ${path}`);
    const data = await found.route.handler({
      method,
      path,
      query,
      params: found.params,
      body: req.body ?? {},
      token: req.token ?? null,
      device: req.device ?? { name: 'Unknown device', platform: 'Web' },
      now: Date.now(),
    });
    saveDb();
    // JSON round trip: handlers can never leak live references into the Redux cache.
    return { data: data === undefined ? {} : JSON.parse(JSON.stringify(data)) };
  } catch (e) {
    saveDb();
    if (e instanceof HttpError) return { error: { status: e.status, data: e.body } };
    console.error('[mock] unexpected error', e);
    return { error: { status: 500, data: { code: 'SERVER_ERROR', message: 'Something went wrong. Please try again.' } } };
  }
}

/* ---------- session helper for handlers ---------- */

/** Web session idle limit (brief Q1). Phone apps get 30 days when they exist. */
export const WEB_IDLE_MS = 12 * 60 * 60 * 1000;

export interface AuthedCtx {
  session: SessionRecord;
  person: PersonRecord;
}

/** Resolve the caller's session. Throws 401 with a reason the client turns into "Session expired". */
export function requireSession(ctx: RequestCtx): AuthedCtx {
  const db = getDb();
  if (!ctx.token) throw unauthorized();
  const session = db.sessions.find((s) => s.token === ctx.token);
  if (!session) throw unauthorized();
  if (session.status === 'active' && session.idleExpiresAt < ctx.now) {
    session.status = 'expired';
    session.endedReason = 'idle';
  }
  if (session.status !== 'active') {
    throw new HttpError(401, 'SESSION_ENDED', 'You were signed out. Sign in again to continue.', {
      details: { reason: session.endedReason ?? 'signed_out' },
    });
  }
  const person = db.people.find((p) => p.id === session.personId);
  if (!person || person.status === 'left' || person.status === 'no_login') {
    session.status = 'ended';
    session.endedReason = 'admin';
    throw new HttpError(401, 'SESSION_ENDED', 'You were signed out. Sign in again to continue.', {
      details: { reason: 'admin' },
    });
  }
  session.lastActiveAt = ctx.now;
  session.idleExpiresAt = ctx.now + WEB_IDLE_MS;
  return { session, person };
}
