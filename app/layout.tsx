import type { Metadata, Viewport } from 'next';
import './globals.css';
import Appearance from '@/components/Appearance';

export const metadata: Metadata = {
  title: 'Brass Reader',
  description: 'Scan sheet music, hear it, and play your part with brass and woodwind guides.',
  appleWebApp: { title: 'Brass Reader', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#102333' },
    { media: '(prefers-color-scheme: light)', color: '#f7f7f2' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><Appearance />{children}</body>
    </html>
  );
}
