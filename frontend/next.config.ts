import type { NextConfig } from 'next';

// Where the PHP backend (XAMPP Apache) serves the JSON API.
const BACKEND_API = process.env.BACKEND_API_URL ?? 'http://localhost/floodmind/backend/api';

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: '/php/:path*', destination: `${BACKEND_API}/:path*` }];
  },
};

export default nextConfig;
