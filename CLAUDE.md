@AGENTS.md

## Vídeos de campanha (Meta Ads / Google Ads)

Os vídeos dos anúncios são criados por código, a partir de referências da Biblioteca de Anúncios
(priorizando campanhas ativas há mais tempo). Por enquanto, sem influenciadores: só vídeos sem
pessoas (animações, motion design, algumas IAs).

Sempre que for criar ou editar um vídeo, use as skills instaladas em `.claude/skills/`:

- `motion-art-direction` (iart-ai/motion-design-skills): defina a direção e a linguagem de movimento antes de animar.
- `hyperframes` (heygen-com/hyperframes): cria e renderiza o vídeo (HTML → vídeo). Substitui a antiga `hyperframes-creative`, que a HeyGen incorporou nela.
- `remotion-to-hyperframes` (heygen-com/hyperframes): para trazer/converter vídeos ou código de outras ferramentas (Remotion, Lottie etc.).
- `figma` (heygen-com/hyperframes): para usar designs, logos e marcas do Figma no vídeo.
- `vox-explainer` (charlie947/motion-graphics-skills): explicativo estilo documentário Vox (papel rasgado, meio-tom, tipografia condensada), 30–60 s.
- `papercraft` (xikhar/papercraft): estilo livro pop-up de papel (cartolina, dobras, sombras suaves), inclusive Reels 9:16.

As versões instaladas estão fixadas em `skills-lock.json`; para atualizar, rode `npx skills update -p`.
