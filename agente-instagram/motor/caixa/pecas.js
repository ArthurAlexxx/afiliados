// Personagens low poly (modelo do Arthur, 10/12): pessoa articulada com braço, mão de dedos, pulso de relógio,
// camiseta, calça jeans e tênis das referências (modelos.js), poses-molde, poses de mão, expressões e pontos de foco da câmera.
// 2R Clube de Ofertas · Estilo Masculino. Uso: const P = criarPecas(THREE, { mesh, rbox, MOD });
export function criarPecas(THREE, { mesh, rbox, MOD }) {
  // ---------- low poly orgânico: desloca cada vértice por um ruído que depende só da posição (sem rachar emendas)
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
  // tubo facetado pendurado no pivô (vai de y = 0 até y = -h)
  const tubo = (r1, r2, h, n = 8, amp = 0.004) => lp(new THREE.CylinderGeometry(r1, r2, h, n, 2, false, Math.PI / n).translate(0, -h / 2, 0), amp);
  const tom = (c, k) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString(); // mesma cor, mais clara (k > 1) ou mais escura
  const ink = L("#141414", 0.3), white = L("#FFFFFF", 0.3);
  const ancora = (pai, x, y, z) => { const a = new THREE.Object3D(); a.position.set(x, y, z); pai.add(a); return a; };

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
      if (o.feminina) { // sobrancelha fina arqueada, cílios, blush e brinco
        const sb = new THREE.Group(); sb.position.set(sx * 0.09, 0.1, z + 0.012); h.add(sb); h.userData.sobr.push(sb);
        for (const [dx, rz] of [[-0.02, sx * 0.22], [0.022, -sx * 0.18]]) mesh(bloco(0.046, 0.013, 0.02, 0.004, 0.001), L(o.sobrancelha || "#3A2418", 0.9), sx * dx, 0, 0, sb).rotation.z = rz;
        for (const k of [0, 1]) { const c = mesh(rbox(0.018, 0.006, 0.006, 0.002), ink, sx * (0.105 + k * 0.006), 0.058 - k * 0.012, z + 0.004, olhos); c.rotation.z = sx * (0.6 + k * 0.4); }
        mesh(bola(0.03, 1, 0.002), L(o.blush || "#E58C84", 0.9), sx * 0.125, -0.06, z - 0.006, h).scale.set(1.2, 0.7, 0.3);
        mesh(bola(0.014, 0, 0), new THREE.MeshStandardMaterial({ color: "#E3B341", roughness: 0.3, metalness: 0.7, flatShading: true }), sx * 0.228, -0.07, 0.0, h);
      } else { const sb = mesh(bloco(0.085, 0.026, 0.03, 0.01, 0.004), L(o.sobrancelha || "#2A1A14", 0.9), sx * 0.09, 0.105, z, h); sb.rotation.z = -sx * 0.05; h.userData.sobr.push(sb); }
    }
    const nariz = mesh(new THREE.ConeGeometry(o.feminina ? 0.022 : 0.034, o.feminina ? 0.034 : 0.05, 4), L(o.nariz || (o.feminina ? "#B9705A" : "#7A3B3B"), 0.6), 0, -0.035, z + 0.014, h); nariz.rotation.set(Math.PI / 2, Math.PI / 4, 0);
    const bz = o.barba ? 0.238 : 0.214;
    const boca = new THREE.Group(); boca.position.set(0, -0.12, bz); h.add(boca);
    if (o.feminina) { const lb = L(o.batom || "#B4475A", 0.5); mesh(bloco(0.064, 0.014, 0.012, 0.005, 0.001), lb, 0, 0.006, 0, boca); mesh(bloco(0.054, 0.016, 0.012, 0.006, 0.001), lb, 0, -0.008, 0, boca); }
    else mesh(rbox(0.07, 0.02, 0.01, 0.007), L("#3A1414", 0.6), 0, 0, 0, boca);
    // boca aberta: placa fina e pequena (nada de buraco), com estados "aberta" (falando), "susto" (o pequeno) e "rindo" (sorriso em D)
    const placa = (w, hh, sorriso) => { const sh = new THREE.Shape(); if (sorriso) { sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.absellipse(0, 0, w / 2, hh, 0, -Math.PI, true); }
      else sh.absellipse(0, 0, w / 2, hh / 2, 0, Math.PI * 2, false); return new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: false, curveSegments: 10 }); };
    const interior = L("#4A1C22", 0.7), lingua = L("#D2777C", 0.6), contorno = o.feminina ? L(o.batom || "#B4475A", 0.5) : null;
    const estado = (w, hh, sorriso) => { const g = new THREE.Group(); g.visible = false; g.position.set(0, -0.12, bz - 0.002); h.add(g);
      if (contorno) mesh(placa(w + 0.014, hh + 0.012, sorriso), contorno, 0, sorriso ? 0.004 : 0, 0, g);
      mesh(placa(w, hh, sorriso), interior, 0, 0, 0.002, g);
      const ln = mesh(placa(w * 0.5, hh * (sorriso ? 0.45 : 0.4), false), lingua, 0, -hh * (sorriso ? 0.6 : 0.28), 0.004, g); return g; };
    const aberta = { aberta: estado(0.046, 0.024), susto: estado(0.032, 0.036), rindo: estado(0.058, 0.03, true) };
    return { olhos, fechados, boca, aberta };
  }

  // ---------- cabelo (e boné por cima, se pedir)
  function cabelo(h, o, cor) {
    const m = L(cor, 0.95);
    if (o.bone) { const b = MOD.bone({ cor: o.bone, r: 0.25 }); b.position.set(0, 0.1, -0.005); h.add(b);
      if (o.afro) for (const sx of [-1, 1]) mesh(bola(0.11, 2, 0.03), m, sx * 0.21, 0.05, -0.06, h);
      else mesh(bloco(0.44, 0.16, 0.1, 0.04, 0.015), m, 0, 0.04, -0.19, h);
      return; }
    if (o.careca) { mesh(bola(0.215, 1, 0.01), L(cor, 0.95), 0, 0.06, -0.03, h).scale.set(1.02, 0.75, 1.0); return; }
    if (o.afro) { mesh(bola(0.3, 3, 0.045), m, 0, 0.2, -0.06, h).scale.set(1.08, 0.98, 1.04); for (const sx of [-1, 1]) mesh(bola(0.12, 2, 0.03), m, sx * 0.2, 0.06, -0.08, h); return; }
    mesh(bola(0.24, 2, 0.02), m, 0, 0.15, -0.04, h).scale.set(1.0, 0.62, 1.02);
    mesh(bloco(0.44, 0.22, 0.1, 0.04, 0.015), m, 0, 0.04, -0.19, h);
    for (const sx of [-1, 1]) mesh(bloco(0.05, 0.12, 0.2, 0.02, 0.01), m, sx * 0.215, 0.1, -0.04, h);
    if (o.topete) { const t = mesh(bola(0.1, 1, 0.02), m, -0.04, 0.25, 0.1, h); t.scale.set(1.5, 0.6, 1.0); }
    if (o.longo) { // cabelo comprido com risca de lado: franja varrida (acima das sobrancelhas), mechas emoldurando o rosto até o peito
      mesh(bola(0.25, 2, 0.02), m, 0, 0.165, -0.06, h).scale.set(1.04, 0.74, 1.04);
      mesh(lp(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 7, 3), 0.025), m, 0, -0.17, -0.12, h).scale.set(1.18, 1, 0.62);
      const f1 = mesh(bloco(0.3, 0.08, 0.09, 0.035, 0.012), m, -0.05, 0.245, 0.17, h); f1.rotation.set(0.35, 0, 0.2);
      const f2 = mesh(bloco(0.16, 0.07, 0.08, 0.03, 0.01), m, 0.11, 0.25, 0.16, h); f2.rotation.set(0.35, 0, -0.1);
      for (const sx of [-1, 1]) { const l = mesh(lp(new THREE.CylinderGeometry(0.055, 0.035, 0.52, 6, 3), 0.018), m, sx * 0.21, -0.14, 0.05, h); l.rotation.z = sx * 0.05; l.scale.z = 1.3; }
    }
  }

  // ---------- mão: palma (costas para +z), 4 dedos de 2 falanges e polegar; dobram para a palma (-z)
  function criarMao(pai, sx, pele) {
    const mao = new THREE.Group(); mao.position.set(0, -0.178, 0); pai.add(mao);
    mesh(bloco(0.074, 0.074, 0.032, 0.012, 0.003), pele, 0, -0.035, 0, mao);
    const dedos = [];
    [[0.026, 0.03, 0.024], [0.0088, 0.034, 0.027], [-0.0088, 0.032, 0.025], [-0.026, 0.026, 0.02]].forEach(([x, l1, l2]) => {
      const f1 = new THREE.Group(); f1.position.set(-sx * x, -0.07, 0); mao.add(f1);
      mesh(bloco(0.0165, l1 + 0.004, 0.02, 0.006, 0.002), pele, 0, -l1 / 2, 0, f1);
      const f2 = new THREE.Group(); f2.position.set(0, -l1, 0); f1.add(f2);
      mesh(bloco(0.015, l2 + 0.004, 0.018, 0.006, 0.002), pele, 0, -l2 / 2, 0, f2);
      dedos.push([f1, f2]);
    });
    const p1 = new THREE.Group(); p1.position.set(-sx * 0.034, -0.018, -0.004); mao.add(p1);
    mesh(bloco(0.02, 0.034, 0.021, 0.007, 0.002), pele, 0, -0.017, 0, p1);
    const p2 = new THREE.Group(); p2.position.set(0, -0.032, 0); p1.add(p2);
    mesh(bloco(0.018, 0.028, 0.019, 0.007, 0.002), pele, 0, -0.014, 0, p2);
    const pega = new THREE.Object3D(); pega.position.set(0, -0.05, -0.045); mao.add(pega); // centro do que a mão segura, encostado na palma (lado -z)
    mao.userData = { dedos, polegar: [p1, p2], sx, pega };
    return mao;
  }
  // poses de mão: [dobra das falanges 1, dobra das falanges 2, abertura do polegar, dobra do polegar] ("aponta" estica o indicador)
  const MAOS = { relaxada: [0.3, 0.35, 0.45, 0.2], aberta: [0.02, 0.02, 0.35, 0], fechada: [1.5, 1.6, 0.2, 0.9], segura: [1.05, 0.9, 0.15, 0.7], aponta: [1.5, 1.6, 0.25, 0.9], pinca: [0.5, 0.5, 0.2, 0.6] };
  function maoPose(p, lado, nome = "relaxada", mistura = 1) {
    const m = p.userData[lado].mao, { dedos, polegar, sx } = m.userData, A = MAOS.relaxada, B = MAOS[nome], v = A.map((a, i) => a + (B[i] - a) * mistura);
    dedos.forEach(([f1, f2], i) => { const k = nome === "aponta" && i === 0 ? 1 - mistura : 1; f1.rotation.x = v[0] * k; f2.rotation.x = v[1] * k; });
    polegar[0].rotation.set(v[3] * 0.6, 0, -sx * v[2]); polegar[1].rotation.x = v[3];
  }

  // ---------- braço: ombro com manga (barra), braço de pele, cotovelo, antebraço, pulso (relógio no esquerdo) e mão
  function braco(g, sx, o, pele) {
    const ombro = new THREE.Group(); ombro.position.set(sx * (o.feminina ? 0.205 : 0.232), 0.755, 0); g.add(ombro);
    const longa = o.manga === "longa" || o.jaqueta, mc = o.jaqueta || o.roupaCor, manga = L(mc, 0.9);
    mesh(bola(0.072, 1, 0.006), manga, 0, -0.012, 0, ombro).scale.set(1, 0.9, 1);
    if (longa) mesh(tubo(0.066, 0.056, 0.23), manga, 0, -0.01, 0, ombro);
    else { mesh(tubo(0.07, 0.066, 0.12), manga, 0, -0.01, 0, ombro); mesh(tubo(0.071, 0.071, 0.022, 8, 0.002), L(tom(mc, 1.35), 0.9), 0, -0.118, 0, ombro);
      mesh(tubo(0.045, 0.04, 0.2), pele, 0, -0.03, 0, ombro); }
    const cot = new THREE.Group(); cot.position.set(0, -0.225, 0); ombro.add(cot);
    mesh(bola(longa ? 0.054 : 0.04, 1, 0.003), longa ? manga : pele, 0, 0, 0, cot);
    if (longa) { mesh(tubo(0.054, 0.046, 0.15), manga, 0, 0, 0, cot); mesh(tubo(0.048, 0.048, 0.02, 8, 0.002), L(tom(mc, 1.25), 0.9), 0, -0.145, 0, cot); }
    mesh(tubo(0.039, 0.032, 0.175), pele, 0, 0, 0, cot);
    const punho = new THREE.Group(); punho.position.set(0, -0.15, 0); cot.add(punho);
    let relogio = null;
    if (o.relogio && sx === -1) { relogio = MOD.relogio({ R: 0.035, ...(typeof o.relogio === "object" ? o.relogio : {}) }); punho.add(relogio); }
    const mao = criarMao(cot, sx, pele);
    return { ombro, cot, punho, mao, relogio };
  }

  // ---------- pessoa (adulto, ~1,3 de altura; o chão é y = 0)
  // opções: roupaCor (camiseta), calca, filete (barra e bolsos), tenis (cor), sola, pele, cabelo (cor) + afro | curto (padrão) | longo | careca | topete,
  //   feminina (rosto, cabelo e ombros femininos; blush, batom), bone (cor), corrente ("ouro" | "prata"), barba, bigode, sobrancelha, jaqueta (cor, mangas compridas), manga ("longa"), gola, botoes, relogio (true ou cores do modelo), oculos, oculosSol, vestido, cinto
  function pessoa(o) {
    const g = new THREE.Group();
    const pele = L(o.pele || "#F0A066", 0.75), corCab = o.cabelo || "#2E1C16", jeans = o.calca || "#2B3159", filete = o.filete || tom(jeans, 1.75);
    // pernas (giram no quadril): perna de jeans facetada, barra dobrada, meia, tênis da referência
    const pernas = [], pes = [];
    for (const sx of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(sx * 0.088, 0.38, 0); g.add(p); pernas.push(p);
      mesh(tubo(0.074, 0.066, 0.25, 8, 0.006), L(jeans, 0.9), 0, 0.02, 0, p);
      mesh(tubo(0.075, 0.075, 0.046, 8, 0.002), L(filete, 0.85), 0, -0.2, 0, p);
      mesh(tubo(0.045, 0.045, 0.05, 8, 0.002), L("#F2EEEA", 0.9), 0, -0.24, 0, p);
      const pe = MOD.tenis({ cor: o.tenis || "#EFE7EA", sola: o.sola || "#F6F1F2", lado: sx }); pe.position.set(0, -0.38, -0.02); p.add(pe); pes.push(pe);
    }
    // quadril: calça jeans da referência (cós, botão, passadores, braguilha, bolsos)
    if (!o.vestido) g.add(MOD.calca({ cor: jeans, filete }));
    if (o.cinto) { const c = mesh(MOD.prisma(0.2, 0.2, 0.026, 8), L(o.cinto, 0.5), 0, 0.462, 0, g); c.scale.z = 0.66; }
    // tronco: camiseta facetada com barra e gola canelada (ou vestido)
    const tc = o.roupaCor;
    if (o.vestido) { const v = mesh(lp(new THREE.CylinderGeometry(0.2, 0.25, 0.5, 8, 2, false, Math.PI / 8), 0.008), L(tc, 0.9), 0, 0.53, 0, g); v.scale.z = 0.66; }
    else { const t = mesh(lp(new THREE.CylinderGeometry(0.212, 0.19, 0.3, 8, 3, false, Math.PI / 8), 0.008), L(tc, 0.9), 0, 0.645, 0, g); t.scale.z = 0.64; if (o.feminina) t.scale.x = 0.88;
      const b = mesh(lp(new THREE.CylinderGeometry(0.195, 0.197, 0.034, 8, 1, false, Math.PI / 8), 0.003), L(tom(tc, 1.35), 0.9), 0, 0.49, 0, g); b.scale.z = 0.66; }
    const gola = mesh(new THREE.TorusGeometry(0.066, 0.014, 4, 8), L(o.gola || tom(tc, 1.35), 0.9), 0, 0.795, 0.005, g); gola.rotation.x = Math.PI / 2; gola.scale.y = 0.85;
    if (o.jaqueta) for (const sx of [-1, 1]) mesh(lp(rbox(0.15, 0.36, 0.28, 0.04), 0.008), L(o.jaqueta, 0.85), sx * 0.13, 0.64, 0.003, g);
    if (o.botoes) for (const y of [0.72, 0.64, 0.56]) mesh(rbox(0.02, 0.02, 0.012, 0.006), L(o.botoes, 0.5), 0, y, 0.128, g);
    mesh(lp(new THREE.CylinderGeometry(0.058, 0.066, 0.1, 6), 0.004), pele, 0, 0.83, 0, g);
    // cabeça
    const h = new THREE.Group(); h.position.set(0, 1.06, 0); g.add(h);
    mesh(bloco(0.42, 0.46, 0.42, 0.11, 0.012), pele, 0, 0, 0, h);
    for (const sx of [-1, 1]) mesh(bloco(0.05, 0.09, 0.07, 0.02, 0.006), pele, sx * 0.215, -0.01, -0.01, h);
    const r = rosto(h, o);
    cabelo(h, o, corCab);
    if (o.barba) { const bm = L(o.barba, 0.95);
      mesh(bloco(0.44, 0.17, 0.44, 0.08, 0.02), bm, 0, -0.15, 0.005, h);
      for (const sx of [-1, 1]) mesh(bloco(0.06, 0.2, 0.2, 0.02, 0.012), bm, sx * 0.2, -0.04, 0.02, h);
      mesh(bloco(0.2, 0.05, 0.04, 0.02, 0.008), bm, 0, -0.085, 0.215, h);
      mesh(bloco(0.05, 0.035, 0.02, 0.01, 0.004), pele, 0, -0.165, 0.236, h); }
    else if (o.bigode) mesh(bloco(0.16, 0.04, 0.04, 0.015, 0.006), L(o.bigode, 0.9), 0, -0.085, 0.22, h);
    if (o.oculos) { for (const sx of [-1, 1]) { const f = mesh(new THREE.TorusGeometry(0.06, 0.011, 4, 6), L(o.oculos, 0.35), sx * 0.085, 0.03, 0.225, h); f.rotation.z = Math.PI / 6; }
      mesh(rbox(0.05, 0.014, 0.014, 0.005), L(o.oculos), 0, 0.04, 0.225, h); }
    const sol = new THREE.Group(); sol.visible = !!o.oculosSol; h.add(sol);
    for (const sx of [-1, 1]) mesh(rbox(0.13, 0.08, 0.02, 0.025), new THREE.MeshStandardMaterial({ color: "#14181F", roughness: 0.1 }), sx * 0.09, 0.035, 0.228, sol);
    mesh(rbox(0.36, 0.018, 0.02, 0.006), new THREE.MeshStandardMaterial({ color: "#D9AE4E", roughness: 0.3, metalness: 0.6 }), 0, 0.07, 0.228, sol);
    // corrente no pescoço (o.corrente = "ouro" | "prata"): desce da nuca até o peito, por cima da camiseta
    if (o.corrente) g.add(MOD.corrente({ tipo: o.corrente, elo: 0.0105, curva: [[0, 0.84, -0.085], [0.075, 0.83, -0.05], [0.1, 0.8, 0.03], [0.085, 0.74, 0.115], [0.04, 0.705, 0.14], [0, 0.698, 0.143],
      [-0.04, 0.705, 0.14], [-0.085, 0.74, 0.115], [-0.1, 0.8, 0.03], [-0.075, 0.83, -0.05]] }));
    const bE = braco(g, -1, o, pele), bD = braco(g, 1, o, pele);
    // pontos de foco da câmera: K.foco(t, pessoa, "pulso") etc.
    const foco = { corpo: ancora(g, 0, 0.68, 0), rosto: ancora(h, 0, -0.02, 0.2), cabelo: ancora(h, 0, 0.22, 0.05), barba: ancora(h, 0, -0.13, 0.2),
      pescoco: ancora(g, 0, 0.8, 0.08), camiseta: ancora(g, 0, 0.64, 0.12), corrente: ancora(g, 0, 0.74, 0.13), calca: ancora(g, 0, 0.3, 0.08), bolso: ancora(g, 0.12, 0.42, 0.11), barra: ancora(g, 0, 0.17, 0.06),
      pe: ancora(g, 0.088, 0.07, 0.06), pes: ancora(g, 0, 0.07, 0.06), pulso: ancora(bE.punho, 0, 0, 0.05), pulsoD: ancora(bD.punho, 0, 0, -0.035), cotoveloD: ancora(bD.cot, 0, -0.01, -0.03), maoE: ancora(bE.mao, 0, -0.05, 0.01), maoD: ancora(bD.mao, 0, -0.05, 0.01) };
    g.userData = { cabeca: h, rosto: r, bE, bD, pernas, pes, oculosSol: sol, foco };
    aplicarPose(g, "parada");
    return g;
  }

  // ---------- poses-molde: [ombro.x, ombro.y, ombro.z, cotovelo.x, antebraço (giro do pulso)] e as mãos (mE, mD)
  const PAR_E = [0, 0, -0.1, -0.08, 0], PAR_D = [0, 0, 0.1, -0.08, 0];
  const POSES = {
    parada: { bE: PAR_E, bD: PAR_D },
    entregar: { bE: PAR_E, bD: [-1.35, 0, 0.05, -0.15, 0], mD: "aberta" },
    aceno: { bE: PAR_E, bD: [0, 0, 2.6, -0.4, 0], mD: "aberta" },
    celular: { bE: PAR_E, bD: [-0.9, -0.35, 0.1, -1.5, 0], mD: "segura" },
    susto: { bE: [-0.3, 0, -0.35, -2.3, 0], bD: [-0.3, 0, 0.35, -2.3, 0], mE: "aberta", mD: "aberta" },
    comemora: { bE: [0, 0, -2.5, -0.3, 0], bD: [0, 0, 2.5, -0.3, 0], mE: "fechada", mD: "fechada" },
    aponta: { bE: PAR_E, bD: [-1.45, 0, -0.25, 0, 0], mD: "aponta" },
    maos_cintura: { bE: [0, 0, -0.55, -0.9, 0], bD: [0, 0, 0.55, -0.9, 0], mE: "fechada", mD: "fechada" },
    cruzados: { bE: [-0.5, 0.5, -0.1, -1.7, 0], bD: [-0.45, -0.5, 0.1, -1.75, 0] },
    pulso: { bE: [-1.94, 1.07, 0.75, -0.98, -2.24], bD: PAR_D }, // olha o relógio: mostrador virado para a câmera
    segura: { bE: PAR_E, bD: [-0.95, -0.15, 0.05, -0.9, 0], mD: "segura" },
    borrifa: { bE: [0, 1.24, -1.6, -1.25, -2.21], bD: [-2.07, -1.12, -0.8, -0.9, -0.87], mE: "segura", mD: "aberta" }, // frasco na mão E (a do relógio) borrifando o pulso D, que fica sem relógio
    esfrega: { bE: [-2.07, 0.98, 0.78, -0.7, -2.4], bD: [-2.07, -1.12, -0.8, -0.9, -0.87], mE: "aberta", mD: "aberta" }, // palma E esfrega o lado de dentro do pulso D
    pescoco: { bE: PAR_E, bD: [-0.4, -0.2, 0.6, -2.3, 0], mD: "aberta" },
    passa_creme: { bE: [-0.8, 0.45, -0.05, -1.3, -0.4], bD: [-0.85, -0.6, 0.05, -1.6, 0], mE: "aberta", mD: "aberta" }, // mão D espalha no antebraço E
    abre_bracos: { bE: [0, 0, -0.45, -0.15, 0], bD: [0, 0, 0.45, -0.15, 0], mE: "aberta", mD: "aberta" },
  };
  function aplicarPose(p, nome, mistura = 1, base = "parada") {
    const A = POSES[base], B = POSES[nome];
    for (const [k, mk] of [["bE", "mE"], ["bD", "mD"]]) {
      const v = A[k].map((x, i) => x + (B[k][i] - x) * mistura), j = p.userData[k];
      j.ombro.rotation.set(v[0], v[1], v[2]); j.cot.rotation.set(v[3], v[4], 0);
      maoPose(p, k, B[mk] || "relaxada", mistura);
    }
  }
  function andar(p, fase, forca = 1) { const [e, d] = p.userData.pernas; e.rotation.x = Math.sin(fase) * 0.5 * forca; d.rotation.x = -Math.sin(fase) * 0.5 * forca;
    p.userData.bE.ombro.rotation.x = -Math.sin(fase) * 0.4 * forca; p.userData.bD.ombro.rotation.x = Math.sin(fase) * 0.4 * forca; }

  // expressões: feliz (padrão) · aberta (falando) · susto · rindo · desconfiado · cheirando (olhos fechados, sobrancelha alta)
  function expr(p, nome = "feliz") {
    const r = p.userData.rosto, h = p.userData.cabeca; const fechado = nome === "rindo" || nome === "cheirando";
    r.olhos.visible = !fechado; r.fechados.visible = fechado;
    const ab = r.aberta[nome]; r.boca.visible = !ab; for (const k in r.aberta) r.aberta[k].visible = k === nome;
    (h.userData.sobr || []).forEach((s, i) => { s.rotation.z = nome === "desconfiado" ? (i ? -0.3 : 0.05) : nome === "susto" ? (i ? -0.12 : 0.12) : (i ? -0.05 : 0.05);
      s.position.y = (nome === "susto" || nome === "cheirando" ? 0.02 : 0) + (s.isGroup ? 0.1 : 0.105); });
  }
  return { pessoa, aplicarPose, maoPose, andar, expr, POSES, MAOS, lp, L };
}
