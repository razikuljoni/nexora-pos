import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#090d16',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL('https://nexora-pos-tau.vercel.app'),
  title: 'NEXORA POS — Production Offline-First POS PWA',
  description: 'Offline-first POS PWA with explainable inventory and cash ledgers, sub-second checkout, and local resilience.',
  alternates: {
    canonical: '/',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NEXORA POS',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'NEXORA POS — Production Offline-First POS PWA',
    description: 'Offline-first POS PWA with explainable inventory and cash ledgers.',
    url: 'https://nexora-pos-tau.vercel.app',
    siteName: 'NEXORA POS',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'NEXORA POS — Production Offline-First POS PWA',
    description: 'Offline-first POS PWA with explainable inventory and cash ledgers.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-slate-950 text-slate-100 antialiased selection:bg-sky-500 selection:text-white min-h-screen overflow-x-hidden font-sans" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
