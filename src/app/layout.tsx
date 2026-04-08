import type { Metadata } from 'next';
import './globals.css';
import { Trophy } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Ping Pong Atria',
  description: 'Tracker de partidas y apuestas de Ping Pong en la oficina',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body className="antialiased min-h-screen flex flex-col">
        <header className="glass-panel rounded-none border-t-0 border-x-0 border-b border-white/10 px-6 py-4 sticky top-0 z-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-primary/20 p-2 rounded-lg text-primary">
              <Trophy size={24} />
            </div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">
              Atria Ping Pong
            </h1>
          </div>
        </header>
        <main className="flex-1 container mx-auto px-6 py-10 max-w-7xl">
          {children}
        </main>
      </body>
    </html>
  );
}
