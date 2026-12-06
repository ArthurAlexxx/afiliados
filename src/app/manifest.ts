import type { MetadataRoute } from "next";

/** App no celular (PWA): abre direto em Posts, em tela cheia. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Achadinhos 2R · Painel",
    short_name: "Achadinhos 2R",
    description: "Aprovar posts, escolher fotos e acompanhar a fila do grupo",
    start_url: "/fila",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#eef1ef",
    theme_color: "#17804a",
    lang: "pt-BR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Fila de posts", url: "/fila", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Fotos dos produtos", url: "/fotos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
