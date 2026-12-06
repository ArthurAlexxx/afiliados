/** Link do anúncio no Mercado Livre a partir do código MLB; cai no link salvo (afiliado) quando não há código. */
export function mlUrl(pkey?: string | null, fallback?: string | null): string | null {
  const m = (pkey || "").toUpperCase().match(/^MLB-?(\d{6,})$/);
  if (m) return `https://produto.mercadolivre.com.br/MLB-${m[1]}`;
  return fallback || null;
}

/** Acha um código MLB ou o primeiro link dentro de um texto (posts antigos do agente). */
export function mlFromText(...texts: (string | null | undefined)[]): string | null {
  for (const t of texts) {
    const m = (t || "").match(/MLB-?(\d{6,})/i);
    if (m) return `https://produto.mercadolivre.com.br/MLB-${m[1]}`;
  }
  for (const t of texts) {
    const u = (t || "").match(/https?:\/\/[^\s"<>]+/);
    if (u) return u[0];
  }
  return null;
}
