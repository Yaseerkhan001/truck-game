# Reads spec.py, cuts every file, writes assets/audio and js/audio/banks.js. usage: build.py [name filter]
import sys, json, os, re
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); from mk import *
from concurrent.futures import ProcessPoolExecutor
from spec import CUT, FORM, TILT
OUT=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/../../assets/audio/'; CACHE=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/done.json'
import glob
def src(s): return glob.glob(__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/src/'+s+'.*')[0]
KEYS=('cyl','least','most','hp','lp','level','jump','ev','target','line','mult','sec','win','seed')
def one(a): # gives the finished sound, not yet saved, and its loop times
    name,k=a; x=load(src(k['s'])); t0=k.get('a',0); t1=k.get('b') or len(x)/SR-.005
    if k['k']=='loop': y,F,r,R=mkloop(x,t0,t1,*k['f'],**{n:k[n] for n in KEYS if n in k},notch_=k.get('notch',0)); y=flat(y); y=dim(y,F,k['dim']) if k.get('dim') else y; return name,y,{'hz':round(F,2)},'%.1f Hz (%.0f-%.0f) %.1fs seam %.2f'%(F,*R,len(y)/SR,r)
    if k['k']=='horn': y,i,j,r=mkhorn(x,t0,t1,*k['loop'],**{n:k[n] for n in('hp','fout','peak','rel') if n in k}); return name,y,{'ls':round(i,5),'le':round(j,5)},'horn %.2f-%.2f of %.2fs seam %.2f'%(i,j,len(y)/SR,r)
    if k['k']=='whistle': y,F=mkwhistle(x,t0,t1,k['line'],k.get('sec',4)); return name,y,{},'whistle %.0f Hz %.1fs'%(F,len(y)/SR)
    if k['k']=='bed': # no pitch to follow: a plain crossfaded loop
        x=filt(x[int(t0*SR):int(t1*SR)],'highpass',k.get('hp',40)); x=filt(x,'lowpass',k['lp']) if k.get('lp') else x
        x=even(x,k.get('win',.5),k.get('ev',.8)); fd=int(min(.5,len(x)/SR/4)*SR); L=len(x)-fd; y=x[:L].copy(); w=np.linspace(0,np.pi/2,fd); y[:fd]=x[:fd]*np.sin(w)+x[L:]*np.cos(w); return name,y*k.get('level',.16)/loud(y),{},'bed %.1fs'%(len(y)/SR)
    y=mkshot(x,t0,t1,**{n:k[n] for n in('fin','fout','hp','lp','peak') if n in k}); return name,y,{},'shot %.2fs'%(len(y)/SR)
def dim(y,F,a): # a pure tone in the recording, made quieter against the noise around it
    f=np.fft.rfftfreq(len(y),1/SR); g=np.ones(len(f))
    for m in range(1,5): g*=1-a*np.exp(-((f-F*m)/(F*.03))**2)
    return np.fft.irfft(np.fft.rfft(y)*g,len(y))
def soft(y): p=abs(y).max(); return y if p<.97 else np.tanh(y/p*1.3)/np.tanh(1.3)*.97
def match(R): # brings the tone of neighbouring loops of one engine closer together
    G={}; [G.setdefault(CUT[n]['grp'],[]).append(n) for n in R if CUT[n].get('grp')]
    for g,N in G.items():
        T={n:tone(R[n][0])-10*np.log10((R[n][0]**2).mean()) for n in N}; M=np.median(list(T.values()),0)
        for n in N: d=np.clip((M-T[n])*CUT[n].get('match',.6),-9,9); d=np.convolve(np.pad(d,1,'edge'),[.25,.5,.25],'valid')+np.array(TILT.get(g,TILT.get(g[0],[0]*len(d)))); y=shape(R[n][0],d); R[n][0]=y*CUT[n].get('level',.16)/loud(y); print('  tone',n,' '.join('%+.0f'%v for v in d))
if __name__=='__main__':
    flt=sys.argv[1] if len(sys.argv)>1 else ''; D=json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    todo=[(n,k) for n,k in CUT.items() if flt in n]; grp={k['grp'] for n,k in todo if k.get('grp')}; todo+=[(n,k) for n,k in CUT.items() if k.get('grp') in grp and flt not in n]
    with ProcessPoolExecutor(4) as P:
        R={}
        for n,y,i,info in P.map(one,todo): R[n]=[y,i]; print('%-30s %-8s %s'%(n,CUT[n]['s'],info))
    match(R)
    for n,(y,i) in R.items():
        lp=CUT[n]['k'] not in('shot','horn'); y=soft(y); save(y,OUT+n,loop=lp); D[n]=dict(f=n,**({'ls':round(PAD,4),'le':round(PAD+len(y)/SR,5)} if lp else {}),**i)
    D={n:v for n,v in D.items() if n in CUT}; json.dump(D,open(CACHE,'w'))
    miss=[n for n in CUT if n not in D]; print('missing',miss) if miss else None
    def fill(v):
        if isinstance(v,tuple): n,*e=v; d=dict(D[n]); h=d.pop('hz',None); e=dict(e[0]) if e else {}; c=e.pop('cyl',None); 
        if isinstance(v,tuple):
            if c: d['rpm']=round(h*120/c)
            d.update(e); return d
        if isinstance(v,list): return [fill(q) for q in v]
        if isinstance(v,dict): return {a:fill(b) for a,b in v.items()}
        return v
    def js(v,ind=0):
        if v is True: return "true"
        if isinstance(v,dict) and 'f' in v: return '{ '+', '.join(f"{a}: {js(b)}" for a,b in v.items())+' }'
        if isinstance(v,dict): return '{\n'+''.join('  '*(ind+1)+f"{a}: {js(b,ind+1)},\n" for a,b in v.items())+'  '*ind+'}'
        if isinstance(v,list): return '[\n'+''.join('  '*(ind+1)+js(b,ind+1)+',\n' for b in v)+'  '*ind+']' if any(isinstance(b,dict) for b in v) else '['+', '.join(js(b) for b in v)+']'
        if isinstance(v,str): return "'"+v+"'"
        return repr(v)
    F=fill(FORM); sh=F.pop('shared')
    open(__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/../../js/audio/banks.js','w').write('// Written by tools/audio/build.py from the list of cuts. Only files that exist in assets/audio are listed; sources and licences are in\n// assets/audio/CREDITS.md. rpm: engine speed of the recording, in: ways of running it is used for, ls and le: loop in seconds.\n// start: from, lead = where the starter motor is heard, at = first firing, tail = seconds until the engine runs steadily.\nexport const BANKS = '+js(F)+';\nexport const SHARED = '+js(sh)+';\n')
    have={os.path.relpath(os.path.join(d,f),OUT)[:-4] for d,_,fs in os.walk(OUT) for f in fs if f[-4:] in('.ogg','.mp3')}
    for n in have-set(CUT): print('not in the list:',n)
