import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  // vídeos do Instagram (Reels de ~7 MB, até uns 100 MB) passam pelo proxy de login no upload
  experimental: { proxyClientMaxBodySize: "200mb" },
  // onnxruntime-web (LaMa, tirar marca d'água) roda no servidor com os arquivos .wasm do próprio pacote
  serverExternalPackages: ["onnxruntime-web", "web-push", "puppeteer-core"],
  outputFileTracingIncludes: {
    "/**": ["./node_modules/onnxruntime-web/dist/ort.node.min.*", "./node_modules/onnxruntime-web/dist/*.wasm", "./node_modules/onnxruntime-web/dist/*.mjs", "./node_modules/onnxruntime-web/package.json", "./node_modules/onnxruntime-common/**/*"],
  },
  // Dev no PC com os dados de verdade: PAINEL_REMOTO=https://... manda /api/* para o painel da Railway.
  async rewrites() {
    const remoto = process.env.PAINEL_REMOTO;
    if (!remoto) return [];
    return { beforeFiles: [{ source: "/api/:path*", destination: `${remoto.replace(/\/$/, "")}/api/:path*` }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;
