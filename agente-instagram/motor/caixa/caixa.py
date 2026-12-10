#!/usr/bin/env python3
"""Monta e renderiza um vídeo no estilo caixa 3D.

  python3 caixa.py PASTA                      -> PASTA/build/index.html (projeto HyperFrames)
  python3 caixa.py PASTA --snap 1.5,8,20      -> PASTA/snap/ (quadros + contact-sheet.jpg para conferir)
  python3 caixa.py PASTA --render             -> PASTA/reels-9x16.mp4 e PASTA/capa.jpg (cerca de 10 min para 40 s)

PASTA tem: video.json (ui, css, cores das legendas), cena.js (a cena; ver README.md) e voz/narracao.mp3 + voz/tempos.json (voz.py).
"""
import html, json, os, pathlib, re, shutil, subprocess, sys, unicodedata

AQUI = pathlib.Path(__file__).resolve().parent
HF = os.environ.get("HYPERFRAMES_CLI") or "npx --yes hyperframes@0.10.15"
CORES = {"vermelho": "#FF5A5F", "verde": "#6FD38F", "azul": "#5BB8F0", "dourado": "#E8C063"}
norm = lambda x: re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFD", x.lower()).encode("ascii", "ignore").decode())


def montar(pasta: pathlib.Path):
    v = json.loads((pasta / "video.json").read_text())
    W = json.loads((pasta / "voz" / "tempos.json").read_text())["palavras"]
    DUR = round(W[-1]["fim"] + v.get("fim", 2.2), 2)
    b = pasta / "build"; (b / "assets").mkdir(parents=True, exist_ok=True)
    for f in ["kit.js", "pecas.js", "modelos.js", "cenarios.js"]: shutil.copy(AQUI / f, b / f)
    for f in ["three.module.js", "gsap.min.js", "montserrat.woff2", "logo.jpg", "logo-selo.jpg"]: shutil.copy(AQUI / "assets" / f, b / "assets" / f)
    shutil.copy(pasta / "cena.js", b / "cena.js")
    for extra in v.get("arquivos", []): shutil.copy(pasta / extra, b / "assets" / pathlib.Path(extra).name)
    wav = b / "assets" / "voz.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(pasta / "voz" / "narracao.mp3"), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000", str(wav)], check=True)
    cor = {}
    for nome, ws in v.get("cores", {}).items():
        for w in ws: cor[norm(w)] = CORES.get(nome, nome)
    # sem legenda: da palavra "Comenta" até o fim (a faixa já diz), mais os intervalos [a, b] do video.json
    sem = list(v.get("sem_legenda", []))
    sem += [[w["inicio"], DUR + 1] for w in W if norm(w["palavra"]) == "comenta"][:1]
    # legenda de 2 palavras (ou até a pontuação); bloco que passaria rápido demais para ler (< 0,4 s) junta a palavra seguinte, até 4
    n, minimo = v.get("palavras_por_legenda", 2), 0.4
    chunks, cur = [], []
    for w in W:
        cur.append(w)
        if re.search(r"[.,:?!…]$", w["palavra"]) or len(cur) >= 4 or (len(cur) >= n and cur[-1]["fim"] - cur[0]["inicio"] >= minimo):
            chunks.append(cur); cur = []
    if cur: chunks.append(cur)
    ch, cj = [], []
    for i, c in enumerate(chunks):
        a = c[0]["inicio"]; bb = chunks[i + 1][0]["inicio"] if i + 1 < len(chunks) else DUR - 0.3
        bb = min(bb, c[-1]["fim"] + 0.7)
        if any(x <= a < y for x, y in sem): continue
        spans = []
        for w in c:
            t = re.sub(r"[.,:?!…]+$", "", w["palavra"]).replace("...", "")
            t = t[:1].upper() + t[1:]
            k = cor.get(norm(t))
            spans.append(f'<span style="color:{k}">{html.escape(t)}</span>' if k else html.escape(t))
        ch.append(f'<div class="cap" id="k{i}">{" ".join(spans)}</div>'); cj.append([f"#k{i}", round(a, 3), round(bb, 3)])
    out = (AQUI / "base.html").read_text()
    for k, val in {"{{DUR}}": str(DUR), "{{UI}}": v.get("ui", ""), "{{CSS}}": v.get("css", ""), "{{CAPS}}": "\n    ".join(ch),
                   "{{CAPSJS}}": json.dumps(cj), "{{W}}": json.dumps([{"palavra": w["palavra"], "inicio": w["inicio"], "fim": w["fim"]} for w in W])}.items():
        out = out.replace(k, val)
    (b / "index.html").write_text(out)
    for f in ["hyperframes.json", "meta.json", "package.json"]:
        src = AQUI / "projeto" / f
        if src.exists() and not (b / f).exists(): shutil.copy(src, b / f)
    print("montado:", b / "index.html", "duração", DUR)
    return b, DUR


def main():
    pasta = pathlib.Path(sys.argv[1]).resolve()
    b, DUR = montar(pasta)
    if "--snap" in sys.argv:
        ts = sys.argv[sys.argv.index("--snap") + 1]
        subprocess.run(f"{HF} snapshot --at {ts} --no-end -o {pasta / 'snap'} .", shell=True, cwd=b, check=True)
    if "--render" in sys.argv:
        mp4 = pasta / "reels-9x16.mp4"
        subprocess.run(f"{HF} render --fps 30 --quality standard --output {mp4} .", shell=True, cwd=b, check=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "1.5", "-i", str(mp4), "-frames:v", "1", "-q:v", "3", str(pasta / "capa.jpg")], check=True)
        print("pronto:", mp4)


if __name__ == "__main__":
    main()
