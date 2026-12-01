import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], weight: ['400', '600', '700', '800', '900'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: 'FloodMind Kelani | Early Warning System',
  description: 'Real-time river basin monitoring and flood early warning for the Kelani River Basin, Sri Lanka.',
  icons: { icon: '/logo.png' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
      </head>
      <body className="min-h-screen text-slate-100 antialiased selection:bg-cyan-500 selection:text-slate-950 overflow-x-hidden" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
