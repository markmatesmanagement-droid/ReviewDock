import './globals.css';

export const metadata = { title: 'ReviewDock', description: 'Review requests, private feedback and review monitoring' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
