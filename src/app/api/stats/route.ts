import { resumoPainel } from "@/lib/painel";

export const dynamic = "force-dynamic";

/** Dashboard: um resumo por grupo nosso (um por nicho das fontes), os últimos posts e as fontes que mais postam. */
export async function GET() {
  return Response.json(await resumoPainel());
}
