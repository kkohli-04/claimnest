import type { MetadataRoute } from 'next';
import { APP_NAME } from '@/lib/config';

/** Lets people add the site to their phone's home screen and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return { name: APP_NAME, short_name: APP_NAME, start_url: '/home', display: 'standalone', background_color: '#eef3f0', theme_color: '#0b5a47', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] };
}
