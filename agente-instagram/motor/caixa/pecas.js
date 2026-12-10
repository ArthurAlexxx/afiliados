// Personagens low poly (facetados, como o modelo que o Arthur mandou em 10/12): pessoa articulada, poses-molde e expressões.
// Achadinhos 2R · Acessórios Masculinos. Uso: const P = criarPecas(THREE, { mesh, rbox });
export function criarPecas(THREE, { mesh, rbox }) {
  // ---------- low poly: desloca cada vértice por um ruído que depende só da posição (sem rachar as emendas) e deixa as faces chapadas
  const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  function lp(geo, amp = 0.01) {
    const g = geo.index ? geo.toNonIndexed() : geo; const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = [Math.round(x * 400), Math.round(y * 400), Math.round(z * 400)];
      p.setXYZ(i, x + (hash(...k) - 0.5) * amp, y + (hash(k[1], k[2], k[0]) - 0.5) * amp, z + (hash(k[2], k[0], k[1]) - 0.5) * amp);
    }
    g.computeVertexNormals(); return g;
  }
  const L = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r, flatShading: true });
  const bloco = (w, h, d, r, amp) => lp(rbox(w, h, d, r), amp);
  const bola = (r, det = 2, amp = 0.02) => lp(new THREE.IcosahedronGeometry(r, det), amp);
  const ink = L("#141414", 0.3), white = L("#FFFFFF", 0.3);

  // ---------- rosto: olhos de bolinha preta com brilho, sobrancelha grossa, nariz em pirâmide, boca (fechada ou aberta)
  function rosto(h, o) {
    const z = 0.212;
    const olhos = new THREE.Group(); h.add(olhos);
    const fechados = new THREE.Group(); fechados.visible = false; h.add(fechados);
    h.userData.sobr = [];
    for (const sx of [-1, 1]) {
      mesh(bola(0.032, 1, 0.002), ink, sx * 0.085, 0.03, z, olhos).scale.set(1, 1.2, 0.5);
      mesh(bola(0.01, 0, 0), white, sx * 0.085 + 0.01, 0.045, z + 0.014, olhos);
      const a = mesh(rbox(0.05, 0.012, 0.01, 0.004), ink, sx * 0.085, 0.025, z, fechados); a.rotation.z = sx * 0.15;
      const sb = mesh(bloco(0.085, 0.026, 0.03, 0.01, 0.004), L(o.sobrancelha || "#2A1A14", 0.9), sx * 0.09, 0.105, z, h); sb.rotation.z = -sx * 0.05; h.userData.sobr.push(sb);
    }
    const nariz = mesh(new THREE.ConeGeometry(0.034, 0.05, 4), L(o.nariz || "#7A3B3B", 0.6), 0, -0.035, z + 0.02, h); nariz.rotation.set(Math.PI / 2, Math.PI / 4, 0);
    const bz = o.barba ? 0.238 : 0.214;
    const boca = new THREE.Group(); boca.position.set(0, -0.12, bz); h.add(boca);
    mesh(rbox(0.07, 0.02, 0.01, 0.007), L("#3A1414", 0.6), 0, 0, 0, boca);
    const aberta = new THREE.Group(); aberta.position.set(0, -0.125, bz); aberta.visible = false; h.add(aberta);
    mesh(bola(0.045, 1, 0.003), L("#3A1414", 0.6), 0, 0, 0, aberta).scale.set(0.85, 1.25, 0.3);
    mesh(bola(0.024, 1, 0.002), L("#C46F74", 0.6), 0, -0.024, 0.008, aberta).scale.set(1.2, 0.7, 0.4);
    return { olhos, fechados, boca, aberta };
  }

  // ---------- cabelo
  function cabelo(h, o, cor) {
    const m = L(cor, 0.95);
    if (o.careca) { mesh(bola(0.215, 1, 0.01), L(cor, 0.95), 0, 0.06, -0.03, h).scale.set(1.02, 0.75, 1.0); return; } // cabelo raspado (sombra)
    if (o.afro) { mesh(bola(0.3, 3, 0.045), m, 0, 0.2, -0.06, h).scale.set(1.08, 0.98, 1.04); for (const sx of [-1, 1]) mesh(bola(0.12, 2, 0.03), m, sx * 0.2, 0.06, -0.08, h); return; }
    // curto: calota + nuca; topete opcional
    mesh(bola(0.24, 2, 0.02), m, 0, 0.15, -0.04, h).scale.set(1.0, 0.62, 1.02);
    mesh(bloco(0.44, 0.22, 0.1, 0.04, 0.015), m, 0, 0.04, -0.19, h);
    for (const sx of [-1, 1]) mesh(bloco(0.05, 0.12, 0.2, 0.02, 0.01), m, sx * 0.215, 0.1, -0.04, h);
    if (o.topete) { const t = mesh(bola(0.1, 1, 0.02), m, -0.04, 0.25, 0.1, h); t.scale.set(1.5, 0.6, 1.0); }
    if (o.longo) { mesh(bloco(0.46, 0.5, 0.12, 0.05, 0.02), m, 0, -0.1, -0.18, h); for (const sx of [-1, 1]) mesh(bloco(0.08, 0.42, 0.2, 0.03, 0.015), m, sx * 0.225, -0.08, -0.04, h);
      [[-0.12, 0.12], [0.0, 0.14], [0.12, 0.12]].forEach(([x, w]) => mesh(bloco(w, 0.08, 0.06, 0.02, 0.01), m, x, 0.17, 0.19, h)); }
  }

  // ---------- braço: manga curta (ou comprida/jaqueta), braço de pele, mão com polegar; relógio opcional no pulso esquerdo
  function braco(g, sx, o, pele) {
    const ombro = new THREE.Group(); ombro.position.set(sx * 0.23, 0.75, 0); g.add(ombro);
    const mangaCor = o.jaqueta || o.roupaCor;
    const longa = o.manga === "longa" || o.jaqueta;
    mesh(bloco(0.12, longa ? 0.22 : 0.12, 0.13, 0.03, 0.01), L(mangaCor, 0.9), sx * 0.01, longa ? -0.09 : -0.04, 0, ombro);
    if (!longa) mesh(bloco(0.08, 0.16, 0.085, 0.025, 0.008), pele, sx * 0.005, -0.12, 0, ombro);
    const cot = new THREE.Group(); cot.position.set(sx * 0.005, -0.2, 0); ombro.add(cot);
    mesh(bloco(longa ? 0.095 : 0.075, 0.17, longa ? 0.1 : 0.08, 0.025, 0.008), longa ? L(mangaCor, 0.9) : pele, 0, -0.085, 0, cot);
    const mao = new THREE.Group(); mao.position.set(0, -0.2, 0); cot.add(mao);
    mesh(bloco(0.085, 0.11, 0.06, 0.02, 0.008), pele, 0, -0.02, 0, mao);
    const pol = mesh(bloco(0.03, 0.06, 0.035, 0.012, 0.004), pele, -sx * 0.045, 0.0, 0.02, mao); pol.rotation.z = sx * 0.4;
    let relogio = null;
    if (o.relogio && sx === -1) { relogio = new THREE.Group(); relogio.position.set(0, -0.155, 0); cot.add(relogio);
      mesh(rbox(0.09, 0.03, 0.1, 0.01), L(o.relogio, 0.4), 0, 0, 0, relogio);
      mesh(rbox(0.05, 0.04, 0.06, 0.012), new THREE.MeshStandardMaterial({ color: "#D9AE4E", roughness: 0.3, metalness: 0.6 }), 0, 0, 0.045, relogio); }
    return { ombro, cot, mao, relogio };
  }

  // ---------- pessoa (adulto, ~1,3 de altura; o chão é y = 0)
  // opções: roupaCor, calca, sapato, sola, pele, cabelo (cor) + afro | curto (padrão) | longo | careca | topete, barba, bigode, sobrancelha,
  //         jaqueta (cor, mangas compridas), manga ("longa"), gola, botoes, relogio (cor da pulseira), oculos, oculosSol, vestido, cinto
  function pessoa(o) {
    const g = new THREE.Group();
    const pele = L(o.pele || "#F0A066", 0.75), corCab = o.cabelo || "#2E1C16";
    // pernas (giram no quadril) e tênis
    const pernas = [];
    for (const sx of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(sx * 0.085, 0.38, 0); g.add(p); pernas.push(p);
      mesh(bloco(0.13, 0.31, 0.14, 0.03, 0.012), L(o.calca || "#2E3A66", 0.9), 0, -0.15, 0, p);
      mesh(bloco(0.15, 0.08, 0.23, 0.03, 0.01), L(o.sapato || "#EDEDED", 0.6), 0, -0.325, 0.035, p);
      mesh(bloco(0.16, 0.03, 0.24, 0.01, 0.006), L(o.sola || "#D9D9D9", 0.6), 0, -0.36, 0.035, p);
    }
    // tronco: camiseta (ou vestido), quadril de jeans, cinto
    if (o.vestido) mesh(bloco(0.44, 0.5, 0.27, 0.05, 0.015), L(o.roupaCor, 0.9), 0, 0.53, 0, g);
    else { mesh(bloco(0.4, 0.12, 0.25, 0.04, 0.01), L(o.calca || "#2E3A66", 0.9), 0, 0.42, 0, g);
      mesh(bloco(0.42, 0.36, 0.26, 0.05, 0.015), L(o.roupaCor, 0.9), 0, 0.62, 0, g);
      if (o.cinto) mesh(rbox(0.41, 0.03, 0.255, 0.01), L(o.cinto, 0.5), 0, 0.455, 0, g); }
    if (o.jaqueta) for (const sx of [-1, 1]) mesh(bloco(0.14, 0.38, 0.27, 0.04, 0.012), L(o.jaqueta, 0.85), sx * 0.15, 0.62, 0.003, g);
    if (o.gola) for (const sx of [-1, 1]) { const c = mesh(rbox(0.1, 0.06, 0.02, 0.008), L(o.gola, 0.7), sx * 0.05, 0.775, 0.13, g); c.rotation.z = sx * 0.5; }
    if (o.botoes) for (const y of [0.72, 0.64, 0.56]) mesh(rbox(0.02, 0.02, 0.012, 0.006), L(o.botoes, 0.5), 0, y, 0.133, g);
    mesh(lp(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 6), 0.006), pele, 0, 0.82, 0, g);
    // cabeça
    const h = new THREE.Group(); h.position.set(0, 1.06, 0); g.add(h);
    mesh(bloco(0.42, 0.46, 0.42, 0.11, 0.012), pele, 0, 0, 0, h);
    for (const sx of [-1, 1]) mesh(bloco(0.05, 0.09, 0.07, 0.02, 0.006), pele, sx * 0.215, -0.01, -0.01, h);
    const r = rosto(h, o);
    cabelo(h, o, corCab);
    if (o.barba) { const bm = L(o.barba, 0.95);
      mesh(bloco(0.44, 0.17, 0.44, 0.08, 0.02), bm, 0, -0.15, 0.005, h); // queixo e mandíbula
      for (const sx of [-1, 1]) mesh(bloco(0.06, 0.2, 0.2, 0.02, 0.012), bm, sx * 0.2, -0.04, 0.02, h); // costeletas e bochechas
      mesh(bloco(0.2, 0.05, 0.04, 0.02, 0.008), bm, 0, -0.085, 0.215, h); // bigode
      mesh(bloco(0.05, 0.035, 0.02, 0.01, 0.004), pele, 0, -0.165, 0.236, h); } // a pele embaixo da boca
    else if (o.bigode) mesh(bloco(0.16, 0.04, 0.04, 0.015, 0.006), L(o.bigode, 0.9), 0, -0.085, 0.22, h);
    if (o.oculos) { for (const sx of [-1, 1]) { const f = mesh(new THREE.TorusGeometry(0.06, 0.011, 4, 6), L(o.oculos, 0.35), sx * 0.085, 0.03, 0.225, h); f.rotation.z = Math.PI / 6; }
      mesh(rbox(0.05, 0.014, 0.014, 0.005), L(o.oculos), 0, 0.04, 0.225, h); }
    const sol = new THREE.Group(); sol.visible = !!o.oculosSol; h.add(sol);
    for (const sx of [-1, 1]) mesh(rbox(0.13, 0.08, 0.02, 0.025), new THREE.MeshStandardMaterial({ color: "#14181F", roughness: 0.1 }), sx * 0.09, 0.035, 0.228, sol);
    mesh(rbox(0.36, 0.018, 0.02, 0.006), new THREE.MeshStandardMaterial({ color: "#D9AE4E", roughness: 0.3, metalness: 0.6 }), 0, 0.07, 0.228, sol);
    const bE = braco(g, -1, o, pele), bD = braco(g, 1, o, pele);
    g.userData = { cabeca: h, rosto: r, bE, bD, pernas, oculosSol: sol };
    return g;
  }

  // ---------- poses-molde: [ombro.x, ombro.y, ombro.z, cotovelo.x]
  const POSES = {
    parada: { bE: [0, 0, -0.12, 0], bD: [0, 0, 0.12, 0] },
    entregar: { bE: [0, 0, -0.12, 0], bD: [-1.35, 0, 0.05, -0.15] },
    aceno: { bE: [0, 0, -0.12, 0], bD: [0, 0, 2.6, -0.4] },
    celular: { bE: [0, 0, -0.12, 0], bD: [-0.9, -0.35, 0.1, -1.5] },
    susto: { bE: [-0.3, 0, -0.35, -2.3], bD: [-0.3, 0, 0.35, -2.3] },
    comemora: { bE: [0, 0, -2.5, -0.3], bD: [0, 0, 2.5, -0.3] },
    aponta: { bE: [0, 0, -0.12, 0], bD: [-1.45, 0, -0.25, 0] },
    maos_cintura: { bE: [0, 0, -0.55, -0.9], bD: [0, 0, 0.55, -0.9] },
    cruzados: { bE: [-0.5, 0.5, -0.1, -1.7], bD: [-0.45, -0.5, 0.1, -1.75] },
    pulso: { bE: [-0.9, 0.55, -0.05, -1.55], bD: [0, 0, 0.12, 0] }, // olha o relógio no pulso esquerdo
    borrifa: { bE: [-0.9, 0.55, -0.05, -1.55], bD: [-1.2, -0.5, 0.2, -0.9] }, // frasco na mão D apontado pro pulso E
    esfrega: { bE: [-0.75, 0.45, -0.05, -1.45], bD: [-0.75, -0.45, 0.05, -1.45] }, // pulsos juntos na frente do peito
    pescoco: { bE: [0, 0, -0.12, 0], bD: [-0.4, -0.2, 0.6, -2.3] },
    segura: { bE: [0, 0, -0.12, 0], bD: [-0.95, -0.15, 0.05, -0.9] },
    abre_bracos: { bE: [0, 0, -0.45, -0.15], bD: [0, 0, 0.45, -0.15] }, // "olha só!" (braços abertos, como no modelo)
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

  // expressões: feliz (padrão) · aberta (falando) · susto (boca aberta e sobrancelha alta, como no modelo) · rindo · desconfiado
  function expr(p, nome = "feliz") {
    const r = p.userData.rosto, h = p.userData.cabeca; const fechado = nome === "rindo";
    r.olhos.visible = !fechado; r.fechados.visible = fechado;
    const aberta = ["aberta", "susto", "rindo"].includes(nome); r.boca.visible = !aberta; r.aberta.visible = aberta;
    r.aberta.scale.setScalar(nome === "susto" ? 1.25 : 1);
    (h.userData.sobr || []).forEach((s, i) => { s.rotation.z = nome === "desconfiado" ? (i ? -0.3 : 0.05) : nome === "susto" ? (i ? -0.12 : 0.12) : (i ? -0.05 : 0.05);
      s.position.y = nome === "susto" ? 0.125 : 0.105; });
  }
  return { pessoa, aplicarPose, andar, expr, POSES, lp, L };
}
