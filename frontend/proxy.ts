import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

export const proxy = createMiddleware(routing);
export default proxy;

export const config = {
  // Exclude API routes, legacy /php rewrites, Next.js internals, /rivers/*.geojson,
  // and any static asset with a file extension (e.g. .png, .ico, .svg, .webp, .geojson).
  matcher: [
    '/((?!api|php|_next|_vercel|rivers/.*\\.geojson|.*\\..*).*)',
  ],
};
