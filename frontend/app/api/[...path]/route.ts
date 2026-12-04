import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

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
  const targetUrl = `${resolveBackendBase()}/${path.join('/')}${req.nextUrl.search}`;

  const headers = new Headers();
  const forwardHeaders = ['content-type', 'cookie', 'authorization', 'accept', 'accept-language'];
  for (const h of forwardHeaders) {
    const val = req.headers.get(h);
    if (val) headers.set(h, val);
  }

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const body = hasBody ? await req.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
      cache: 'no-store',
    });

    const respHeaders = new Headers();
    const contentType = upstream.headers.get('content-type');
    if (contentType) respHeaders.set('content-type', contentType);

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
    return NextResponse.json(
      {
        error: 'Backend unreachable',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 502 },
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
export const OPTIONS = proxyRequest;
