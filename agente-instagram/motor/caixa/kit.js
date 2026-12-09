// Kit da caixa 3D (estilo "diorama isométrico"): renderer, caixa, salas, objetos, elenco, câmera, giro e camada de texto.
// Cada vídeo escreve só o seu cena.js (ver README.md desta pasta e exemplos/).
import * as THREE from "three";
import { criarPecas } from "./pecas.js";

export function criarCaixa({ tl, DUR, W }) {
  // ---------- renderer
  const canvas = document.getElementById("gl");
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(1080, 1920, false);
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
  const S = new THREE.Scene(); S.background = new THREE.Color("#FBE3D6");
  const cam = new THREE.PerspectiveCamera(25, 1080 / 1920, 1, 60);

  // ---------- ajudantes de modelagem
  const M = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
  function mesh(geo, mat, x = 0, y = 0, z = 0, parent = S) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
  function rbox(w, h, d, r = 0.03) { const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4); const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
      const c = new THREE.Vector3(THREE.MathUtils.clamp(v.x, -hx, hx), THREE.MathUtils.clamp(v.y, -hy, hy), THREE.MathUtils.clamp(v.z, -hz, hz));
      const n = v.clone().sub(c); if (n.length() > 0) { n.setLength(r); v.copy(c.add(n)); } p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g; }
  function tex(draw, w = 512, h = 512, rep = [1, 1]) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 4; return t; }
  const TM = (draw, rough = 0.9, w = 512, h = 512, rep = [1, 1]) => new THREE.MeshStandardMaterial({ map: tex(draw, w, h, rep), roughness: rough });
  const g3 = (parent, x = 0, y = 0, z = 0, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g; };
  const P = criarPecas(THREE, { M, mesh, rbox, tex });

  // ---------- luz
  S.add(new THREE.HemisphereLight("#FFF4EC", "#E7B9A4", 1.5));
  const sun = new THREE.DirectionalLight("#FFF1E0", 2.2); sun.position.set(-2.5, 4.5, 3.5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 6; sun.shadow.bias = -0.001; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 15 }); S.add(sun);

  // ---------- a caixa (fixa): base e duas paredes grossas. As salas ficam dentro dela (chão 3,2 × 3,2, de -1,6 a 1,6)
  const world = new THREE.Group(); S.add(world);
  const boxM = M("#FFF7F1", 0.7), edgeM = M("#F0D2C2", 0.8);
  mesh(rbox(3.5, 0.32, 3.5, 0.05), boxM, 0.075, -0.16, 0.075, world);
  mesh(rbox(3.5, 0.06, 3.5, 0.03), edgeM, 0.075, -0.33, 0.075, world);
  mesh(rbox(3.5, 2.9, 0.15, 0.04), boxM, 0.075, 1.13, -1.675, world);
  mesh(rbox(0.15, 2.9, 3.5, 0.04), boxM, -1.675, 1.13, 0.075, world);

  // ---------- texturas de piso e parede
  const listras = (cs, sombra = "rgba(150,90,50,.22)", vertical = false) => (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = cs[i % cs.length];
    vertical ? g.fillRect(i * w / 8, 0, w / 8, h) : g.fillRect(0, i * h / 8, w, h / 8); g.fillStyle = sombra; vertical ? g.fillRect(i * w / 8, 0, 3, h) : g.fillRect(0, i * h / 8, w, 3); } };
  const xadrez = (a, b) => (g, w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x * w / 8, y * h / 8, w / 8, h / 8); } };
  const PISOS = {
    madeira: listras(["#E9B98C", "#E2AF80", "#EDC197", "#E5B486"]),
    madeira_clara: listras(["#F0D7BC", "#EACDB0", "#F4DEC6", "#EDD2B6"], "rgba(150,90,50,.18)", true),
    azulejo: xadrez("#DDEFF0", "#F4FBFB"),
    rosa: xadrez("#FBD3DD", "#FFF1F4"),
    cozinha: xadrez("#F5E6C8", "#FFF8EA"),
    cinza: xadrez("#E4E4EA", "#F6F6F9"),
  };
  const parede = (base, rodape) => (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = rodape; g.fillRect(0, h * 0.72, w, h * 0.28); g.fillStyle = "#fff"; g.fillRect(0, h * 0.71, w, 8); };
  const PAREDES = { pessego: ["#F7CDB6", "#F2C1A8"], azul: ["#E2F3FB", "#BFE6DA"], lilas: ["#EDE0F7", "#DCC8EE"], amarelo: ["#FFF1C9", "#FFE29A"],
    verde: ["#E3F4E6", "#C9E8CF"], rosa: ["#FCE1E8", "#F7C6D3"], creme: ["#FFF4E4", "#F3DEC0"], cinza: ["#ECEBF1", "#D9D7E2"] };

  // ---------- salas: cada uma é um grupo dentro do world; só uma fica visível por vez (troca no giro)
  const salas = {};
  function sala(nome, { piso = "madeira", parede: pc = "pessego" } = {}) {
    const g = new THREE.Group(); g.visible = false; g.name = nome; world.add(g); salas[nome] = g;
    mesh(new THREE.PlaneGeometry(3.2, 3.2), TM(PISOS[piso] || PISOS.madeira, 0.8, 512, 512, [2, 2]), 0, 0.001, 0, g).rotation.x = -Math.PI / 2;
    const pm = TM(parede(...(PAREDES[pc] || PAREDES.pessego)), 0.95);
    mesh(new THREE.PlaneGeometry(3.2, 2.58), pm, 0, 1.29, -1.598, g);
    mesh(new THREE.PlaneGeometry(3.2, 2.58), pm, -1.598, 1.29, 0, g).rotation.y = Math.PI / 2;
    return g;
  }

  // ---------- objetos (todos em blocos; x,z no chão da sala, ry = giro)
  const O = {};
  O.tapete = (p, x, z, w = 1.6, d = 1.2, cor = "#F3AFC0", cor2 = "#F8C9D4") => { mesh(rbox(w, 0.015, d, 0.007), M(cor, 1), x, 0.008, z, p); mesh(rbox(w - 0.2, 0.02, d - 0.2, 0.008), M(cor2, 1), x, 0.012, z, p); };
  O.quadro = (p, x, y, cor = "#F6C744", naParedeEsq = false) => { const g = g3(p, x, y, naParedeEsq ? 0 : -1.57, 0); if (naParedeEsq) { g.position.set(-1.57, y, x); g.rotation.y = Math.PI / 2; }
    mesh(rbox(0.55, 0.65, 0.04, 0.01), M("#FFFFFF", 0.6), 0, 0, 0, g); mesh(new THREE.PlaneGeometry(0.22, 0.22), M(cor, 0.6), 0, 0.07, 0.025, g).castShadow = false; mesh(new THREE.PlaneGeometry(0.34, 0.025), M("#F0708F", 0.6), 0, -0.15, 0.025, g); return g; };
  O.janela = (p, x, y = 1.85, naParedeEsq = false) => { const g = g3(p, x, y, -1.585); if (naParedeEsq) { g.position.set(-1.585, y, x); g.rotation.y = Math.PI / 2; }
    mesh(rbox(0.9, 0.7, 0.04, 0.02), M("#FFFFFF", 0.6), 0, 0, 0, g); mesh(new THREE.PlaneGeometry(0.78, 0.58), M("#BFE3F2", 0.4), 0, 0, 0.025, g); mesh(new THREE.PlaneGeometry(0.03, 0.58), M("#FFFFFF", 0.6), 0, 0, 0.03, g); return g; };
  O.prateleira = (p, x, y = 1.75) => { const g = g3(p, x, y, -1.48); mesh(rbox(1.2, 0.05, 0.22, 0.015), M("#FFFFFF", 0.7), 0, 0, 0, g);
    mesh(rbox(0.16, 0.14, 0.13, 0.03), M("#B07A4A"), -0.3, 0.1, 0, g); mesh(rbox(0.13, 0.11, 0.11, 0.03), M("#B07A4A"), -0.3, 0.22, 0, g);
    mesh(rbox(0.16, 0.16, 0.1, 0.05), M("#F0708F", 0.6), 0.02, 0.11, 0, g); mesh(rbox(0.18, 0.18, 0.16, 0.03), M("#FFE7A6"), 0.35, 0.12, 0, g); return g; };
  O.planta = (p, x, z) => { const g = g3(p, x, 0, z); mesh(rbox(0.28, 0.28, 0.28, 0.04), M("#E9B98C", 0.8), 0, 0.14, 0, g); mesh(rbox(0.36, 0.36, 0.36, 0.08), M("#7FC8A9", 0.8), 0, 0.46, 0, g); mesh(rbox(0.24, 0.24, 0.24, 0.06), M("#6BB894", 0.8), 0, 0.72, 0, g); return g; };
  O.berco = (p, x, z, ry = 0, cor = "#F4E4D2") => { // colchão a y≈0,5 (local); bebê deitado: P.bebe() em (−0.05, 0.57, 0.02)
    const g = g3(p, x, 0, z, ry), wd = M(cor, 0.7), CW = 1.25, CD = 0.72, CH = 1.0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { mesh(rbox(0.08, CH + 0.08, 0.08, 0.02), wd, sx * CW / 2, (CH + 0.08) / 2, sz * CD / 2, g); mesh(rbox(0.11, 0.08, 0.11, 0.02), wd, sx * CW / 2, CH + 0.1, sz * CD / 2, g); }
    for (const sz of [-1, 1]) { mesh(rbox(CW, 0.06, 0.06, 0.015), wd, 0, CH, sz * CD / 2, g); mesh(rbox(CW, 0.06, 0.06, 0.015), wd, 0, 0.32, sz * CD / 2, g);
      for (let i = 1; i < 12; i++) mesh(rbox(0.035, CH - 0.32, 0.035, 0.008), wd, -CW / 2 + i * CW / 12, (CH + 0.32) / 2, sz * CD / 2, g); }
    for (const sx of [-1, 1]) { mesh(rbox(0.06, 0.06, CD, 0.015), wd, sx * CW / 2, CH, 0, g); mesh(rbox(0.06, 0.06, CD, 0.015), wd, sx * CW / 2, 0.32, 0, g);
      for (let i = 1; i < 7; i++) mesh(rbox(0.035, CH - 0.32, 0.035, 0.008), wd, sx * CW / 2, (CH + 0.32) / 2, -CD / 2 + i * CD / 7, g); }
    mesh(rbox(CW - 0.06, 0.14, CD - 0.06, 0.02), TM((c, w, h) => { c.fillStyle = "#CDEBDD"; c.fillRect(0, 0, w, h); c.fillStyle = "#F2FBF6"; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) c.fillRect(x * 64 + (y % 2) * 32 + 8, y * 64 + 8, 18, 18); }, 0.95, 512, 512, [2, 1]), 0, 0.42, 0, g);
    return g; };
  O.mobile = (p, x, y, z) => { const g = g3(p, x, y, z); ["#F6C744", "#7FC8A9", "#6FB7E9", "#F0708F", "#B59AE0"].forEach((c, i) => { const s = mesh(rbox(0.12, 0.12, 0.06, 0.025), M(c, 0.6), -0.3 + i * 0.15, -0.1 - (i % 2) * 0.12, 0, g); s.rotation.z = Math.PI / 4;
      mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.25), M("#fff"), -0.3 + i * 0.15, 0.05 - (i % 2) * 0.06, 0, g); }); return g; };
  O.sofa = (p, x, z, cor = "#F4A3A8", cor2 = "#F08E97", ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(rbox(1.5, 0.36, 0.6, 0.06), M(cor, 0.85), 0, 0.22, 0, g);
    mesh(rbox(1.5, 0.5, 0.18, 0.06), M(cor2, 0.85), 0, 0.55, -0.26, g); for (const sx of [-1, 1]) mesh(rbox(0.18, 0.5, 0.6, 0.06), M(cor2, 0.85), sx * 0.75, 0.35, 0, g); return g; }; // assento a y≈0,4
  O.carrinho = (p, x, z, ry = -0.5) => { const g = g3(p, x, 0, z, ry); mesh(rbox(0.62, 0.32, 0.4, 0.08), M("#9FD3E8", 0.7), 0, 0.5, 0, g);
    mesh(rbox(0.3, 0.3, 0.42, 0.1), M("#6FB7E9", 0.7), -0.2, 0.75, 0, g); mesh(rbox(0.5, 0.06, 0.32, 0.03), M("#FFFFFF", 0.8), 0.04, 0.67, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const r = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 8), M("#4A3A55", 0.6), sx * 0.24, 0.09, sz * 0.2, g); r.rotation.x = Math.PI / 2; mesh(rbox(0.03, 0.3, 0.03, 0.01), M("#4A3A55"), sx * 0.2, 0.26, sz * 0.2, g); }
    for (const sz of [-1, 1]) mesh(rbox(0.03, 0.45, 0.03, 0.01), M("#4A3A55"), 0.36, 0.85, sz * 0.16, g).rotation.z = -0.5; mesh(rbox(0.04, 0.04, 0.38, 0.015), M("#4A3A55"), 0.47, 1.04, 0, g); return g; };
  O.cama = (p, x, z, ry = 0, cor = "#B9D7F0") => { const g = g3(p, x, 0, z, ry); mesh(rbox(1.5, 0.3, 1.9, 0.05), M("#E9C9A8", 0.8), 0, 0.15, 0, g); mesh(rbox(1.44, 0.14, 1.84, 0.06), M("#FFFFFF", 0.9), 0, 0.37, 0, g);
    mesh(rbox(1.46, 0.08, 1.2, 0.05), M(cor, 0.9), 0, 0.46, 0.33, g); for (const sx of [-1, 1]) mesh(rbox(0.6, 0.12, 0.34, 0.06), M("#FFF6EC", 0.9), sx * 0.36, 0.5, -0.7, g);
    mesh(rbox(1.6, 0.8, 0.12, 0.05), M("#D9B48F", 0.8), 0, 0.4, -0.98, g); return g; }; // colchão a y≈0,45; cabeceira em -z
  O.mesa = (p, x, z, w = 1.1, d = 0.6, cor = "#FFFFFF") => { const g = g3(p, x, 0, z); mesh(rbox(w, 0.07, d, 0.02), M(cor, 0.6), 0, 0.72, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(rbox(0.06, 0.7, 0.06, 0.02), M(cor, 0.6), sx * (w / 2 - 0.06), 0.35, sz * (d / 2 - 0.06), g); return g; }; // tampo a y=0,76
  O.bancada = (p, x, z, w = 1.6, ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(rbox(w, 0.8, 0.55, 0.03), M("#FFFFFF", 0.6), 0, 0.4, 0, g); mesh(rbox(w + 0.04, 0.05, 0.6, 0.02), M("#C9B8A8", 0.5), 0, 0.82, 0, g);
    for (let i = 0; i < Math.round(w / 0.5); i++) mesh(rbox(0.12, 0.03, 0.02, 0.01), M("#B8A898", 0.4), -w / 2 + 0.25 + i * 0.5, 0.65, 0.28, g); return g; }; // tampo a y=0,85
  O.geladeira = (p, x, z, ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(rbox(0.7, 1.75, 0.6, 0.06), M("#F4F8FB", 0.4), 0, 0.875, 0, g); mesh(new THREE.PlaneGeometry(0.66, 0.02), M("#C9D3DC"), 0, 1.15, 0.305, g);
    for (const y of [0.6, 1.4]) mesh(rbox(0.04, 0.3, 0.04, 0.01), M("#B8C4CE", 0.3), 0.26, y, 0.32, g); const porta = g3(g, -0.35, 0, 0.3); mesh(rbox(0.7, 0.58, 0.05, 0.03), M("#EAF1F6", 0.4), 0.35, 1.45, 0, porta);
    g.userData.porta = porta; return g; }; // porta do freezer (gira em y)
  O.microondas = (p, x, y, z, ry = 0) => { const g = g3(p, x, y, z, ry); mesh(rbox(0.52, 0.32, 0.38, 0.04), M("#F0F0F4", 0.5), 0, 0.16, 0, g); mesh(rbox(0.32, 0.22, 0.02, 0.02), M("#3A4458", 0.3), -0.06, 0.16, 0.19, g);
    const luz = mesh(rbox(0.3, 0.2, 0.01, 0.02), new THREE.MeshStandardMaterial({ color: "#FFE39A", emissive: "#FFC84D", emissiveIntensity: 0 }), -0.06, 0.16, 0.2, g); g.userData.luz = luz;
    for (let i = 0; i < 3; i++) mesh(rbox(0.05, 0.03, 0.02, 0.01), M("#9AA8BC"), 0.18, 0.24 - i * 0.06, 0.19, g); return g; };
  O.mamadeira = (p, x = 0, y = 0, z = 0, leite = "#FFFFFF") => { const g = g3(p, x, y, z); mesh(rbox(0.09, 0.18, 0.09, 0.03), new THREE.MeshStandardMaterial({ color: "#E8F4FA", roughness: 0.2, transparent: true, opacity: 0.6 }), 0, 0.09, 0, g);
    mesh(rbox(0.08, 0.12, 0.08, 0.025), M(leite, 0.5), 0, 0.065, 0, g); mesh(rbox(0.1, 0.04, 0.1, 0.015), M("#7FC8A9", 0.5), 0, 0.2, 0, g); mesh(rbox(0.045, 0.06, 0.045, 0.02), M("#F2D2A8", 0.6), 0, 0.25, 0, g); return g; };
  O.saquinho = (p, x = 0, y = 0, z = 0, cor = "#FFFFFF") => { const g = g3(p, x, y, z); mesh(rbox(0.16, 0.22, 0.05, 0.02), new THREE.MeshStandardMaterial({ color: "#EAF4FB", roughness: 0.3, transparent: true, opacity: 0.75 }), 0, 0.11, 0, g);
    mesh(rbox(0.14, 0.13, 0.04, 0.02), M(cor, 0.5), 0, 0.075, 0, g); mesh(rbox(0.16, 0.025, 0.055, 0.01), M("#7FB3E0", 0.5), 0, 0.2, 0, g); return g; };
  O.presente = (p, x, z, s = 0.3, cor = "#F0708F") => { const g = g3(p, x, 0, z); mesh(rbox(s, s, s, 0.03), M(cor, 0.7), 0, s / 2, 0, g); mesh(rbox(s + 0.01, s + 0.01, 0.06, 0.01), M("#FFFFFF", 0.6), 0, s / 2, 0, g);
    mesh(rbox(0.06, s + 0.01, s + 0.01, 0.01), M("#FFFFFF", 0.6), 0, s / 2, 0, g); for (const sx of [-1, 1]) mesh(rbox(0.1, 0.06, 0.04, 0.015), M("#FFFFFF", 0.6), sx * 0.05, s + 0.03, 0, g).rotation.z = sx * 0.5; return g; };
  O.caixaPapelao = (p, x, z, s = 0.4, ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(rbox(s, s * 0.8, s, 0.02), M("#D9A86C", 0.9), 0, s * 0.4, 0, g); mesh(rbox(s + 0.01, 0.04, 0.08, 0.01), M("#C08A4E", 0.8), 0, s * 0.8, 0, g); return g; };
  O.fralda = (p, x = 0, y = 0, z = 0) => { const g = g3(p, x, y, z); mesh(rbox(0.36, 0.26, 0.18, 0.04), M("#9FD3E8", 0.7), 0, 0.13, 0, g); mesh(rbox(0.2, 0.12, 0.01, 0.02), M("#FFFFFF", 0.6), 0, 0.15, 0.092, g); return g; };
  O.balao = (p, x, y, z, cor = "#F0708F") => { const g = g3(p, x, 0, z); mesh(rbox(0.26, 0.3, 0.26, 0.1), M(cor, 0.4), 0, y, 0, g); mesh(new THREE.CylinderGeometry(0.004, 0.004, y - 0.15), M("#fff"), 0, (y - 0.15) / 2, 0, g); return g; };
  O.bandeirinhas = (p, y = 2.35) => { const g = g3(p, 0, 0, 0); ["#F0708F", "#6FB7E9", "#FFC94D", "#7FC8A9", "#B59AE0", "#F0708F", "#6FB7E9"].forEach((c, i) => { mesh(rbox(0.16, 0.16, 0.02, 0.01), M(c, 0.7), -1.3 + i * 0.42, y - (i % 2) * 0.05, -1.58, g).rotation.z = Math.PI / 4; }); return g; };
  O.bolo = (p, x, z) => { const g = g3(p, x, 0, z); mesh(rbox(0.5, 0.5, 0.5, 0.04), M("#FFFFFF", 0.7), 0, 0.25, 0, g); mesh(rbox(0.34, 0.14, 0.34, 0.04), M("#FBD3DD", 0.8), 0, 0.57, 0, g); mesh(rbox(0.24, 0.1, 0.24, 0.04), M("#FFF6EC", 0.8), 0, 0.69, 0, g);
    mesh(rbox(0.03, 0.1, 0.03, 0.01), M("#6FB7E9", 0.6), 0, 0.79, 0, g); mesh(rbox(0.04, 0.05, 0.04, 0.015), M("#FFC94D", 0.3), 0, 0.87, 0, g); return g; };
  O.banheira = (p, x, z, ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(rbox(0.9, 0.45, 0.55, 0.12), M("#9FD3E8", 0.5), 0, 0.6, 0, g); mesh(rbox(0.78, 0.05, 0.43, 0.1), M("#DFF4FB", 0.2), 0, 0.8, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(rbox(0.05, 0.4, 0.05, 0.02), M("#FFFFFF", 0.6), sx * 0.38, 0.2, sz * 0.22, g); return g; };
  O.bicicleta = (p, x, z, ry = 0, cor = "#6FB7E9") => { const g = g3(p, x, 0, z, ry); for (const sx of [-1, 1]) { const r = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10), M("#3A3442", 0.6), sx * 0.3, 0.14, 0, g); r.rotation.x = Math.PI / 2; mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.065, 8), M("#FFFFFF", 0.5), sx * 0.3, 0.14, 0, g).rotation.x = Math.PI / 2; }
    mesh(rbox(0.62, 0.06, 0.06, 0.02), M(cor, 0.5), 0, 0.3, 0, g); mesh(rbox(0.06, 0.2, 0.06, 0.02), M(cor, 0.5), 0.3, 0.22, 0, g); mesh(rbox(0.2, 0.05, 0.12, 0.025), M("#3A3442", 0.6), -0.08, 0.36, 0, g);
    mesh(rbox(0.06, 0.24, 0.06, 0.02), M(cor, 0.5), 0.3, 0.42, 0, g); mesh(rbox(0.05, 0.05, 0.36, 0.02), M("#3A3442", 0.6), 0.3, 0.54, 0, g); return g; };
  O.andador = (p, x, z, ry = 0, cor = "#F6A9BD") => { const g = g3(p, x, 0, z, ry); mesh(rbox(0.5, 0.36, 0.3, 0.05), M(cor, 0.6), 0, 0.3, 0, g); mesh(rbox(0.46, 0.05, 0.26, 0.02), M("#FFFFFF", 0.6), 0, 0.5, 0, g);
    ["#F6C744", "#7FC8A9", "#6FB7E9"].forEach((c, i) => mesh(rbox(0.08, 0.08, 0.04, 0.02), M(c, 0.5), -0.15 + i * 0.15, 0.32, 0.16, g)); for (const sx of [-1, 1]) { mesh(rbox(0.04, 0.4, 0.04, 0.015), M(cor, 0.6), sx * 0.2, 0.68, -0.1, g); }
    mesh(rbox(0.46, 0.05, 0.05, 0.02), M(cor, 0.6), 0, 0.88, -0.1, g); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const r = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8), M("#FFFFFF", 0.5), sx * 0.2, 0.06, sz * 0.12, g); r.rotation.z = Math.PI / 2; } return g; };
  // celular com a conversa do grupo (tela em canvas): K.O.celular(pai) → grupo; userData.tela para trocar a textura
  O.celular = (p, x = 0, y = 0, z = 0, linhas = ["Achadinhos 2R", "Mamãe & Bebê"]) => { const g = g3(p, x, y, z); mesh(rbox(0.12, 0.22, 0.02, 0.012), M("#2A2530", 0.3), 0, 0, 0, g);
    const tela = mesh(new THREE.PlaneGeometry(0.105, 0.2), new THREE.MeshStandardMaterial({ map: tex((c, w, h) => { c.fillStyle = "#ECE5DD"; c.fillRect(0, 0, w, h); c.fillStyle = "#1F8F5F"; c.fillRect(0, 0, w, 110);
      c.fillStyle = "#fff"; c.font = "900 34px Nunito, sans-serif"; c.fillText(linhas[0], 24, 52); c.font = "700 26px Nunito, sans-serif"; c.fillText(linhas[1] || "", 24, 90);
      [[160, "#FFFFFF"], [280, "#DCF8C6"], [400, "#FFFFFF"], [520, "#DCF8C6"], [640, "#FFFFFF"]].forEach(([yy, cc], i) => { c.fillStyle = cc; c.fillRect(i % 2 ? 110 : 24, yy, 140 + (i % 3) * 30, 90); c.fillStyle = "#F0567A"; c.fillRect((i % 2 ? 110 : 24) + 14, yy + 56, 70, 18); }); }, 256, 512), emissive: "#ffffff", emissiveIntensity: 0.0, roughness: 0.4 }), 0, 0, 0.0115, g);
    tela.castShadow = false; g.userData.tela = tela; return g; };
  O.naninha = (p, x = 0, y = 0, z = 0, s = 1) => { const n = P.naninha(s); n.position.set(x, y, z); p.add(n); return n; };

  // ---------- elenco fixo (mesmas roupas em todos os vídeos)
  const bolinhas = (fundo, bola) => TM((g, w, h) => { g.fillStyle = fundo; g.fillRect(0, 0, w, h); g.fillStyle = bola; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) g.fillRect(x * 64 + (y % 2) * 32 + 24, y * 64 + 24, 14, 14); });
  const ELENCO = {
    // a mãe que assiste ("você"), Mari: cabelo castanho comprido, cardigã rosa, calça lilás
    mari: (o = {}) => P.pessoa({ roupa: M("#F4A3A8", 0.85), calca: "#8F74B0", barra: "#A283BE", cabelo: "#5B3426", longo: true, pele: "#F2C8AE", botoes: "#FFF6EC", sola: "#F0708F", gola: "#FFF6EC", ...o }),
    // a amiga Júlia: cabelo preto comprido, blusa verde-menta, jeans
    julia: (o = {}) => P.pessoa({ roupa: M("#8ED3B5", 0.85), calca: "#3E5C9A", barra: "#5D7DBA", cabelo: "#3A2630", longo: true, pele: "#E7B08E", botoes: "#FFFFFF", brilho: "#4A3540", sola: "#7FC8A9", ...o }),
    // o marido (Rafa): cabelo curto escuro, barba, camisa azul, calça marinho
    marido: (o = {}) => P.pessoa({ roupa: M("#6FA8DC", 0.85), calca: "#34466E", cabelo: "#3A2A24", curto: true, barba: "#3A2A24", pele: "#EBC0A0", sapato: "#FFFFFF", sola: "#34466E", gola: "#FFFFFF", ...o }),
    // a avó: coque grisalho, óculos, vestido lilás de bolinha
    avo: (o = {}) => P.pessoa({ roupa: bolinhas("#B99BDB", "#E7DAF6"), vestido: true, calca: "#EDB892", cabelo: "#DCD6DB", sobrancelha: "#B8AEB6", coque: true, oculos: "#7A3A55", sapato: "#8A5A4A", sola: "#6B3F33", broche: "#F6C744", manga: "curta", ...o }),
    // pediatra: jaleco branco com estetoscópio
    pediatra: (o = {}) => { const p = P.pessoa({ roupa: M("#FFFFFF", 0.8), calca: "#3A4A66", cabelo: "#3B2A24", curto: true, pele: "#C98F68", sapato: "#3A4A66", sola: "#2A3450", botoes: "#7FC8A9", gola: "#7FC8A9", ...o });
      const t = mesh(new THREE.TorusGeometry(0.11, 0.014, 6, 4, Math.PI), M("#3A4A66", 0.5), 0, 0.74, 0.16, p); t.rotation.z = Math.PI; mesh(rbox(0.06, 0.06, 0.03, 0.015), M("#9AA8BC", 0.4), 0, 0.6, 0.165, p); return p; },
    bebe: (o = {}) => P.bebe(o),
  };
  // pessoa(nome, x, z, ry, sala) já posicionada; o bebê no colo: noColo(mãe) → bebê encaixado (pose "colo")
  function pessoa(nome, sala, x = 0, z = 0, ry = 0, o = {}) { const p = ELENCO[nome](o); p.position.set(x, 0, z); p.rotation.y = ry; sala.add(p); p.userData.nome = nome; return p; }
  function noColo(mae, o = {}) { P.aplicarPose(mae, "colo"); const b = P.bebe(o); b.position.set(0.03, 0.66, 0.28); b.rotation.set(0.8, 0, -0.32); b.scale.setScalar(1.1); mae.add(b);
    P.expr(b, o.dormindo ? "dormindo" : "feliz"); return b; }
  P.expr = P.expr || (() => {});
  // bebê no berço (barriga pra cima)
  function noBerco(berco, o = {}) { const b = P.bebe(o); b.position.set(-0.05, 0.57, 0.02); b.scale.setScalar(1.1); berco.add(b); if (!o.dormindo) { b.userData.rosto.olhos.visible = true; b.userData.rosto.fechados.visible = false; } return b; }

  // bebê de bruços com a cabeça erguida (tummy time); ry = para onde a cabeça aponta (0,785 = cabeça para a esquerda da tela, 2,36 = para a câmera)
  function deBrucos(sala, x, z, ry = 0.785, esc = 1.3) { const b = P.bebe(); b.rotation.order = "YXZ"; b.rotation.x = Math.PI; b.rotation.y = ry; b.scale.setScalar(esc);
    b.position.set(x, 0.095 * esc, z); b.userData.cabeca.rotation.z = Math.PI / 2 + 1.8; b.userData.cabeca.position.y -= 0.06; b.userData.cabeca.position.x -= 0.03; b.userData.rosto.olhos.visible = true; b.userData.rosto.fechados.visible = false; sala.add(b); return b; }
  // adulto deitado de bruços no chão, olhando para a frente (ry: para onde a cabeça aponta; 2,36 = cabeça para a direita-fundo da tela)
  function deitaDeBrucos(p, ry = 2.36) { p.rotation.order = "YXZ"; p.rotation.x = Math.PI / 2; p.rotation.y = ry; p.position.y = 0.17; p.userData.cabeca.rotation.x = -1.2; }

  // ---------- posição de um objeto no sistema do world (para mirar câmera ou levar objetos de mão em mão)
  const local = (obj, v = new THREE.Vector3()) => { obj.updateMatrixWorld(true); obj.getWorldPosition(v); world.worldToLocal(v); return v; };
  const mao = (p, lado = "bD") => local(p.userData[lado].mao);

  // ---------- câmera isométrica: alvo (tx,ty,tz), fov (menor = mais perto), ey (altura do olhar: 0,82 normal, 2–3 de cima, 9 = vista de cima)
  const C = { tx: 0, ty: 0.75, tz: 0, fov: 25, dist: 22, ey: 0.82 };
  const FULL = { tx: 0, ty: 0.75, tz: 0, fov: 25, ey: 0.82 };
  const DIR = new THREE.Vector3();
  // camera(t, {alvo:[x,y,z] | objeto, fov, ey, dur, ease}): dur 0 = corte seco
  function camera(t, o = {}) { const v = {}; if (o.alvo) { const a = Array.isArray(o.alvo) ? { x: o.alvo[0], y: o.alvo[1], z: o.alvo[2] } : local(o.alvo); v.tx = a.x; v.ty = a.y; v.tz = a.z; }
    if (o.fov != null) v.fov = o.fov; if (o.ey != null) v.ey = o.ey;
    if (!o.dur) tl.set(C, v, t); else tl.to(C, { ...v, duration: o.dur, ease: o.ease || "sine.inOut" }, t); }

  // ---------- giro da caixa entre cenas (a sala troca no meio do giro)
  const st = { spin: 0, sc: 1 };
  let salaInicial = null;
  function abre(nome, t = 0) { salaInicial = nome; for (const [k, r] of Object.entries(salas)) r.visible = k === nome;
    tl.fromTo(st, { spin: -0.25, sc: 0.92 }, { spin: 0, sc: 1, duration: 0.9, ease: "back.out(1.6)", immediateRender: false }, t); }
  function gira(t, para, extra) {
    tl.set(C, FULL, t);
    tl.fromTo(st, { spin: 0 }, { spin: Math.PI * 2, duration: 0.75, ease: "power2.inOut", immediateRender: false }, t);
    tl.fromTo(st, { sc: 1 }, { sc: 0.9, duration: 0.375, yoyo: true, repeat: 1, ease: "sine.inOut", immediateRender: false }, t);
    for (const [k, r] of Object.entries(salas)) tl.set(r, { visible: k === para }, t + 0.37);
    if (extra) extra(t + 0.37);
  }

  // ---------- tempo das palavras: T("palavra", depoisDe) → segundo em que a palavra começa
  const norm = (x) => x.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
  function T(p, depois = 0) { const n = norm(p); const w = W.find((w) => w.inicio >= depois - 0.3 && norm(w.palavra).startsWith(n)); if (!w) throw new Error("palavra não encontrada: " + p); return w.inicio; }

  // ---------- camada de texto (os elementos ficam no ui do video.json)
  const pop = (id, t, d = 0.35) => tl.fromTo(id, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: d, ease: "back.out(2)", immediateRender: false }, t);
  const off = (id, t) => tl.to(id, { opacity: 0, duration: 0.12 }, t);
  const carimbo = (id, t) => tl.fromTo(id, { opacity: 0, scale: 2.2 }, { opacity: 1, scale: 1, duration: 0.22, ease: "power4.in", immediateRender: false }, t);
  const contador = (id, de, ate, t, dur = 1, fmt = (v) => Math.round(v)) => { const o = { v: de }; tl.fromTo(o, { v: de }, { v: ate, duration: dur, ease: "power1.inOut", immediateRender: false,
    onUpdate: () => { document.querySelector(id).textContent = fmt(o.v); } }, t); document.querySelector(id).textContent = fmt(de); };

  // ---------- chamada final padrão (sala amarela com a logo, presentes e o elenco acenando)
  function chamada(t, quem = ["julia", "avo"]) {
    const s = sala("chamada", { piso: "rosa", parede: "amarelo" });
    const img = document.getElementById("logoimg"); const lt = new THREE.Texture(img); lt.colorSpace = THREE.SRGBColorSpace;
    mesh(rbox(1.0, 1.0, 0.05, 0.03), M("#FFFFFF", 0.6), 0.1, 1.75, -1.57, s);
    mesh(new THREE.PlaneGeometry(0.86, 0.86), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.8 }), 0.1, 1.75, -1.54, s);
    const pres = [[-1.1, -1.1, 0.4, "#F0708F"], [-0.75, -1.25, 0.3, "#6FB7E9"], [-1.25, -0.7, 0.28, "#FFC94D"], [1.1, -1.15, 0.36, "#7FC8A9"], [1.25, -0.75, 0.26, "#B59AE0"], [-1.2, 0.9, 0.3, "#F0708F"], [1.2, 1.0, 0.34, "#6FB7E9"]].map(([x, z, sz, c]) => O.presente(s, x, z, sz, c));
    const pos = [[0.35, 0.2], [-0.45, 0.55], [0.95, 0.7]];
    const gente = quem.map((n, i) => pessoa(n, s, pos[i][0], pos[i][1], 0.75));
    quadro((tt) => { gente.forEach((p, i) => { P.aplicarPose(p, "aceno"); p.userData.bD.ombro.rotation.z += 0.3 * Math.sin(tt * 9 + i); p.position.y = Math.abs(Math.sin(tt * 4 + i * 1.3)) * 0.04; P.expr(p, "aberta"); });
      pres.forEach((p, i) => { p.rotation.y = 0.2 * Math.sin(tt * 2 + i); }); if (img.complete && img.naturalWidth && !lt.userData.ok) { lt.needsUpdate = true; lt.userData.ok = true; } });
    gira(t - 0.3, "chamada");
    tl.to(C, { fov: 23, duration: 6, ease: "sine.inOut" }, t + 0.5);
    pop("#faixa", t); tl.fromTo("#faixa", { scale: 1 }, { scale: 1.06, duration: 0.35, yoyo: true, repeat: 7, ease: "sine.inOut", immediateRender: false }, T("comenta", t - 0.5));
    pop("#marca", t + 0.4);
    return s;
  }

  // ---------- quadro a quadro
  const quadros = [];
  const quadro = (fn) => quadros.push(fn);
  function render() { const t = tl.time();
    world.rotation.y = st.spin; world.scale.setScalar(st.sc); world.updateMatrixWorld(true);
    for (const f of quadros) f(t);
    const T0 = new THREE.Vector3(C.tx, C.ty, C.tz); DIR.set(1, C.ey, 1).normalize(); cam.position.copy(T0).addScaledVector(DIR, C.dist);
    cam.fov = C.fov; cam.updateProjectionMatrix(); cam.lookAt(T0); R.render(S, cam); }
  function fechar() {
    tl.set({}, {}, DUR);
    tl.eventCallback("onUpdate", render);
    const _seek = tl.seek.bind(tl); tl.seek = (...a) => { const r = _seek(...a); render(); return r; };
    render();
  }

  return { THREE, R, S, cam, world, M, mesh, rbox, tex, TM, g3, P, O, ELENCO, pessoa, noColo, noBerco, deBrucos, deitaDeBrucos, sala, salas, local, mao,
    C, FULL, camera, abre, gira, st, T, pop, off, carimbo, contador, chamada, quadro, render, fechar, tl, DUR, W };
}
