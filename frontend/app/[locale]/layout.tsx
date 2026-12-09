import type { Metadata } from 'next';
import { Inter, Noto_Sans_Sinhala, Noto_Sans_Tamil } from 'next/font/google';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import '../globals.css';
import { LanguageProvider } from '@/components/LanguageContext';
import ScrollToTopDrop from '@/components/ScrollToTopDrop';
import { routing, type AppLocale } from '@/i18n/routing';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800', '900'],
  variable: '--font-inter',
  display: 'swap',
});

const notoSinhala = Noto_Sans_Sinhala({
  subsets: ['sinhala'],
  weight: ['400', '600', '700', '800'],
  variable: '--font-sinhala',
  display: 'swap',
  preload: false,
});

const notoTamil = Noto_Sans_Tamil({
  subsets: ['tamil'],
  weight: ['400', '600', '700', '800'],
  variable: '--font-tamil',
  display: 'swap',
  preload: false,
});

// NOTE: Intentionally omit `generateStaticParams()` so locale routes render dynamically.
// In Next.js 16.4.6 dev mode on Windows, concurrent requests to routes with `generateStaticParams`
// race on non-atomic read/write of `.next/dev/prerender-manifest.json` (`JSON.parse` SyntaxError).
export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const safeLocale: AppLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const t = await getTranslations({ locale: safeLocale, namespace: 'meta' });

  return {
    title: t('title'),
    description: t('description'),
    icons: {
      icon: [
        { url: '/favicon.svg', type: 'image/svg+xml' },
        { url: '/logo.png', type: 'image/png' },
      ],
      shortcut: '/favicon.svg',
    },
    alternates: {
      canonical: `/${safeLocale}`,
      languages: {
        en: '/en',
        si: '/si',
        ta: '/ta',
        'x-default': '/en',
      },
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();

  // Attach Inter + Noto Sans Sinhala & Tamil font variables (preload: false keeps initial paint fast
  // while ensuring the EN / සිං / தமிழ் language selector always renders crisply in any locale).
  const fontClasses = [
    inter.variable,
    notoSinhala.variable,
    notoTamil.variable,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <html lang={locale} className={`${fontClasses} bg-[#0b1120]`} suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css"
        />
      </head>
      <body
        className="min-h-dvh bg-[#0b1120] text-base text-slate-100 antialiased selection:bg-cyan-500 selection:text-slate-950 overflow-x-hidden"
        suppressHydrationWarning
      >
        <NextIntlClientProvider locale={locale} messages={messages}>
          <LanguageProvider initialLocale={locale}>
            {children}
            <ScrollToTopDrop />
          </LanguageProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
