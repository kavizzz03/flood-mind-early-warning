import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

// Python FastAPI + Firebase Firestore backend URL (override via BACKEND_API_URL).
const BACKEND_API = process.env.BACKEND_API_URL ?? 'http://127.0.0.1:8000/api';

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${BACKEND_API}/:path*` },
      { source: '/php/:path*', destination: `${BACKEND_API}/:path*` },
    ];
  },
};

export default withNextIntl(nextConfig);
