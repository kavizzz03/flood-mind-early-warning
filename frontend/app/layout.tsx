import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { LanguageProvider } from '@/components/LanguageContext';

const inter = Inter({ subsets: ['latin'], weight: ['400', '600', '700', '800', '900'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: 'FloodMind | Automated Flood Detection & Early Warning System',
  description: 'Automated flood detection and AI-driven early warning platform engineered for Sri Lanka’s main rivers.',
  icons: { icon: '/logo.png' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
      </head>
      <body className="min-h-dvh text-base text-slate-100 antialiased selection:bg-cyan-500 selection:text-slate-950 overflow-x-hidden" suppressHydrationWarning>
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
