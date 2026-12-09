import sharp, { type OverlayOptions } from "sharp";

export type BrandOptions = {
  /** ex: 32 → etiqueta "-32%" no canto inferior direito. Sem desconto, a etiqueta não aparece. */
  discountPct?: number | null;
  groupName: string;
  instagram?: string;
  /** foto do grupo (qualquer formato). */
  avatar?: Buffer | null;
  /** "bold": etiqueta de desconto em cor forte (vermelho → laranja) em vez de vidro. Grupo geral (Arthur, 04/dez). */
  discountStyle?: "glass" | "bold";
  /** sem desconto: card com outro texto verdadeiro (ex: "OFERTA" / "R$ 210"). Só no estilo "bold". */
  card?: { top: string; main: string } | null;
  /** lado da imagem final quadrada (px). Todos os posts saem do mesmo tamanho. */
  maxSize?: number;
  /** mantém o formato da foto (já preparada pelo chamador, ex.: vertical 3:4 inteira) em vez de forçar o quadrado */
  keepAspect?: boolean;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function roundedMask(w: number, h: number, r: number) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" ry="${r}" fill="#fff"/></svg>`,
  );
}

/** Vidro: recorta a área, desfoca, clareia e arredonda (efeito glassmorphism real, não só transparência). */
async function glassTile(base: Buffer, x: number, y: number, w: number, h: number, r: number) {
  const blurred = await sharp(base)
    .extract({ left: x, top: y, width: w, height: h })
    .blur(Math.max(8, Math.round(h * 0.35)))
    .modulate({ brightness: 1.08, saturation: 1.2 })
    .png()
    .toBuffer();
  return sharp(blurred)
    .composite([{ input: roundedMask(w, h, r), blend: "dest-in" }])
    .png()
    .toBuffer();
}

/** Fundo claro pede vidro mais escuro para o texto branco continuar legível. */
async function tintFor(base: Buffer, x: number, y: number, w: number, h: number) {
  const st = await sharp(base).extract({ left: x, top: y, width: w, height: h }).stats();
  const [r, g, b] = st.channels;
  const lum = (0.2126 * r.mean + 0.7152 * g.mean + 0.0722 * b.mean) / 255;
  return 0.16 + 0.34 * Math.max(0, Math.min(1, (lum - 0.45) / 0.45));
}

/** Brilho, borda e sombra do vidro + conteúdo (SVG por cima do tile desfocado). */
function glassChrome(w: number, h: number, r: number, inner: string, s: number, tint = 0.18, dark = false) {
  const k = dark ? 0.35 : 1;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="${(0.38 * k).toFixed(2)}"/>
      <stop offset="0.55" stop-color="#ffffff" stop-opacity="${(0.14 * k).toFixed(2)}"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="${(0.08 * k).toFixed(2)}"/>
    </linearGradient>
    <linearGradient id="b" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="${(0.85 * k).toFixed(2)}"/>
      <stop offset="0.5" stop-color="#ffffff" stop-opacity="${(0.25 * k).toFixed(2)}"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="${(0.55 * k).toFixed(2)}"/>
    </linearGradient>
    <filter id="t" x="-20%" y="-50%" width="140%" height="200%">
      <feDropShadow dx="0" dy="${1.5 * s}" stdDeviation="${2.5 * s}" flood-color="#000" flood-opacity="0.35"/>
    </filter>
  </defs>
  <rect x="0" y="0" width="${w}" height="${h}" rx="${r}" ry="${r}" fill="rgb(20,20,28)" fill-opacity="${tint.toFixed(2)}"/>
  <rect x="0" y="0" width="${w}" height="${h}" rx="${r}" ry="${r}" fill="url(#g)"/>
  <rect x="${s}" y="${s}" width="${w - 2 * s}" height="${h - 2 * s}" rx="${r - s}" ry="${r - s}" fill="none" stroke="url(#b)" stroke-width="${1.6 * s}"/>
  <g filter="url(#t)">${inner}</g>
</svg>`);
}

/** Sombra suave embaixo da etiqueta, para destacar do fundo. */
function dropShadow(w: number, h: number, r: number, s: number) {
  const pad = Math.round(24 * s);
  return {
    pad,
    svg: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w + pad * 2}" height="${h + pad * 2}">
      <defs><filter id="f"><feGaussianBlur stdDeviation="${10 * s}"/></filter></defs>
      <rect x="${pad}" y="${pad + 6 * s}" width="${w}" height="${h}" rx="${r}" fill="#000" fill-opacity="0.28" filter="url(#f)"/>
    </svg>`),
  };
}

async function circleAvatar(buf: Buffer, size: number) {
  return sharp(buf, { failOn: "none" })
    .resize(size, size, { fit: "cover" })
    .composite([
      {
        input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`),
        blend: "dest-in",
      },
    ])
    .png()
    .toBuffer();
}

/** Mede a largura aproximada de um texto renderizado (para dimensionar a etiqueta). */
async function textWidth(text: string, size: number, weight: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(size * text.length * 0.9 + 20)}" height="${Math.ceil(size * 1.6)}"><text x="0" y="${size}" font-family="Inter, DejaVu Sans, sans-serif" font-size="${size}" font-weight="${weight}" fill="#000">${esc(text)}</text></svg>`;
  const { info } = await sharp(Buffer.from(svg)).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true }).catch(() => ({ info: { width: size * text.length * 0.6 } }));
  return info.width as number;
}

/**
 * Aplica a identidade do grupo na foto:
 * - canto inferior direito: etiqueta com o desconto (-32%)
 * - canto superior direito: etiqueta de vidro com foto do grupo, nome e @ do Instagram
 */
/**
 * Formato padrão de todos os posts: quadrado, SEM cortar nada da foto.
 * A foto inteira fica centralizada; as sobras são preenchidas com a própria foto ampliada e desfocada.
 */
/** Cor do fundo quando as bordas da foto são lisas (fundo de estúdio); null se o fundo tem cenário. */
export async function plainEdgeColor(src: Buffer): Promise<{ r: number; g: number; b: number } | null> {
  const N = 96;
  const { data } = await sharp(src).resize(N, N, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px: number[][] = [];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      if (x < 2 || y < 2 || x >= N - 2 || y >= N - 2) {
        const i = (y * N + x) * 3;
        px.push([data[i], data[i + 1], data[i + 2]]);
      }
  const med = [0, 1, 2].map((c) => px.map((p) => p[c]).sort((a, b) => a - b)[px.length >> 1]);
  const close = px.filter((p) => Math.abs(p[0] - med[0]) + Math.abs(p[1] - med[1]) + Math.abs(p[2] - med[2]) < 24).length;
  return close / px.length >= 0.92 ? { r: med[0], g: med[1], b: med[2] } : null;
}

/**
 * Deixa a foto quadrada SEM cortar o perfume.
 * - quase quadrada: só redimensiona;
 * - fundo liso (estúdio): recorta o excesso de fundo e completa com a mesma cor → sem bordas aparentes;
 * - fundo com cenário: foto inteira no centro e as sobras com a própria foto desfocada (último recurso;
 *   a curadoria já prefere fotos quadradas para isso quase não acontecer).
 */
/**
 * Tira faixas brancas de moldura nas bordas (foto colada num fundo branco, como as de loja no Pinterest).
 * Só corta quando a faixa é branca de ponta a ponta e logo depois começa a foto (borda nítida).
 * Foto de produto em fundo branco não é cortada: ali o branco continua depois da borda.
 */
export async function trimFrame(src: Buffer): Promise<Buffer> {
  const meta = await sharp(src).metadata();
  const W = meta.width || 0, H = meta.height || 0;
  if (!W || !H) return src;
  const w = Math.min(300, W), h = Math.max(1, Math.round((H * w) / W));
  const { data } = await sharp(src).resize(w, h, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const white = (x: number, y: number) => {
    const i = (y * w + x) * 3;
    return data[i] > 238 && data[i + 1] > 238 && data[i + 2] > 238;
  };
  const rowW = (y: number) => { let n = 0; for (let x = 0; x < w; x++) if (white(x, y)) n++; return n / w; };
  const colW = (x: number) => { let n = 0; for (let y = 0; y < h; y++) if (white(x, y)) n++; return n / h; };
  const band = (len: number, frac: (i: number) => number, from: number, step: number) => {
    let k = 0;
    while (k < len * 0.3 && frac(from + k * step) >= 0.97) k++;
    if (!k) return 0;
    // depois da faixa tem que vir foto de verdade, não fundo branco
    const next = frac(from + Math.min(len - 1, k + 1) * step);
    return next < 0.5 ? k : 0;
  };
  const top = band(h, rowW, 0, 1), bottom = band(h, rowW, h - 1, -1);
  const left = band(w, colW, 0, 1), right = band(w, colW, w - 1, -1);
  if (!top && !bottom && !left && !right) return src;
  const sx = W / w, sy = H / h, pad = 2;
  const L = Math.round(left * sx) + (left ? pad : 0), T = Math.round(top * sy) + (top ? pad : 0);
  const R = Math.round(right * sx) + (right ? pad : 0), B = Math.round(bottom * sy) + (bottom ? pad : 0);
  if (W - L - R < W * 0.5 || H - T - B < H * 0.5) return src;
  return sharp(src).extract({ left: L, top: T, width: W - L - R, height: H - T - B }).png().toBuffer();
}

export async function squareCanvas(input: Buffer, size = 1080): Promise<Buffer> {
  const img = sharp(input, { failOn: "none" }).rotate().flatten({ background: "#ffffff" });
  const src = await trimFrame(await img.png().toBuffer());
  const meta = await sharp(src).metadata();
  const w = meta.width || size, h = meta.height || size;
  const ratio = w / h;
  if (ratio > 0.97 && ratio < 1.03) return sharp(src).resize(size, size, { fit: "fill" }).png().toBuffer();

  const plain = await plainEdgeColor(src);
  if (plain) {
    // tira o fundo sobrando em volta do produto e recoloca centralizado com respiro de 10%
    let core = src;
    try {
      core = await sharp(src).trim({ background: plain, threshold: 18 }).png().toBuffer();
    } catch {
      /* nada para recortar */
    }
    const inner = Math.round(size * 0.8);
    const fg = await sharp(core).resize(inner, inner, { fit: "inside" }).png().toBuffer();
    const fm = await sharp(fg).metadata();
    return sharp({ create: { width: size, height: size, channels: 3, background: plain } })
      .composite([{ input: fg, left: Math.round((size - (fm.width || inner)) / 2), top: Math.round((size - (fm.height || inner)) / 2) }])
      .png()
      .toBuffer();
  }

  // foto quase quadrada (até 4:3 / 3:4) com fundo de cenário: recorta para 1:1 no ponto de interesse, sem bordas
  if (ratio >= 0.75 && ratio <= 1.34) return sharp(src).resize(size, size, { fit: "cover", position: sharp.strategy.attention }).png().toBuffer();

  const bg = await sharp(src).resize(size, size, { fit: "cover" }).blur(40).modulate({ brightness: 0.85, saturation: 1.1 }).png().toBuffer();
  const fg = await sharp(src).resize(size, size, { fit: "inside" }).png().toBuffer();
  const fm = await sharp(fg).metadata();
  return sharp(bg)
    .composite([{ input: fg, left: Math.round((size - (fm.width || size)) / 2), top: Math.round((size - (fm.height || size)) / 2) }])
    .png()
    .toBuffer();
}

/** Só padroniza (quadrado 1080, foto inteira) sem etiquetas. */
export async function standardImage(input: Buffer, size = 1080) {
  return sharp(await squareCanvas(input, size)).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}

export async function brandImage(input: Buffer, o: BrandOptions): Promise<Buffer> {
  const maxSize = o.maxSize || 1080;
  // formato padrão: quadrado com a foto inteira (nada do perfume é cortado)
  const base = o.keepAspect
    ? await sharp(input, { failOn: "none" }).rotate().flatten({ background: "#ffffff" }).resize(maxSize, maxSize, { fit: "inside" }).png().toBuffer()
    : await squareCanvas(input, maxSize);
  const { width: W = 1080, height: H = 1080 } = await sharp(base).metadata();
  const s = Math.min(W, H) / 1080; // escala relativa a uma imagem de 1080px
  const margin = Math.round(36 * s);
  const layers: OverlayOptions[] = [];
  const font = `font-family="Inter, DejaVu Sans, sans-serif"`;

  // ---------- etiqueta do grupo (superior direita), estilo "perfil verificado" (Arthur, 08/dez):
  // vidro escuro arredondado, avatar redondo, nome em negrito com selo azul e @ em cinza embaixo
  {
    const nameSize = Math.round(31 * s);
    const igSize = Math.round(24 * s);
    const avatarSize = Math.round(70 * s);
    const padL = Math.round(14 * s);
    const padR = Math.round(26 * s);
    const gap = Math.round(16 * s);
    const seal = Math.round(nameSize * 0.92);
    const sealGap = Math.round(8 * s);
    const name = o.groupName.length > 24 ? o.groupName.slice(0, 23) + "…" : o.groupName;
    const ig = o.instagram ? (o.instagram.startsWith("@") ? o.instagram : `@${o.instagram}`) : "";
    const nameW = await textWidth(name, nameSize, 700);
    const tw = Math.max(nameW + sealGap + seal, ig ? await textWidth(ig, igSize, 400) : 0);
    const h = Math.round(avatarSize + 2 * 14 * s);
    const w = Math.min(W - 2 * margin, Math.round(padL + avatarSize + gap + tw + padR));
    const r = Math.round(h * 0.36);
    const x = W - margin - w;
    const y = margin;
    const textX = padL + avatarSize + gap;
    const nameY = ig ? h / 2 - 3 * s : h / 2 + nameSize * 0.36;
    // selo de verificado: círculo ondulado azul com o check branco
    const sx = textX + nameW + sealGap;
    const sy = nameY - nameSize * 0.36 - seal / 2;
    const badge = `<g transform="translate(${sx},${sy}) scale(${seal / 24})">
        <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91c-1.31.67-2.2 1.91-2.2 3.34s.89 2.67 2.2 3.34c-.46 1.39-.21 2.9.8 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.45 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z" fill="#3897f0"/>
        <path d="M7.6 12.3l3 3 5.8-6.2" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
      </g>`;
    const inner = `<text x="${textX}" y="${nameY}" ${font} font-size="${nameSize}" font-weight="700" fill="#fff">${esc(name)}</text>${badge}${
      ig ? `<text x="${textX}" y="${h / 2 + igSize + 3 * s}" ${font} font-size="${igSize}" font-weight="500" fill="#fff" fill-opacity="0.88">${esc(ig)}</text>` : ""
    }`;
    const sh = dropShadow(w, h, r, s);
    layers.push({ input: sh.svg, left: Math.max(0, x - sh.pad), top: Math.max(0, y - sh.pad) });
    layers.push({ input: await glassTile(base, x, y, w, h, r), left: x, top: y });
    // vidro claro e translúcido (Arthur, 08/dez: "mais estilo glass, não escuro"); só escurece um pouco em foto clara
    layers.push({ input: glassChrome(w, h, r, inner, s, await tintFor(base, x, y, w, h)), left: x, top: y });
    const av = o.avatar ? await circleAvatar(o.avatar, avatarSize).catch(() => null) : null;
    const ay = y + Math.round((h - avatarSize) / 2);
    if (av) {
      layers.push({ input: av, left: x + padL, top: ay });
      layers.push({
        input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${avatarSize}" height="${avatarSize}"><circle cx="${avatarSize / 2}" cy="${avatarSize / 2}" r="${avatarSize / 2 - s}" fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="${2 * s}"/></svg>`),
        left: x + padL,
        top: ay,
      });
    } else {
      const initials = esc(o.groupName.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "★");
      layers.push({
        input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${avatarSize}" height="${avatarSize}"><circle cx="${avatarSize / 2}" cy="${avatarSize / 2}" r="${avatarSize / 2}" fill="#ffffff" fill-opacity="0.9"/><text x="50%" y="50%" dy="0.35em" text-anchor="middle" ${font} font-size="${avatarSize * 0.38}" font-weight="800" fill="#111">${initials}</text></svg>`),
        left: x + padL,
        top: ay,
      });
    }
  }

  // ---------- etiqueta de desconto (inferior esquerda): "BAIXOU" em cima, seta + porcentagem embaixo
  const hasPct = Boolean(o.discountPct && o.discountPct > 0);
  const alt = !hasPct && o.discountStyle === "bold" && o.card ? o.card : null;
  if (hasPct || alt) {
    const big = Math.round((alt ? 58 : 66) * s);
    const small = Math.round(20 * s);
    const label = alt ? alt.main : `-${Math.round(o.discountPct || 0)}%`;
    const topText = alt ? alt.top : "BAIXOU";
    const tw = await textWidth(label, big, 800);
    const padX = Math.round(24 * s);
    const padTop = Math.round(20 * s);
    const arrow = alt ? 0 : Math.round(46 * s);
    const gap = alt ? 0 : Math.round(14 * s);
    const rowY = padTop + small + Math.round(12 * s); // topo da linha principal
    const rowH = Math.round(big * 0.95);
    const h = rowY + rowH + Math.round(18 * s);
    const w = Math.round(padX + arrow + gap + tw + padX * 1.1);
    const r = Math.round(28 * s);
    const x = W - margin - w; // canto inferior direito (Arthur, 08/dez)
    const y = H - margin - h;
    const ay = rowY + (rowH - arrow) / 2;
    const inner = `
      <text x="${padX}" y="${padTop + small * 0.85}" ${font} font-size="${small}" font-weight="700" letter-spacing="${2.2 * s}" fill="#fff" fill-opacity="0.9">BAIXOU</text>
      <g transform="translate(${padX},${ay})">
        <circle cx="${arrow / 2}" cy="${arrow / 2}" r="${arrow / 2}" fill="#22c55e"/>
        <path d="M ${arrow / 2} ${arrow * 0.24} L ${arrow / 2} ${arrow * 0.72} M ${arrow * 0.3} ${arrow * 0.52} L ${arrow / 2} ${arrow * 0.74} L ${arrow * 0.7} ${arrow * 0.52}" stroke="#fff" stroke-width="${4.2 * s}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </g>
      <text x="${padX + arrow + gap}" y="${rowY + rowH * 0.86}" ${font} font-size="${big}" font-weight="800" letter-spacing="${-1 * s}" fill="#fff">${esc(label)}</text>`;
    if (o.discountStyle !== "bold") {
      const sh = dropShadow(w, h, r, s);
      layers.push({ input: sh.svg, left: Math.max(0, x - sh.pad), top: Math.max(0, y - sh.pad) });
    }
    if (o.discountStyle === "bold") {
      // cor forte: fundo vermelho → laranja, texto branco, seta vermelha num círculo branco
      const boldInner = `
      <text x="${padX}" y="${padTop + small * 0.85}" ${font} font-size="${small}" font-weight="800" letter-spacing="${2.2 * s}" fill="#fff">${esc(topText)}</text>
      <g transform="translate(${padX},${ay})" ${alt ? 'display="none"' : ""}>
        <circle cx="${arrow / 2}" cy="${arrow / 2}" r="${arrow / 2}" fill="#fff"/>
        <path d="M ${arrow / 2} ${arrow * 0.24} L ${arrow / 2} ${arrow * 0.72} M ${arrow * 0.3} ${arrow * 0.52} L ${arrow / 2} ${arrow * 0.74} L ${arrow * 0.7} ${arrow * 0.52}" stroke="#8f1630" stroke-width="${4.6 * s}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </g>
      <text x="${padX + arrow + gap}" y="${rowY + rowH * 0.86}" ${font} font-size="${big}" font-weight="800" letter-spacing="${-1 * s}" fill="#fff">${esc(label)}</text>`;
      // etiqueta presa na borda de baixo da foto (Arthur, 05/dez: "encostada só na parte de baixo"),
      // afastada da direita; os dois cantos de cima arredondados. Cor vinho → laranja.
      const th = h + Math.round(6 * s);
      const tr = Math.round(r * 1.1);
      layers.push({
        input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${th}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7a1028"/>
      <stop offset="0.55" stop-color="#b3261e"/>
      <stop offset="1" stop-color="#ea6a12"/>
    </linearGradient>
  </defs>
  <path d="M 0 ${tr} Q 0 0 ${tr} 0 H ${w - tr} Q ${w} 0 ${w} ${tr} V ${th} H 0 Z" fill="url(#bg)"/>
  <path d="M ${s} ${th} V ${tr} Q ${s} ${s} ${tr} ${s} H ${w - tr} Q ${w - s} ${s} ${w - s} ${tr} V ${th}" fill="none" stroke="#fff" stroke-opacity="0.3" stroke-width="${2 * s}"/>
  <g transform="translate(0,${Math.round(4 * s)})">${boldInner}</g>
</svg>`),
        left: x,
        top: H - th,
      });
    } else {
      layers.push({ input: await glassTile(base, x, y, w, h, r), left: x, top: y });
      layers.push({ input: glassChrome(w, h, r, inner, s, await tintFor(base, x, y, w, h)), left: x, top: y });
    }
  }

  return sharp(base).composite(layers).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}
