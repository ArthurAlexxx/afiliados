import { existsSync } from "node:fs";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Teste (Arthur, 07/dez): um Chromium de verdade na Railway abre Ofertas do dia de Bebês com a sessão de
 * afiliado salva no painel, sem disfarce nenhum (user-agent e tudo o mais do próprio Chromium).
 * Devolve para onde a página foi, quantos cards apareceram e uma foto da tela.
 * POST { url?, cookie?: boolean, foto?: boolean }
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { url?: string; cookie?: boolean; foto?: boolean };
  const url = b.url && /^https:\/\/www\.mercadolivre\.com\.br\//.test(b.url) ? b.url : "https://www.mercadolivre.com.br/ofertas?category=MLB1384";
  const exe = [process.env.CHROMIUM_PATH, "/usr/bin/chromium-browser", "/usr/bin/chromium"].find((p) => p && existsSync(p));
  if (!exe) return Response.json({ ok: false, error: "Chromium não instalado no servidor" }, { status: 500 });
  const puppeteer = (await import("puppeteer-core")).default;
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const t0 = Date.now();
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    if (b.cookie !== false) {
      const raw = getSettings().meliCookie || "";
      const cookies = raw
        .split(/;\s*/)
        .map((kv) => {
          const i = kv.indexOf("=");
          return i > 0 ? { name: kv.slice(0, i).trim(), value: kv.slice(i + 1).trim(), domain: ".mercadolivre.com.br", path: "/", secure: true } : null;
        })
        .filter((c): c is NonNullable<typeof c> => !!c && !!c.name);
      if (cookies.length) await browser.setCookie(...cookies);
    }
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 }).catch((e) => ({ erro: String(e) }));
    await new Promise((r) => setTimeout(r, 4000));
    const info = await page.evaluate(() => ({
      url: location.href,
      titulo: document.title,
      cards: document.querySelectorAll(".poly-card").length,
      texto: document.body.innerText.slice(0, 300),
    }));
    const foto = b.foto !== false ? await page.screenshot({ type: "jpeg", quality: 55, encoding: "base64" }) : null;
    return Response.json({
      ok: true,
      ms: Date.now() - t0,
      status: resp && "status" in resp ? resp.status() : null,
      erro: resp && "erro" in resp ? resp.erro : null,
      ua: await browser.userAgent(),
      ...info,
      verificacao: /captcha|web-risk|account-verification|security\/challenge/i.test(info.url),
      foto,
    });
  } finally {
    await browser.close().catch(() => {});
  }
}
