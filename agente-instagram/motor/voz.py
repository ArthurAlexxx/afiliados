#!/usr/bin/env python3
"""Voz da Bea (ElevenLabs) numa take só + tempos por palavra, sem Whisper.

  python3 voz.py REGISTRO.json SAIDA/   ->  SAIDA/narracao.mp3 e SAIDA/tempos.json

Usa o endpoint with-timestamps: o alinhamento por caractere vira {"palavras":[{palavra,inicio,fim}]},
o formato que o gerar.py já lê. Precisa de ELEVENLABS_API_KEY no ambiente.
"""
import base64, json, os, pathlib, sys, urllib.request

VOICE = os.environ.get("ELEVEN_VOICE_ID", "plASsyS7JE6GCAvx9uIc")  # Marcio, narrador masculino brasileiro (Arthur, 10/12: voz de homem no padrão de vídeo narrado)
MODEL = os.environ.get("ELEVEN_MODEL", "eleven_v4")

def palavras(al):
    chars, ini, fim = al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]
    out, cur, s = [], "", None
    for c, a, b in zip(chars, ini, fim):
        if c.isspace():
            if cur:
                out.append({"palavra": cur, "inicio": s, "fim": e})
            cur, s = "", None
            continue
        if s is None:
            s = a
        cur += c; e = b
    if cur:
        out.append({"palavra": cur, "inicio": s, "fim": e})
    return out

def main():
    reg = json.loads(open(sys.argv[1]).read())
    out = pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    key = os.environ.get("ELEVENLABS_API_KEY")
    if not key:
        sys.exit("ELEVENLABS_API_KEY não está no ambiente")
    body = json.dumps({"text": reg["narracao"], "model_id": MODEL}).encode()
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}/with-timestamps?output_format=mp3_44100_128",
                                 data=body, headers={"xi-api-key": key, "Content-Type": "application/json"})
    r = json.loads(urllib.request.urlopen(req, timeout=300).read())
    (out / "narracao.mp3").write_bytes(base64.b64decode(r["audio_base64"]))
    al = r.get("normalized_alignment") or r["alignment"]
    json.dump({"palavras": palavras(al)}, open(out / "tempos.json", "w"), ensure_ascii=False, indent=1)
    print(out / "narracao.mp3", out / "tempos.json")

if __name__ == "__main__":
    main()
