# Cuts real recordings into seamless loops and single sounds for the game. No tone is generated here: every sample comes from a recording.
# A loop is made steady by following the firing pitch of the recording and resampling it to one speed, then closed on whole engine cycles.
import subprocess, numpy as np, os, json, sys
from scipy.signal import butter, sosfiltfilt, resample_poly
SR = 44100
def load(p):
    r = subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    x = np.frombuffer(r,np.float32).astype(np.float64); return x-x.mean()
def filt(x,kind,f,order=2): return sosfiltfilt(butter(order,f,kind,fs=SR,output='sos'),x)
def rms(x): return np.sqrt((x*x).mean()+1e-20)
def loud(x): # simple loudness: less weight on deep bass, as the ear does
    y = filt(x,'highpass',90,1); return rms(y)
# Firing pitch over time: strength of the harmonic series, smoothed by the cheapest path
def track(x,lo,hi,hop=.05,win=.35,jump=.06):
    d=10; y=resample_poly(x,1,d); sr=SR/d; n=int(win*sr); N=1<<14; h=np.hanning(n); fs=np.exp(np.linspace(np.log(lo),np.log(hi),260)); T=np.arange(0,max(1,len(y)-n),int(hop*sr)); S=[]
    for i in T:
        m=np.log(np.abs(np.fft.rfft(y[i:i+n]*h,N))+1e-5); m=m-np.convolve(m,np.ones(181)/181,'same'); s=np.zeros(len(fs))
        for k,w in ((1,1.),(2,.8),(3,.6),(4,.4),(.5,.25)): s+=w*np.interp(fs*k,np.arange(len(m))*sr/N,m)
        S.append(s)
    S=np.array(S); lf=np.log(fs); C=S[0].copy(); B=[]
    pen=(np.abs(lf[:,None]-lf[None,:])/jump)**2*2.2
    for s in S[1:]:
        q=C[None,:]-pen; b=q.argmax(1); B.append(b); C=q.max(1)+s
    p=[int(C.argmax())]
    for b in B[::-1]: p.append(int(b[p[-1]]))
    f=fs[p[::-1]]; t=(T+n/2)/sr; return t,f
def steady(x,t,f,target=None):
    tt=np.arange(len(x))/SR; k=np.ones(5)/5; fsm=np.convolve(np.pad(f,2,'edge'),k,'valid'); ff=np.interp(tt,t,fsm); target=target or float(np.exp(np.mean(np.log(ff))))
    ph=np.cumsum(ff)/SR; n=int(ph[-1]/target*SR); return np.interp(np.interp(np.arange(n)/SR*target,ph,tt),tt,x),target
# Level wander slower than half a second is evened out so that the loop has no swell
def even(x,win=.5,amt=.8):
    n=int(win*SR); e=np.sqrt(np.convolve(np.pad(x*x,n//2,'reflect'),np.hanning(n)/np.hanning(n).sum(),'same')[n//2:n//2+len(x)]+1e-9); return x*(np.exp(np.log(e).mean())/e)**amt
def seam(x,f,cyl=6,least=2.,most=12.,fade=.12):
    per=SR/f*cyl; fd=int(fade*SR); best=None; a=x[:fd*2]; lp=lambda v: v
    for c in range(int(max(1,least*SR//per)),int(most*SR//per)+1):
        m=c*per
        for o in np.arange(-.06,.061,.004)*per/cyl*cyl:
            i=int(m+o); 
            if i+fd*2>len(x): continue
            b=x[i:i+fd*2]; r=float((a*b).sum()/np.sqrt((a*a).sum()*(b*b).sum()+1e-12)); s=r+.02*np.log(c*per/SR)
            if best is None or s>best[0]: best=(s,r,i)
    _,r,L=best; r=max(r,0); w=np.linspace(0,1,fd); u=np.sin(w*np.pi/2); v=np.cos(w*np.pi/2); k=1/np.sqrt(u*u+v*v+2*r*u*v); y=x[:L].copy(); y[:fd]=(x[:fd]*u+x[L:L+fd]*v)*k; return y,r
def phase0(y,f,cyl=6): # start every loop on a firing pulse, so that layers at the same speed stay in step
    n=len(y); t=np.arange(n)/SR; c=(y*np.exp(-2j*np.pi*round(f*n/SR)/n*np.arange(n))).sum(); s=int(round((-np.angle(c)/(2*np.pi))%1*SR/f)); return np.roll(y,-s) if False else np.roll(y,-int(round(((np.angle(c)/(-2*np.pi))%1)*SR/f)))
# The whistle of a turbocharger in a recording: straightened to one pitch, with a narrow band of the air noise around it
def mkwhistle(src,a,b,line,sec,lo=.8,hi=1.25,level=.1):
    x=src[int(a*SR):int(b*SR)]; f0=min(f for _,f in line); x=filt(x,'highpass',f0*.6,4); t,f=follow(x,[(q-a,v) for q,v in line],width=.05,w=.06,hop=.01,d=1); y,F=steady(x,t,f); y=filt(filt(y,'highpass',F*lo,3),'lowpass',min(F*hi,20000),3); y=even(y,.25,.9)
    fd=int(min(.25,len(y)/SR/5)*SR); w=np.linspace(0,np.pi/2,fd); u,v=np.sin(w),np.cos(w); R=np.random.default_rng(3); o=y.copy()
    while len(o)<(sec+.5)*SR: n=int(R.uniform(.55,.95)*len(y)); s=int(R.uniform(0,len(y)-n)); o[-fd:]=o[-fd:]*v+y[s:s+fd]*u; o=np.concatenate([o,y[s+fd:s+n]])
    L=len(o)-fd; o[:fd]=o[:fd]*u+o[L:]*v; o=o[:L]; return o*level/rms(o),F
def notch(x,f,n=14,w=2.2): # takes out a second engine that idles at a constant speed in the background of a recording
    X=np.fft.rfft(x); fr=np.fft.rfftfreq(len(x),1/SR)
    for k in range(1,n+1): X*=1-.94*np.exp(-((fr-f*k)/w)**2)
    return np.fft.irfft(X,len(x))
# Slow changes of tone inside a loop (the truck moved past the microphone) are evened out, band by band, so that the repeat is not noticed
def flat(y,amt=.85,smooth=.35,width=1.5):
    from scipy.ndimage import gaussian_filter1d
    n=4096; h=512; L=len(y); w=np.hanning(n); m=int(round(L/h)); pos=[int(round(i*L/m)) for i in range(m)]; yy=np.concatenate([y[-n:],y,y[:n]]); f=np.fft.rfftfreq(n,1/SR); out=np.zeros(L+2*n); nrm=np.zeros(L+2*n)
    X=np.array([np.fft.rfft(yy[n+p-n//2:n+p+n//2]*w) for p in pos]); P=np.abs(X)**2; P=gaussian_filter1d(P,width,axis=1)+1e-12; E=np.log(gaussian_filter1d(P,smooth*SR/h/2,axis=0,mode='wrap')); g=np.exp(np.clip((E.mean(0)-E)/2*amt,-1.4,1.4)); g=gaussian_filter1d(g,1,axis=1)
    for p,S in zip(pos,X*g):
        s=np.fft.irfft(S,n)*w
        for o in(0,L,-L):
            a=n+p-n//2+o
            if a<0 or a+n>L+2*n: continue
            out[a:a+n]+=s; nrm[a:a+n]+=w*w
    return out[n:n+L]/np.maximum(nrm[n:n+L],1e-3)
# A held horn: attack, a part that can repeat (ls to le) and the release behind it
def mkhorn(src,a,b,ls,le,rel=None,hp=60,peak=.8,fout=.1):
    x=filt(src[int(a*SR):int(b*SR)],'highpass',hp); i=int((ls-a)*SR); j=int((le-a)*SR); fd=int(.09*SR); A=x[i-fd:i]; best=max((float((A*x[q-fd:q]).sum()/np.sqrt((A*A).sum()*(x[q-fd:q]**2).sum())),q) for q in range(j-int(.25*SR),j+int(.25*SR),6)); r,j=best; w=np.linspace(0,np.pi/2,fd); u,v=np.sin(w),np.cos(w); y=x.copy(); y[j-fd:j]=(x[j-fd:j]*v+A*u)/np.sqrt(1+2*max(r,0)*u*v)
    y=y if rel is None else np.concatenate([y[:j],x[int((rel-a)*SR):]]); n=int(.01*SR); y[:n]*=np.linspace(0,1,n); m=int(fout*SR); y[-m:]*=np.linspace(1,0,m); return y*peak/abs(y).max(),i/SR,j/SR,r
BANDS=[45,63,90,125,180,250,355,500,710,1000,1400,2000,2800,4000,5600,8000,11000]
def tone(y): # level in half octaves, as power per band
    P=np.abs(np.fft.rfft(y))**2/len(y)**2; f=np.fft.rfftfreq(len(y),1/SR); return np.array([10*np.log10(P[(f>=b/1.19)&(f<b*1.19)].sum()+1e-12) for b in BANDS])
def shape(y,db): # a loop is a circle, so the whole of it can be shaped at once without touching its seam
    f=np.fft.rfftfreq(len(y),1/SR); g=np.interp(np.log(np.maximum(f,20)),np.log(BANDS),db); return np.fft.irfft(np.fft.rfft(y)*10**(g/20),len(y))
# Follow one strong line of the recording from a rough guess [(time, Hz)...]; for short pulls where the speed changes quickly
def follow(x,pts,width=.1,w=.25,hop=.02,d=10):
    from scipy.ndimage import median_filter, gaussian_filter1d
    y=resample_poly(x,1,d) if d>1 else x; sr=SR/d; n=int(w*sr); N=1<<14; h=np.hanning(n); ts=np.arange(0,len(y)-n,int(hop*sr)); fr=np.arange(N//2+1)*sr/N; t=(ts+n/2)/sr; g=np.interp(t,[p[0] for p in pts],[p[1] for p in pts]); o=[]
    for i,c in zip(ts,g): S=np.abs(np.fft.rfft(y[i:i+n]*h,N)); a=np.flatnonzero((fr>c*(1-width))&(fr<c*(1+width))); o.append(fr[a[np.argmax(S[a])]])
    return t,gaussian_filter1d(median_filter(np.array(o),7),3)
# A short steady piece becomes a longer one: whole engine cycles of the recording in a new order, each joined where it fits best
def grow(y,F,cyl,sec,seed=1,least=.3):
    R=np.random.default_rng(seed); per=SR/F*cyl; fd=int(min(per,.07*SR)); k0=max(2,int(np.ceil(least*SR/per))); o=y[:int(per*k0)+fd].copy(); last=0.; 
    while len(o)<sec*SR:
        k=int(R.integers(k0,int(k0*1.7)+2)); n=int(k*per)+fd; best=None; tail=o[-fd:]
        for _ in range(60):
            s=R.uniform(0,max(1,len(y)-n-1)); 
            if abs(s-last)<per*.8: continue
            s=int(s); b=y[s:s+fd]; 
            if len(y[s:s+n])<n: continue
            r=float((tail*b).sum()/np.sqrt((tail*tail).sum()*(b*b).sum()+1e-12))
            if best is None or r>best[0]: best=(r,s)
        r,s=best; 
        for q in range(max(0,s-int(SR/F/3)),min(len(y)-n,s+int(SR/F/3)),8):
            b=y[q:q+fd]; c=float((tail*b).sum()/np.sqrt((tail*tail).sum()*(b*b).sum()+1e-12)); 
            if c>r: r,s=c,q
        r=max(0,r); w=np.linspace(0,np.pi/2,fd); u,v=np.sin(w),np.cos(w); g=1/np.sqrt(u*u+v*v+2*r*u*v); o[-fd:]=(tail*v+y[s:s+fd]*u)*g; o=np.concatenate([o,y[s+fd:s+n]]); last=s+n-fd
    return o
PAD=.06
def save(y,path,q=5,loop=False):
    os.makedirs(os.path.dirname(path),exist_ok=True); n=int(PAD*SR)
    if loop: y=np.concatenate([y[-n:],y,y[:n]])
    b=y.astype(np.float32).tobytes(); 
    for a in (['-c:a','libvorbis','-q:a',str(q),path+'.ogg'],['-c:a','libmp3lame','-b:a','96k',path+'.mp3']): subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-map_metadata','-1',*a],input=b,check=True)
def mkloop(src,t0,t1,lo,hi,cyl=6,least=2.,most=12.,hp=28,lp=None,level=.16,jump=.03,ev=.8,target=None,line=None,mult=1,sec=0,win=.5,seed=1,notch_=0):
    x=src[int(t0*SR):int(t1*SR)]; x=filt(x,'highpass',hp)
    if lp: x=filt(x,'lowpass',lp)
    if notch_: x=notch(x,notch_)
    if line: t,f=follow(x,[(a-t0,b) for a,b in line]); f=f/mult
    else: t,f=track(x,lo,hi,jump=jump)
    y,F=steady(x,t,f,target); y=even(y,win,ev)
    if sec: y=even(grow(y,F,cyl,sec+1,seed),.5,ev); least=max(least,sec-.5)
    y,r=seam(y,F,cyl,least,most); y=phase0(y,F,cyl); y*=level/loud(y); p=abs(y).max()
    if p>.97: y=np.tanh(y/p*1.3)/np.tanh(1.3)*.97
    return y,F,r,(f.min(),f.max())
def mkshot(src,t0,t1,fin=.004,fout=.08,hp=30,lp=None,peak=.8):
    x=src[int(t0*SR):int(t1*SR)].copy(); x=filt(x,'highpass',hp)
    if lp: x=filt(x,'lowpass',lp)
    a=int(fin*SR); b=int(fout*SR); x[:a]*=np.linspace(0,1,a); x[-b:]*=np.cos(np.linspace(0,np.pi/2,b))**2; return x*peak/abs(x).max()
