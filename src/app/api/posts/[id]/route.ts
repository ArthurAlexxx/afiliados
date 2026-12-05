import fs from "node:fs";
import { db, log } from "@/lib/db";
import { sendPost } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Edita texto ou executa ação: approve | send | discard | requeue */
export async function PATCH(req: Request, ctx: Ctx) {
  const id = Number((await ctx.params).id);
  const body = (await req.json().catch(() => ({}))) as { action?: string; formatted_text?: string; removeMedia?: boolean };
  const post = db().prepare("SELECT id, status, media_path FROM posts WHERE id = ?").get(id) as
    | { id: number; status: string; media_path: string | null }
    | undefined;
  if (!post) return Response.json({ error: "não encontrado" }, { status: 404 });

  if (typeof body.formatted_text === "string") {
    db().prepare("UPDATE posts SET formatted_text = ? WHERE id = ?").run(body.formatted_text, id);
  }
  if (body.removeMedia && post.media_path) {
    try { fs.unlinkSync(post.media_path); } catch {}
    db().prepare("UPDATE posts SET media_path = NULL, media_mime = NULL WHERE id = ?").run(id);
  }
  switch (body.action) {
    case "approve":
    case "requeue":
      db().prepare("UPDATE posts SET status = 'queued', reason = NULL, attempts = 0 WHERE id = ?").run(id);
      break;
    case "redo": {
      try {
        const { redoPost } = await import("@/lib/curation");
        const r = await redoPost(id);
        log("info", `Refazer post: ${r}`);
        return Response.json({ ok: true, msg: r });
      } catch (e) {
        return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
      }
    }
    case "restore": {
      // volta um post descartado/rejeitado: libera o perfume e põe em "esperando foto" (sai na hora se já tem foto escolhida)
      const r = db().prepare("SELECT product_id FROM posts WHERE id = ?").get(id) as { product_id: number | null } | undefined;
      if (r?.product_id) db().prepare("UPDATE products SET blocked = 0, approved = 1 WHERE id = ?").run(r.product_id);
      db().prepare("UPDATE posts SET status = 'photo', reason = 'Recolocado por você', created_at = datetime('now') WHERE id = ?").run(id);
      const { releaseWaiting } = await import("@/lib/curation");
      const msg = r?.product_id ? await releaseWaiting(r.product_id).catch(() => "") : "";
      return Response.json({ ok: true, msg: msg || "Voltou para Esperando foto" });
    }
    case "approve_new": {
      const { approveReview } = await import("@/lib/curation");
      return Response.json({ ok: true, msg: await approveReview(id) });
    }
    case "reject_new": {
      const { rejectReview } = await import("@/lib/curation");
      return Response.json({ ok: true, msg: rejectReview(id) });
    }
    case "hold":
      // segura o post para ajustar a foto: volta para "esperando foto" (sai quando a foto for escolhida/ajustada)
      db().prepare("UPDATE posts SET status = 'photo', reason = 'Segurado por você para ajustar a foto', created_at = datetime('now') WHERE id = ? AND status = 'queued'").run(id);
      break;
    case "release": {
      // liberar com a foto escolhida como está
      const r = db().prepare("SELECT product_id FROM posts WHERE id = ?").get(id) as { product_id: number | null } | undefined;
      const { releaseWaiting } = await import("@/lib/curation");
      const msg = r?.product_id ? await releaseWaiting(r.product_id).catch((e) => `erro: ${(e as Error).message}`) : "";
      if (!msg) return Response.json({ ok: false, error: "Esse perfume ainda não tem foto escolhida" }, { status: 400 });
      return Response.json({ ok: true, msg });
    }
    case "unsend": {
      // apaga do grupo (para todos) um post que já saiu (Arthur, 05/dez)
      const r = db().prepare("SELECT wa_ids FROM posts WHERE id = ?").get(id) as { wa_ids: string | null } | undefined;
      const ids = JSON.parse(r?.wa_ids || "[]") as { jid: string; id: string }[];
      if (!ids.length) return Response.json({ ok: false, error: "Não tenho o id da mensagem no WhatsApp" }, { status: 400 });
      const { Evolution } = await import("@/lib/evolution");
      const { getSettings } = await import("@/lib/settings");
      const evo = new Evolution(getSettings());
      const errs: string[] = [];
      for (const m of ids) await evo.deleteForEveryone(m.jid, m.id).catch((e) => errs.push((e as Error).message));
      if (errs.length === ids.length) return Response.json({ ok: false, error: errs.join(" | ") }, { status: 400 });
      db().prepare("UPDATE posts SET status = 'skipped', reason = 'Apagado do grupo por você' WHERE id = ?").run(id);
      log("info", `Post #${id} apagado do grupo`);
      break;
    }
    case "discard":
      db().prepare("UPDATE posts SET status = 'skipped', reason = 'Descartado manualmente' WHERE id = ?").run(id);
      break;
    case "send": {
      try {
        const r = await sendPost(id);
        log("info", `Envio manual #${id}: ${r}`);
        if (r !== "enviado") return Response.json({ ok: false, error: `Resultado: ${r}` }, { status: 400 });
      } catch (e) {
        return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
      }
      break;
    }
  }
  return Response.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const id = Number((await ctx.params).id);
  const post = db().prepare("SELECT media_path FROM posts WHERE id = ?").get(id) as { media_path: string | null } | undefined;
  if (post?.media_path) try { fs.unlinkSync(post.media_path); } catch {}
  db().prepare("DELETE FROM posts WHERE id = ?").run(id);
  return Response.json({ ok: true });
}
