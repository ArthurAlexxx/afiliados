import type { Metadata, Viewport } from "next";
import { PwaRegister } from "@/components/pwa";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "2R PROMOS · Painel",
  description: "Automação de promoções do WhatsApp com links de afiliado do Mercado Livre",
  applicationName: "2R PROMOS",
  appleWebApp: { capable: true, title: "2R PROMOS", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#eef1ef",
};


export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        {children}
        <PwaRegister />
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
