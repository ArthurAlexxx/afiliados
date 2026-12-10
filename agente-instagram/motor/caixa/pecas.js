// Peças em blocos dos personagens (pessoa articulada, poses-molde e expressões) · Achadinhos 2R · Acessórios Masculinos.
// Uso: const P = criarPecas(THREE, { M, mesh, rbox });
export function criarPecas(THREE, { M, mesh, rbox }) {
  const ink = M("#161A22", 0.35), white = M("#FFFFFF", 0.45), lip = M("#9A4B4B", 0.6);

  // ---------- rosto
  function rosto(h, o) {
    const s = o.s || 1, z = o.z, y0 = o.y || 0, w = o.w || 0.095;
    const olhos = new THREE.Group(); h.add(olhos);
    const fechados = new THREE.Group(); fechados.visible = false; h.add(fechados);
    for (const sx of [-1, 1]) {
      mesh(rbox(0.09 * s, 0.11 * s, 0.02, 0.03 * s), white, sx * w * s, y0, z, olhos);
      mesh(rbox(0.06 * s, 0.08 * s, 0.02, 0.022 * s), M(o.iris || "#3B2418", 0.4), sx * w * s + sx * 0.008 * s, y0 - 0.008 * s, z + 0.006, olhos);
      mesh(rbox(0.032 * s, 0.048 * s, 0.02, 0.012 * s), ink, sx * w * s + sx * 0.01 * s, y0 - 0.012 * s, z + 0.011, olhos);
      mesh(rbox(0.022 * s, 0.022 * s, 0.02, 0.008 * s), white, sx * w * s + sx * 0.022 * s, y0 + 0.018 * s, z + 0.016, olhos);
      const a = mesh(rbox(0.05 * s, 0.016 * s, 0.02, 0.006 * s), ink, sx * w * s - 0.017 * s, y0 - 0.006 * s, z, fechados); a.rotation.z = 0.35;
      const b = mesh(rbox(0.05 * s, 0.016 * s, 0.02, 0.006 * s), ink, sx * w * s + 0.017 * s, y0 - 0.006 * s, z, fechados); b.rotation.z = -0.35;
      // sobrancelha mais grossa e reta (fica séria; a expressão "desconfiado" inclina)
      const sb = mesh(rbox(0.09 * s, 0.028 * s, 0.02, 0.008 * s), M(o.sobrancelha || "#2A1E1A", 0.8), sx * w * s, y0 + 0.095 * s, z, h); sb.rotation.z = -sx * 0.06;
      (h.userData.sobr ||= []).push(sb);
      if (o.blush) mesh(rbox(0.07 * s, 0.035 * s, 0.012, 0.012 * s), M(o.blush, 0.9), sx * (w + 0.065) * s, y0 - 0.085 * s, z - 0.002, h);
    }
    mesh(rbox(0.04 * s, 0.04 * s, 0.035, 0.012 * s), M(o.nariz || "#D69A78", 0.7), 0, y0 - 0.06 * s, z + 0.01, h);
    const boca = new THREE.Group(); boca.position.set(0, y0 - 0.12 * s, z + (o.barba ? 0.03 : 0)); h.add(boca);
    mesh(rbox(0.05 * s, 0.016 * s, 0.015, 0.006 * s), lip, 0, -0.008 * s, 0, boca);
    for (const sx of [-1, 1]) { const c = mesh(rbox(0.03 * s, 0.016 * s, 0.015, 0.006 * s), lip, sx * 0.034 * s, 0, 0, boca); c.rotation.z = sx * 0.5; }
    const aberta = mesh(rbox(0.075 * s, 0.05 * s, 0.015, 0.02 * s), M("#5A2A2A", 0.6), 0, y0 - 0.125 * s, z + (o.barba ? 0.03 : 0), h); aberta.visible = false;
    return { olhos, fechados, boca, aberta };
  }

  // ---------- braço articulado (ombro → cotovelo → mão); relógio opcional no pulso esquerdo
  function braco(g, sx, roupa, pele, o) {
    const ombro = new THREE.Group(); ombro.position.set(sx * 0.255, 0.75, 0); g.add(ombro);
    mesh(rbox(0.12, 0.22, 0.13, 0.04), o.jaqueta ? M(o.jaqueta, 0.8) : roupa, 0, -0.09, 0, ombro);
    const cot = new THREE.Group(); cot.position.set(0, -0.2, 0); ombro.add(cot);
    const longa = o.manga !== "curta";
    mesh(rbox(0.105, 0.17, 0.115, 0.035), longa ? (o.jaqueta ? M(o.jaqueta, 0.8) : roupa) : pele, 0, -0.08, 0, cot);
    const mao = new THREE.Group(); mao.position.set(0, -0.2, 0); cot.add(mao);
    mesh(rbox(0.1, 0.09, 0.105, 0.035), pele, 0, 0, 0, mao);
    mesh(rbox(0.035, 0.05, 0.04, 0.014), pele, -sx * 0.045, 0.01, 0.04, mao);
    let relogio = null;
    if (o.relogio && sx === -1) { relogio = new THREE.Group(); relogio.position.set(0, -0.155, 0); cot.add(relogio);
      mesh(rbox(0.115, 0.035, 0.125, 0.012), M(o.relogio, 0.35), 0, 0, 0, relogio);
      mesh(rbox(0.06, 0.05, 0.075, 0.015), M("#D9AE4E", 0.25), 0, 0, 0.055, relogio); }
    return { ombro, cot, mao, relogio };
  }

  // ---------- pessoa (adulto em blocos)
  // opções: roupa (material), calca, sapato, sola, pele, cabelo, curto | longo | cacheado | careca, barba, bigode, sobrancelha,
  //         jaqueta (cor da jaqueta aberta por cima da roupa), gola, botoes, manga ("curta"), relogio (cor da pulseira), oculos, oculosSol, vestido, blush
  function pessoa(o) {
    const g = new THREE.Group();
    const pele = M(o.pele || "#E3AC86", 0.72), roupa = o.roupa, cab = M(o.cabelo || "#2A1E1A", 0.85);
    const pernas = [];
    for (const sx of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(sx * 0.085, 0.37, 0); g.add(p); pernas.push(p);
      mesh(rbox(0.125, 0.28, 0.135, 0.035), M(o.calca, 0.8), 0, -0.14, 0, p);
      mesh(rbox(0.14, 0.085, 0.22, 0.035), M(o.sapato || "#FFFFFF", 0.55), 0, -0.31, 0.035, p);
      mesh(rbox(0.145, 0.025, 0.225, 0.01), M(o.sola || "#E9E4DA", 0.6), 0, -0.345, 0.035, p);
    }
    if (o.vestido) { mesh(rbox(0.5, 0.26, 0.34, 0.06), roupa, 0, 0.43, 0, g); mesh(rbox(0.44, 0.24, 0.3, 0.06), roupa, 0, 0.64, 0, g); }
    else { mesh(rbox(0.44, 0.13, 0.3, 0.05), M(o.calca, 0.8), 0, 0.42, 0, g); mesh(rbox(0.44, 0.32, 0.3, 0.06), roupa, 0, 0.63, 0, g);
      mesh(rbox(0.45, 0.035, 0.31, 0.012), M(o.cinto || "#3A2A20", 0.5), 0, 0.485, 0, g); mesh(rbox(0.06, 0.04, 0.02, 0.01), M("#D9AE4E", 0.3), 0, 0.485, 0.158, g); }
    if (o.jaqueta) for (const sx of [-1, 1]) mesh(rbox(0.15, 0.34, 0.31, 0.05), M(o.jaqueta, 0.8), sx * 0.15, 0.63, 0.002, g);
    if (o.gola) for (const sx of [-1, 1]) { const c = mesh(rbox(0.12, 0.08, 0.02, 0.01), M(o.gola, 0.7), sx * 0.06, 0.765, 0.152, g); c.rotation.z = sx * 0.5; }
    if (o.botoes) for (const y of [0.7, 0.62, 0.54]) mesh(rbox(0.022, 0.022, 0.015, 0.008), M(o.botoes, 0.5), 0, y, 0.155, g);
    mesh(rbox(0.14, 0.06, 0.13, 0.03), pele, 0, 0.8, 0, g);
    // cabeça
    const h = new THREE.Group(); h.position.set(0, 1.05, 0); g.add(h);
    mesh(rbox(0.48, 0.44, 0.42, 0.09), pele, 0, 0, 0, h);
    for (const sx of [-1, 1]) mesh(rbox(0.04, 0.08, 0.07, 0.02), pele, sx * 0.25, -0.02, 0, h);
    const r = rosto(h, { z: 0.212, y: -0.01, sobrancelha: o.sobrancelha || o.cabelo, iris: o.iris, blush: o.blush, barba: o.barba });
    if (!o.careca) {
      mesh(rbox(0.52, 0.1, 0.46, 0.04), cab, 0, 0.23, -0.01, h);
      mesh(rbox(0.52, o.longo ? 0.62 : 0.3, 0.1, 0.04), cab, 0, o.longo ? -0.06 : 0.1, -0.2, h);
      for (const sx of [-1, 1]) mesh(rbox(0.07, o.longo ? 0.56 : 0.12, 0.42, 0.03), cab, sx * 0.26, o.longo ? -0.06 : 0.16, -0.02, h);
      if (o.cacheado) for (let i = 0; i < 9; i++) mesh(rbox(0.12, 0.1, 0.12, 0.05), cab, -0.18 + (i % 4) * 0.12, 0.3 + (i > 3 ? 0.04 : 0), -0.15 + Math.floor(i / 4) * 0.14, h);
      else if (o.longo) [[-0.15, 0.13, 0.11], [-0.03, 0.16, 0.09], [0.1, 0.12, 0.13], [0.19, 0.1, 0.07]].forEach(([x, w, hh]) => mesh(rbox(w, hh, 0.06, 0.02), cab, x, 0.2 - hh / 2 + 0.02, 0.2, h));
      else { mesh(rbox(0.46, 0.07, 0.08, 0.02), cab, 0, 0.215, 0.18, h); const t = mesh(rbox(0.22, 0.09, 0.1, 0.03), cab, -0.1, 0.27, 0.13, h); t.rotation.z = 0.15; } // topete
    } else mesh(rbox(0.5, 0.06, 0.44, 0.03), M(o.cabelo || "#BDB5AE", 0.9), 0, 0.2, -0.02, h);
    if (o.longo) for (const sx of [-1, 1]) mesh(rbox(0.1, 0.1, 0.08, 0.03), cab, sx * 0.22, -0.34, -0.12, h);
    if (o.barba) { const bm = M(o.barba, 0.9); mesh(rbox(0.44, 0.12, 0.08, 0.04), bm, 0, -0.17, 0.19, h); for (const sx of [-1, 1]) mesh(rbox(0.06, 0.22, 0.38, 0.02), bm, sx * 0.235, -0.08, 0.0, h); }
    if (o.bigode) mesh(rbox(0.16, 0.035, 0.04, 0.015), M(o.bigode, 0.9), 0, -0.085, 0.235, h);
    if (o.oculos) { for (const sx of [-1, 1]) { const f = mesh(new THREE.TorusGeometry(0.085, 0.013, 6, 4), M(o.oculos, 0.35), sx * 0.095, -0.012, 0.23, h); f.rotation.z = Math.PI / 4; }
      mesh(rbox(0.05, 0.016, 0.016, 0.006), M(o.oculos), 0, 0.01, 0.23, h); }
    const sol = new THREE.Group(); sol.visible = !!o.oculosSol; h.add(sol);
    for (const sx of [-1, 1]) mesh(rbox(0.15, 0.09, 0.02, 0.03), M("#14181F", 0.15), sx * 0.1, 0.0, 0.235, sol);
    mesh(rbox(0.4, 0.02, 0.02, 0.008), M("#D9AE4E", 0.3), 0, 0.04, 0.235, sol);
    const bE = braco(g, -1, roupa, pele, o), bD = braco(g, 1, roupa, pele, o);
    g.userData = { cabeca: h, rosto: r, bE, bD, pernas, oculosSol: sol };
    return g;
  }

  // ---------- poses-molde: [ombro.x, ombro.y, ombro.z, cotovelo.x]
  const POSES = {
    parada: { bE: [0, 0, -0.1, 0], bD: [0, 0, 0.1, 0] },
    entregar: { bE: [0, 0, -0.1, 0], bD: [-1.35, 0, 0.05, -0.15] },
    aceno: { bE: [0, 0, -0.1, 0], bD: [0, 0, 2.6, -0.4] },
    celular: { bE: [0, 0, -0.1, 0], bD: [-0.9, -0.35, 0.1, -1.5] },
    susto: { bE: [-0.3, 0, -0.35, -2.3], bD: [-0.3, 0, 0.35, -2.3] },
    comemora: { bE: [0, 0, -2.5, -0.3], bD: [0, 0, 2.5, -0.3] },
    aponta: { bE: [0, 0, -0.1, 0], bD: [-1.45, 0, -0.25, 0] },
    maos_cintura: { bE: [0, 0, -0.55, -0.9], bD: [0, 0, 0.55, -0.9] },
    cruzados: { bE: [-0.5, 0.5, -0.1, -1.7], bD: [-0.45, -0.5, 0.1, -1.75] },
    pulso: { bE: [-0.9, 0.55, -0.05, -1.55], bD: [0, 0, 0.1, 0] }, // olha o relógio no pulso esquerdo
    borrifa: { bE: [-0.9, 0.55, -0.05, -1.55], bD: [-1.2, -0.5, 0.2, -0.9] }, // segura o frasco (mão D) apontado pro pulso E
    esfrega: { bE: [-0.75, 0.45, -0.05, -1.45], bD: [-0.75, -0.45, 0.05, -1.45] }, // pulsos juntos na frente do peito
    pescoco: { bE: [0, 0, -0.1, 0], bD: [-0.4, -0.2, 0.6, -2.3] }, // mão no pescoço
    segura: { bE: [0, 0, -0.1, 0], bD: [-0.95, -0.15, 0.05, -0.9] }, // mostra um objeto na mão D
  };
  function aplicarPose(p, nome, mistura = 1, base = "parada") {
    const A = POSES[base], B = POSES[nome];
    for (const k of ["bE", "bD"]) {
      const a = A[k], b = B[k], v = a.map((x, i) => x + (b[i] - x) * mistura), j = p.userData[k];
      j.ombro.rotation.set(v[0], v[1], v[2]); j.cot.rotation.set(v[3], 0, 0);
    }
  }
  function andar(p, fase, forca = 1) { const [e, d] = p.userData.pernas; e.rotation.x = Math.sin(fase) * 0.5 * forca; d.rotation.x = -Math.sin(fase) * 0.5 * forca;
    p.userData.bE.ombro.rotation.x = -Math.sin(fase) * 0.4 * forca; p.userData.bD.ombro.rotation.x = Math.sin(fase) * 0.4 * forca; }

  // expressões: feliz (padrão) · aberta (falando/surpresa) · susto · rindo (olhos fechados, boca aberta) · desconfiado (sobrancelha torta)
  function expr(p, nome = "feliz") {
    const r = p.userData.rosto, h = p.userData.cabeca; const fechado = nome === "rindo";
    r.olhos.visible = !fechado; r.fechados.visible = fechado;
    const aberta = ["aberta", "susto", "rindo"].includes(nome); r.boca.visible = !aberta; r.aberta.visible = aberta;
    (h.userData.sobr || []).forEach((s, i) => { s.rotation.z = nome === "desconfiado" ? (i ? -0.35 : 0.05) : nome === "susto" ? (i ? -0.25 : 0.25) : (i ? -0.06 : 0.06);
      s.position.y = nome === "susto" ? 0.11 : 0.085; });
  }
  return { pessoa, aplicarPose, andar, expr, POSES };
}
