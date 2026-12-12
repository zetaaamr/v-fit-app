import type { Metadata } from 'next';
import { Nav } from '@/components/layout/Nav';
import { MobileNav } from '@/components/layout/MobileNav';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: {
    default: 'V-FIT — Your Next Look, On You',
    template: '%s | V-FIT',
  },
  description:
    'V-FIT is a premium virtual fashion shopping platform. Preview clothing on yourself, get smart size recommendations, and shop with confidence.',
  keywords: ['virtual try-on', 'fashion', 'clothing', 'size recommendation', 'outfit'],
  authors: [{ name: 'V-FIT' }],
  creator: 'V-FIT',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: 'V-FIT',
    title: 'V-FIT — Your Next Look, On You',
    description:
      'Preview clothing virtually, get smart size recommendations, and shop with greater confidence.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&family=Inter:ital,wght@0,400;0,500;0,600;1,400&display=swap"
        />
      </head>
      <body>
        <Nav />
        <div className="page-wrapper">
          <main>{children}</main>
        </div>
        <MobileNav />
      </body>
    </html>
  );
}
