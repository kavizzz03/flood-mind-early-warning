import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 180;

const LONG_RUNNING_PATH_SEGMENTS = [
  'admin/ingest-dmc',
  'admin/landslides/sync',
  'predictions/run',
  'admin/broadcast',
  'admin/alerts/dispatch',
];

function resolveBackendBase(): string {
  const raw =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    (process.env.BACKEND_URL ? `${process.env.BACKEND_URL.replace(/\/$/, '')}/api` : '') ||
    'http://127.0.0.1:8000/api';
  return raw.replace(/\/$/, '');
}

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const { path } = await context.params;
  const joinedPath = path.join('/');
  const targetUrl = `${resolveBackendBase()}/${joinedPath}${req.nextUrl.search}`;
  const isLongRunning = LONG_RUNNING_PATH_SEGMENTS.some((seg) => joinedPath.includes(seg));
  const timeoutMs = isLongRunning ? 180000 : 55000;

  const headers = new Headers();
  const forwardHeaders = ['content-type', 'cookie', 'authorization', 'accept', 'accept-language'];
  for (const h of forwardHeaders) {
    const val = req.headers.get(h);
    if (val) headers.set(h, val);
  }

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const body = hasBody ? await req.arrayBuffer() : undefined;
  const maxAttempts = req.method === 'GET' ? 2 : 1;

  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const upstream = await fetch(targetUrl, {
        method: req.method,
        headers,
        body,
        redirect: 'manual',
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (req.method === 'GET' && (upstream.status === 502 || upstream.status === 503) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 2500));
        continue;
      }

      const respHeaders = new Headers();
      const contentType = upstream.headers.get('content-type');
      if (contentType) respHeaders.set('content-type', contentType);
      respHeaders.set('cache-control', 'no-store, max-age=0');

      const getSetCookie = (upstream.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
      if (typeof getSetCookie === 'function') {
        for (const sc of getSetCookie.call(upstream.headers)) {
          respHeaders.append('set-cookie', sc);
        }
      } else {
        const sc = upstream.headers.get('set-cookie');
        if (sc) respHeaders.set('set-cookie', sc);
      }

      const respBody = await upstream.arrayBuffer();
      return new NextResponse(respBody, {
        status: upstream.status,
        headers: respHeaders,
      });
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 2500));
      }
    }
  }

  return NextResponse.json(
    {
      error: 'Backend unreachable',
      detail: lastErr instanceof Error ? lastErr.message : String(lastErr),
    },
    { status: 502 },
  );
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
export const OPTIONS = proxyRequest;
