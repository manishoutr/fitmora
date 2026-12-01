import './globals.css';
export const metadata = { title: 'FITMORA - Gym Management SaaS', description: 'White-label gym management platform' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
