// Público. O app do PC consulta a "versao" a cada minuto: quando muda (novo deploy na Railway), ele recarrega o painel sozinho.
const BOOT = Date.now().toString(36);

export function GET() {
  const versao = process.env.RAILWAY_GIT_COMMIT_SHA || process.env.RAILWAY_DEPLOYMENT_ID || BOOT;
  return Response.json({ ok: true, versao }, { headers: { "cache-control": "no-store" } });
}
