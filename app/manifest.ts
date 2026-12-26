import type { MetadataRoute } from 'next';

/** "Add to Home Screen": the app then opens full screen with its own icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Brass Reader',
    short_name: 'Brass Reader',
    description: 'Scan sheet music, hear it, and play your part with brass and woodwind guides.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f7f7f2',
    theme_color: '#102333',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
