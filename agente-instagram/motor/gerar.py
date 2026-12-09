#!/usr/bin/env python3
"""Motor de vídeo do Instagram (Achadinhos 2R · Mamãe & Bebê).

Uso:
  python3 gerar.py registro.json voz.mp3 tempos.json SAIDA/ [--render] [--fps 60]
  python3 gerar.py registro.json --previa SAIDA/      (prévia SEM VOZ para aprovação)

Lê o registro do vídeo (formato em instagram/formato-video-diario.md), a narração e os tempos
do Whisper (palavra por palavra) e monta dois projetos HyperFrames: SAIDA/reels (1080x1920)
e SAIDA/feed (1080x1350). Com --render, gera SAIDA/reels-9x16.mp4 e SAIDA/feed-4x5.mp4.

Cada cena do registro tem "tipo": lugar | celular | placar | chamada. Veja exemplos/.
"""
import json, re, sys, shutil, subprocess, pathlib, unicodedata, difflib, html, argparse

AQUI = pathlib.Path(__file__).resolve().parent
import os
CLI = os.environ.get("HYPERFRAMES_CLI", "/home/user/ext/hyperframes/skills/hyperframes/scripts/plugin-cli.mjs")
def cli_cmd():
    return ["node", CLI] if pathlib.Path(CLI).exists() else ["npx", "--yes", "hyperframes@0.10.15"]

# ------------------------------------------------------------------ texto e alinhamento
def norm(s):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode())

UNID = {"zero":0,"um":1,"uma":1,"dois":2,"duas":2,"tres":3,"quatro":4,"cinco":5,"seis":6,"sete":7,"oito":8,"nove":9,"dez":10,
        "onze":11,"doze":12,"treze":13,"quatorze":14,"catorze":14,"quinze":15,"dezesseis":16,"dezessete":17,"dezoito":18,"dezenove":19,
        "vinte":20,"trinta":30,"quarenta":40,"cinquenta":50,"sessenta":60,"setenta":70,"oitenta":80,"noventa":90,
        "cem":100,"cento":100,"duzentos":200,"trezentos":300,"quatrocentos":400,"quinhentos":500,"seiscentos":600,
        "setecentos":700,"oitocentos":800,"novecentos":900,"mil":1000}

def tokens(txt, fontes=None):
    """Tokens normalizados da fala; números por extenso viram um token só com o valor ("noventa e seis" -> "96").
    Se fontes for uma lista, recebe as palavras originais de cada token."""
    raw = [norm(w) for w in txt.replace("R$", " ").split()]
    raw = [w for w in raw if w]
    out, i = [], 0
    while i < len(raw):
        if raw[i] in UNID and raw[i] not in ("um", "uma"):
            v, j = UNID[raw[i]], i + 1
            while j + 1 < len(raw) + 1 and j < len(raw):
                if raw[j] == "e" and j + 1 < len(raw) and raw[j + 1] in UNID and raw[j + 1] not in ("mil",):
                    v += UNID[raw[j + 1]]; j += 2
                elif raw[j] == "mil":
                    v = v * 1000 if v else 1000; j += 1
                else:
                    break
            out.append(str(v))
            if fontes is not None: fontes.append(raw[i:j])
            i = j
        else:
            out.append(raw[i])
            if fontes is not None: fontes.append([raw[i]])
            i += 1
    return out

def palavras_whisper(W):
    ws = W.get("palavras") or W.get("words") if isinstance(W, dict) else W
    if ws is None:
        ws = [w for s in W.get("segments", []) for w in s.get("words", [])]
    res = []
    for x in ws:
        t = x.get("palavra", x.get("word", x.get("text", "")))
        n = norm(t.replace("R$", ""))
        if not n:
            continue
        res.append(dict(w=n, s=float(x.get("inicio", x.get("start"))), e=float(x.get("fim", x.get("end")))))
    return res

def alinhar(fala_tokens, ww):
    """Devolve, para cada token da fala, (inicio, fim) em segundos. Tokens sem par são interpolados."""
    a = fala_tokens; b = [w["w"] for w in ww]
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    t = [None] * len(a)
    for blk in sm.get_matching_blocks():
        for k in range(blk.size):
            w = ww[blk.b + k]; t[blk.a + k] = (w["s"], w["e"])
    # interpolação
    known = [i for i, v in enumerate(t) if v]
    if not known:
        raise SystemExit("não consegui alinhar a fala com os tempos do Whisper")
    for i in range(len(t)):
        if t[i]:
            continue
        prev = max([k for k in known if k < i], default=None)
        nxt = min([k for k in known if k > i], default=None)
        if prev is None:
            t[i] = (max(0, t[nxt][0] - 0.3 * (nxt - i)),) * 2
        elif nxt is None:
            t[i] = (t[prev][1] + 0.25 * (i - prev),) * 2
        else:
            f = (i - prev) / (nxt - prev); s = t[prev][1] + f * (t[nxt][0] - t[prev][1]); t[i] = (s, s + 0.2)
    return t

# ------------------------------------------------------------------ personagens
FACE = {
    "neutra": ["eyes-open", "brow-ok", "m-smile"],
    "feliz": ["eyes-happy", "brow-ok", "m-big"],
    "sorrindo": ["eyes-happy", "brow-ok", "m-smile"],
    "surpresa": ["eyes-open", "brow-sad", "m-o"],
    "triste": ["eyes-open", "brow-sad", "m-sad"],
    "desconfiada": ["eyes-open", "brow-sad", "m-smile"],
}
SVG = {}
def svg_personagem(quem):
    if quem not in SVG:
        s = (AQUI / "personagens" / f"{quem}.svg").read_text()
        s = re.sub(r"<metadata>.*?</metadata>", "", s, flags=re.S)
        s = re.sub(r'class="(mari-all|pai-all|bebe-all)', r'class="\1 corpo', s, count=1)
        SVG[quem] = s
    return SVG[quem]

POS = {"esq": 40, "centro": 330, "dir": 620}

# ------------------------------------------------------------------ cenários (HTML com classes escopadas)
CENARIOS = {
 "sala": '<div class="bg" style="background:#FDEEE6"></div><i class="o" style="left:90px;top:520px;width:230px;height:260px;border-radius:26px;background:#ECE0F6"></i><i class="o" style="left:560px;top:560px;width:170px;height:130px;border-radius:16px;background:#fff"></i><i class="o" style="left:900px;top:760px;width:190px;height:520px;border-radius:20px 20px 0 0;background:#E9B9A0;border-bottom:none"></i><div class="floor" style="background:#F3D9CB"></div><div class="wl"></div><i class="o" style="left:150px;top:1240px;width:780px;height:90px;border-radius:50%;background:#ECE0F6;z-index:1"></i>',
 "rua": '<div class="bg" style="background:#CFE9F7"></div><i class="o" style="left:110px;top:330px;width:140px;height:140px;border-radius:50%;background:#FFD84D"></i><i class="o" style="left:330px;top:400px;width:200px;height:64px;border-radius:40px;background:#fff"></i><i class="o" style="left:470px;top:640px;width:700px;height:640px;background:#F7E1D3;border-radius:18px 0 0 0"></i><i class="o" style="left:430px;top:560px;width:760px;height:110px;background:#D9485F;border-radius:24px 0 0 24px"></i><i class="o" style="left:620px;top:820px;width:230px;height:460px;border-radius:20px 20px 0 0;background:#6B3049;border-bottom:none"></i><i class="o" style="left:215px;top:1000px;width:50px;height:270px;background:#B07A5A;border-bottom:none"></i><i class="o" style="left:110px;top:760px;width:260px;height:260px;border-radius:50%;background:#8CC9A1"></i><div class="floor" style="background:#E5DAD2"></div><div class="wl"></div>',
 "cafe": '<div class="bg" style="background:#CFE9F7"></div><i class="o" style="left:860px;top:170px;width:130px;height:130px;border-radius:50%;background:#FFD84D"></i><i class="o" style="left:60px;top:170px;width:200px;height:64px;border-radius:40px;background:#fff"></i><i class="o" style="left:-20px;top:640px;width:1120px;height:640px;background:#FFF6EC"></i><i class="o" style="left:-20px;top:560px;width:1120px;height:120px;border-radius:0 0 40px 40px;background:repeating-linear-gradient(90deg,#D9485F 0 90px,#FFF6EC 90px 180px)"></i><i class="o" style="left:120px;top:760px;width:840px;height:300px;border-radius:22px;background:#ECE0F6"></i><b class="lbl" style="top:820px;color:#6B3049">CAFÉ</b><div class="floor" style="background:repeating-linear-gradient(90deg,#E5DAD2 0 150px,#EEE5DE 150px 300px)"></div><div class="wl"></div>',
 "farmacia": '<div class="bg" style="background:#E6F4EC"></div><div class="sign"><span style="background:#158C48">✚ FARMÁCIA</span></div>{SHELF}<div class="floor st"></div><div class="wl"></div><div class="counter" style="background:#8CC9A1"></div>',
 "loja": '<div class="bg" style="background:#FDEFF4"></div><div class="sign"><span style="background:#D9485F">MODA BEBÊ</span></div><i class="o" style="left:140px;top:600px;width:800px;height:16px;border:none;background:#4A2333"></i>{HANG}<div class="floor st"></div><div class="wl"></div><div class="counter" style="background:#F4A3A8"></div>',
 "mercado": '<div class="bg" style="background:#FFF6EC"></div><div class="sign"><span style="background:#6B3049">MERCADO</span></div>{SHELF}<div class="floor st"></div><div class="wl"></div><div class="counter" style="background:#FFD84D"></div>',
 "brinquedos": '<div class="bg" style="background:#E6F2FB"></div><div class="sign"><span style="background:#2F7FB0">LOJA DE BRINQUEDOS</span></div>{SHELF}<div class="floor st"></div><div class="wl"></div><div class="counter" style="background:#FFD84D"></div>',
 "caixa": '<div class="bg" style="background:#FDF3E7"></div><div class="sign"><span style="background:#4A2333">CAIXA</span></div><div class="floor" style="background:#E9DCD0"></div><div class="wl"></div><div class="counter" style="background:#D9485F"></div>',
 "quarto": '<div class="bg" style="background:#3B3357"></div><i class="o" style="left:740px;top:300px;width:200px;height:240px;border-radius:24px;background:#1F1B33"></i><i class="o" style="left:800px;top:350px;width:70px;height:70px;border-radius:50%;background:#FFF6D6;border:none"></i><i class="o" style="left:80px;top:860px;width:460px;height:410px;border-radius:30px 30px 0 0;background:#BFA5D6;border-bottom:none"></i><div class="floor" style="background:#5A4E7A"></div><div class="wl"></div>',
}
CORES_PK = ["#8FD0F2", "#fff", "#BFE3F2", "#F4A3A8", "#FFD84D", "#BFA5D6"]
def shelf(seed):
    bs = []
    for row, top in enumerate((44, 214)):
        for k, left in enumerate((40, 160, 280, 640, 760)):
            h = 90 + ((k * 7 + row * 3 + seed) % 4) * 8
            bs.append(f'<b style="left:{left}px;top:{top + 106 - h}px;height:{h}px;background:{CORES_PK[(k + row * 2 + seed) % 6]}"></b>')
    return '<div class="shelves"><i style="top:150px"></i><i style="top:320px"></i>' + "".join(bs) + "</div>"
HANGER = '<svg viewBox="0 0 120 150" width="120" height="150"><path d="M60 0 v14" stroke="#4A2333" stroke-width="6"/><path d="M38 14 h44" stroke="#4A2333" stroke-width="6" stroke-linecap="round"/><path d="M30 20 h18 q4 10 12 10 q8 0 12 -10 h18 l16 22 l-14 12 l-6 -6 v66 l-12 14 h-40 l-12 -14 v-66 l-6 6 l-14 -12 Z" fill="{C}" stroke="#4A2333" stroke-width="6" stroke-linejoin="round"/></svg>'
def cenario(nome, k):
    h = CENARIOS.get(nome, CENARIOS["sala"])
    h = h.replace("{SHELF}", shelf(k))
    h = h.replace("{HANG}", "".join(f'<div class="o" style="border:none;left:{x}px;top:600px;width:120px;height:150px">{HANGER.replace("{C}", c)}</div>' for x, c in ((180, "#BFE3F2"), (330, "#F4A3A8"), (630, "#FFD84D"), (780, "#BFE3F2"))))
    return h

def produto_html(p):
    if not p:
        return ""
    nome = p if isinstance(p, str) else p.get("svg") or p.get("imagem")
    f = AQUI / "produtos" / f"{nome}.svg"
    if f.exists():
        return f.read_text()
    return f'<img src="assets/{html.escape(nome)}" style="width:100%;height:100%;object-fit:contain;background:#fff;border-radius:18px;border:7px solid #4A2333">'

def brl(v):
    return "R$ " + f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")

# ------------------------------------------------------------------ montagem
def montar(reg, W, dur_voz):
    cenas = reg["cenas"]
    ww = palavras_whisper(W)
    # tokens de cada cena
    toks, dono, fontes = [], [], []
    for i, c in enumerate(cenas):
        tt = tokens(c.get("fala", ""), fontes)
        toks += tt; dono += [i] * len(tt)
    tempo = alinhar(toks, ww)
    ini = {}
    for k, i in enumerate(dono):
        ini.setdefault(i, k)
    fim_voz = ww[-1]["e"] if ww else dur_voz
    DUR = round(max(fim_voz, dur_voz) + 1.7, 2)
    # início de cada cena = início da primeira palavra da fala (−0,25 s), cena 0 em 0
    starts = []
    for i in range(len(cenas)):
        starts.append(0.0 if i == 0 else round(max(0, tempo[ini[i]][0] - 0.25), 3) if i in ini else None)
    for i in range(len(starts)):
        if starts[i] is None:
            starts[i] = starts[i - 1] + 1.0
    # última cena "sem fala" (ex.: chamada rápida no fim): entra logo depois da voz e dura "duracao" segundos
    if len(cenas) > 1 and not cenas[-1].get("fala") and cenas[-1].get("duracao"):
        starts[-1] = round(fim_voz + 0.9, 3)
        DUR = round(starts[-1] + float(cenas[-1]["duracao"]), 2)
    ends = starts[1:] + [DUR]

    def t_palavra(i, palavra, default):
        """tempo da palavra (normalizada) dentro da fala da cena i"""
        if palavra is None or i not in ini:
            return default
        alvo = norm(str(palavra).replace("R$", ""))
        k = ini[i]
        while k < len(toks) and dono[k] == i:
            if toks[k] == alvo or alvo in fontes[k] or toks[k].startswith(alvo):
                return tempo[k][0]
            k += 1
        print(f"aviso: cena {i}: palavra '{palavra}' não encontrada na fala, usando tempo padrão", file=sys.stderr)
        return default

    H, JS, EV = [], [], []
    js = JS.append
    ev = lambda t, k: EV.append([round(float(t), 3), k])
    # ---- legendas: por cena, a partir de "legendas" (lista) ou da fala dividida por pontuação
    caps = []
    for i, c in enumerate(cenas):
        linhas = c.get("legendas")
        if linhas is False:
            continue  # cena sem legenda (texto na tela só com números, como no estudo das referências 3D)
        if not linhas:
            fala = c.get("fala", "").strip()
            linhas = [x.strip() for x in re.split(r"(?<=[.?!…])\s+|(?<=\.\.\.)\s*", fala) if x.strip()]
            linhas2 = []
            for l in linhas:
                ws = l.split()
                while len(ws) > 9:
                    corte = 6
                    for j in range(3, min(9, len(ws))):
                        if ws[j - 1].endswith((",", ":")):
                            corte = j
                    linhas2.append(" ".join(ws[:corte])); ws = ws[corte:]
                linhas2.append(" ".join(ws))
            linhas = linhas2
        # tempo de cada linha: primeira palavra alinhada da linha (pela ordem dos tokens da cena)
        k = ini.get(i)
        lt = []
        for l in linhas:
            tl_ = tokens(l.replace("*", ""))
            n = len(tl_)
            if k is not None and k < len(toks) and dono[k] == i:
                # a legenda pode resumir a fala: procura a 1ª palavra da linha mais à frente na fala da cena
                if tl_:
                    alvo, j = tl_[0], k
                    while j < len(toks) and dono[j] == i:
                        if toks[j] == alvo or alvo in fontes[j]:
                            k = j; break
                        j += 1
                lt.append(tempo[k][0]); k += max(1, n)
            else:
                lt.append(None)
        for j, l in enumerate(linhas):
            a = lt[j] if lt[j] is not None else starts[i] + 0.2 + j * (ends[i] - starts[i]) / max(1, len(linhas))
            b = (lt[j + 1] if j + 1 < len(linhas) and lt[j + 1] is not None else ends[i] - 0.05)
            caps.append((round(max(0.1, a), 3), round(max(a + 0.4, b), 3), l))
    cap_html = []
    for n, (a, b, l) in enumerate(caps):
        ws = []
        for w in l.split():
            hl = w.startswith("*") or bool(re.search(r"\d", w)) or w.startswith("R$")
            ws.append(f'<span class="w{" hl" if hl else ""}">{html.escape(w.replace("*", ""))}</span>')
        cap_html.append(f'<div id="cap{n}" class="cap clip" data-start="{a}" data-duration="{round(b - a, 3)}" data-track-index="30">{" ".join(ws)}</div>')
    js(f"const CAPS = {json.dumps([[f'cap{n}', a, b] for n, (a, b, l) in enumerate(caps)])};")

    # ---- cenas
    prev_tipo = None
    for i, c in enumerate(cenas):
        s, e = starts[i], ends[i]
        sid = f"s{i}"
        tipo = c.get("tipo", "lugar")
        T = lambda pal, d=None: round(t_palavra(i, pal, s + 0.5 if d is None else d), 3)
        # transição de entrada
        if i > 0:
            if tipo == "lugar" and prev_tipo == "lugar":
                js(f'tl.fromTo("#{sid}", {{xPercent: 100, skewX: -6}}, {{xPercent: 0, skewX: 0, duration: 0.42, ease: "power3.inOut", immediateRender: false}}, {s - 0.3});')
                js(f'tl.to("#s{i-1}", {{xPercent: -100, skewX: 6, duration: 0.42, ease: "power3.inOut"}}, {s - 0.3});')
                js(f'tl.set("#{sid}", {{visibility: "visible"}}, {s - 0.3});')
            else:
                js(f'tl.set("#{sid}", {{visibility: "visible"}}, {s - 0.45});')
                js(f'tl.fromTo("#{sid}", {{clipPath: "circle(0px at 540px 900px)"}}, {{clipPath: "circle(1500px at 540px 900px)", duration: 0.5, ease: "power3.in", immediateRender: false}}, {s - 0.45});')
            js(f'tl.set("#s{i-1}", {{visibility: "hidden"}}, {s + 0.15});')
        H.append(f'<div id="{sid}" class="scene" data-tipo="{tipo}" style="z-index:{10 + i};visibility:{"visible" if i == 0 else "hidden"}">')
        if tipo == "lugar":
            H.append(cenario(c.get("cenario", "sala"), i))
            if c.get("produto"):
                p = c["produto"]
                tp = T((p.get("na_palavra") if isinstance(p, dict) else None), s + 0.6)
                H.append(f'<div class="prod" id="{sid}-prod">{produto_html(p)}</div>')
                js(f'tl.fromTo("#{sid}-prod", {{opacity: 0, y: -60}}, {{opacity: 1, y: 0, duration: 0.4, ease: "bounce.out", immediateRender: false}}, {tp});')
                js(f'tl.set("#{sid}-prod", {{opacity: 0}}, 0);')
            # vários produtos na mesma cena (ex.: pilha de coisas no balcão), cada um caindo na sua palavra
            for k, p in enumerate(c.get("produtos", [])):
                pid = f"{sid}-pr{k}"; tam = p.get("tam", 200)
                tp = T(p.get("na_palavra"), s + 0.6 + 0.3 * k)
                H.append(f'<div class="prod" id="{pid}" style="left:{p.get("x", 430)}px;top:{p.get("y", 770)}px;width:{tam}px;height:{tam}px">{produto_html(p)}</div>')
                js(f'tl.fromTo("#{pid}", {{opacity: 0, y: -80}}, {{opacity: 1, y: 0, duration: 0.4, ease: "bounce.out", immediateRender: false}}, {tp});')
                js(f'tl.set("#{pid}", {{opacity: 0}}, 0);'); ev(tp, "pop")
            for j, pp in enumerate(c.get("personagens", [])):
                quem = pp["quem"]; cid = f"{sid}-c{j}"
                left = POS.get(pp.get("pos", "esq"), 40)
                bebe = quem == "bebe"
                st = f'left:{left + (90 if bebe else 0)}px;top:{1040 if bebe else 682}px;width:{240 if bebe else 420}px;height:{252 if bebe else 630}px'
                H.append(f'<div id="{cid}" class="chr {"bb" if bebe else ""}" style="{st};z-index:{30 + j}"><i class="shd"></i>{svg_personagem(quem)}</div>')
                js(f'face("#{cid}", 0, "{quem}", "{pp.get("expressao", "neutra")}");')
                js(f'breathe("#{cid} .corpo", {s}, {e});')
                if pp.get("olha"):
                    js(f'tl.set("#{cid} .head", {{rotation: {7 if pp["olha"] == "dir" else -7}, svgOrigin: "300 400"}}, {s});')
                entra = pp.get("entra")
                if entra:
                    te = T(entra.get("na_palavra") if isinstance(entra, dict) else None, s + 0.05)
                    lado = (entra.get("de") if isinstance(entra, dict) else None) or ("dir" if left > 300 else "esq")
                    dx = 520 if lado == "dir" else -520
                    js(f'tl.set("#{cid}", {{opacity: 0}}, 0); tl.set("#{cid}", {{opacity: 1}}, {te});')
                    js(f'walk("#{cid}", {te}, 0.5, {dx}, 0);'); ev(te, "passos")
                for r in pp.get("reacoes", []):
                    tr = T(r.get("na_palavra"), s + 1.0)
                    if r.get("expressao"):
                        js(f'take("#{cid}", {tr}, "{quem}", "{r["expressao"]}", {r.get("forca", 1)});'); ev(tr, "pop")
                    acao = r.get("acao")
                    if acao == "acena":
                        js(f'wave("#{cid}", {tr});')
                    elif acao == "celular" and quem in ("mari", "julia"):
                        js(f'phone("#{cid}", {tr});')
                    elif acao == "aponta":
                        js(f'arm("#{cid}", "{"r" if left < 400 else "l"}", {tr}, {-60 if left < 400 else 60}, 0.35, IN);')
                    elif acao == "suor":
                        js(f'sweat("#{cid}", {tr});')
                    elif acao == "comemora":
                        js(f'arm("#{cid}", "l", {tr}, 150, 0.35, IN); arm("#{cid}", "r", {tr}, -150, 0.35, IN);')
                    elif acao == "anda":
                        dx = r.get("dx", 100)
                        js(f'walk("#{cid}", {tr}, 0.5, 0, {dx});')
            if c.get("titulo"):
                t = c["titulo"]
                H.append(f'<div class="ttl" id="{sid}-ttl">{html.escape(t.get("texto", ""))}<br><span class="pill">{html.escape(t.get("destaque", ""))}</span></div>')
                js(f'hide("#{sid}-ttl", {T(t.get("some_na_palavra"), min(e - 0.3, s + 2.4)) - 0.15});')
            for et in c.get("etiquetas", []):
                eid = f"{sid}-e{len(H)}"
                lado = et.get("lado", "esq")
                cor = {"vermelho": "#D9485F", "verde": "#158C48", "roxo": "#6B3049"}.get(et.get("cor", "vermelho"), et.get("cor"))
                H.append(f'<div class="pt" id="{eid}" style="left:{POS.get(lado, 40)}px"><small style="color:{cor}">{html.escape(et.get("rotulo", ""))}</small><span style="background:{cor}">{html.escape(et.get("valor", ""))}</span></div>')
                te_ = T(et.get("na_palavra"), s + 0.7) + 0.1
                js(f'show("#{eid}", {te_});'); ev(te_, "ding_alto" if et.get("cor") == "verde" else "ding_baixo")
                if et.get("some_na_palavra"):  # sai antes do próximo destaque entrar (um destaque por vez)
                    js(f'hide("#{eid}", {T(et["some_na_palavra"], e - 0.3) - 0.15});')
                if et.get("conta"):
                    # o preço sobe de R$ 0 até o valor, com tique a cada passo
                    vv = float(re.sub(r"[^0-9,]", "", et.get("valor", "0")).replace(",", ".") or 0)
                    js(f'counter("#{eid} span", {vv}, {te_}, 1.1);')
                    for n in range(10):
                        ev(te_ + n * 0.1, "tique")
            if c.get("carimbo"):
                cb = c["carimbo"]; cid = f"{sid}-stamp"
                H.append(f'<div class="stamp" id="{cid}"><span>{html.escape(cb.get("texto", ""))}</span></div>')
                tc = T(cb.get("na_palavra"), s + 0.4)
                js(f'stamp("#{cid}", {tc}); shake({tc + 0.2});'); ev(tc, "thud")
                if cb.get("some_na_palavra"):
                    js(f'hide("#{cid}", {T(cb["some_na_palavra"], e - 0.3) - 0.15});')
            if c.get("selo"):
                sl = c["selo"]; cid = f"{sid}-selo"
                H.append(f'<div class="chip" id="{cid}"><span>{html.escape(sl.get("texto", ""))}</span></div>')
                js(f'show("#{cid}", {T(sl.get("na_palavra"), s + 0.3)});')
                if sl.get("some_na_palavra"):
                    js(f'hide("#{cid}", {T(sl["some_na_palavra"], e - 0.3) - 0.15});')
            if c.get("interrogacao"):
                cid = f"{sid}-q"
                H.append(f'<div class="qm" id="{cid}">?</div>')
                js(f'show("#{cid}", {T(c["interrogacao"] if isinstance(c["interrogacao"], str) else None, s + 0.6)}); hide("#{cid}", {e - 0.4});')
            if c.get("notificacao"):
                nt = c["notificacao"]; cid = f"{sid}-toast"
                H.append(f'<div class="toast" id="{cid}"><img src="assets/logo.jpg"><b>{html.escape(nt.get("titulo", "Achadinhos 2R · Mamãe & Bebê"))}</b><p>{html.escape(nt.get("texto", "🔥 Nova oferta no grupo"))}</p><i>agora</i></div>')
                tn = T(nt.get("na_palavra"), s + 0.35)
                js(f'tl.fromTo("#{cid}", {{opacity: 0, y: -160}}, {{opacity: 1, y: 0, duration: 0.5, ease: IN, immediateRender: false}}, {tn}); hide("#{cid}", {e - 0.4});')
            if c.get("termometro"):
                # termômetro ao lado do personagem: o vermelho sobe de "de" até "ate" graus a partir da palavra
                tm = c["termometro"]; cid = f"{sid}-termo"
                lado = tm.get("lado", "dir"); xl = {"esq": 120, "centro": 740, "dir": 470}.get(lado, 740)  # ao lado do personagem nessa posição
                de_, ate_ = float(tm.get("de", 20)), float(tm.get("ate", 40))
                H.append(f'<div id="{cid}" style="position:absolute;left:{xl}px;top:620px;width:150px;height:560px;z-index:40;opacity:0">'
                         f'<div style="position:absolute;left:45px;top:0;width:60px;height:470px;background:#fff;border:9px solid #4A2333;border-radius:40px;overflow:hidden">'
                         f'<div id="{cid}-f" style="position:absolute;left:0;right:0;bottom:0;height:20%;background:#D9485F"></div></div>'
                         f'<div style="position:absolute;left:15px;top:420px;width:120px;height:120px;border-radius:50%;background:#D9485F;border:9px solid #4A2333"></div>'
                         f'<b id="{cid}-n" style="position:absolute;left:-40px;top:-90px;width:230px;text-align:center;font-size:62px;font-weight:900;color:#D9485F;-webkit-text-stroke:2px #4A2333">{int(de_)}°C</b></div>')
                t0 = T(tm.get("na_palavra"), s + 0.4); du = float(tm.get("duracao", 2.0))
                js(f'show("#{cid}", {t0 - 0.2});')
                js(f'tl.fromTo("#{cid}-f", {{height: "20%"}}, {{height: "92%", duration: {du}, ease: "power1.in", immediateRender: false}}, {t0});')
                js(f'(() => {{ const o = {{ v: {de_} }}; tl.to(o, {{ v: {ate_}, duration: {du}, ease: "power1.in", onUpdate: () => {{ document.querySelector("#{cid}-n").textContent = Math.round(o.v) + "°C"; }} }}, {t0}); }})();')
                for n in range(int(du / 0.25)):
                    ev(t0 + n * 0.25, "tique")
            if c.get("tremer"):
                tt_ = T(c["tremer"], s + 0.8)
                js(f'shake({tt_}, 14);'); ev(tt_, "thud")
            # câmera: cortes e closes dentro da cena. Lista de movimentos, cada um na sua palavra:
            # {na_palavra, escala (1 = plano aberto, 1.6-2.2 = close), foco: esq|centro|dir|"x% y%", duracao (0 = corte seco)}
            cam = c.get("camera", [])
            if cam:
                # o ponto de foco (rosto) vai para o centro da tela, sem mostrar a borda do cenário
                FOCO = {"esq": (250, 820), "centro": (540, 820), "dir": (830, 820), "esq-pe": (250, 1180), "centro-pe": (540, 1180), "dir-pe": (830, 1180)}
                def enq(m):
                    sc = float(m.get("escala", 1.8)); f = m.get("foco", "centro")
                    if f in FOCO:
                        fx, fy = FOCO[f]
                    else:
                        px, py = (str(f).replace("%", "").split() + ["50"])[:2]
                        fx, fy = float(px) * 10.8, float(py) * 19.2
                    x = min(0, max(1080 - 1080 * sc, 540 - fx * sc)); y = min(0, max(1920 - 1920 * sc, 820 - fy * sc))
                    return f'scale: {sc}, x: {round(x, 1)}, y: {round(y, 1)}, transformOrigin: "0px 0px"'
                m0 = cam[0]
                if m0.get("na_palavra") is None:
                    js(f'tl.set("#{sid}", {{{enq(m0)}}}, {max(0, s - 0.5)});')
                    cam = cam[1:]
                else:
                    js(f'tl.set("#{sid}", {{scale: 1, x: 0, y: 0, transformOrigin: "0px 0px"}}, {max(0, s - 0.5)});')
                for m in cam:
                    tm_ = T(m.get("na_palavra"), s + 1.0)
                    du = float(m.get("duracao", 0.3))
                    if du <= 0:
                        js(f'tl.set("#{sid}", {{{enq(m)}}}, {tm_});')
                    else:
                        js(f'tl.to("#{sid}", {{{enq(m)}, duration: {du}, ease: "power3.out"}}, {tm_});')
                    ev(tm_, "zoom")
            if c.get("zoom"):
                z = c["zoom"]
                js(f'tl.fromTo("#{sid}", {{scale: 1}}, {{scale: {z.get("escala", 1.08)}, transformOrigin: "{z.get("origem", "50% 60%")}", duration: {round(e - s, 2)}, ease: "sine.inOut", immediateRender: false}}, {s});')
        elif tipo == "celular":
            H.append('<div class="bg" style="background:#ECE0F6"></div>')
            ofs = c.get("ofertas") or reg.get("ofertas", [])
            bubs = []
            y = 80
            for j, o in enumerate(ofs):
                em = o.get("emoji", "🔥")
                img = produto_html(o.get("svg") or o.get("imagem"))
                bubs.append(f'<div class="bub in" id="{sid}-b{j}" style="top:{y}px"><div class="who">~ Achadinhos 2R</div><span class="im">{img}</span><p>{em} <b>{html.escape(o.get("titulo", ""))}</b><br><s>De {brl(o["de"])}</s><br>🔥 <b class="mk">Por {brl(o["por"])}</b></p><span class="tm">{o.get("hora", "12:30")}</span></div>')
                y += 420
            membros = c.get("membros", "Ana, Bia, Carla, Duda, você")
            H.append(f'''<div class="tel" id="{sid}-ph"><div class="scr"><div class="wa">
<div class="sb"><b>{c.get("hora", "16:40")}</b><i></i></div>
<div class="hd"><i class="bk"></i><span class="av"><img src="assets/logo.jpg"></span><div class="nm">{html.escape(c.get("grupo", "Achadinhos 2R · Mamãe & Bebê"))}</div><div class="st">{html.escape(membros)}</div><i class="ic" style="right:120px"></i><i class="ic" style="right:66px;border-radius:50%"></i><i class="dots"></i></div>
<div class="chat"><div class="feedc" id="{sid}-feed"><div class="day"><span>HOJE</span></div>{"".join(bubs)}</div></div>
<div class="bar"><div class="fld"><i></i><span>Mensagem</span><em></em></div><div class="mic"></div></div>
</div></div></div>''')
            js(f'tl.fromTo("#{sid}-ph", {{scale: 0.3, rotation: 12, y: 120}}, {{scale: 1, rotation: 0, y: 0, duration: 0.7, ease: "back.out(1.4)", immediateRender: false}}, {s - 0.35});')
            n = max(1, len(ofs)); span = max(1.2, (e - s) - 0.8)
            for j in range(len(ofs)):
                tb = s + 0.25 + j * span / n
                if j > 0:
                    js(f'tl.to("#{sid}-feed", {{y: {-(80 + 420 * j - 170) if j else 0}, duration: 0.4, ease: "power3.inOut"}}, {tb - 0.1});')
                js(f'bub("#{sid}-b{j}", {tb});')
            js(f'tl.set("#{sid}-feed", {{y: 0}}, 0);')
            js(f'if (H > 1500) tl.to("#{sid}-ph", {{scale: 1.12, y: -50, duration: 0.6, ease: MOVE}}, {s + 0.25 + (n - 1) * span / n + 0.5});')
        elif tipo == "lista":
            # checklist rolando (ex.: lista do enxoval) com contador de itens no topo
            itens = c.get("itens", []); total = int(c.get("total", len(itens)))
            H.append('<div class="bg" style="background:#FDEEE6"></div>')
            rows = "".join(f'<div style="height:92px;display:flex;align-items:center;gap:26px;border-bottom:4px dashed #EAD3C6;font-size:50px;font-weight:800;color:#4A2333"><i style="flex:none;width:54px;height:54px;border:7px solid #4A2333;border-radius:12px;background:#fff"></i>{html.escape(it)}</div>' for it in itens)
            tit = html.escape(c.get("titulo", "Lista do enxoval"))
            H.append(f'<div id="{sid}-card" style="position:absolute;left:110px;top:250px;width:860px;height:1010px;background:#fff;border:10px solid #4A2333;border-radius:40px;overflow:hidden">'
                     f'<div style="position:absolute;left:0;right:0;top:0;height:170px;background:#F4A3A8;border-bottom:10px solid #4A2333;display:flex;align-items:center;padding:0 44px;font-size:62px;font-weight:900;color:#4A2333">{tit}</div>'
                     f'<div style="position:absolute;right:36px;top:196px;z-index:3;background:#D9485F;color:#fff;font-size:58px;font-weight:900;padding:8px 30px;border-radius:30px;border:7px solid #4A2333"><b id="{sid}-n">0</b> itens</div>'
                     f'<div style="position:absolute;left:44px;right:44px;top:300px;bottom:0;overflow:hidden"><div id="{sid}-rows">{rows}</div></div></div>')
            js(f'tl.fromTo("#{sid}-card", {{y: 900, rotation: 6}}, {{y: 0, rotation: 0, duration: 0.55, ease: "back.out(1.3)", immediateRender: false}}, {s - 0.3});')
            n = max(1, len(itens)); span = max(1.0, (e - s) - 0.6)
            vis = 7
            for j in range(len(itens)):
                tj = round(s + 0.2 + j * span / n, 3)
                js(f'tl.fromTo("#{sid}-rows > div:nth-child({j + 1})", {{opacity: 0, x: -40}}, {{opacity: 1, x: 0, duration: 0.2, ease: IN, immediateRender: false}}, {tj});')
                if j >= vis:
                    js(f'tl.to("#{sid}-rows", {{y: {-(j - vis + 1) * 92}, duration: 0.2, ease: "power2.out"}}, {tj});')
                if j % 2 == 0:
                    ev(tj, "tique")
            js(f'tl.set("#{sid}-rows > div", {{opacity: 0}}, 0); tl.set("#{sid}-rows", {{y: 0}}, 0);')
            js(f'(() => {{ const o = {{ v: 0 }}; tl.to(o, {{ v: {total}, duration: {round(span, 2)}, ease: "power1.in", onUpdate: () => {{ document.querySelector("#{sid}-n").textContent = Math.round(o.v); }} }}, {s + 0.2}); }})();')
            tc = T(c.get("total_na_palavra"), s + span)
            js(f'tl.fromTo("#{sid}-n", {{scale: 1}}, {{scale: 1.35, duration: 0.18, yoyo: true, repeat: 1, ease: SOFT, immediateRender: false}}, {tc});'); ev(tc, "thud")
        elif tipo == "placar":
            v = float(c.get("valor", 0))
            H.append(f'<div class="bg" style="background:#4A2333"></div><div class="sv"><small>{html.escape(c.get("topo", "de diferença"))}</small><b id="{sid}-n">R$ 0</b><em>{html.escape(c.get("rodape", ""))}</em></div>')
            for j, (x, y0) in enumerate(((150, 0), (430, -60), (760, 10), (300, -100), (620, -120))):
                H.append(f'<div class="coin" id="{sid}-co{j}" style="left:{x}px;top:{y0}px">R$</div>')
                js(f'tl.fromTo("#{sid}-co{j}", {{y: -400, rotation: -40}}, {{y: 2100, rotation: {220 + j * 40}, duration: 1.5, ease: "power2.in", immediateRender: false}}, {s + 0.4 + j * 0.14});')
            js(f'tl.set("#{sid} .coin", {{y: -400}}, 0);')
            js(f'counter("#{sid}-n", {v}, {s + 0.2}, 1.4);')
            js(f'tl.fromTo("#{sid}-n", {{scale: 1}}, {{scale: 1.08, duration: 0.2, yoyo: true, repeat: 1, ease: SOFT, immediateRender: false}}, {s + 1.6});')
        elif tipo == "chamada":
            pers = c.get("personagens", ["mari"])
            H.append('<div class="bg" style="background:#ECE0F6"></div><img class="ctalogo" id="' + sid + '-logo" src="assets/logo.jpg">')
            pal = html.escape(reg.get("palavra_chave", "GRUPO"))
            letras = "".join(f"<span>{ch}</span>" for ch in pal)
            H.append(f'<div class="cmt" id="{sid}-cmt"><i class="av"></i><span class="tx">{letras}<i class="car"></i></span><span class="bt">Publicar</span></div>')
            w = 280; gap = 60; tot = len(pers) * w + (len(pers) - 1) * gap; x0 = (1080 - tot) // 2
            for j, quem in enumerate(pers):
                cid = f"{sid}-c{j}"
                H.append(f'<div id="{cid}" class="chr" style="left:{x0 + j * (w + gap)}px;top:900px;width:{w}px;height:420px">{svg_personagem(quem)}</div>')
                js(f'face("#{cid}", 0, "{quem}", "feliz");')
                js(f'tl.fromTo("#{cid}", {{opacity: 0, scale: 0.4}}, {{opacity: 1, scale: 1, transformOrigin: "50% 100%", duration: 0.5, ease: IN, immediateRender: false}}, {s + 0.4 + j * 0.15});')
                js(f'tl.set("#{cid}", {{opacity: 0}}, 0);')  # sem isso o boneco aparece na entrada da cena e "reaparece" na animação
            js(f'tl.set(["#{sid}-logo", "#{sid}-cmt"], {{opacity: 0}}, 0);')
            js(f'tl.fromTo("#{sid}-logo", {{opacity: 0, scale: 0.6}}, {{opacity: 1, scale: 1, duration: 0.5, ease: IN, immediateRender: false}}, {s});')
            js(f'tl.fromTo("#{sid}-cmt", {{opacity: 0, scale: 0.7}}, {{opacity: 1, scale: 1, duration: 0.45, ease: IN, immediateRender: false}}, {s + 0.3});')
            js(f'gsap.utils.toArray("#{sid}-cmt .tx span").forEach((el, k) => tl.set(el, {{opacity: 1}}, {s + 0.75} + k * 0.12));')
            js(f'tl.fromTo("#{sid}-cmt .car", {{opacity: 1}}, {{opacity: 0, duration: 0.25, yoyo: true, repeat: 9, ease: "steps(1)", immediateRender: false}}, {s + 0.3});')
            js(f'tl.fromTo("#{sid}-cmt .bt", {{scale: 1}}, {{scale: 0.9, duration: 0.12, yoyo: true, repeat: 1, ease: SOFT, immediateRender: false}}, {s + 0.75 + len(pal) * 0.12 + 0.1});')
            js(f'wave("#{sid}-c0", {s + 0.9});')
            tm = T(c.get("marca_na_palavra", "marca"), s + 2.2)
            if len(pers) > 1:
                js(f'arm("#{sid}-c0", "r", {tm}, -70, 0.35, IN); take("#{sid}-c1", {tm + 0.2}, "{pers[1]}", "feliz"); wave("#{sid}-c1", {tm + 0.3});')
            else:
                js(f'take("#{sid}-c0", {tm}, "{pers[0]}", "feliz"); wave("#{sid}-c0", {tm + 0.2});')
        H.append("</div>")
        prev_tipo = tipo
    return "\n".join(H), "\n".join(cap_html), "\n  ".join(JS), DUR, dict(starts=starts, caps=caps, ev=EV)

def tempos_estimados(reg):
    """Tempos de fala estimados (sem voz): 0,30 s por palavra + 0,06 s por sílaba aprox., pausas na pontuação."""
    t, ws = 0.3, []
    for c in reg["cenas"]:
        t0 = t; k0 = len(ws)
        for w in c.get("fala", "").split():
            n = norm(w.replace("R$", ""))
            if not n:
                continue
            d = 0.10 + 0.04 * len(n)
            ws.append({"palavra": w, "inicio": round(t, 3), "fim": round(t + d, 3)}); t += d + 0.06
            if w.endswith("..."): t += 0.55
            elif w.endswith((".", "?", "!")): t += 0.45
            elif w.endswith((",", ":")): t += 0.22
        alvo = c.get("duracao_aprox_s")
        if alvo and t > t0:
            f = (float(alvo) - 0.25) / (t - t0)
            for x in ws[k0:]:
                x["inicio"] = round(t0 + (x["inicio"] - t0) * f, 3); x["fim"] = round(t0 + (x["fim"] - t0) * f, 3)
            t = t0 + (t - t0) * f
        t += 0.25
    return {"motor": "estimado (sem voz)", "duracao_s": round(t, 2), "palavras": ws}

def aplicar_seguras(reg, W, voz, out):
    """cena com "segura": N -> N segundos de silêncio depois da última palavra da cena (a imagem fica no ar, ex.: close no choque)."""
    cenas = reg["cenas"]
    if not any(c.get("segura") for c in cenas):
        return W, voz
    ws = W.get("palavras") or W.get("words")
    idx_ok = [k for k, x in enumerate(ws) if norm(str(x.get("palavra", x.get("word", ""))).replace("R$", ""))]
    cortes, n = [], 0
    for c in cenas:
        n += sum(1 for w in c.get("fala", "").split() if norm(w.replace("R$", "")))
        if c.get("segura") and n:
            x = ws[idx_ok[n - 1]]
            cortes.append((float(x.get("fim", x.get("end"))) + 0.05, float(c["segura"])))
    desl = 0.0
    for t, d in cortes:
        for x in ws:
            k = "inicio" if "inicio" in x else "start"
            if float(x[k]) >= t + desl:
                x[k] = round(float(x[k]) + d, 3)
                k2 = "fim" if "fim" in x else "end"
                x[k2] = round(float(x[k2]) + d, 3)
        desl += d
    # áudio: corta nos pontos e põe silêncio
    fil, partes, ant = [], [], 0.0
    for j, (t, d) in enumerate(cortes):
        fil.append(f"[0]atrim={ant}:{t},asetpts=PTS-STARTPTS,aformat=sample_rates=44100:channel_layouts=mono[p{j}]")
        fil.append(f"anullsrc=r=44100:cl=mono,atrim=0:{d}[s{j}]")
        partes += [f"[p{j}]", f"[s{j}]"]; ant = t
    fil.append(f"[0]atrim=start={ant},asetpts=PTS-STARTPTS,aformat=sample_rates=44100:channel_layouts=mono[fim]")
    partes.append("[fim]")
    fil.append("".join(partes) + f"concat=n={len(partes)}:v=0:a=1[a]")
    nova = str(out / "voz-com-pausas.wav")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", voz, "-filter_complex", ";".join(fil), "-map", "[a]", nova], check=True)
    if "duracao_s" in W:
        W["duracao_s"] = round(W["duracao_s"] + desl, 2)
    return W, nova

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("registro"); ap.add_argument("args", nargs="+", help="VOZ TEMPOS SAIDA  ou  SAIDA com --previa")
    ap.add_argument("--render", action="store_true"); ap.add_argument("--fps", type=int, default=60)
    ap.add_argument("--previa", action="store_true", help="prévia sem voz (tempos estimados); já renderiza")
    a = ap.parse_args()
    if a.previa or len(a.args) == 1:
        a.voz, a.tempos, a.saida, a.render, a.previa = "-", "-", a.args[-1], True, True
    else:
        a.voz, a.tempos, a.saida = a.args[:3]
    reg = json.loads(open(a.registro).read())
    out = pathlib.Path(a.saida); out.mkdir(parents=True, exist_ok=True)
    if a.voz == "-":
        # prévia SEM VOZ para aprovação: tempos estimados no ritmo da Bea (≈2,5 palavras/s com pausas)
        W = tempos_estimados(reg); a.voz = str(out / "silencio.wav")
        dur = W["duracao_s"] + 0.5
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", str(dur), a.voz], check=True)
        json.dump(W, open(out / "tempos-estimados.json", "w"), ensure_ascii=False, indent=1)
    else:
        W = json.loads(open(a.tempos).read())
    W, a.voz = aplicar_seguras(reg, W, a.voz, out)
    dur_voz = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.voz], capture_output=True, text=True).stdout.strip() or 0)
    cenas_html, caps_html, js, DUR, info = montar(reg, W, dur_voz)
    tpl = (AQUI / "template.html").read_text()
    sfx = AQUI / "sfx.py"
    for nome, (Hh, OFF, CAPTOP) in {"reels": (1920, 0, 1330), "feed": (1350, -230, 1400)}.items():
        d = out / nome
        if d.exists():
            shutil.rmtree(d)
        (d / "assets").mkdir(parents=True)
        for f in ("hyperframes.json", "package.json", "meta.json"):
            shutil.copy(AQUI / "base" / f, d / f)
        for f in (AQUI / "base").glob("*.jpg"):
            shutil.copy(f, d / "assets" / f.name)
        for f in reg.get("imagens", []):
            shutil.copy(pathlib.Path(a.registro).parent / f, d / "assets" / pathlib.Path(f).name)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", a.voz, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "44100", "-ac", "1", str(d / "assets" / "voz.wav")], check=True)
        subprocess.run([sys.executable, str(sfx), str(d / "assets" / "sfx.wav"), str(DUR), json.dumps(info["starts"]), json.dumps([c.get("tipo", "lugar") for c in reg["cenas"]]), json.dumps(info["ev"])], check=True)
        h = tpl.replace('data-track-index="21" data-volume="0.5"', f'data-track-index="21" data-volume="{reg.get("volume_sfx", 0.5)}"').replace("{{H}}", str(Hh)).replace("{{OFF}}", str(OFF)).replace("{{CAPTOP}}", str(CAPTOP)).replace("{{DUR}}", str(DUR))
        h = h.replace("{{CENAS}}", cenas_html).replace("{{CAPS}}", caps_html).replace("{{JS}}", js).replace("{{TITULO}}", html.escape(reg.get("titulo", "")))
        (d / "index.html").write_text(h)
    json.dump(dict(dur=DUR, cenas=info["starts"], legendas=info["caps"]), open(out / "tempos-montagem.json", "w"), ensure_ascii=False, indent=1)
    print(f"montado: {out}/reels e {out}/feed  ·  {DUR:.1f} s  ·  {len(reg['cenas'])} cenas  ·  {len(info['caps'])} legendas")
    if a.render:
        procs = []
        pref = ("previa-9x16.mp4", "previa-4x5.mp4") if a.previa else ("reels-9x16.mp4", "feed-4x5.mp4")
        for nome, arq in zip(("reels", "feed"), pref):
            procs.append(subprocess.Popen(cli_cmd() + ["render", "--fps", str(a.fps), "--quality", "standard", "--output", str((out / arq).resolve())], cwd=out / nome, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT))
        for p in procs:
            p.wait()
        print("render:", *(out / p for p in pref))

if __name__ == "__main__":
    main()
