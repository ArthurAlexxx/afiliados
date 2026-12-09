import type { Metadata, Viewport } from "next";
import { PwaRegister } from "@/components/pwa";
import { Toaster } from "sonner";
import "./globals.css";

/** Tela de abertura do app no iPhone (a Apple exige uma imagem por tamanho de tela). */
const SPLASH: [string, string][] = [
  ["440x956@3x", "(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"],
  ["430x932@3x", "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"],
  ["420x912@3x", "(device-width: 420px) and (device-height: 912px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"],
  ["428x926@3x", "(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"],
  ["402x874@3x", "(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"],
  ["393x852@3x", "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"],
  ["390x844@3x", "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"],
  ["375x812@3x", "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"],
  ["414x896@3x", "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"],
  ["414x896@2x", "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"],
  ["375x667@2x", "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"],
];

export const metadata: Metadata = {
  title: "Achadinhos 2R · Painel",
  description: "Automação de promoções do WhatsApp com links de afiliado do Mercado Livre",
  applicationName: "Achadinhos 2R",
  appleWebApp: {
    capable: true,
    title: "Achadinhos 2R",
    statusBarStyle: "default",
    startupImage: SPLASH.map(([size, media]) => ({ url: `/icons/splash/splash-${size}.png`, media })),
  },
  icons: { apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }] },
  other: { "mobile-web-app-capable": "yes" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // app de celular: sem zoom de pinça nem de duplo toque (Arthur, 09/12)
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#eef1ef",
};


export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* app do Windows: janela sem moldura e com cantos arredondados (ver desktop/preload.js) */}
        <script dangerouslySetInnerHTML={{ __html: "if(window.app2r)document.documentElement.classList.add('app-desktop')" }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700;800&family=Roboto:wght@400;500;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        {children}
        <PwaRegister />
        {/* celular deitado: o app só funciona em pé (o iPhone ignora a orientação do manifest) */}
        <div className="rotate-lock" role="alert">
          <svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="7" y="2" width="10" height="20" rx="2.5" />
            <path d="M11 18h2" />
          </svg>
          <p>Gire o celular para a vertical</p>
        </div>
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
