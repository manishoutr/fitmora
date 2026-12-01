import './globals.css';
import { SwReg } from '../lib/sw';
export const metadata = {
  title: 'FITMORA - Gym Management SaaS',
  description: 'White-label gym management platform',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'FITMORA' },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0B0E14' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}<SwReg /></body></html>;
}
