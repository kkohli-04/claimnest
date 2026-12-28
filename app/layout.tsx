import '@fontsource-variable/anek-latin/wght.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { APP_NAME } from '@/lib/config';

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: 'Claim work expenses, approve them and pay them back.',
  robots: { index: false },
};
export const viewport: Viewport = { themeColor: '#0b5a47' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
