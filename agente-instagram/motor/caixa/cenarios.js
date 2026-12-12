// Os 4 cenários fixos dos Reels (Arthur, 10/12): quarto, sala, banheiro e closet. A chamada final acontece no closet.
// Cada cenário é montado UMA vez, com os móveis no lugar certo, e oferece "apoios" (tampo, prateleira, gaveta) onde as peças pousam.
// Física simples: poe() faz a peça pousar em cima do apoio pela caixa de contorno, confere se ela cabe e se não bate em outra
// peça; gaveta e armário são ocos (a peça guardada fica escondida com a gaveta fechada e sai junto quando ela abre).
// Uso na cena: const q = K.cenario("quarto"); K.poe(O.perfume(...), q.apoios.comoda, { x: 0.2 });
export function criarCenarios({ THREE, MOD, mesh, sala, naParede, g3, ouroM, M, avisar }) {
  const F = MOD.F, V3 = THREE.Vector3;
  // tábua de cantos chanfrados (o padrão low poly dos móveis)
  const tabua = (w, h, d, b = 0.012) => MOD.ext(MOD.chanf(w - 2 * b, h - 2 * b, Math.min(w, h, 0.08) * 0.25), d - 2 * b, b);
  const peca = (p, w, h, d, mat, x, y, z, b) => mesh(tabua(w, h, d, b), mat, x, y, z, p);
  const MAD = { nogueira: F("#5A3E2B", 0.65), escura: F("#3E2A1E", 0.7), clara: F("#8A6446", 0.65), interno: F("#2E2019", 0.9) };
  const LACA = F("#1E2129", 0.45), LACA2 = F("#2A2F38", 0.5), OURO = ouroM, BRANCO = F("#ECE7DF", 0.6), TECIDO = (c) => F(c, 0.95);

  // ---------- apoio: superfície retangular (no espaço do pai) onde as peças pousam
  function apoio(nome, pai, x, y, z, w, d, h = 1.0) { return { nome, pai, x, y, z, w, d, h, itens: [] }; }

  // ---------- gaveteiro com gavetas ocas de verdade (corpo, divisórias, gaveta com fundo e 4 paredes)
  // devolve o grupo com userData.gavetas[i] = { g (grupo que desliza em z), abre(t, quanto, dur), apoio (o fundo de dentro) }
  function gaveteiro(p, x, z, w, h, d, n, { ry = 0, mad = MAD.nogueira, puxador = OURO, pes = 0.06 } = {}) {
    const g = g3(p, x, 0, z, ry), e = 0.022, hh = (h - pes - e * (n + 1)) / n;
    peca(g, w, e, d, mad, 0, h - e / 2, 0); peca(g, w, e, d, mad, 0, pes + e / 2, 0);
    for (const sx of [-1, 1]) peca(g, e, h - pes, d, mad, sx * (w / 2 - e / 2), pes + (h - pes) / 2, 0);
    peca(g, w - 2 * e, h - pes, e, MAD.interno, 0, pes + (h - pes) / 2, -d / 2 + e / 2);
    for (let i = 1; i < n; i++) peca(g, w - 2 * e, e * 0.6, d - e, MAD.interno, 0, pes + e + i * (hh + e) - e / 2, 0);
    if (pes > 0) for (const sx of [-1, 1]) for (const sz of [-1, 1]) peca(g, 0.05, pes, 0.05, LACA, sx * (w / 2 - 0.05), pes / 2, sz * (d / 2 - 0.05));
    const gavetas = [];
    for (let i = 0; i < n; i++) {
      const y0 = pes + e + i * (hh + e), gv = g3(g, 0, y0, 0), wi = w - 2 * e - 0.012, di = d - e - 0.02, hi = hh * 0.78;
      peca(gv, wi + 0.008, hh - 0.008, 0.026, mad, 0, hh / 2, d / 2 - 0.013, 0.008);
      peca(gv, wi * 0.28, 0.022, 0.02, puxador, 0, hh / 2, d / 2 + 0.012, 0.004);
      peca(gv, wi, 0.012, di, MAD.interno, 0, 0.006, 0);
      for (const sx of [-1, 1]) peca(gv, 0.012, hi, di, MAD.interno, sx * (wi / 2 - 0.006), hi / 2, 0);
      peca(gv, wi, hi, 0.012, MAD.interno, 0, hi / 2, -di / 2 + 0.006);
      const ap = apoio(`gaveta ${i + 1}`, gv, 0, 0.012, -0.01, wi - 0.03, di - 0.04, hh - 0.03);
      const gav = { g: gv, apoio: ap, abre: null };
      gavetas.push(gav);
    }
    g.userData = { gavetas, topo: apoio("tampo", g, 0, h, 0, w - 0.04, d - 0.04, 1.2) };
    return g;
  }

  // ---------- peças de parede e decoração caprichadas
  function quadro(p, x, y, esq, cores = ["#C9A24A", "#7A4E2E", "#2E4A6B"], w = 0.6, h = 0.75) {
    const g = naParede(g3(p), x, y, esq); peca(g, w, h, 0.04, LACA, 0, 0, 0); mesh(new THREE.PlaneGeometry(w - 0.1, h - 0.1), F("#EDE6D8", 0.9), 0, 0, 0.021, g).castShadow = false;
    cores.forEach((c, i) => { const m = mesh(new THREE.PlaneGeometry((w - 0.2) / cores.length * 0.9, (h - 0.3) * (0.5 + 0.5 * ((i * 37) % 10) / 10)), F(c, 0.8), -((w - 0.2) / 2) + (i + 0.5) * (w - 0.2) / cores.length, -0.05, 0.023, g); m.castShadow = false; });
    return g;
  }
  function espelho(p, x, y, esq, w, h, luz = false) {
    const g = naParede(g3(p), x, y, esq); peca(g, w + 0.06, h + 0.06, 0.04, OURO, 0, 0, 0, 0.008);
    mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: "#B9C6D3", roughness: 0.04, metalness: 0.75 }), 0, 0, 0.022, g).castShadow = false;
    if (luz) { mesh(new THREE.BoxGeometry(w * 0.8, 0.03, 0.03), new THREE.MeshStandardMaterial({ color: "#FFF4DA", emissive: "#FFE3A8", emissiveIntensity: 1.2 }), 0, h / 2 + 0.07, 0.04, g);
      const l = new THREE.PointLight("#FFE3A8", 1.2, 2.2); l.position.set(0, h / 2, 0.4); g.add(l); }
    return g;
  }
  function janela(p, x, y, esq, w = 1.0, h = 0.95) {
    const g = naParede(g3(p), x, y, esq); peca(g, w, h, 0.05, LACA2, 0, 0, 0);
    mesh(new THREE.PlaneGeometry(w - 0.1, h - 0.1), new THREE.MeshStandardMaterial({ color: "#6E8FBF", emissive: "#2A4A7A", emissiveIntensity: 0.55, roughness: 0.3 }), 0, 0, 0.026, g).castShadow = false;
    mesh(new THREE.BoxGeometry(0.025, h - 0.1, 0.02), LACA2, 0, 0, 0.03, g); mesh(new THREE.BoxGeometry(w - 0.1, 0.025, 0.02), LACA2, 0, 0.05, 0.03, g);
    mesh(new THREE.BoxGeometry(w + 0.5, 0.025, 0.025), OURO, 0, h / 2 + 0.1, 0.12, g);
    for (const sx of [-1, 1]) { const c = mesh(MOD.prisma(0.07, 0.11, h + 0.28, 6), TECIDO("#C9B79A"), sx * (w / 2 + 0.12), -0.04, 0.12, g); c.scale.z = 0.45; }
    return g;
  }
  function tapete(p, x, z, w, d, cor = "#5A4636", borda = "#C9A24A") { const g = g3(p, x, 0, z); peca(g, w, 0.016, d, TECIDO(borda), 0, 0.008, 0, 0.004).rotation.x = 0;
    peca(g, w - 0.08, 0.02, d - 0.08, TECIDO(cor), 0, 0.011, 0, 0.004); return g; }
  function planta(p, x, z, s = 1) { const g = g3(p, x, 0, z); g.scale.setScalar(s); mesh(MOD.prisma(0.13, 0.1, 0.3, 8), LACA, 0, 0.15, 0, g); mesh(MOD.prisma(0.135, 0.135, 0.02, 8), OURO, 0, 0.3, 0, g);
    const folha = F("#4E7A52", 0.8), folha2 = F("#3F6A45", 0.8);
    for (let i = 0; i < 7; i++) { const a = i * 2.4, f = mesh(new THREE.ConeGeometry(0.06, 0.42, 4), i % 2 ? folha : folha2, Math.cos(a) * 0.05, 0.5, Math.sin(a) * 0.05, g); f.rotation.set(Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45); f.scale.z = 0.35; }
    return g; }
  function luminariaMesa(p, x, y, z) { const g = g3(p, x, y, z); mesh(MOD.prisma(0.06, 0.07, 0.02, 8), OURO, 0, 0.01, 0, g); mesh(MOD.prisma(0.008, 0.008, 0.2, 6), OURO, 0, 0.11, 0, g);
    mesh(MOD.prisma(0.07, 0.1, 0.11, 8), new THREE.MeshStandardMaterial({ color: "#F2E6CE", emissive: "#FFD98A", emissiveIntensity: 0.5, flatShading: true }), 0, 0.25, 0, g);
    const l = new THREE.PointLight("#FFD9A0", 0.9, 1.8); l.position.set(0, 0.24, 0); g.add(l); return g; }
  function luminariaPiso(p, x, z) { const g = g3(p, x, 0, z); mesh(MOD.prisma(0.12, 0.14, 0.03, 8), LACA, 0, 0.015, 0, g); mesh(MOD.prisma(0.012, 0.012, 1.45, 6), OURO, 0, 0.74, 0, g);
    mesh(MOD.prisma(0.12, 0.17, 0.2, 8), new THREE.MeshStandardMaterial({ color: "#F2E6CE", emissive: "#FFD98A", emissiveIntensity: 0.45, flatShading: true }), 0, 1.5, 0, g);
    const l = new THREE.PointLight("#FFD9A0", 1.0, 2.5); l.position.set(0, 1.45, 0); g.add(l); return g; }
  function relogioParede(p, x, y, esq) { const g = naParede(g3(p), x, y, esq); const r = mesh(MOD.prisma(0.2, 0.2, 0.04, 12).rotateX(Math.PI / 2), OURO, 0, 0, 0.02, g);
    mesh(MOD.prisma(0.175, 0.175, 0.01, 12).rotateX(Math.PI / 2), F("#1E2129", 0.5), 0, 0, 0.042, g);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; mesh(new THREE.BoxGeometry(0.012, i % 3 ? 0.025 : 0.04, 0.006), OURO, Math.sin(a) * 0.145, Math.cos(a) * 0.145, 0.05, g).rotation.z = -a; }
    const ph = g3(g, 0, 0, 0.055), pm = g3(g, 0, 0, 0.06); mesh(new THREE.BoxGeometry(0.016, 0.09, 0.005), OURO, 0, 0.04, 0, ph); mesh(new THREE.BoxGeometry(0.011, 0.13, 0.005), OURO, 0, 0.06, 0, pm);
    g.userData.hora = (hh, mm) => { pm.rotation.z = -(mm / 60) * Math.PI * 2; ph.rotation.z = -((hh % 12) / 12 + mm / 720) * Math.PI * 2; }; g.userData.hora(10, 10); return g; }
  function cabide(p, x, y, z, cor) { const g = g3(p, x, y, z); mesh(new THREE.TorusGeometry(0.025, 0.006, 4, 8, Math.PI * 1.4), OURO, 0, 0.012, 0, g); mesh(new THREE.BoxGeometry(0.3, 0.016, 0.016), MAD.clara, 0, -0.03, 0, g);
    const c = mesh(tabua(0.3, 0.42, 0.06, 0.01), F(cor, 0.9), 0, -0.25, 0, g); for (const sx of [-1, 1]) { const m = mesh(tabua(0.08, 0.2, 0.055, 0.01), F(cor, 0.9), sx * 0.18, -0.13, 0, g); m.rotation.z = sx * 0.25; }
    mesh(tabua(0.1, 0.05, 0.065, 0.008), F("#F2EEE6", 0.8), 0, -0.065, 0.004, g); return g; }
  function dobrada(p, x, y, z, cor) { const g = g3(p, x, y, z); peca(g, 0.3, 0.055, 0.24, F(cor, 0.9), 0, 0.028, 0, 0.01); peca(g, 0.28, 0.01, 0.1, F(cor, 0.75), 0, 0.058, 0.06, 0.003); return g; }

  // ---------- os 4 cenários
  const prontos = {};
  const MONTA = {
    // QUARTO: cama de casal com cabeceira estofada, criado-mudo com luminária, cômoda de 3 gavetas ocas, espelho, janela com cortina,
    // relógio de parede, quadro, tapete e planta. Espaço livre do personagem: x 0…1, z 0…1.
    quarto() {
      const s = sala("quarto", { piso: "nogueira", parede: "marinho" });
      tapete(s, 0.35, 0.4, 1.7, 1.25);
      const cama = g3(s, -0.78, 0, -0.55);
      peca(cama, 1.3, 0.26, 1.9, MAD.escura, 0, 0.17, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) peca(cama, 0.06, 0.06, 0.06, LACA, sx * 0.58, 0.03, sz * 0.88);
      peca(cama, 1.24, 0.16, 1.84, BRANCO, 0, 0.38, 0); peca(cama, 1.28, 0.06, 1.18, TECIDO("#2E3F5E"), 0, 0.48, 0.34, 0.02); peca(cama, 1.28, 0.05, 0.16, TECIDO("#C9A24A"), 0, 0.5, -0.2, 0.015);
      for (const sx of [-1, 1]) { const tr = peca(cama, 0.52, 0.12, 0.28, F("#F2EEE6", 0.9), sx * 0.3, 0.52, -0.72, 0.04); tr.rotation.x = -0.25; }
      peca(cama, 1.4, 0.9, 0.12, TECIDO("#3A4D6A"), 0, 0.62, -0.98, 0.03); for (let i = 0; i < 4; i++) peca(cama, 0.3, 0.7, 0.03, TECIDO("#33445E"), -0.48 + i * 0.32, 0.64, -0.915, 0.012);
      const criado = gaveteiro(s, 0.12, -1.35, 0.42, 0.5, 0.4, 1, { mad: MAD.escura });
      luminariaMesa(s, 0.12, 0.5, -1.4);
      const comoda = gaveteiro(s, 1.0, -1.33, 1.0, 0.8, 0.46, 3);
      espelho(s, 1.0, 1.45, false, 0.62, 0.66);
      janela(s, 0.75, 1.55, true); quadro(s, -0.78, 1.7, false, ["#C9A24A", "#7A4E2E", "#2E4A6B"], 0.7, 0.42);
      const relogio = relogioParede(s, -0.5, 1.8, true);
      planta(s, 1.38, -0.55, 1.1);
      return { sala: s, moveis: { cama, criado, comoda, relogio }, apoios: { comoda: comoda.userData.topo, criado: { ...criado.userData.topo, x: 0.0, w: 0.16 }, gaveta1: comoda.userData.gavetas[0].apoio,
        gaveta2: comoda.userData.gavetas[1].apoio, gaveta3: comoda.userData.gavetas[2].apoio, cama: apoio("cama", cama, 0, 0.51, 0.35, 1.1, 1.0) }, livre: [0.5, 0.5] };
    },
    // SALA: sofá de 3 lugares com almofadas, mesa de centro, mesa lateral com luminária, poltrona, estante, rack com TV na parede esquerda,
    // luminária de piso, quadros e planta. Espaço livre: x 0…1, z 0…1.
    sala() {
      const s = sala("sala", { piso: "carvalho", parede: "musgo" });
      tapete(s, -0.15, -0.35, 2.0, 1.4, "#3A4150", "#C9A24A");
      const sofa = g3(s, -0.25, 0, -1.18);
      peca(sofa, 1.8, 0.24, 0.7, F("#6B4A33", 0.6), 0, 0.2, 0); for (let i = 0; i < 3; i++) peca(sofa, 0.56, 0.14, 0.6, F("#7A5538", 0.6), -0.58 + i * 0.58, 0.38, 0.04, 0.04);
      peca(sofa, 1.8, 0.48, 0.2, F("#5A3D29", 0.6), 0, 0.5, -0.27); for (const sx of [-1, 1]) peca(sofa, 0.16, 0.5, 0.7, F("#5A3D29", 0.6), sx * 0.9, 0.33, 0);
      for (const [x, c] of [[-0.55, "#C9A24A"], [0.5, "#2E3F5E"]]) { const a = peca(sofa, 0.32, 0.3, 0.1, TECIDO(c), x, 0.6, -0.12, 0.03); a.rotation.set(-0.2, 0, x > 0 ? -0.1 : 0.1); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) peca(sofa, 0.05, 0.08, 0.05, OURO, sx * 0.86, 0.04, sz * 0.28);
      const centro = g3(s, -0.25, 0, -0.35); peca(centro, 1.0, 0.05, 0.55, MAD.nogueira, 0, 0.4, 0); peca(centro, 0.94, 0.03, 0.49, MAD.escura, 0, 0.14, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) peca(centro, 0.04, 0.4, 0.04, OURO, sx * 0.46, 0.2, sz * 0.23);
      const lateral = g3(s, 0.95, 0, -1.3); mesh(MOD.prisma(0.22, 0.22, 0.04, 8), MAD.nogueira, 0, 0.56, 0, lateral); mesh(MOD.prisma(0.02, 0.02, 0.55, 6), OURO, 0, 0.28, 0, lateral); mesh(MOD.prisma(0.14, 0.16, 0.02, 8), OURO, 0, 0.01, 0, lateral);
      luminariaMesa(s, 0.95, 0.58, -1.33);
      const polt = g3(s, -1.15, 0, 0.45, Math.PI / 2); peca(polt, 0.7, 0.3, 0.64, F("#7A4E2E", 0.55), 0, 0.25, 0); peca(polt, 0.7, 0.6, 0.16, F("#7A4E2E", 0.55), 0, 0.62, -0.25);
      for (const sx of [-1, 1]) { peca(polt, 0.13, 0.4, 0.64, F("#6A4227", 0.55), sx * 0.33, 0.4, 0); for (const sz of [-1, 1]) peca(polt, 0.04, 0.1, 0.04, OURO, sx * 0.3, 0.05, sz * 0.26); }
      const rack = g3(s, -1.38, 0, -0.35, Math.PI / 2); peca(rack, 1.3, 0.42, 0.4, LACA, 0, 0.27, 0); for (const sx of [-1, 1]) peca(rack, 0.05, 0.06, 0.05, OURO, sx * 0.58, 0.03, 0);
      for (let i = 0; i < 3; i++) peca(rack, 0.4, 0.34, 0.02, LACA2, -0.42 + i * 0.42, 0.27, 0.205, 0.006);
      const tv = naParede(g3(s), -0.35, 1.2, true); peca(tv, 1.2, 0.7, 0.05, F("#111318", 0.3), 0, 0, 0.04);
      mesh(new THREE.PlaneGeometry(1.12, 0.62), new THREE.MeshStandardMaterial({ color: "#1C2A3E", emissive: "#24406A", emissiveIntensity: 0.5, roughness: 0.2 }), 0, 0, 0.066, tv).castShadow = false;
      const estante = naParede(g3(s), 0.85, 0, false); estante.position.z += 0.16;
      for (const y of [1.1, 1.45, 1.8]) { peca(estante, 0.9, 0.03, 0.3, MAD.nogueira, 0, y, 0); }
      for (const sx of [-1, 1]) peca(estante, 0.03, 0.8, 0.3, OURO, sx * 0.45, 1.45, 0, 0.006);
      [["#7A2E3A", 0.12], ["#2E3F5E", 0.14], ["#C9A24A", 0.1], ["#3F4D3A", 0.13]].forEach(([c, h], i) => peca(estante, 0.05, h * 1.5, 0.2, F(c, 0.8), -0.36 + i * 0.06, 1.115 + h * 0.75, 0, 0.005));
      luminariaPiso(s, -1.35, 1.15); planta(s, 1.38, -0.45, 1.2);
      quadro(s, -0.6, 1.6, false, ["#C9A24A", "#2E4A6B"], 0.55, 0.7); quadro(s, 0.05, 1.6, false, ["#7A4E2E", "#ECE7DF"], 0.55, 0.7);
      return { sala: s, moveis: { sofa, centro, rack, tv, estante }, apoios: { centro: apoio("mesa de centro", centro, 0, 0.425, 0, 0.92, 0.47), lateral: apoio("mesa lateral", lateral, 0, 0.58, 0, 0.26, 0.26),
        rack: apoio("rack", rack, 0, 0.48, 0, 1.2, 0.34), estante1: apoio("estante", estante, 0.12, 1.115, 0, 0.5, 0.26, 0.32), estante2: apoio("estante", estante, 0, 1.465, 0, 0.84, 0.26, 0.32),
        sofa: apoio("sofá", sofa, 0, 0.45, 0.05, 1.6, 0.5) }, livre: [0.45, 0.45] };
    },
    // BANHEIRO: bancada suspensa com cuba e 2 gavetas ocas, espelho com luz, nicho com toalhas, box de vidro com chuveiro,
    // toalheiro dourado, tapete e planta. Espaço livre: x 0…1, z -0,2…1.
    banheiro() {
      const s = sala("banheiro", { piso: "marmore", parede: "grafite" });
      const banc = gaveteiro(s, -0.45, -1.33, 1.2, 0.5, 0.48, 2, { mad: LACA, pes: 0.0 }); banc.position.y = 0.36;
      peca(banc, 1.26, 0.05, 0.52, F("#ECE9E4", 0.25), 0, 0.525, 0, 0.01);
      const cuba = mesh(MOD.prisma(0.2, 0.17, 0.09, 8), F("#F4F2EE", 0.2), -0.22, 0.585, 0.02, banc); cuba.scale.z = 0.75;
      mesh(MOD.prisma(0.17, 0.15, 0.02, 8), F("#C9D3DC", 0.15, 0.3), -0.22, 0.625, 0.02, banc).scale.z = 0.7;
      const tor = g3(banc, -0.22, 0.55, -0.18); mesh(MOD.prisma(0.018, 0.018, 0.22, 8), OURO, 0, 0.11, 0, tor); const bico = mesh(MOD.prisma(0.014, 0.014, 0.12, 8), OURO, 0, 0.21, 0.05, tor); bico.rotation.x = Math.PI / 2;
      espelho(s, -0.45, 1.5, false, 0.9, 0.75, true);
      const nicho = naParede(g3(s), 0.75, 1.3, false); nicho.position.z += 0.13; peca(nicho, 0.6, 0.62, 0.26, F("#2C3038", 0.5), 0, 0, 0); peca(nicho, 0.56, 0.02, 0.24, OURO, 0, 0.0, 0.01);
      dobrada(nicho, -0.12, 0.012, 0.0, "#ECE7DF"); dobrada(nicho, 0.15, 0.012, 0.0, "#2E3F5E"); dobrada(nicho, -0.12, 0.067, 0.0, "#ECE7DF");
      const box = g3(s, -1.05, 0, 0.55); peca(box, 1.0, 0.06, 1.0, F("#ECE9E4", 0.3), 0, 0.03, 0); mesh(new THREE.BoxGeometry(0.02, 1.9, 1.0), new THREE.MeshStandardMaterial({ color: "#CFE3F2", transparent: true, opacity: 0.18, roughness: 0.05 }), 0.5, 1.0, 0, box).castShadow = false;
      peca(box, 0.025, 1.9, 0.025, OURO, 0.5, 1.0, 0.5, 0.005); const ch = g3(box, -0.45, 1.85, 0); mesh(MOD.prisma(0.012, 0.012, 0.25, 6).rotateZ(Math.PI / 2), OURO, 0.1, 0, 0, ch); mesh(MOD.prisma(0.09, 0.09, 0.02, 8), OURO, 0.22, -0.02, 0, ch);
      const toalheiro = naParede(g3(s), 1.25, 1.1, false); mesh(MOD.prisma(0.012, 0.012, 0.5, 6).rotateZ(Math.PI / 2), OURO, 0, 0, 0.06, toalheiro); peca(toalheiro, 0.4, 0.5, 0.04, F("#C9A24A", 0.95), 0, -0.22, 0.07, 0.008);
      tapete(s, 0.3, -0.55, 0.8, 0.5, "#ECE7DF", "#2E3F5E"); planta(s, 1.38, -1.3, 0.9);
      return { sala: s, moveis: { bancada: banc, box }, apoios: { bancada: apoio("bancada", banc, 0.25, 0.55, -0.02, 0.62, 0.42, 1.0), gaveta1: banc.userData.gavetas[0].apoio, gaveta2: banc.userData.gavetas[1].apoio,
        nicho: apoio("nicho", nicho, 0.15, 0.067, 0, 0.18, 0.2, 0.25) }, livre: [0.45, 0.25] };
    },
    // CLOSET (e chamada final): armário aberto com cabides, módulo de prateleiras com tênis e bonés, painel iluminado com a logo do grupo,
    // ilha de vitrine com tampo de vidro (relógios), gaveteiro de 4 gavetas ocas, espelho de corpo, banqueta e tapete. Espaço livre: x 0…1, z 0,2…1.
    closet() {
      const s = sala("closet", { piso: "carvalho", parede: "marinho" });
      tapete(s, 0.3, 0.45, 1.7, 1.2, "#2B2A28", "#B5581F");
      const arm = g3(s, -0.6, 0, -1.33); peca(arm, 1.8, 2.2, 0.04, MAD.escura, 0, 1.1, -0.2); peca(arm, 1.8, 0.05, 0.44, MAD.nogueira, 0, 2.18, 0); peca(arm, 1.8, 0.06, 0.44, MAD.nogueira, 0, 0.03, 0);
      for (const x of [-0.9, -0.1, 0.9]) peca(arm, 0.04, 2.2, 0.44, MAD.nogueira, x, 1.1, 0);
      mesh(MOD.prisma(0.012, 0.012, 0.78, 6).rotateZ(Math.PI / 2), OURO, -0.5, 1.85, 0, arm);
      ["#ECE7DF", "#24324A", "#7A4E2E", "#3F4D3A", "#1E2129"].forEach((c, i) => { const cb = cabide(arm, -0.8 + i * 0.15, 1.85, 0, c); cb.rotation.y = Math.PI / 2 - 0.2; cb.scale.setScalar(0.9); });
      const prats = [0.45, 0.85, 1.25, 1.65].map((y) => { peca(arm, 0.96, 0.03, 0.4, MAD.nogueira, 0.4, y, 0); return apoio("prateleira", arm, 0.4, y + 0.015, 0.02, 0.9, 0.34, 0.37); });
      dobrada(arm, -0.5, 0.06, 0.02, "#24324A"); dobrada(arm, -0.5, 0.115, 0.02, "#ECE7DF"); dobrada(arm, -0.5, 0.17, 0.02, "#7A4E2E");
      const painel = naParede(g3(s), -0.2, 1.4, true); peca(painel, 1.3, 1.3, 0.06, LACA, 0, 0, 0.03); peca(painel, 1.36, 1.36, 0.04, F("#B5581F", 0.5), 0, 0, 0.0, 0.008);
      const img = document.getElementById("logoimg"), lt = new THREE.Texture(img); lt.colorSpace = THREE.SRGBColorSpace; const lp = () => { if (img.complete && img.naturalWidth && !lt.userData.ok) { lt.needsUpdate = true; lt.userData.ok = true; } };
      mesh(new THREE.PlaneGeometry(1.16, 1.16), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.8, emissive: "#FFFFFF", emissiveMap: lt, emissiveIntensity: 0.12 }), 0, 0, 0.062, painel).castShadow = false;
      const spot = new THREE.SpotLight("#FFE6B0", 5, 3.5, 0.5, 0.6); spot.position.set(-0.9, 2.5, -0.2); const alvoL = new THREE.Object3D(); alvoL.position.set(-1.6, 1.4, -0.2); s.add(alvoL); spot.target = alvoL; s.add(spot);
      const ilha = g3(s, -0.55, 0, 0.35); peca(ilha, 0.9, 0.7, 0.5, LACA, 0, 0.35, 0); peca(ilha, 0.94, 0.03, 0.54, OURO, 0, 0.715, 0, 0.006); peca(ilha, 0.86, 0.02, 0.46, F("#2C3038", 0.4), 0, 0.735, 0);
      mesh(new THREE.BoxGeometry(0.9, 0.26, 0.5), new THREE.MeshStandardMaterial({ color: "#CFE3F2", transparent: true, opacity: 0.16, roughness: 0.05 }), 0, 0.875, 0, ilha).castShadow = false;
      const gav = gaveteiro(s, 1.05, -1.3, 0.7, 0.95, 0.46, 4, { mad: LACA, puxador: OURO });
      espelho(s, 1.25, 1.35, false, 0.4, 1.3);
      const banq = g3(s, 1.25, 0, 0.1); mesh(MOD.prisma(0.2, 0.2, 0.1, 8), TECIDO("#B5581F"), 0, 0.42, 0, banq); mesh(MOD.prisma(0.17, 0.12, 0.36, 8), LACA, 0, 0.18, 0, banq);
      const holo = [-0.8, 0.0].map((x) => { const l = new THREE.SpotLight("#FFE6B0", 3, 3.2, 0.45, 0.5); l.position.set(x, 2.5, -1.0); const a = new THREE.Object3D(); a.position.set(x, 0.8, -1.33); s.add(a); l.target = a; s.add(l); return l; });
      return { sala: s, moveis: { armario: arm, painel, ilha, gaveteiro: gav }, atualiza: lp, apoios: { prat1: prats[0], prat2: prats[1], prat3: prats[2], prat4: prats[3],
        vitrine: apoio("vitrine", ilha, 0, 0.745, 0, 0.82, 0.42, 0.24), gaveteiro: gav.userData.topo, gaveta1: gav.userData.gavetas[0].apoio, gaveta2: gav.userData.gavetas[1].apoio,
        gaveta3: gav.userData.gavetas[2].apoio, gaveta4: gav.userData.gavetas[3].apoio }, livre: [0.45, 0.55], gavetas: gav.userData.gavetas };
    },
  };
  function cenario(nome) { if (!MONTA[nome]) throw new Error(`cenário "${nome}" não existe: use quarto, sala, banheiro ou closet`); return prontos[nome] || (prontos[nome] = MONTA[nome]()); }

  // ---------- física: pousa a peça no apoio (em cima, sem atravessar nada) e confere se cabe
  const caixaMundo = (o) => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o, true); };
  function poe(obj, ap, { x = 0, z = 0, ry = null } = {}) {
    ap.pai.add(obj); obj.position.set(ap.x + x, ap.y, ap.z + z); if (ry != null) obj.rotation.y = ry;
    ap.pai.updateMatrixWorld(true);
    let b = caixaMundo(obj); const chao = ap.pai.localToWorld(new V3(0, ap.y, 0)).y; obj.position.y += chao - b.min.y; b = caixaMundo(obj);
    const tam = b.getSize(new V3()), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => ap.pai.localToWorld(new V3(ap.x + sx * ap.w / 2, ap.y, ap.z + sz * ap.d / 2)));
    const minX = Math.min(...q.map((v) => v.x)), maxX = Math.max(...q.map((v) => v.x)), minZ = Math.min(...q.map((v) => v.z)), maxZ = Math.max(...q.map((v) => v.z)), f = 0.004;
    if (b.min.x < minX - f || b.max.x > maxX + f || b.min.z < minZ - f || b.max.z > maxZ + f) avisar(`a peça sai para fora de "${ap.nome}": mude x/z ou a escala`);
    if (tam.y > ap.h + f) avisar(`a peça (altura ${tam.y.toFixed(2)}) não cabe em "${ap.nome}" (altura livre ${ap.h.toFixed(2)}): diminua a escala`);
    for (const o of ap.itens) if (caixaMundo(o).expandByScalar(-f).intersectsBox(b)) avisar(`a peça bate em outra peça em "${ap.nome}": afaste com x/z`);
    ap.itens.push(obj); return obj;
  }
  // abre/fecha uma gaveta (desliza em z): K.gaveta(tl, gaveta, t, aberta 0..1, dur)
  function gaveta(tl, gv, t, quanto = 1, dur = 0.5) { const z0 = 0, d = gv.apoio.d + 0.04; tl.to(gv.g.position, { z: z0 + quanto * d * 0.7, duration: dur, ease: "power2.inOut" }, t); }

  return { cenario, poe, gaveta, apoio };
}
