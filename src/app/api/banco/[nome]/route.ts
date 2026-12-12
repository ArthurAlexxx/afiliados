import fs from "node:fs";
import { arquivoDoBanco } from "@/lib/bancofotos";

/** Foto do banco de perfumes (pública: o WhatsApp, a vitrine e a landing abrem como as fotos de cena). */
export async function GET(req: Request) {
  const f = arquivoDoBanco(req.url);
  if (!f || !fs.existsSync(f)) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(fs.readFileSync(f)), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=604800, immutable" } });
}
