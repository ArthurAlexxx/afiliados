import fs from "node:fs";
import { arquivoDaCena } from "@/lib/cenas";

/** Foto de cena de um produto (pública: aparece na vitrine e na landing, como as fotos do ML). */
export async function GET(req: Request) {
  const f = arquivoDaCena(req.url);
  if (!f || !fs.existsSync(f)) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(fs.readFileSync(f)), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=604800, immutable" } });
}
