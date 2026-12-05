import numpy as np, wave, sys
SR=44100; DUR=13.6
rng=np.random.default_rng(7)
out=np.zeros(int(SR*DUR))
def put(sig,t,g=1.0):
    i=int(t*SR); n=min(len(sig),len(out)-i); out[i:i+n]+=sig[:n]*g
def env(n,a=0.003,d=0.15):
    t=np.arange(n)/SR; return np.minimum(t/a,1)*np.exp(-t/d)
def pop(f0=500,f1=1100,L=0.09):
    n=int(L*SR); t=np.arange(n)/SR; f=np.linspace(f0,f1,n); ph=2*np.pi*np.cumsum(f)/SR
    return np.sin(ph)*env(n,0.002,0.03)
def ding(f=1318.5,L=0.6):
    n=int(L*SR); t=np.arange(n)/SR
    s=np.sin(2*np.pi*f*t)+0.4*np.sin(2*np.pi*f*2.01*t)+0.2*np.sin(2*np.pi*f*3.0*t)
    return s*env(n,0.002,0.18)*0.5
def thud(L=0.35):
    n=int(L*SR); t=np.arange(n)/SR
    body=np.sin(2*np.pi*(90*np.exp(-t*8)+45)*t)*np.exp(-t/0.09)
    nz=rng.standard_normal(n); nz=np.convolve(nz,np.ones(30)/30,'same')*np.exp(-t/0.03)
    return body*0.9+nz*0.8
def whoosh(L=0.45,up=True):
    n=int(L*SR); t=np.arange(n)/SR; nz=rng.standard_normal(n)
    k=np.linspace(60,8,n) if up else np.linspace(8,60,n)
    y=np.zeros(n); acc=0
    for i in range(n): 
        a=1/k[i]; acc=acc+(nz[i]-acc)*a; y[i]=acc
    e=np.sin(np.pi*np.linspace(0,1,n))**2
    return y*e*2.2
def tick():
    n=int(0.03*SR); t=np.arange(n)/SR; return np.sin(2*np.pi*2400*t)*np.exp(-t/0.006)*0.35
def click(): return pop(1400,700,0.05)*0.8
def pluck(f,L=1.2,g=1.0):
    n=int(L*SR); p=int(SR/f); buf=rng.uniform(-1,1,p); y=np.zeros(n)
    for i in range(n):
        y[i]=buf[i%p]; buf[i%p]=0.5*(buf[i%p]+buf[(i+1)%p])*0.996
    return y*g
# --- music bed: soft plucked I-V-vi-IV in C, 100 bpm, 8th-note arpeggio
bed=np.zeros_like(out); beat=60/100
chords=[[261.6,329.6,392.0,523.3],[196.0,246.9,293.7,392.0],[220.0,261.6,329.6,440.0],[174.6,220.0,261.6,349.2]]
cache={}
t=0.0; k=0
while t<DUR-1:
    ch=chords[(k//8)%4]; f=ch[[0,2,1,3,2,1,3,2][k%8]]
    if f not in cache: cache[f]=pluck(f,1.0)
    s=cache[f]; i=int(t*SR); n=min(len(s),len(bed)-i); bed[i:i+n]+=s[:n]*0.5
    if k%8==0:
        b=ch[0]/2
        if ('b',b) not in cache: cache[('b',b)]=pluck(b,2.0)
        s=cache[('b',b)]; n=min(len(s),len(bed)-i); bed[i:i+n]+=s[:n]*0.6
    t+=beat/2; k+=1
fade=np.ones_like(bed); fo=int(1.5*SR); fade[-fo:]=np.linspace(1,0,fo); fi=int(0.05*SR); fade[:fi]=np.linspace(0,1,fi)
bed*=fade; bed/=np.max(np.abs(bed))
out+=bed*0.05
# --- sfx nas ações visíveis (tempos da timeline do index.html)
put(pop(),0.05,0.45)                     # pill "de novo?"
put(thud(),0.5,0.6)                      # etiqueta de preço
for i in range(3): put(tick(),1.0+i*0.16,0.5)  # etiqueta treme
put(whoosh(0.4),2.65,0.3)                # cena A sai
put(whoosh(0.4,False),3.1,0.3)           # braço levanta o celular
for i,tm in enumerate((3.7,4.0,4.3)): put(ding(1318.5*(1+i*0.12)),tm+0.05,0.3)  # avisos chegam
put(pop(300,900,0.1),3.87,0.4)           # surpresa
put(pop(600,1400,0.08),4.75,0.45)        # feliz (pulinho)
put(whoosh(0.4),6.2,0.3)                 # cena B sai
put(whoosh(0.45,False),6.55,0.3)         # wipe lilás
for i in range(7): put(pop(450+i*60,1000+i*60,0.06),6.87+i*0.08,0.25)  # palavras
for i in range(4): put(pop(700,1300,0.07),7.6+i*0.2,0.25)  # corações
put(whoosh(0.4),9.8,0.3)                 # cena C sai
put(whoosh(0.45,False),10.15,0.3)        # wipe creme
put(pop(380,900,0.12),10.55,0.5)         # logo
put(pop(380,900,0.12),10.9,0.5)          # botão
put(click(),12.02,0.6)                   # botão pulsa
out=np.tanh(out*1.2)*0.6
pcm=(out*32767).astype('<i2')
w=wave.open(sys.argv[1],'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes()); w.close()
