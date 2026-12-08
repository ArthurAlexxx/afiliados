import type { MetadataRoute } from "next";

/** App no celular (PWA): o painel inteiro em tela cheia, abrindo direto em Posts. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Achadinhos 2R · Painel",
    short_name: "Achadinhos 2R",
    description: "Painel do Achadinhos 2R: fila de posts, grade, cupons, grupos, mensagens, vídeos e Instagram",
    start_url: "/fila",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#eef1ef",
    theme_color: "#eef1ef",
    lang: "pt-BR",
    dir: "ltr",
    categories: ["business", "productivity"],
    prefer_related_applications: false,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Fila de posts", short_name: "Fila", url: "/fila", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Grade do dia", short_name: "Grade", url: "/grade", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Mensagens no privado", short_name: "Mensagens", url: "/atendimento", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Fotos dos produtos", short_name: "Fotos", url: "/fotos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
