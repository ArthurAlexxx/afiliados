// Biblioteca de peças em blocos (personagens, poses-molde, encaixes e objetos).
// Uso: const P = criarPecas(THREE, { M, mesh, rbox, tex });
export function criarPecas(THREE, { M, mesh, rbox, tex }) {
  const ink = M("#24161C", 0.35), white = M("#FFFFFF", 0.45), blush = M("#F6A3B4", 0.9), lip = M("#C9506A", 0.6);

  // ---------- rosto
  function rosto(h, o) {
    const s = o.s || 1, z = o.z, y0 = o.y || 0, w = o.w || 0.095;
    const olhos = new THREE.Group(); h.add(olhos);
    const fechados = new THREE.Group(); fechados.visible = false; h.add(fechados);
    for (const sx of [-1, 1]) {
      mesh(rbox(0.09 * s, 0.115 * s, 0.02, 0.03 * s), white, sx * w * s, y0, z, olhos);
      mesh(rbox(0.06 * s, 0.085 * s, 0.02, 0.022 * s), M(o.iris || "#3B2418", 0.4), sx * w * s + sx * 0.008 * s, y0 - 0.008 * s, z + 0.006, olhos);
      mesh(rbox(0.032 * s, 0.05 * s, 0.02, 0.012 * s), ink, sx * w * s + sx * 0.01 * s, y0 - 0.012 * s, z + 0.011, olhos);
      mesh(rbox(0.022 * s, 0.022 * s, 0.02, 0.008 * s), white, sx * w * s + sx * 0.022 * s, y0 + 0.018 * s, z + 0.016, olhos);
      // olho fechado (arquinho)
      const a = mesh(rbox(0.05 * s, 0.016 * s, 0.02, 0.006 * s), ink, sx * w * s - 0.017 * s, y0 - 0.006 * s, z, fechados); a.rotation.z = 0.35;
      const b = mesh(rbox(0.05 * s, 0.016 * s, 0.02, 0.006 * s), ink, sx * w * s + 0.017 * s, y0 - 0.006 * s, z, fechados); b.rotation.z = -0.35;
      if (o.sobrancelha) { const sb = mesh(rbox(0.075 * s, 0.02 * s, 0.02, 0.008 * s), M(o.sobrancelha, 0.8), sx * w * s, y0 + 0.095 * s, z, h); sb.rotation.z = -sx * 0.12; }
      mesh(rbox(0.07 * s, 0.035 * s, 0.012, 0.012 * s), blush, sx * (w + 0.065) * s, y0 - 0.085 * s, z - 0.002, h);
    }
    mesh(rbox(0.035 * s, 0.03 * s, 0.03, 0.01 * s), M(o.nariz || "#E09C7A", 0.7), 0, y0 - 0.06 * s, z + 0.008, h);
    // boca: sorriso em 3 blocos / boca aberta
    const boca = new THREE.Group(); boca.position.set(0, y0 - 0.115 * s, z); h.add(boca);
    mesh(rbox(0.04 * s, 0.016 * s, 0.015, 0.006 * s), lip, 0, -0.008 * s, 0, boca);
    for (const sx of [-1, 1]) { const c = mesh(rbox(0.03 * s, 0.016 * s, 0.015, 0.006 * s), lip, sx * 0.03 * s, 0, 0, boca); c.rotation.z = sx * 0.6; }
    const aberta = mesh(rbox(0.07 * s, 0.05 * s, 0.015, 0.02 * s), lip, 0, y0 - 0.12 * s, z, h); aberta.visible = false;
    return { olhos, fechados, boca, aberta };
  }

  // ---------- braço articulado (ombro → cotovelo → mão)
  function braco(g, sx, roupa, pele, manga = "longa") {
    const ombro = new THREE.Group(); ombro.position.set(sx * 0.255, 0.75, 0); g.add(ombro);
    mesh(rbox(0.12, 0.22, 0.13, 0.04), roupa, 0, -0.09, 0, ombro);
    const cot = new THREE.Group(); cot.position.set(0, -0.2, 0); ombro.add(cot);
    mesh(rbox(0.105, 0.17, 0.115, 0.035), manga === "longa" ? roupa : pele, 0, -0.08, 0, cot);
    if (manga === "longa") mesh(rbox(0.115, 0.03, 0.125, 0.012), M("#FFFFFF", 0.7), 0, -0.155, 0, cot);
    const mao = new THREE.Group(); mao.position.set(0, -0.2, 0); cot.add(mao);
    mesh(rbox(0.1, 0.09, 0.105, 0.035), pele, 0, 0, 0, mao);
    mesh(rbox(0.035, 0.05, 0.04, 0.014), pele, -sx * 0.045, 0.01, 0.04, mao);
    return { ombro, cot, mao };
  }

  // ---------- pessoa
  function pessoa(o) {
    const g = new THREE.Group();
    const pele = M(o.pele || "#EDB892", 0.72), roupa = o.roupa, cab = M(o.cabelo, 0.85);
    // pernas (giram no quadril) e sapatos
    const pernas = [];
    for (const sx of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(sx * 0.085, 0.37, 0); g.add(p); pernas.push(p);
      mesh(rbox(0.125, 0.28, 0.135, 0.035), M(o.calca, 0.8), 0, -0.14, 0, p);
      if (o.barra) mesh(rbox(0.135, 0.035, 0.145, 0.012), M(o.barra, 0.8), 0, -0.26, 0, p);
      mesh(rbox(0.14, 0.08, 0.21, 0.035), M(o.sapato || "#FFFFFF", 0.55), 0, -0.31, 0.03, p);
      mesh(rbox(0.145, 0.025, 0.215, 0.01), M(o.sola || "#F0708F", 0.6), 0, -0.345, 0.03, p);
    }
    // tronco
    if (o.vestido) { mesh(rbox(0.5, 0.26, 0.34, 0.06), roupa, 0, 0.43, 0, g); mesh(rbox(0.44, 0.24, 0.3, 0.06), roupa, 0, 0.64, 0, g); }
    else { mesh(rbox(0.44, 0.13, 0.3, 0.05), M(o.calca, 0.8), 0, 0.42, 0, g); mesh(rbox(0.44, 0.32, 0.3, 0.06), roupa, 0, 0.63, 0, g); }
    for (const sx of [-1, 1]) { const c = mesh(rbox(0.12, 0.08, 0.02, 0.01), M(o.gola || "#FFFFFF", 0.7), sx * 0.06, 0.765, 0.152, g); c.rotation.z = sx * 0.5; }
    if (o.botoes) for (const y of [0.68, 0.6, 0.52]) mesh(rbox(0.025, 0.025, 0.015, 0.008), M(o.botoes, 0.5), 0, y, 0.155, g);
    if (o.broche) mesh(rbox(0.05, 0.05, 0.02, 0.012), M(o.broche, 0.4), 0.12, 0.7, 0.155, g);
    if (o.gravida) { mesh(rbox(0.36, 0.3, 0.16, 0.08), roupa, 0, 0.52, 0.16, g); mesh(rbox(0.3, 0.24, 0.08, 0.07), roupa, 0, 0.52, 0.24, g); }
    mesh(rbox(0.14, 0.06, 0.13, 0.03), pele, 0, 0.8, 0, g);
    // cabeça
    const h = new THREE.Group(); h.position.set(0, 1.05, 0); g.add(h);
    mesh(rbox(0.48, 0.44, 0.42, 0.09), pele, 0, 0, 0, h);
    for (const sx of [-1, 1]) mesh(rbox(0.04, 0.08, 0.07, 0.02), pele, sx * 0.25, -0.02, 0, h);
    const r = rosto(h, { z: 0.212, y: -0.01, sobrancelha: o.sobrancelha || o.cabelo, iris: o.iris });
    // cabelo
    mesh(rbox(0.52, 0.1, 0.46, 0.04), cab, 0, 0.23, -0.01, h);
    mesh(rbox(0.52, o.longo ? 0.62 : 0.34, 0.1, 0.04), cab, 0, o.longo ? -0.06 : 0.08, -0.2, h);
    for (const sx of [-1, 1]) mesh(rbox(0.07, o.longo ? 0.56 : o.curto ? 0.12 : 0.2, 0.42, 0.03), cab, sx * 0.26, o.longo ? -0.06 : o.curto ? 0.16 : 0.12, -0.02, h);
    // franja em mechas
    (o.curto ? [[-0.12, 0.26, 0.06], [0.12, 0.24, 0.08]] : [[-0.15, 0.13, 0.11], [-0.03, 0.16, 0.09], [0.1, 0.12, 0.13], [0.19, 0.1, 0.07]]).forEach(([x, w, hh]) => mesh(rbox(w, hh, 0.06, 0.02), cab, x, 0.2 - hh / 2 + 0.02, 0.2, h));
    if (o.longo) for (const sx of [-1, 1]) mesh(rbox(0.1, 0.1, 0.08, 0.03), cab, sx * 0.22, -0.34, -0.12, h);
    if (o.coque) { mesh(rbox(0.2, 0.17, 0.2, 0.06), cab, 0, 0.36, -0.07, h); mesh(rbox(0.215, 0.04, 0.215, 0.015), M(o.tiara || "#F0708F", 0.6), 0, 0.29, -0.07, h);
      for (const sx of [-1, 1]) for (const y of [0.0, 0.1]) mesh(rbox(0.07, 0.07, 0.07, 0.025), cab, sx * 0.27, y, 0.08, h); }
    if (o.barba) { mesh(rbox(0.44, 0.1, 0.06, 0.03), M(o.barba, 0.9), 0, -0.17, 0.195, h); for (const sx of [-1, 1]) mesh(rbox(0.06, 0.2, 0.38, 0.02), M(o.barba, 0.9), sx * 0.235, -0.09, 0.0, h); }
    if (o.brilho) mesh(rbox(0.16, 0.02, 0.02, 0.008), M(o.brilho, 0.6), -0.1, 0.27, 0.19, h);
    if (o.oculos) { for (const sx of [-1, 1]) { const f = mesh(new THREE.TorusGeometry(0.085, 0.013, 6, 4), M(o.oculos, 0.35), sx * 0.095, -0.012, 0.23, h); f.rotation.z = Math.PI / 4; }
      mesh(rbox(0.05, 0.016, 0.016, 0.006), M(o.oculos), 0, 0.01, 0.23, h); }
    const bE = braco(g, -1, roupa, pele, o.manga), bD = braco(g, 1, roupa, pele, o.manga);
    g.userData = { cabeca: h, rosto: r, bE, bD, pernas };
    return g;
  }

  // ---------- poses-molde (valores das juntas)
  const POSES = {
    parada: { bE: [0, 0, -0.1, 0], bD: [0, 0, 0.1, 0] },
    colo: { bE: [-0.55, 0.25, -0.05, -1.25], bD: [-0.55, -0.25, 0.05, -1.25] },
    entregar: { bE: [0, 0, -0.1, 0], bD: [-1.35, 0, 0.05, -0.15] },
    aceno: { bE: [0, 0, -0.1, 0], bD: [0, 0, 2.6, -0.4] },
    celular: { bE: [0, 0, -0.1, 0], bD: [-0.9, -0.35, 0.1, -1.5] },
    susto: { bE: [-0.3, 0, -0.35, -2.3], bD: [-0.3, 0, 0.35, -2.3] },
    comemora: { bE: [0, 0, -2.5, -0.3], bD: [0, 0, 2.5, -0.3] },
    aponta: { bE: [0, 0, -0.1, 0], bD: [-1.45, 0, -0.25, 0] },
    barriga: { bE: [-0.45, 0, -0.05, -1.0], bD: [-0.45, 0, 0.05, -1.0] },
    maos_cintura: { bE: [0, 0, -0.55, -0.9], bD: [0, 0, 0.55, -0.9] },
  };
  // [ombro.x, ombro.y, ombro.z, cotovelo.x]
  function aplicarPose(p, nome, mistura = 1, base = "parada") {
    const A = POSES[base], B = POSES[nome];
    for (const k of ["bE", "bD"]) {
      const a = A[k], b = B[k], v = a.map((x, i) => x + (b[i] - x) * mistura), j = p.userData[k];
      j.ombro.rotation.set(v[0], v[1], v[2]); j.cot.rotation.set(v[3], 0, 0);
    }
  }
  function andar(p, fase, forca = 1) { const [e, d] = p.userData.pernas; e.rotation.x = Math.sin(fase) * 0.5 * forca; d.rotation.x = -Math.sin(fase) * 0.5 * forca;
    p.userData.bE.ombro.rotation.x = -Math.sin(fase) * 0.4 * forca; }

  // ---------- bebê deitado (molde "no colo"), com encaixe da naninha no peito
  function bebe(o = {}) {
    const g = new THREE.Group();
    const pele = M(o.pele || "#F0C09C", 0.72);
    const list = tex((c, w, h) => { for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? (o.cor2 || "#BFE3F2") : (o.cor1 || "#E3F4FB"); c.fillRect(i * w / 6, 0, w / 6, h); } }, 256, 256);
    const roupa = new THREE.MeshStandardMaterial({ map: list, roughness: 0.9 });
    mesh(rbox(0.27, 0.15, 0.19, 0.05), roupa, 0.07, 0, 0, g);
    for (const z of [-0.05, 0.05]) { mesh(rbox(0.13, 0.09, 0.08, 0.03), roupa, 0.25, -0.01, z, g); mesh(rbox(0.05, 0.08, 0.08, 0.025), M("#FFFFFF", 0.6), 0.325, -0.005, z, g); }
    const bracos = [];
    for (const z of [-0.1, 0.1]) { const a = new THREE.Group(); a.position.set(0.0, 0.05, z); g.add(a); bracos.push(a);
      mesh(rbox(0.06, 0.06, 0.12, 0.022), roupa, 0, 0.03, -Math.sign(z) * 0.04, a); mesh(rbox(0.055, 0.055, 0.055, 0.02), pele, 0, 0.05, -Math.sign(z) * 0.1, a); }
    const h = new THREE.Group(); h.position.set(-0.19, 0.03, 0); h.rotation.set(0, 0, Math.PI / 2); g.add(h);
    // cabeça com o rosto virado pra cima (+y do bebê = frente do rosto)
    mesh(rbox(0.25, 0.23, 0.23, 0.07), pele, 0, 0, 0, h);
    mesh(rbox(0.2, 0.045, 0.2, 0.02), M(o.cabelo || "#7A5440", 0.8), -0.02, 0.12, 0, h);
    mesh(rbox(0.045, 0.05, 0.045, 0.016), M(o.cabelo || "#7A5440", 0.8), 0.03, 0.15, 0.03, h);
    const face = new THREE.Group(); face.rotation.y = Math.PI / 2; h.add(face);
    const r = rosto(face, { z: 0.127, y: -0.005, s: 0.7, w: 0.1, iris: "#3B2418" });
    r.olhos.visible = false; r.fechados.visible = true;
    const encaixe = new THREE.Object3D(); encaixe.position.set(0.1, 0.08, 0); g.add(encaixe);
    g.userData = { rosto: r, bracos, encaixe, cabeca: h };
    return g;
  }

  // ---------- naninha (ursinho em blocos com paninho)
  function naninha(escala = 1) {
    const n = new THREE.Group(), u = new THREE.Group(); u.scale.setScalar(escala); n.add(u);
    const fur = M("#C8915E", 0.95), claro = M("#F3D8BC", 0.9), rosa = M("#F6A9BD", 0.9);
    const pano = tex((c, w, h) => { c.fillStyle = "#F9C3D2"; c.fillRect(0, 0, w, h); c.fillStyle = "#FFFFFF"; for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) c.fillRect(x * w / 6, y * h / 6, w / 6, h / 6); });
    const p = mesh(rbox(0.26, 0.022, 0.26, 0.01), new THREE.MeshStandardMaterial({ map: pano, roughness: 0.95 }), 0, 0.012, 0, u); p.rotation.y = Math.PI / 4;
    for (const [x, z] of [[0.18, 0], [-0.18, 0], [0, 0.18], [0, -0.18]]) mesh(rbox(0.035, 0.035, 0.035, 0.012), rosa, x, 0.02, z, u);
    mesh(rbox(0.12, 0.1, 0.09, 0.03), fur, 0, 0.07, 0, u);
    mesh(rbox(0.07, 0.05, 0.02, 0.015), claro, 0, 0.07, 0.046, u);
    for (const sx of [-1, 1]) mesh(rbox(0.04, 0.07, 0.05, 0.015), fur, sx * 0.075, 0.08, 0.01, u);
    const h = new THREE.Group(); h.position.set(0, 0.17, 0); u.add(h);
    mesh(rbox(0.15, 0.13, 0.12, 0.04), fur, 0, 0, 0, h);
    for (const sx of [-1, 1]) { mesh(rbox(0.05, 0.05, 0.035, 0.015), fur, sx * 0.06, 0.075, -0.01, h); mesh(rbox(0.028, 0.028, 0.012, 0.008), rosa, sx * 0.06, 0.075, 0.01, h); }
    mesh(rbox(0.065, 0.045, 0.03, 0.015), claro, 0, -0.025, 0.06, h);
    mesh(rbox(0.025, 0.016, 0.012, 0.006), ink, 0, -0.012, 0.078, h);
    for (const sx of [-1, 1]) { mesh(rbox(0.018, 0.024, 0.01, 0.006), ink, sx * 0.035, 0.015, 0.062, h); mesh(rbox(0.008, 0.008, 0.01, 0.003), white, sx * 0.035 + 0.004, 0.022, 0.067, h); }
    mesh(rbox(0.06, 0.03, 0.02, 0.01), M("#F0567A", 0.6), 0, -0.07, 0.04, h);
    return n;
  }

  // expressão: feliz (padrão) · aberta (surpresa/fala) · dormindo (olhos fechados) · susto (olhos abertos + boca aberta)
  function expr(p, nome = "feliz") {
    const r = p.userData.rosto; const fechado = nome === "dormindo" || nome === "rindo";
    r.olhos.visible = !fechado; r.fechados.visible = fechado;
    const aberta = nome === "aberta" || nome === "susto" || nome === "rindo"; r.boca.visible = !aberta; r.aberta.visible = aberta;
  }
  return { pessoa, bebe, naninha, aplicarPose, andar, expr, POSES };
}
