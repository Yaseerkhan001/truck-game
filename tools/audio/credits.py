# Writes assets/audio/CREDITS.md from the list of cuts
import json,sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from spec import CUT
FS=lambda a,i: f'https://freesound.org/people/{a}/sounds/{i}/'
# id: (title, author, licence, what it is)
S={
'443319':('Diesel Start-Idle-Revs MZ000004.wav','DAVESTALKER','CC0','Ford F-350 pickup, V8 turbo diesel with a changed exhaust'),
'443321':('Diesel Drive by #3 MZ000007.wav','DAVESTALKER','CC0','the same Ford F-350 V8 diesel driving past under full throttle'),
'443322':('Diesel Drive by #1 MZ000004.wav','DAVESTALKER','CC0','the same Ford F-350 V8 diesel driving past'),
'616811':('121031 Truck engine start, pull away on urban residential street, Toronto.wav','TRP','CC0','truck pulling away; the firing pattern measured is that of a V8'),
'629939':('truck engine start and idle ext front from outside near hood.wav','kyles','CC0','truck at the front; the firing pattern measured is that of a V8'),
'379389':('bus_engine_shutdown_inside.wav','13FPanska_Sychra_Petr','CC0','bus engine shutting down, recorded inside'),
'111386':('big_lorry_engine.aif','jacobsteel','CC BY 4.0','lorry slowing down with a loud exhaust; the page does not say which brake is used'),
'833747':('2007 New Flyer D40LFR Transit Bus (Voith transmission) (MiWay 0735)','chungus43A','CC BY 4.0','city bus with a Voith automatic gearbox slowing down, recorded inside'),
'131930':('Industrial Air Horn','mcpable','CC0','two-tone air horn on an oil rig'),
'1491':('Pneumatic cylinder, small #1','Joseph Sardin','CC0','air cylinder'),'1492':('Pneumatic cylinder, small #2','Joseph Sardin','CC0','air cylinder'),
'435656':('FORD LTL 9000_engine start and idle.wav','YellowJacketStudios','CC0','Ford LTL 9000 heavy truck, inline six'),
'435667':('FORD LTL 9000_back up and engine shutdown.wav','YellowJacketStudios','CC0','the same Ford LTL 9000'),
'451373':('engine fishing boat or truck semi mack diesel heavy bassy nearby or close India.flac','kyles','CC0','heavy inline six diesel recorded in India; the recordist is not sure whether it is a truck or a fishing boat'),
'637922':('truck mack peterbilt delivery box idle nearby air release and pass rev medium speed and leave to slow and stop.flac','kyles','CC0','delivery truck, inline six'),
'669417':('Mack Truck pulling away from Stop sign.','Tom_Kaszuba','CC0','Mack truck pulling away'),
'165168':('freightliner going through gears.WAV','goose278','CC0','Freightliner tractor and trailer going through its gears, recorded in the cab'),
'451935':('truck mack transport semi trailer idle at red light and pull away slow long diesel rev.flac','kyles','CC0','Mack truck with trailer pulling away'),
'521274':('dump_truck_down-shift.wav','leo153','CC0','large truck shifting down to a stop with its engine brake working'),
'403981':('Bus horn long.wav','arundasstp','CC BY 4.0','bus horn recorded in Kerala, India'),
'167428':('trucksequence.wav','beroland1','CC0','bucket truck: start, driving, air brakes'),
'504865':('air_brakes_loud_fade_out.wav','rabbydaw','CC0','truck air brakes'),
'825463':('VEHCnst_Street Construction Cement Mixer Truck Air Brake_Usi Pro AB_RambleRecordings_004','buzkill','CC0','air brakes of a cement mixer truck after parking'),
'451701':('school bus truck int key turn start air release.flac','kyles','CC0','school bus, air release'),
'434850':('Bus in India - Interior Sound','florianreichelt','CC0','rattling inside a bus in India'),
'835927':('VEHMech-Samsung Galaxy Smartphone, CU_Semi-Truck, Trailer, Unlatch, Open, Close, Latch_Nicholas Judy_TDC','designerschoice','CC BY 4.0','latch of a semi-trailer'),
}
L={'CC0':'[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)','CC BY 4.0':'[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)'}
def main(urls):
    o=['# Sound recordings of the trucks','','Every engine, gearbox, turbocharger, brake, air and horn sound of the two player trucks is cut from a real recording. Nothing in this folder was made with a tone generator or with AI.',
    '','**What was done to them:** each piece was cut out, changed to mono, brought to one steady engine speed by following its firing pitch, closed into a loop, evened out in level and tone, and saved as Ogg Vorbis and MP3. Short pieces were made longer by putting whole engine cycles of the same recording in a new order. Files without "loop" in the table are single sounds.',
    '','**Licences:** CC0 recordings are free for any use. CC BY 4.0 recordings are free for any use when the author is named, which this page does. All were downloaded as the high quality preview (MP3) that Freesound offers on the page of each sound, or as FLAC from BigSoundBank.','']
    for bank,title in(('summit','Himadri Summit 770'),('ghatraja','Ghat Raja'),('shared','Both trucks')):
        o+=[f'## {title}','','| File | Recording | By | Licence | What was recorded | Part used |','|---|---|---|---|---|---|']
        for n,k in CUT.items():
            if not n.startswith(bank+'/'): continue
            i=k['s'].lstrip('b') if k['s'].startswith('b') else k['s']; t,a,l,w=S[i]; u=urls[i] if i in urls else FS(a,i); b=k.get('b'); o.append(f"| {n.split('/')[1]}{' (loop)' if k['k'] in('loop','bed','whistle') else ''} | [{t}]({u}) | {a} | {L[l]} | {w} | {k['a']:g} s to {'the end' if not b else '%g s'%b} |")
        o.append('')
    o+=['## Sounds for which no suitable recording was found','','- A Scania 770 S or any other Scania V8, and a Tata or Ashok Leyland truck. The recordings above were chosen by engine layout instead: V8 diesels for the Himadri Summit 770, inline six diesels for Ghat Raja.','- Engine brake of a V8 truck above 1400 rev/min, and the hydraulic retarder of a heavy truck (a bus with a Voith gearbox is used).','- Air compressor of a truck cutting in and out: silent in the game.','- Connecting and disconnecting the air hoses of a trailer: the latch of a semi-trailer is used instead.','- Grinding gears: silent in the game.','- Release of the turbocharger pressure: silent in the game.','- Two-tone horn of a European truck: an industrial air horn with two notes is used.','']
    open(__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/../../assets/audio/CREDITS.md','w').write('\n'.join(o)); 
    seen=[]; [seen.append(k['s'].lstrip('b')) for k in CUT.values() if k['s'].lstrip('b') not in seen]
    q=lambda s: "'"+s.replace("'","\\'")+"'"
    open(__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/../../js/audio/credits.js','w').write('// Written by tools/audio/credits.py. The recordings behind the truck sounds: title, author, licence, page. Details in assets/audio/CREDITS.md\nexport const CREDITS = [\n'+''.join('  ['+', '.join(map(q,(S[i][0],S[i][1],S[i][2],urls[i] if i in urls else FS(S[i][1],i))))+'],\n' for i in seen)+'];\n'); print(len(o),'lines'); print('unused',set(S)-{k['s'].lstrip('b') for k in CUT.values()})
if __name__=='__main__': main({'1491':sys.argv[1],'1492':sys.argv[2]})
