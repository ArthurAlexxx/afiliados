// Kit da caixa 3D · Achadinhos 2R · Acessórios Masculinos.
// Diorama isométrico escuro (marinho, grafite, nogueira) com detalhes dourados da logo: renderer, caixa, salas, objetos,
// elenco, câmera, giro, camada de texto e chamada final. Cada vídeo escreve só o seu cena.js (ver README.md e exemplos/).
import * as THREE from "three";
import { criarPecas } from "./pecas.js";
import { criarModelos } from "./modelos.js";

export const OURO = "#D9AE4E";

export function criarCaixa({ tl, DUR, W }) {
  // ---------- renderer
  const canvas = document.getElementById("gl");
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(1080, 1920, false);
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
  const S = new THREE.Scene(); S.background = new THREE.Color("#141A24");
  const cam = new THREE.PerspectiveCamera(25, 1080 / 1920, 1, 60);

  // ---------- ajudantes de modelagem
  const M = (c, r = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: metal });
  const OURO_M = () => M(OURO, 0.3, 0.6);
  function mesh(geo, mat, x = 0, y = 0, z = 0, parent = S) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
  function rbox(w, h, d, r = 0.03) { const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4); const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
      const c = new THREE.Vector3(THREE.MathUtils.clamp(v.x, -hx, hx), THREE.MathUtils.clamp(v.y, -hy, hy), THREE.MathUtils.clamp(v.z, -hz, hz));
      const n = v.clone().sub(c); if (n.length() > 0) { n.setLength(r); v.copy(c.add(n)); } p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g; }
  const cil = (r, h, seg = 24) => new THREE.CylinderGeometry(r, r, h, seg);
  function tex(draw, w = 512, h = 512, rep = [1, 1]) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 4; return t; }
  const TM = (draw, rough = 0.9, w = 512, h = 512, rep = [1, 1]) => new THREE.MeshStandardMaterial({ map: tex(draw, w, h, rep), roughness: rough });
  const g3 = (parent, x = 0, y = 0, z = 0, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g; };
  const MOD = criarModelos(THREE);
  const P = criarPecas(THREE, { M, mesh, rbox, MOD });

  // ---------- luz: chave quente + recorte frio (clima de loja/closet à noite)
  S.add(new THREE.HemisphereLight("#FFF1E0", "#3A4458", 1.35));
  const sun = new THREE.DirectionalLight("#FFE6C4", 2.4); sun.position.set(-2.5, 4.5, 3.5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 6; sun.shadow.bias = -0.001; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 15 }); S.add(sun);
  const rim = new THREE.DirectionalLight("#9CC2FF", 0.7); rim.position.set(3, 2.5, -2); S.add(rim);
  const fill = new THREE.DirectionalLight("#FFF4E6", 0.9); fill.position.set(4, 3, 4); S.add(fill); // ilumina os rostos de frente para a câmera

  // ---------- a caixa (fixa): base grafite com filete dourado e duas paredes grossas. Chão 3,2 × 3,2 (de -1,6 a 1,6)
  const world = new THREE.Group(); S.add(world);
  const boxM = M("#2B313C", 0.7), ouroM = OURO_M();
  mesh(rbox(3.5, 0.32, 3.5, 0.05), boxM, 0.075, -0.16, 0.075, world);
  mesh(rbox(3.52, 0.04, 3.52, 0.015), ouroM, 0.075, -0.33, 0.075, world);
  mesh(rbox(3.5, 2.9, 0.15, 0.04), boxM, 0.075, 1.13, -1.675, world);
  mesh(rbox(0.15, 2.9, 3.5, 0.04), boxM, -1.675, 1.13, 0.075, world);
  mesh(rbox(3.5, 0.04, 0.17, 0.015), ouroM, 0.075, 2.6, -1.675, world);
  mesh(rbox(0.17, 0.04, 3.5, 0.015), ouroM, -1.675, 2.6, 0.075, world);

  // ---------- texturas de piso e parede (aleatório com semente: o render roda em vários processos e tudo tem que sair igual)
  let semente = 7; const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  const tabuas = (cs, sombra = "rgba(0,0,0,.28)") => (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = cs[i % cs.length]; g.fillRect(0, i * h / 8, w, h / 8); g.fillStyle = sombra; g.fillRect(0, i * h / 8, w, 3);
    g.fillRect(((i * 197) % 5) * w / 5, i * h / 8, 3, h / 8); } };
  const xadrez = (a, b) => (g, w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x * w / 8, y * h / 8, w / 8, h / 8); } };
  const liso = (c, ruido = 0.05) => (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * ruido})`; g.fillRect(rnd() * w, rnd() * h, 3, 3); } };
  const marmore = (g, w, h) => { g.fillStyle = "#ECE9E4"; g.fillRect(0, 0, w, h); g.strokeStyle = "rgba(120,120,130,.35)"; g.lineWidth = 2;
    for (let i = 0; i < 9; i++) { g.beginPath(); let x = rnd() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (rnd() - 0.5) * 60; y += 40; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = "rgba(0,0,0,.18)"; for (let i = 1; i < 4; i++) { g.fillRect(i * w / 4, 0, 2, h); g.fillRect(0, i * h / 4, w, 2); } };
  const PISOS = {
    nogueira: tabuas(["#6B4A33", "#5E412D", "#73503A", "#664632"]),
    carvalho: tabuas(["#B48A62", "#A97F58", "#BD946B", "#AF855D"], "rgba(0,0,0,.2)"),
    concreto: liso("#8E9096", 0.08),
    xadrez: xadrez("#1E2129", "#E9E5DC"),
    marmore,
    carpete: liso("#3A4150", 0.12),
  };
  const parede = (base, rodape, ripas = false) => (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h);
    if (ripas) { g.fillStyle = "rgba(0,0,0,.18)"; for (let i = 0; i < 16; i++) g.fillRect(i * w / 16, 0, 3, h * 0.72); }
    g.fillStyle = rodape; g.fillRect(0, h * 0.72, w, h * 0.28); g.fillStyle = OURO; g.fillRect(0, h * 0.71, w, 6); };
  const tijolo = (g, w, h) => { g.fillStyle = "#8A4B37"; g.fillRect(0, 0, w, h); g.fillStyle = "#B8A89A"; for (let y = 0; y < 16; y++) { g.fillRect(0, y * h / 16, w, 3);
    for (let x = 0; x < 6; x++) g.fillRect(x * w / 6 + (y % 2) * w / 12, y * h / 16, 3, h / 16); } };
  const PAREDES = {
    marinho: parede("#24324A", "#1B263A", true), grafite: parede("#3A3F48", "#2C3038"), musgo: parede("#3F4D3A", "#2F3A2B", true),
    areia: parede("#D8C7AE", "#BFA988"), terracota: parede("#A65A3E", "#8A4A33"), cinza: parede("#BFC3C9", "#9EA3AB"), tijolo,
  };

  // ---------- salas: cada uma é um grupo dentro do world; só uma fica visível por vez (troca no giro)
  const salas = {};
  function sala(nome, { piso = "nogueira", parede: pc = "marinho" } = {}) {
    const g = new THREE.Group(); g.visible = false; g.name = nome; world.add(g); salas[nome] = g;
    mesh(new THREE.PlaneGeometry(3.2, 3.2), TM(PISOS[piso] || PISOS.nogueira, 0.75, 512, 512, [2, 2]), 0, 0.001, 0, g).rotation.x = -Math.PI / 2;
    const pm = TM(PAREDES[pc] || PAREDES.marinho, 0.95);
    mesh(new THREE.PlaneGeometry(3.2, 2.58), pm, 0, 1.29, -1.598, g);
    mesh(new THREE.PlaneGeometry(3.2, 2.58), pm, -1.598, 1.29, 0, g).rotation.y = Math.PI / 2;
    return g;
  }
  // coloca um grupo na parede do fundo (z = -1,6) ou na da esquerda (x = -1,6), de frente pra sala
  const naParede = (g, x, y, esq = false) => { if (esq) { g.position.set(-1.57, y, x); g.rotation.y = Math.PI / 2; } else g.position.set(x, y, -1.57); return g; };

  // ---------- objetos (todos em blocos; x,z no chão da sala; devolvem o grupo)
  const O = {};
  // --- casa
  O.tapete = (p, x, z, w = 1.6, d = 1.2, cor = "#5A4636", cor2 = "#6E5744") => { mesh(rbox(w, 0.015, d, 0.007), M(cor, 1), x, 0.008, z, p); mesh(rbox(w - 0.2, 0.02, d - 0.2, 0.008), M(cor2, 1), x, 0.012, z, p); };
  O.quadro = (p, x, y, cor = "#C9A24A", esq = false) => { const g = naParede(g3(p), x, y, esq);
    mesh(rbox(0.6, 0.7, 0.04, 0.01), M("#1B1E24", 0.6), 0, 0, 0, g); mesh(new THREE.PlaneGeometry(0.48, 0.58), M("#E9E3D6", 0.8), 0, 0, 0.022, g).castShadow = false;
    mesh(new THREE.PlaneGeometry(0.22, 0.22), M(cor, 0.5), 0, 0.06, 0.025, g).castShadow = false; mesh(new THREE.PlaneGeometry(0.3, 0.02), M("#1B1E24", 0.6), 0, -0.14, 0.025, g); return g; };
  O.janela = (p, x, y = 1.85, esq = false) => { const g = naParede(g3(p), x, y, esq);
    mesh(rbox(0.9, 0.75, 0.04, 0.02), M("#1B1E24", 0.5), 0, 0, 0, g); mesh(new THREE.PlaneGeometry(0.8, 0.65), new THREE.MeshStandardMaterial({ color: "#7FA6D6", emissive: "#2A4A7A", emissiveIntensity: 0.4, roughness: 0.3 }), 0, 0, 0.025, g);
    mesh(new THREE.PlaneGeometry(0.03, 0.65), M("#1B1E24", 0.5), 0, 0, 0.03, g); return g; };
  O.prateleira = (p, x, y = 1.75, esq = false) => { const g = naParede(g3(p), x, y, esq); g.position.z += esq ? 0 : 0.1; if (esq) g.position.x += 0.1;
    mesh(rbox(1.2, 0.05, 0.22, 0.015), M("#4A3424", 0.7), 0, 0, 0, g); mesh(rbox(0.04, 0.12, 0.04, 0.01), ouroM, -0.5, -0.06, 0, g); mesh(rbox(0.04, 0.12, 0.04, 0.01), ouroM, 0.5, -0.06, 0, g); return g; };
  O.planta = (p, x, z) => { const g = g3(p, x, 0, z); mesh(rbox(0.3, 0.34, 0.3, 0.04), M("#1E2129", 0.6), 0, 0.17, 0, g);
    mesh(rbox(0.36, 0.36, 0.36, 0.08), M("#4E7A52", 0.8), 0, 0.52, 0, g); mesh(rbox(0.24, 0.28, 0.24, 0.06), M("#3F6A45", 0.8), 0.04, 0.8, 0, g); return g; };
  O.sofa = (p, x, z, cor = "#6B4A33", cor2 = "#5A3D29", ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(rbox(1.5, 0.36, 0.6, 0.06), M(cor, 0.55), 0, 0.22, 0, g);
    mesh(rbox(1.5, 0.5, 0.18, 0.06), M(cor2, 0.55), 0, 0.55, -0.26, g); for (const sx of [-1, 1]) mesh(rbox(0.18, 0.5, 0.6, 0.06), M(cor2, 0.55), sx * 0.75, 0.35, 0, g); return g; }; // couro; assento a y≈0,4
  O.poltrona = (p, x, z, ry = 0, cor = "#7A4E2E") => { const g = g3(p, x, 0, z, ry); mesh(rbox(0.7, 0.36, 0.62, 0.06), M(cor, 0.5), 0, 0.24, 0, g);
    mesh(rbox(0.7, 0.62, 0.16, 0.06), M(cor, 0.5), 0, 0.62, -0.25, g); for (const sx of [-1, 1]) mesh(rbox(0.14, 0.42, 0.62, 0.05), M(cor, 0.5), sx * 0.33, 0.4, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(rbox(0.05, 0.08, 0.05, 0.01), ouroM, sx * 0.3, 0.04, sz * 0.26, g); return g; };
  O.cama = (p, x, z, ry = 0, cor = "#3A4D6A") => { const g = g3(p, x, 0, z, ry); mesh(rbox(1.5, 0.3, 1.9, 0.05), M("#4A3424", 0.8), 0, 0.15, 0, g); mesh(rbox(1.44, 0.14, 1.84, 0.06), M("#E9E4DA", 0.9), 0, 0.37, 0, g);
    mesh(rbox(1.46, 0.08, 1.2, 0.05), M(cor, 0.9), 0, 0.46, 0.33, g); for (const sx of [-1, 1]) mesh(rbox(0.6, 0.12, 0.34, 0.06), M("#F2EEE6", 0.9), sx * 0.36, 0.5, -0.7, g);
    mesh(rbox(1.6, 0.8, 0.12, 0.05), M("#3A2A1E", 0.8), 0, 0.4, -0.98, g); return g; }; // colchão a y≈0,45; cabeceira em -z
  O.mesa = (p, x, z, w = 1.1, d = 0.6, cor = "#4A3424") => { const g = g3(p, x, 0, z); mesh(rbox(w, 0.07, d, 0.02), M(cor, 0.6), 0, 0.72, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(rbox(0.05, 0.7, 0.05, 0.02), M("#1B1E24", 0.5), sx * (w / 2 - 0.06), 0.35, sz * (d / 2 - 0.06), g); return g; }; // tampo a y=0,76
  O.comoda = (p, x, z, w = 1.2, ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(rbox(w, 0.78, 0.48, 0.03), M("#4A3424", 0.6), 0, 0.39, 0, g);
    const gavetas = []; for (let i = 0; i < 3; i++) { const gv = g3(g, 0, 0.16 + i * 0.24, 0.24); mesh(rbox(w - 0.08, 0.2, 0.03, 0.02), M("#5A4030", 0.6), 0, 0, 0, gv); mesh(rbox(0.18, 0.025, 0.03, 0.01), ouroM, 0, 0, 0.025, gv); gavetas.push(gv); }
    g.userData.gavetas = gavetas; return g; }; // tampo a y=0,78; gavetas[i].position.z abre
  O.espelho = (p, x, y = 1.4, esq = false, w = 0.7, h = 1.0) => { const g = naParede(g3(p), x, y, esq);
    mesh(rbox(w + 0.08, h + 0.08, 0.04, 0.02), ouroM, 0, 0, 0, g); mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: "#B9C6D3", roughness: 0.05, metalness: 0.7 }), 0, 0, 0.025, g).castShadow = false; return g; };
  O.pia = (p, x, z, ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(rbox(0.8, 0.8, 0.48, 0.03), M("#2B313C", 0.6), 0, 0.4, 0, g); mesh(rbox(0.84, 0.05, 0.52, 0.02), M("#ECE9E4", 0.3), 0, 0.82, 0, g);
    mesh(rbox(0.42, 0.04, 0.3, 0.05), M("#C9D3DC", 0.15, 0.3), 0, 0.85, 0.03, g); const t = mesh(rbox(0.04, 0.18, 0.04, 0.01), M("#C9CED6", 0.2, 0.8), 0, 0.94, -0.16, g);
    mesh(rbox(0.04, 0.04, 0.14, 0.01), M("#C9CED6", 0.2, 0.8), 0, 1.02, -0.1, g); return g; }; // tampo a y=0,85
  O.vapor = (p, x, y, z) => { const g = g3(p, x, y, z); const nuvens = [0, 1, 2, 3, 4].map((i) => mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshStandardMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.45, roughness: 1 }), (i % 3 - 1) * 0.12, i * 0.12, (i % 2) * 0.1, g));
    nuvens.forEach((n) => (n.castShadow = false)); g.userData.nuvens = nuvens; return g; }; // anime: g.userData.nuvens[i].position.y / material.opacity
  O.piscina = (p, x, z, w = 1.6, d = 1.1) => { const g = g3(p, x, 0, z); mesh(rbox(w + 0.16, 0.12, d + 0.16, 0.03), M("#ECE9E4", 0.5), 0, 0.06, 0, g);
    const agua = mesh(rbox(w, 0.04, d, 0.02), new THREE.MeshStandardMaterial({ color: "#3FA7D6", roughness: 0.1, transparent: true, opacity: 0.85 }), 0, 0.11, 0, g); g.userData.agua = agua; return g; };
  O.celular = (p, x = 0, y = 0, z = 0) => { const g = g3(p, x, y, z); mesh(rbox(0.12, 0.22, 0.02, 0.012), M("#14181F", 0.3), 0, 0, 0, g);
    mesh(new THREE.PlaneGeometry(0.105, 0.2), new THREE.MeshStandardMaterial({ color: "#2A3A55", emissive: "#4A6A9A", emissiveIntensity: 0.6, roughness: 0.4 }), 0, 0, 0.0115, g).castShadow = false; return g; };
  O.calendario = (p, x, y, esq = false) => { const g = naParede(g3(p), x, y, esq); mesh(rbox(0.5, 0.56, 0.03, 0.01), M("#F2EEE6", 0.8), 0, 0, 0, g);
    mesh(rbox(0.5, 0.12, 0.035, 0.01), M("#A63D3D", 0.6), 0, 0.22, 0, g); for (let i = 0; i < 12; i++) mesh(rbox(0.06, 0.05, 0.01, 0.005), M("#3A3F48", 0.6), -0.18 + (i % 4) * 0.12, 0.08 - Math.floor(i / 4) * 0.1, 0.02, g); return g; };

  // --- loja, closet e barbearia
  O.arara = (p, x, z, ry = 0, cores = ["#E9E4DA", "#24324A", "#7A4E2E", "#3F4D3A", "#1E2129"]) => { const g = g3(p, x, 0, z, ry);
    for (const sx of [-1, 1]) { mesh(rbox(0.04, 1.45, 0.04, 0.01), M("#1B1E24", 0.4, 0.5), sx * 0.6, 0.725, 0, g); mesh(rbox(0.04, 0.03, 0.4, 0.01), M("#1B1E24", 0.4, 0.5), sx * 0.6, 0.015, 0, g); }
    mesh(rbox(1.24, 0.03, 0.03, 0.01), ouroM, 0, 1.43, 0, g);
    const pecas = cores.map((c, i) => { const c1 = O.camisa(g, -0.44 + i * 0.22, 1.4, 0, c); c1.rotation.y = Math.PI / 2 - 0.15; c1.scale.setScalar(0.85); return c1; });
    g.userData.pecas = pecas; return g; };
  O.camisa = (p, x, y, z, cor = "#E9E4DA", gola = "#FFFFFF") => { const g = g3(p, x, y, z); // pendurada no cabide; o gancho fica em (x, y, z)
    mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 12, Math.PI * 1.5), ouroM, 0, 0.01, 0, g); mesh(rbox(0.36, 0.02, 0.02, 0.01), M("#4A3424", 0.6), 0, -0.04, 0, g);
    mesh(rbox(0.34, 0.46, 0.06, 0.03), M(cor, 0.85), 0, -0.28, 0, g); for (const sx of [-1, 1]) { const m = mesh(rbox(0.09, 0.3, 0.06, 0.025), M(cor, 0.85), sx * 0.2, -0.2, 0, g); m.rotation.z = sx * 0.15; }
    for (const sx of [-1, 1]) { const c = mesh(rbox(0.08, 0.05, 0.01, 0.01), M(gola, 0.8), sx * 0.04, -0.07, 0.032, g); c.rotation.z = sx * 0.5; } return g; };
  O.dobrada = (p, x, y, z, cor = "#E9E4DA") => { const g = g3(p, x, y, z); mesh(rbox(0.32, 0.06, 0.26, 0.02), M(cor, 0.9), 0, 0.03, 0, g); mesh(rbox(0.3, 0.01, 0.12, 0.005), M(cor, 0.7), 0, 0.062, 0.05, g); return g; };
  O.guardaRoupa = (p, x, z, w = 1.4, ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(rbox(w, 2.1, 0.55, 0.03), M("#3A2A1E", 0.6), 0, 1.05, 0, g);
    mesh(rbox(w - 0.1, 2.0, 0.02, 0.01), M("#1E1712", 0.8), 0, 1.05, 0.27, g); const portas = [-1, 1].map((sx) => { const pg = g3(g, sx * (w / 2 - 0.03), 0, 0.28); mesh(rbox(w / 2 - 0.04, 2.0, 0.04, 0.02), M("#4A3424", 0.6), -sx * (w / 4 - 0.01), 1.05, 0, pg);
      mesh(rbox(0.03, 0.3, 0.04, 0.01), ouroM, -sx * (w / 2 - 0.12), 1.1, 0.03, pg); return pg; });
    g.userData.portas = portas; return g; }; // abrir: portas[0].rotation.y = -1.6, portas[1].rotation.y = 1.6
  O.vitrine = (p, x, z, w = 1.2, ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(rbox(w, 0.75, 0.5, 0.03), M("#1E2129", 0.5), 0, 0.375, 0, g);
    mesh(rbox(w + 0.02, 0.03, 0.52, 0.01), ouroM, 0, 0.765, 0, g); mesh(rbox(w, 0.3, 0.5, 0.02), new THREE.MeshStandardMaterial({ color: "#CFE3F2", transparent: true, opacity: 0.22, roughness: 0.05 }), 0, 0.93, 0, g).castShadow = false;
    mesh(rbox(w - 0.08, 0.02, 0.44, 0.01), M("#2C3038", 0.4), 0, 0.79, 0, g); return g; }; // apoiar objetos a y≈0,8
  O.pedestal = (p, x, z, h = 0.7) => { const g = g3(p, x, 0, z); mesh(rbox(0.42, h, 0.42, 0.03), M("#1E2129", 0.5), 0, h / 2, 0, g); mesh(rbox(0.44, 0.03, 0.44, 0.01), ouroM, 0, h, 0, g);
    g.userData.topo = h + 0.02; return g; };
  O.holofote = (p, x, z, cor = "#FFE6B0") => { const l = new THREE.SpotLight(cor, 6, 4, 0.45, 0.5); l.position.set(x, 2.5, z); const alvo = new THREE.Object3D(); alvo.position.set(x, 0, z); p.add(alvo); l.target = alvo; p.add(l); return l; };
  O.cadeiraBarbeiro = (p, x, z, ry = 0) => { const g = g3(p, x, 0, z, ry); mesh(cil(0.22, 0.04), M("#C9CED6", 0.2, 0.8), 0, 0.02, 0, g); mesh(cil(0.05, 0.36), M("#C9CED6", 0.2, 0.8), 0, 0.2, 0, g);
    mesh(rbox(0.62, 0.14, 0.58, 0.06), M("#8E2F2F", 0.5), 0, 0.44, 0, g); mesh(rbox(0.58, 0.66, 0.12, 0.06), M("#8E2F2F", 0.5), 0, 0.82, -0.24, g);
    for (const sx of [-1, 1]) mesh(rbox(0.08, 0.06, 0.5, 0.02), M("#C9CED6", 0.2, 0.8), sx * 0.33, 0.62, 0, g); return g; }; // assento a y≈0,5
  O.poste = (p, x, z) => { const g = g3(p, x, 1.0, z); const t = tex((c, w, h) => { c.fillStyle = "#fff"; c.fillRect(0, 0, w, h); for (let i = -4; i < 12; i++) { c.fillStyle = i % 2 ? "#C23B3B" : "#2E5AA8"; c.save(); c.translate(i * 40, 0); c.rotate(0.5); c.fillRect(0, -50, 20, h * 2); c.restore(); } }, 256, 256);
    const c1 = mesh(cil(0.08, 0.5), new THREE.MeshStandardMaterial({ map: t, roughness: 0.3 }), 0, 0, 0, g); mesh(cil(0.1, 0.06), M("#C9CED6", 0.2, 0.8), 0, 0.28, 0, g); mesh(cil(0.1, 0.06), M("#C9CED6", 0.2, 0.8), 0, -0.28, 0, g);
    g.userData.listras = c1; return g; }; // barbearia: gire listras.rotation.y

  // --- os produtos do nicho (escala de "objeto na mão"; para close, use s maior)
  // perfume e hidratante das referências (modelos.js); s = escala (1 = tamanho na mão do personagem)
  O.perfume = (p, x = 0, y = 0, z = 0, s = 1, cor) => { const g = MOD.perfume(cor ? { liquido: cor } : {}); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g); return g; }; // topo a y≈0,25·s; userData { tampa, liquido, bico }
  O.hidratante = (p, x = 0, y = 0, z = 0, s = 1, ry = 0) => { const g = MOD.hidratante(); g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = ry; p.add(g); return g; }; // topo a y≈0,3·s; userData { pump, bico }
  O.bone = (p, x = 0, y = 0, z = 0, s = 1, ry = 0, cor) => { const g = MOD.bone(cor ? { cor } : {}); g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = ry; p.add(g); return g; };
  // relógio de pulso solto (vitrine): pulseira fechada em volta de x, mostrador para +z; userData.hora(h, m, s)
  O.relogioPulso = (p, x = 0, y = 0, z = 0, s = 1, ry = 0, cores = {}) => { const g = g3(p, x, y, z, ry); g.scale.setScalar(s); const r = MOD.relogio(cores); r.rotation.z = Math.PI / 2; g.add(r);
    g.userData = r.userData; return g; }; // centro do pulso na origem: apoie com y ≈ 0,05·s
  // borrifo: nuvem de partículas douradas; anime userData.t de 0 a 1 com tl.to (0 = escondido)
  O.borrifo = (p, cor = "#F2D488") => { const g = g3(p); const pts = []; for (let i = 0; i < 18; i++) { const m = mesh(new THREE.SphereGeometry(0.014 + (i % 3) * 0.006, 8, 6), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.9 }), 0, 0, 0, g);
      m.castShadow = false; m.userData.d = [0.25 + ((i * 37) % 10) / 40, (((i * 53) % 10) / 10 - 0.5) * 0.18, (((i * 71) % 10) / 10 - 0.5) * 0.18]; pts.push(m); }
    g.userData.t = 0; quadro(() => { const t = g.userData.t; pts.forEach((m) => { m.visible = t > 0 && t < 1; const [dx, dy, dz] = m.userData.d; m.position.set(dx * t, dy * t, dz * t); m.material.opacity = 0.9 * (1 - t); }); });
    return g; }; // o borrifo sai para +x local; gire o grupo para mirar
  // rastro de cheiro: fitas onduladas que sobem sozinhas; anime userData.forca 0..1 com tl.to (some quando 0)
  O.rastro = (p, x, y, z, cor = "#F0C75A") => { const g = g3(p, x, y, z); const fitas = [0, 1, 2].map((i) => { const f = g3(g, (i - 1) * 0.12, 0, 0);
      for (let k = 0; k < 6; k++) { const m = mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.8 }), 0, k * 0.09, 0, f); m.castShadow = false; } return f; });
    g.userData.forca = 1; quadro((t) => { fitas.forEach((f, i) => f.children.forEach((m, k) => { m.position.x = 0.05 * Math.sin(t * 3 + k * 0.8 + i); m.material.opacity = 0.8 * g.userData.forca * (1 - k / 7); m.visible = g.userData.forca > 0.02; })); });
    return g; };
  // relógio grande de pulso (analógico) em pé, de frente para +z; userData.ponteiros {h, m} giram em z
  O.relogio = (p, x = 0, y = 0, z = 0, s = 1, mostrador = "#14181F", caixa = OURO) => { const g = g3(p, x, y, z); g.scale.setScalar(s);
    const pulseira = M("#3A2A20", 0.6); mesh(rbox(0.16, 0.22, 0.04, 0.03), pulseira, 0, 0.36, -0.01, g); mesh(rbox(0.16, 0.22, 0.04, 0.03), pulseira, 0, -0.06, -0.01, g);
    const cx = mesh(cil(0.17, 0.07, 32), M(caixa, 0.25, 0.7), 0, 0.15, 0, g); cx.rotation.x = Math.PI / 2;
    const md = mesh(cil(0.145, 0.075, 32), M(mostrador, 0.4), 0, 0.15, 0.003, g); md.rotation.x = Math.PI / 2;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; mesh(rbox(0.012, i % 3 ? 0.02 : 0.035, 0.005, 0.003), ouroM, Math.sin(a) * 0.12, 0.15 + Math.cos(a) * 0.12, 0.042, g).rotation.z = -a; }
    const ph = g3(g, 0, 0.15, 0.046), pm = g3(g, 0, 0.15, 0.05); mesh(rbox(0.014, 0.075, 0.005, 0.003), ouroM, 0, 0.035, 0, ph); mesh(rbox(0.01, 0.11, 0.005, 0.003), ouroM, 0, 0.05, 0, pm);
    mesh(rbox(0.03, 0.03, 0.03, 0.008), M(caixa, 0.25, 0.7), 0.185, 0.15, 0, g);
    g.userData.ponteiros = { h: ph, m: pm }; g.userData.hora = (hh, mm) => { pm.rotation.z = -(mm / 60) * Math.PI * 2; ph.rotation.z = -((hh % 12) / 12 + mm / 720) * Math.PI * 2; };
    g.userData.hora(10, 10); return g; }; // ponteiros na hora de vitrine (10h10)
  // relógio digital retrô (estilo anos 80/90, sem marca): visor que acende (userData.luz) e texto do visor (userData.visor(texto))
  O.digital = (p, x = 0, y = 0, z = 0, s = 1) => { const g = g3(p, x, y, z); g.scale.setScalar(s); const preto = M("#1B1E24", 0.5);
    mesh(rbox(0.15, 0.24, 0.035, 0.02), preto, 0, 0.38, -0.01, g); mesh(rbox(0.15, 0.24, 0.035, 0.02), preto, 0, -0.08, -0.01, g);
    mesh(rbox(0.34, 0.3, 0.08, 0.05), preto, 0, 0.15, 0, g); mesh(rbox(0.3, 0.06, 0.005, 0.005), M("#C9CED6", 0.3, 0.6), 0, 0.26, 0.042, g);
    const c = document.createElement("canvas"); c.width = 256; c.height = 128; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: t, emissive: "#9EE6C2", emissiveIntensity: 0, roughness: 0.5 });
    mesh(new THREE.PlaneGeometry(0.24, 0.12), mat, 0, 0.13, 0.042, g).castShadow = false;
    const visor = (txt = "10:10") => { const x2 = c.getContext("2d"); x2.fillStyle = "#AFC2A6"; x2.fillRect(0, 0, 256, 128); x2.fillStyle = "#1B1E24"; x2.font = "900 86px monospace"; x2.textAlign = "center"; x2.fillText(txt, 128, 98); t.needsUpdate = true; };
    visor(); for (const sx of [-1, 1]) for (const sy of [-1, 1]) mesh(rbox(0.03, 0.03, 0.03, 0.008), M("#C9CED6", 0.3, 0.6), sx * 0.18, 0.15 + sy * 0.08, 0, g);
    g.userData = { luz: mat, visor }; return g; }; // acender: tl.to(g.userData.luz, { emissiveIntensity: 0.8 }, t)
  // tênis da referência (modelos.js): bico para +z (gire com ry); s = 1 é o tamanho do pé do personagem
  O.tenis = (p, x = 0, y = 0, z = 0, ry = 0, s = 1, cor) => { const g = MOD.tenis(cor ? { cor } : {}); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); p.add(g); return g; }; // topo a y≈0,13·s
  O.oculos = (p, x = 0, y = 0, z = 0, s = 1, lente = "#14181F") => { const g = g3(p, x, y, z); g.scale.setScalar(s);
    for (const sx of [-1, 1]) { mesh(rbox(0.16, 0.1, 0.02, 0.035), M(lente, 0.1, 0.3), sx * 0.1, 0, 0, g); mesh(rbox(0.02, 0.02, 0.22, 0.008), ouroM, sx * 0.18, 0.03, -0.11, g); }
    mesh(rbox(0.06, 0.015, 0.015, 0.005), ouroM, 0, 0.03, 0, g); return g; };
  O.cinto = (p, x = 0, y = 0, z = 0, cor = "#3A2A20") => { const g = g3(p, x, y, z); const t = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 4, 24), M(cor, 0.6)); t.rotation.x = Math.PI / 2; t.scale.z = 1.6; t.position.y = 0.02; t.castShadow = true; g.add(t);
    mesh(rbox(0.07, 0.03, 0.08, 0.01), ouroM, 0.17, 0.03, 0, g); return g; };
  O.carteira = (p, x = 0, y = 0, z = 0, s = 1, cor = "#3A2A20") => { const g = g3(p, x, y, z); g.scale.setScalar(s); mesh(rbox(0.22, 0.04, 0.16, 0.015), M(cor, 0.6), 0, 0.02, 0, g);
    mesh(rbox(0.2, 0.002, 0.005, 0.001), M("#8A6A4A", 0.6), 0, 0.041, 0.06, g); return g; };
  // corrente grumet da referência (modelos.js), aberta em gota de frente para +z; tipo "ouro" | "prata" | uma cor
  O.corrente = (p, x = 0, y = 0, z = 0, s = 1, tipo = "ouro") => { const g = MOD.corrente({ tipo }); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g); return g; };
  O.caixaPresente = (p, x, z, s = 0.3, cor = "#1E2129") => { const g = g3(p, x, 0, z); mesh(rbox(s, s, s, 0.02), M(cor, 0.5), 0, s / 2, 0, g);
    mesh(rbox(s + 0.01, s + 0.01, 0.05, 0.01), ouroM, 0, s / 2, 0, g); mesh(rbox(0.05, s + 0.01, s + 0.01, 0.01), ouroM, 0, s / 2, 0, g); return g; };
  // anel dourado de destaque (pulsa sozinho) em volta de um ponto (pulso, pescoço); mostre com tl.set(anel, { visible: true }, t)
  O.anel = (p, x, y, z, r = 0.12) => { const g = g3(p, x, y, z); const m = mesh(new THREE.TorusGeometry(r, 0.012, 6, 40), new THREE.MeshStandardMaterial({ color: OURO, emissive: OURO, emissiveIntensity: 0.6 }), 0, 0, 0, g);
    m.castShadow = false; m.rotation.y = Math.PI / 4; g.visible = false; quadro((t) => m.scale.setScalar(1 + 0.08 * Math.sin(t * 8))); return g; };
  // partículas: "quente" (brasas que sobem do atrito), "frio" (cristais que descem), "cheiro" (três fitas de bolinhas que sobem ondulando),
  // "brilho" (estrelinhas piscando). Anime userData.forca de 0 a 1 com tl.to (0 = escondido). Tudo calculado pelo tempo (render em paralelo).
  // o: { x, y, z, segue (objeto, ex.: leo.userData.foco.pulso: a nuvem acompanha), tam (1 = escala de pulso; 3–4 = escala de sala), n, raio, cor }
  const frac = (v) => v - Math.floor(v);
  const PART = { quente: { n: 24, per: 1.1, cores: ["#FFE08A", "#FF9A3C", "#FF5A2A"] }, frio: { n: 20, per: 1.8, cores: ["#E8F7FF", "#9FD8FF", "#5FB4F0"] },
    cheiro: { n: 27, per: 2.0, cores: ["#F7DC8C", "#E8B85A", "#FFF3D0"] }, brilho: { n: 10, per: 0.9, cores: ["#FFFFFF", "#FFE7A8"] } };
  O.particulas = (p, tipo, o = {}) => { const cfg = PART[tipo], tam = o.tam || 1, N = o.n || cfg.n, R0 = (o.raio || 0.045) * tam, g = g3(p, o.x || 0, o.y || 0, o.z || 0);
    const geo = tipo === "frio" ? new THREE.OctahedronGeometry(0.0065 * tam, 0) : tipo === "brilho" ? new THREE.OctahedronGeometry(0.009 * tam, 0) : new THREE.IcosahedronGeometry(0.0058 * tam, 0);
    const pts = Array.from({ length: N }, (_, i) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: o.cor || cfg.cores[i % cfg.cores.length], transparent: true, opacity: 0, depthWrite: false,
      blending: tipo === "frio" ? THREE.NormalBlending : THREE.AdditiveBlending })); m.castShadow = false; g.add(m); if (tipo === "brilho") m.scale.y = 2.2;
      return { m, i, s1: frac(i * 0.618), s2: frac(i * 0.371 + 0.13), s3: frac(i * 0.773 + 0.41) }; });
    g.userData.forca = 0; const v = new THREE.Vector3();
    quadro((t) => { const f = g.userData.forca; g.visible = f > 0.01; if (!g.visible) return;
      if (o.segue) { o.segue.updateMatrixWorld(true); o.segue.getWorldPosition(v); p.worldToLocal(v); g.position.copy(v); }
      for (const { m, i, s1, s2, s3 } of pts) { const ph = frac(t / cfg.per + s1), a = s2 * Math.PI * 2 + t * (0.6 + s3); let x, y, z, op, sc = 1;
        if (tipo === "quente") { const r = R0 * (0.3 + 0.7 * s3) * (1 - ph * 0.5); x = Math.cos(a) * r; z = Math.sin(a) * r; y = ph * 0.16 * tam; op = Math.sin(Math.PI * ph); sc = 1.3 - ph; }
        else if (tipo === "frio") { const r = R0 * (0.6 + 0.9 * s3); x = Math.cos(a * 0.4) * r; z = Math.sin(a * 0.4) * r; y = (0.08 - ph * 0.14) * tam; op = Math.sin(Math.PI * ph) * 0.95; sc = 0.7 + s2 * 0.8; m.rotation.set(t * 2 + s1 * 6, t * 3 + s2 * 6, 0); }
        else if (tipo === "cheiro") { const k = i % 3; y = ph * 0.42 * tam; x = (k - 1) * R0 * 0.7 + Math.sin(ph * 9 + k * 2.1) * 0.03 * tam * (0.4 + ph); z = Math.cos(ph * 7 + k) * 0.02 * tam; op = (1 - ph) * Math.min(1, ph * 6) * 0.9; sc = 0.8 + ph * 1.6; }
        else { x = Math.cos(s2 * 6.283) * R0 * (0.6 + s3); y = (s1 - 0.3) * R0 * 1.6; z = Math.sin(s2 * 6.283) * R0 * 0.5 + R0 * 0.4; op = Math.max(0, Math.sin(Math.PI * 2 * ph)) ** 2; sc = 0.3 + op * 1.2; m.rotation.z = Math.PI / 4; }
        m.position.set(x, y, z); m.scale.set(sc, tipo === "brilho" ? sc * 2.2 : sc, sc); m.material.opacity = op * f; } });
    return g; };

  // ---------- elenco fixo (mesmas roupas em todos os vídeos)
  const ELENCO = {
    // Léo, o protagonista ("você"), no modelo low poly do Arthur (10/12): black power, barba cheia, camiseta preta, calça jeans marinho de barra dobrada,
    // tênis branco de velcro e o relógio da referência no pulso esquerdo
    leo: (o = {}) => P.pessoa({ afro: true, cabelo: "#3A241C", barba: "#3A241C", pele: "#F0A066", roupaCor: "#231A17", calca: "#2B3159", relogio: true, ...o }),
    // Caio, o amigo: cabelo curto com topete, óculos de grau, camisa verde-oliva, calça bege, tênis preto
    caio: (o = {}) => P.pessoa({ topete: true, cabelo: "#1E1612", pele: "#C68A62", oculos: "#1E2129", roupaCor: "#5E6B3E", gola: "#4A5530", botoes: "#E9E4DA", calca: "#B8A27C", filete: "#D6C6A6", tenis: "#2A2D35", sola: "#F2F0EA", ...o }),
    // Bia, a namorada do Léo: cabelo comprido castanho com franja de lado, sobrancelha fina, cílios, batom, brinco dourado, blusa vinho, calça clara
    bia: (o = {}) => P.pessoa({ feminina: true, longo: true, cabelo: "#3B2219", sobrancelha: "#3B2219", pele: "#D9A07C", roupaCor: "#8A2F45", gola: "#A8465C", calca: "#D9CBB4", filete: "#EDE3D2", tenis: "#F4EEF0", ...o }),
    // o tio (o senso comum de antigamente, depois aliado): grisalho, bigode, camisa social azul-clara, calça cinza, cinto, relógio prateado
    tio: (o = {}) => P.pessoa({ cabelo: "#BDB5AE", bigode: "#BDB5AE", sobrancelha: "#9A928A", pele: "#E8B896", roupaCor: "#A9C3DE", manga: "longa", gola: "#FFFFFF", botoes: "#FFFFFF", calca: "#5A5E66", cinto: "#3A2418",
      tenis: "#5A3A24", sola: "#3A2418", relogio: { caixa: "#C9CED6", pulseira: "#5A3A24", mostrador: "#F2F0EA", indice: "#2A2A2A" }, ...o }),
    // barbeiro/vendedor: careca de barba cheia, camisa clara com colete preto
    barbeiro: (o = {}) => P.pessoa({ careca: true, cabelo: "#3A2A20", barba: "#3A2A20", pele: "#B97A52", roupaCor: "#E9E4DA", jaqueta: "#1E2129", calca: "#1E2129", tenis: "#1E2129", sola: "#14181F", ...o }),
  };
  function pessoa(nome, sala, x = 0, z = 0, ry = 0, o = {}) { const p = ELENCO[nome](o); p.position.set(x, 0, z); p.rotation.y = ry; sala.add(p); p.userData.nome = nome; return p; }
  // senta numa cadeira/poltrona/sofá (assento a y): pernas pra frente
  function senta(p, y = 0.42) { p.position.y = y - 0.37; p.userData.pernas.forEach((pp) => (pp.rotation.x = -1.5)); }

  // ---------- posição de um objeto no sistema do world (para mirar câmera ou levar objetos de mão em mão)
  const local = (obj, v = new THREE.Vector3()) => { obj.updateMatrixWorld(true); obj.getWorldPosition(v); world.worldToLocal(v); return v; };
  const mao = (p, lado = "bD") => local(p.userData[lado].mao);

  // ---------- câmera isométrica: alvo (tx,ty,tz), fov (menor = mais perto), ey (altura do olhar: 0,82 normal, 2–3 de cima, 9 = vista de cima)
  // az gira a câmera em volta do alvo (0 = vista padrão; entre -0,6 e 0,6 sem sair da caixa). sw é o peso do foco (K.foco)
  const C = { tx: 0, ty: 0.75, tz: 0, fov: 25, dist: 22, ey: 0.82, az: 0, sw: 0 };
  const FULL = { tx: 0, ty: 0.75, tz: 0, fov: 25, ey: 0.82, az: 0, sw: 0 };
  const DIR = new THREE.Vector3();
  function camera(t, o = {}) { const v = {}; if (o.alvo) { const a = Array.isArray(o.alvo) ? { x: o.alvo[0], y: o.alvo[1], z: o.alvo[2] } : local(o.alvo); v.tx = a.x; v.ty = a.y; v.tz = a.z; }
    if (o.fov != null) v.fov = o.fov; if (o.ey != null) v.ey = o.ey; if (o.az != null) v.az = o.az; v.sw = 0; ultimoFoco = null;
    if (!o.dur) tl.set(C, v, t); else tl.to(C, { ...v, duration: o.dur, ease: o.ease || "sine.inOut" }, t); }

  // ---------- câmera que vai até a parte do corpo que a narração cita e acompanha a parte mesmo com ela se mexendo:
  // foco(t, leo, "pulso", { fov, dur, ease, ey, az }). Partes: corpo, rosto, cabelo, barba, pescoco, camiseta, calca, bolso, barra, pe, pes, pulso (o do relógio), pulsoD (o do perfume), cotoveloD, maoE, maoD.
  // Também aceita um objeto qualquer no lugar da parte: foco(t, null, frasco, { fov: 3 }). Um foco depois do outro passa direto de uma parte à outra.
  const FOV_PARTE = { corpo: 5.5, rosto: 1.8, cabelo: 2.2, barba: 1.3, pescoco: 1.5, corrente: 1.2, camiseta: 2.2, calca: 2.6, bolso: 1.1, barra: 1.3, pe: 1.0, pes: 1.6, pulso: 0.75, pulsoD: 0.75, cotoveloD: 1.0, maoE: 0.9, maoD: 0.9 };
  const EY_PARTE = { rosto: 0.38, barba: 0.4, cabelo: 0.6, pescoco: 0.45, corrente: 0.5, pe: 0.6, pes: 0.6 }; // olhar mais baixo para o cabelo não tampar o rosto
  const focos = []; let ultimoFoco = null;
  function foco(t, pessoa, parte, o = {}) {
    const alvo = typeof parte === "string" ? pessoa.userData.foco[parte] : parte, dur = o.dur ?? 0.6, ease = o.ease || "power2.inOut";
    const seg = { t, alvo, de: ultimoFoco, k: ultimoFoco ? 0 : 1 }; focos.push(seg); focos.sort((a, b) => a.t - b.t);
    if (seg.de) tl.fromTo(seg, { k: 0 }, { k: 1, duration: dur, ease, immediateRender: false }, t);
    const v = { sw: 1, fov: o.fov ?? FOV_PARTE[parte] ?? 4, ey: o.ey ?? EY_PARTE[parte] ?? 0.82 }; if (o.az != null) v.az = o.az;
    tl.to(C, { ...v, duration: dur, ease }, t); ultimoFoco = alvo;
  }
  const VA = new THREE.Vector3(), VB = new THREE.Vector3();
  function alvoAtual(t) { const T0 = VA.set(C.tx, C.ty, C.tz); if (C.sw < 1e-4) return T0; let s = null; for (const f of focos) if (f.t <= t + 1e-6) s = f; if (!s) return T0;
    s.alvo.updateMatrixWorld(true); s.alvo.getWorldPosition(VB); if (s.de && s.k < 1) { const a = new THREE.Vector3(); s.de.updateMatrixWorld(true); s.de.getWorldPosition(a); VB.lerp(a, 1 - s.k); }
    return T0.lerp(VB, C.sw); }

  // ---------- giro da caixa entre cenas (a sala troca no meio do giro)
  const st = { spin: 0, sc: 1 };
  function abre(nome, t = 0) { for (const [k, r] of Object.entries(salas)) r.visible = k === nome;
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

  // ---------- chamada final padrão: a vitrine escura com a logo do grupo na parede, produtos girando nos pedestais e o elenco acenando
  function chamada(t, quem = ["leo", "caio"]) {
    const s = sala("chamada", { piso: "marmore", parede: "marinho" });
    const img = document.getElementById("logoimg"); const lt = new THREE.Texture(img); lt.colorSpace = THREE.SRGBColorSpace;
    mesh(rbox(1.1, 1.1, 0.05, 0.02), ouroM, 0.1, 1.75, -1.57, s);
    mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.8 }), 0.1, 1.75, -1.54, s).castShadow = false;
    const peds = [[-1.15, -1.1], [0.95, -1.25], [1.25, -0.25]].map(([x, z]) => O.pedestal(s, x, z, 0.62));
    const prods = [O.perfume(peds[0], 0, 0.64, 0, 1.4), O.relogioPulso(peds[1], 0, 0.82, 0, 3.2), O.tenis(peds[2], 0, 0.64, 0, -0.6, 1.8)];
    O.holofote(s, -1.15, -1.1); O.holofote(s, 1.2, -1.15);
    const pos = [[0.35, 0.25], [-0.45, 0.6], [0.95, 0.75]];
    const gente = quem.map((n, i) => pessoa(n, s, pos[i][0], pos[i][1], 0.75));
    quadro((tt) => { gente.forEach((p, i) => { P.aplicarPose(p, "aceno"); p.userData.bD.ombro.rotation.z += 0.3 * Math.sin(tt * 9 + i); p.position.y = Math.abs(Math.sin(tt * 4 + i * 1.3)) * 0.03; P.expr(p, "aberta"); });
      prods.forEach((p, i) => { p.rotation.y = tt * 0.8 + i; }); if (img.complete && img.naturalWidth && !lt.userData.ok) { lt.needsUpdate = true; lt.userData.ok = true; } });
    gira(t - 0.3, "chamada");
    tl.to(C, { fov: 23, duration: 6, ease: "sine.inOut" }, t + 0.5);
    pop("#faixa", t); tl.fromTo("#faixa", { scale: 1 }, { scale: 1.06, duration: 0.35, yoyo: true, repeat: 7, ease: "sine.inOut", immediateRender: false }, T("comenta", t - 0.5));
    pop("#marca", t + 0.4);
    return s;
  }

  // ---------- objeto na mão sem herdar o giro do braço (fica em pé, como na vida real): segura(frasco, leo.userData.foco.maoD, [dx, dy, dz])
  // o objeto tem que estar na sala (O.perfume(sala, …)); a cada quadro ele vai para a âncora + desvio; gire o objeto à vontade
  function segura(obj, ancora, desvio = [0, 0, 0]) { const v = new THREE.Vector3(); depois(() => { if (!obj.visible) return; ancora.updateMatrixWorld(true); ancora.getWorldPosition(v); obj.parent.worldToLocal(v); obj.position.set(v.x + desvio[0], v.y + desvio[1], v.z + desvio[2]); }); }

  // ---------- quadro a quadro
  const quadros = [];
  const quadro = (fn) => quadros.push(fn);
  const finais = []; const depois = (fn) => finais.push(fn); // roda depois de todos os quadro() (para seguir poses já aplicadas)
  function render() { const t = tl.time();
    world.rotation.y = st.spin; world.scale.setScalar(st.sc); world.updateMatrixWorld(true);
    for (const f of quadros) f(t); for (const f of finais) f(t);
    const T0 = alvoAtual(t); DIR.set(Math.SQRT2 * Math.sin(Math.PI / 4 + C.az), C.ey, Math.SQRT2 * Math.cos(Math.PI / 4 + C.az)).normalize(); cam.position.copy(T0).addScaledVector(DIR, C.dist);
    cam.fov = C.fov; cam.updateProjectionMatrix(); cam.lookAt(T0); R.render(S, cam); }
  function fechar() {
    tl.set({}, {}, DUR);
    tl.eventCallback("onUpdate", render);
    const _seek = tl.seek.bind(tl); tl.seek = (...a) => { const r = _seek(...a); render(); return r; };
    render();
  }

  return { THREE, MOD, foco, segura, depois, R, S, cam, world, M, OURO, OURO_M, mesh, rbox, cil, tex, TM, g3, P, O, ELENCO, pessoa, senta, sala, salas, naParede, local, mao,
    C, FULL, camera, abre, gira, st, T, pop, off, carimbo, contador, chamada, quadro, render, fechar, tl, DUR, W };
}
