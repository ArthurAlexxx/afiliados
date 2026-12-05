import sys,re,subprocess,json,shutil,os
v=sys.argv[1]; hook=sys.argv[2]
A='/home/user/video-bebe/teste-a'; D=f'/home/user/video-bebe/teste-{v}'
shutil.rmtree(D,ignore_errors=True); shutil.copytree(A,D,ignore=shutil.ignore_patterns('out.mp4','.hyperframes','node_modules'))
K=lambda s:f'<span class="k">{s}</span>'
HOOKS={
'b':[[("quase trezentos reais",f"QUASE {K('R$ 300')}"),("só em fralda",f"SÓ EM {K('FRALDA')}"),("shampoo",K('SHAMPOO')),("e lencinho",f"E {K('LENCINHO?!')}")],
     [("mãe",f"{K('MÃE')},"),("não precisa",f"NÃO {K('PRECISA')}"),("pagar isso","PAGAR ISSO!")]],
'c':[[("mãe, para",f"{K('MÃE')}, PARA"),("de pagar caro",f"DE PAGAR {K('CARO')}"),("em fralda",f"EM {K('FRALDA')}")],
     [("vou te mostrar",f"VOU TE {K('MOSTRAR')}"),("onde comprar",f"ONDE {K('COMPRAR')}"),("bem mais barato",f"BEM MAIS {K('BARATO')}")]],
'd':[[("você ainda paga",f"VOCÊ AINDA {K('PAGA')}"),("preço cheio",K('PREÇO CHEIO')),("na fralda huggies",f"NA FRALDA {K('HUGGIES?')}")],
     [("na loja",f"NA {K('LOJA')}"),("ela sai","ELA SAI"),("quase duzentos reais",f"QUASE {K('R$ 200!')}")]],
}
REST=[[("agora olha","AGORA OLHA"),("esse grupo",f"ESSE {K('GRUPO')}")],
 [("fralda huggies",f"FRALDA {K('HUGGIES')}"),("cento e doze unidades",f"{K('112')} UNIDADES"),("vinte e seis por cento de desconto",f"{K('26%')} DE DESCONTO")],
 [("shampoo johnsons",f"SHAMPOO {K(chr(74)+'OHNSON'+chr(39)+'S')}"),("de setecentos e cinquenta ml",f"DE {K('750 ML')}"),("pela metade do preço",f"PELA {K('METADE')} DO PREÇO!")],
 [("e o lencinho huggies",f"E O {K('LENCINHO')}"),("trinta e três por cento mais barato",f"{K('33%')} MAIS BARATO")],
 [("só nesses três","SÓ NESSES TRÊS"),("quase cem reais",f"QUASE {K('R$ 100')}"),("de economia",f"DE {K('ECONOMIA')}")],
 [("quer fazer parte",f"QUER FAZER {K('PARTE?')}")],
 [("entra no grupo",f"{K('ENTRA')} NO GRUPO"),("é grátis",f"É {K('GRÁTIS!')}")]]
REST_SEG=[(6.68,8.07),(8.41,12.78),(13.07,17.41),(17.65,20.8),(21.04,23.75),(24.01,24.93),(25.19,26.91)]
def dur(f): return float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f],capture_output=True,text=True).stdout)
def segs(f):
    d=dur(f); log=subprocess.run(["ffmpeg","-i",f,"-af","silencedetect=noise=-35dB:d=0.15","-f","null","-"],capture_output=True,text=True).stderr
    st=[float(x) for x in re.findall(r"silence_start: ([\d.]+)",log)]; en=[float(x) for x in re.findall(r"silence_end: ([\d.]+)",log)]
    out=[];cur=0.0
    for a,b in zip(st,en):
        if a>cur+0.05: out.append([cur,a])
        cur=b
    if d>cur+0.05: out.append([cur,d])
    return out
# trim hook trailing silence
subprocess.run(["ffmpeg","-y","-v","error","-i",hook,"-af","silenceremove=stop_periods=-1:stop_duration=0.3:stop_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse","-ar","44100","-ac","1",f"{D}/assets/voz/hook.wav"],check=True)
hs=segs(f"{D}/assets/voz/hook.wav"); hd=dur(f"{D}/assets/voz/hook.wav")
if len(sys.argv)>3:
    sp=float(sys.argv[3]); hs=[[hs[0][0],max(b for a,b in hs if b<=sp)],[min(a for a,b in hs if a>=sp),hs[-1][1]]]
while len(hs)>2:
    g=[hs[i+1][0]-hs[i][1] for i in range(len(hs)-1)]; i=g.index(min(g)); hs[i]=[hs[i][0],hs[i+1][1]]; del hs[i+1]
hs[0][0]=max(hs[0][0],0.0)
G=round(hd+0.3,2)            # where rest audio starts
CUT=6.55; off=round(G-CUT,3)  # shift applied to everything from the rest
subprocess.run(["ffmpeg","-y","-v","error","-i",f"{D}/assets/voz/hook.wav","-ss",str(CUT),"-i",f"{A}/assets/voz/narracao.mp3",
 "-filter_complex","[0:a]apad=pad_dur=0.3,atrim=0:%s[h];[1:a]aresample=44100,aformat=channel_layouts=mono[r];[h][r]concat=n=2:v=0:a=1"%G,"-b:a","160k",f"{D}/assets/voz/narracao.mp3"],check=True)
os.remove(f"{D}/assets/voz/hook.wav")
total_audio=dur(f"{D}/assets/voz/narracao.mp3")
S=HOOKS[v]+REST; SEG=[tuple(x) for x in hs]+[(a+off,b+off) for a,b in REST_SEG]
caps=[]
for (a,b),groups in zip(SEG,S):
    tot=sum(len(g[0]) for g in groups); t=a
    for sp,html in groups: caps.append([round(t,2),html]); t+=(b-a)*len(sp)/tot
TOT=round(27.6+off,2)
for i in range(len(caps)): caps[i].append(caps[i+1][0] if i+1<len(caps) else TOT-0.3)
L=open(f"{D}/compositions/legenda.html").read()
L=re.sub(r'(data-height="1920">\n).*?(\n  </div>)',lambda m:m.group(1)+"\n".join(f'    <div id="cap{i}" class="cap">{c[1]}</div>' for i,c in enumerate(caps))+m.group(2),L,flags=re.S)
L=re.sub(r'    pop\("#cap0".*?(?=    window)',"\n".join(f'    pop("#cap{i}", {max(c[0]-0.05,0.02):.2f}, {c[2]:.2f});' for i,c in enumerate(caps))+"\n",L,flags=re.S)
open(f"{D}/compositions/legenda.html","w").write(L)
GD=round(G+0.05,2)
I=open(f"{D}/index.html").read()
for a,b in [('data-duration="27.6" data-width',f'data-duration="{TOT}" data-width'),('data-duration="26.91"',f'data-duration="{round(total_audio,2)}"'),
 ('data-start="0" data-duration="6.6"',f'data-start="0" data-duration="{GD}"'),('data-start="6.6" data-duration="14.4"',f'data-start="{GD}" data-duration="14.4"'),
 ('data-start="0" data-duration="27.6"',f'data-start="0" data-duration="{TOT}"'),('data-start="21" data-duration="6.6"',f'data-start="{round(21+off,2)}" data-duration="6.6"'),('duration: 27.6',f'duration: {TOT}')]:
    assert a in I,a; I=I.replace(a,b)
open(f"{D}/index.html","w").write(I)
hc=[c[0] for c in caps[:sum(len(s) for s in HOOKS[v])]]
json.dump({"G":G,"GD":GD,"off":off,"TOT":TOT,"hook_caps":hc,"s2":hs[1][0],"hook_end":hd},open(f"{D}/timing.json","w"))
print(json.dumps({"G":G,"off":off,"TOT":TOT,"hook_caps":hc,"segs":hs}))
