# The list of cuts. s: number of the recording in src/ (see SRC in credits.py), a, b: seconds, cyl: cylinders of the recorded engine.
# loop: f = range of the firing pitch in Hz, or line = [(second, Hz)] to follow; sec = length made out of a shorter piece.
# grp: loops whose tone is brought closer together, so that passing from one to the next does not sound like another engine.
L=lambda s,a,b,lo=0,hi=0,**k: dict(k='loop',s=s,a=a,b=b,f=(lo,hi),**k); Q=lambda s,a=0,b=None,**k: dict(k='shot',s=s,a=a,b=b,**k); D=lambda s,a=0,b=None,**k: dict(k='bed',s=s,a=a,b=b,**k)
H=lambda s,a,b,ls,le,**k: dict(k='horn',s=s,a=a,b=b,loop=(ls,le),**k); W=lambda s,a,b,line,**k: dict(k='whistle',s=s,a=a,b=b,line=line,**k)
CUT={
 # Himadri Summit 770: every engine sound from a V8 diesel
 'summit/startup':Q('443319',0,3.66,fin=.01,fout=1.4,peak=.36), 'summit/shutdown':Q('379389',0,None,fout=.3,hp=34,peak=.3),
 'summit/idle':L('443319',3.1,9.05,38,42,cyl=8,least=4.5,grp='sl'),
 'summit/light_1050':L('629939',3.,9.2,60,80,cyl=8,least=4,grp='sl'), 'summit/light_1700':L('443319',12.0,12.95,cyl=8,line=[(12.,97),(12.35,117),(12.7,108),(12.95,88)],sec=5,grp='sl'),
 'summit/load_0800':L('616811',4.9,7.2,cyl=8,line=[(4.9,57),(5.5,58),(7.2,52)],sec=6,grp='sp'), 'summit/load_1050':L('616811',11.05,14.3,cyl=8,line=[(11.,74),(14.3,67)],sec=7,grp='sp'),
 'summit/load_1250':L('616811',8.2,10.7,cyl=8,line=[(8.2,81),(10.7,82)],sec=6,grp='sp'), 'summit/load_1600':L('443322',1.3,2.7,cyl=8,line=[(1.3,90),(2.,125*.9),(2.7,133)],sec=6,grp='sp'),
 'summit/load_2050':L('443321',3.3,4.5,cyl=8,line=[(3.3,125),(4.,155),(4.5,171)],sec=6,grp='sp'),
 'summit/coast_1150':L('443322',4.5,5.9,cyl=8,line=[(4.5,92),(5.2,80),(5.9,62)],sec=5,grp='sc'), 'summit/coast_1550':L('443321',5.25,6.6,cyl=8,line=[(5.25,118),(6.,112),(6.6,98)],sec=5,grp='sc'),
 'summit/engine_brake_1300':L('111386',23.,28.4,cyl=6,line=[(23.,135),(28.4,130)],mult=2,least=3,notch=29.05),
 'summit/turbo_spool':W('443321',3.6,4.6,[(3.6,4800),(4.,6000),(4.6,8000)],sec=4),
 'summit/retarder':L('833747',16.5,25.,cyl=6,line=[(16.5,500),(20,470),(25,380)],hp=180,least=4,dim=.75), 'summit/horn':H('131930',.24,2.55,.6,1.75,rel=2.1), 'summit/gear_shift_1':Q('b1491',0,.42,fout=.2,hp=60), 'summit/gear_shift_2':Q('b1492',.86,1.19,fout=.15,hp=60),
 # Ghat Raja: every engine sound from an inline six
 'ghatraja/startup':Q('435656',0,5.2,fin=.01,fout=1.4,peak=.38), 'ghatraja/shutdown':Q('435667',81.9,86.,fin=.05,fout=.8,peak=.42),
 'ghatraja/idle':L('435656',9,44,27,32,cyl=6,least=6,most=11,grp='gl'),
 'ghatraja/light_0900':L('451373',94,110,40,48,cyl=6,least=5,grp='gl'), 'ghatraja/light_1100':L('451373',39.5,47.4,53,60,cyl=6,least=4,grp='gl'), 'ghatraja/light_1350':L('637922',36,47,60,75,cyl=6,least=5,grp='gl'),
 'ghatraja/load_0900':L('669417',9.,12.9,cyl=6,line=[(9,41),(11,45),(12.9,51)],sec=6,grp='gp'), 'ghatraja/load_1250':L('165168',20.4,23.2,55,75,cyl=6,sec=7,grp='gp'), 'ghatraja/load_1550':L('165168',24.2,27.4,68,90,cyl=6,sec=7,grp='gp'),
 'ghatraja/load_1750':L('165168',36.,41.3,78,95,cyl=6,least=4,grp='gp'), 'ghatraja/load_1950':L('451935',5.5,6.3,cyl=6,line=[(5.5,92),(5.9,98),(6.3,94)],sec=5,grp='gp'),
 'ghatraja/coast_1050':L('637922',50.8,57.,48,60,cyl=6,sec=6,grp='gc'), 'ghatraja/coast_1500':L('637922',24.5,28.5,70,82,cyl=6,sec=6,grp='gc'),
 'ghatraja/engine_brake_0900':L('521274',15.6,18.3,40,50,cyl=6,sec=6), 'ghatraja/engine_brake_1250':L('521274',10.,13.2,54,72,cyl=6,sec=6),
 'ghatraja/turbo_spool':W('165168',23.2,27.5,[(23.2,9100),(26,9600),(27.1,10000),(27.5,9700)],sec=3.5),
 'ghatraja/horn':H('403981',.5,3.75,.8,1.75,rel=3.43), 'ghatraja/gear_shift_1':Q('165168',15.5,16.06,hp=250,fout=.2), 'ghatraja/gear_shift_2':Q('165168',13.56,13.95,hp=250,fout=.2),
 'shared/air_brake_apply_1':Q('167428',92.28,92.7), 'shared/air_brake_release_1':Q('435667',68.55,69.3,hp=300,fout=.2), 'shared/air_brake_release_2':Q('167428',83.3,84.3), 'shared/parking_brake_on':Q('504865'), 'shared/parking_brake_off':Q('825463',1.6,2.95),
 'shared/air_purge':Q('451701',2.8,4.65), 'shared/cabin_rattle':D('434850',47.6,62,ev=.95,win=.09), 'shared/trailer_connect':Q('835927',11.4,12.9,fout=.2,peak=.5), 'shared/trailer_disconnect':Q('835927',.8,2.2,fout=.2,peak=.5),
}
# Tone of each truck over all its loops, dB at 45 63 90 125 180 250 355 500 710 1k 1.4k 2k 2.8k 4k 5.6k 8k 11k Hz: less boom, so that the engine is also
# heard on small loudspeakers, and a softer top for long drives
TILT={'s':[-7,-6,-5,-4,-2,1,3,4,5,5,4,2,0,-2,-4,-6,-8],'gl':[-3,-3,-2,-1,0,1,1,1,1,1,0,-1,-2,-3,-4,-5,-6],'gp':[-6,-6,-5,-3,-1,1,3,4,5,5,4,3,1,0,-2,-4,-5],'gc':[-4,-4,-3,-2,0,1,2,2,2,2,1,0,-1,-2,-3,-4,-5]}
from form import FORM
