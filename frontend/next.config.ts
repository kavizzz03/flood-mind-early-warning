import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

// Python FastAPI + Firebase Firestore backend URL (proxied at runtime via app/api/[...path]/route.ts).
const BACKEND_API = process.env.BACKEND_API_URL ?? 'http://127.0.0.1:8000/api';

const nextConfig: NextConfig = {
  devIndicators: false,
  turbopack: {
    root: process.cwd(),
  },
  async rewrites() {
    return [
      { source: '/favicon.ico', destination: '/favicon.svg' },
      { source: '/php/:path*', destination: `${BACKEND_API}/:path*` },
    ];
  },
};

export default withNextIntl(nextConfig);
