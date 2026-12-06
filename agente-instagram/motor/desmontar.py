#!/usr/bin/env python3
"""Engenharia reversa de um Reels: baixa, mede os cortes, tira quadros e transcreve a fala.

  python3 desmontar.py VIDEO SAIDA/

VIDEO pode ser:
  - um arquivo .mp4 local;
  - um caminho do painel, como /api/instagram/referencias/video?id=ABC (usa PAINEL e IG_AGENT_TOKEN do ambiente).

Gera em SAIDA/:
  video.mp4            o vídeo
  dados.json           duração, cortes (segundos), cortes por segundo, fala com tempo por palavra
  gancho.jpg           os 3 primeiros segundos, 6 quadros (0,5 s cada) numa folha só
  folha-N.jpg          o vídeo inteiro, 1 quadro por segundo, 12 por folha (olhar todas)

A fala é transcrita pelo ElevenLabs (speech-to-text) com ELEVENLABS_API_KEY; sem a chave, segue sem fala.
Depois, olhar as folhas e escrever a desmontagem (modelo em agente-instagram/referencias.md).
"""
import json, math, os, pathlib, re, subprocess, sys, urllib.request, uuid


def sh(*a):
    return subprocess.run(a, capture_output=True, text=True)


def baixar(src, dst):
    if os.path.exists(src):
        dst.write_bytes(pathlib.Path(src).read_bytes())
        return
    painel = os.environ.get("PAINEL", "https://painel-production-70761ccd.up.railway.app").rstrip("/")
    token = os.environ.get("IG_AGENT_TOKEN")
    if not token:
        sys.exit("IG_AGENT_TOKEN não está no ambiente")
    url = src if src.startswith("http") else painel + src
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=180) as r:
        dst.write_bytes(r.read())


def duracao(v):
    r = sh("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(v))
    return float(r.stdout.strip() or 0)


def cortes(v, limiar=0.3):
    r = sh("ffmpeg", "-hide_banner", "-i", str(v), "-vf", f"select='gt(scene,{limiar})',showinfo", "-an", "-f", "null", "-")
    return [round(float(t), 2) for t in re.findall(r"pts_time:([\d.]+)", r.stderr)]


def folhas(v, out, dur):
    # gancho: 0 a 3 s, a cada 0,5 s
    sh("ffmpeg", "-y", "-v", "error", "-i", str(v), "-t", "3", "-vf", "fps=2,scale=360:-2,tile=6x1", "-frames:v", "1", str(out / "gancho.jpg"))
    # vídeo inteiro: 1 quadro por segundo, 12 por folha (6x2)
    n = math.ceil(dur / 12) or 1
    for i in range(n):
        sh("ffmpeg", "-y", "-v", "error", "-ss", str(i * 12), "-i", str(v), "-t", "12",
           "-vf", "fps=1,scale=300:-2,drawtext=text='%{pts\\:hms}':x=8:y=8:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6,tile=6x2",
           "-frames:v", "1", str(out / f"folha-{i + 1}.jpg"))
    return n


def transcrever(v, out):
    key = os.environ.get("ELEVENLABS_API_KEY")
    if not key:
        return None, "sem ELEVENLABS_API_KEY: fala não transcrita"
    audio = out / "audio.mp3"
    r = sh("ffmpeg", "-y", "-v", "error", "-i", str(v), "-vn", "-ac", "1", "-b:a", "64k", str(audio))
    if r.returncode or not audio.exists():
        return None, "vídeo sem áudio"
    b = uuid.uuid4().hex
    campos = {"model_id": os.environ.get("ELEVEN_STT_MODEL", "scribe_v1"), "language_code": "por", "timestamps_granularity": "word", "tag_audio_events": "true"}
    corpo = b"".join(f"--{b}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode() for k, v in campos.items())
    corpo += f"--{b}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"audio.mp3\"\r\nContent-Type: audio/mpeg\r\n\r\n".encode() + audio.read_bytes() + f"\r\n--{b}--\r\n".encode()
    req = urllib.request.Request("https://api.elevenlabs.io/v1/speech-to-text", data=corpo,
                                 headers={"xi-api-key": key, "Content-Type": f"multipart/form-data; boundary={b}"})
    try:
        j = json.loads(urllib.request.urlopen(req, timeout=300).read())
    except Exception as e:  # noqa: BLE001
        return None, f"transcrição falhou: {e}"
    palavras = [{"palavra": w["text"], "inicio": round(w.get("start", 0), 2), "fim": round(w.get("end", 0), 2)}
                for w in j.get("words", []) if w.get("type", "word") in ("word", "audio_event")]
    return {"texto": j.get("text", ""), "palavras": palavras}, None


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    out = pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    v = out / "video.mp4"
    baixar(sys.argv[1], v)
    dur = duracao(v)
    cs = cortes(v)
    n = folhas(v, out, dur)
    fala, aviso = transcrever(v, out)
    dados = {
        "fonte": sys.argv[1],
        "duracao_s": round(dur, 1),
        "cortes_s": cs,
        "cortes_por_10s": round(len(cs) / dur * 10, 1) if dur else None,
        "primeiro_corte_s": cs[0] if cs else None,
        "fala": fala,
        "aviso": aviso,
        "folhas": ["gancho.jpg"] + [f"folha-{i + 1}.jpg" for i in range(n)],
    }
    (out / "dados.json").write_text(json.dumps(dados, ensure_ascii=False, indent=2))
    print(json.dumps({k: dados[k] for k in ("duracao_s", "cortes_por_10s", "primeiro_corte_s", "aviso", "folhas")}, ensure_ascii=False))


if __name__ == "__main__":
    main()
