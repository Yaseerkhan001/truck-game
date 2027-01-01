# Which cut is used for what in the game (written into js/audio/banks.js)
g=lambda *m: [(n,) if isinstance(n,str) else n for n in m]
def loops(t,cyl,rows): return [(t+'/'+n,{'cyl':c if (c:=dict(r).get('cyl')) else cyl,'in':list(m),**{a:b for a,b in r.items() if a!='cyl'}}) for n,m,r in rows]
LLC=('light','load','coast')
FORM={
 'summit':{'loops':loops('summit',8,[('idle',LLC,{}),('light_1050',('light',),{}),('light_1700',('light',),{}),('load_0800',('load',),{}),('load_1050',('load',),{}),('load_1250',('load',),{}),('load_1600',('load',),{}),('load_2050',('load',),{}),('coast_1150',('coast',),{}),('coast_1550',('coast',),{}),('engine_brake_1300',('brake',),{'cyl':6})]),
  'start':('summit/startup',{'from':.05,'lead':.1,'at':.66,'tail':3.}),'stop':('summit/shutdown',),
  'shift':{'auto':{'out':[('summit/gear_shift_1',{'g':.45})],'in':[('summit/gear_shift_2',{'g':.45})]},'manual':{'out':[('summit/gear_shift_1',{'g':.45})],'in':[('summit/gear_shift_2',{'g':.45})]}},
  'turbo':('summit/turbo_spool',{'lo':.55,'hi':1.2}),'retarder':('summit/retarder',),'horn':('summit/horn',{'tail':True})},
 'ghatraja':{'loops':loops('ghatraja',6,[('idle',LLC,{}),('light_0900',('light',),{}),('light_1100',('light',),{}),('light_1350',('light',),{}),('load_0900',('load',),{}),('load_1250',('load',),{}),('load_1550',('load',),{}),('load_1750',('load',),{}),('load_1950',('load',),{}),('coast_1050',('coast',),{}),('coast_1500',('coast',),{}),('engine_brake_0900',('brake',),{}),('engine_brake_1250',('brake',),{})]),
  'start':('ghatraja/startup',{'from':.05,'lead':.15,'at':1.9,'tail':3.3}),'stop':('ghatraja/shutdown',),
  'shift':{'manual':{'out':g('ghatraja/gear_shift_1'),'in':g('ghatraja/gear_shift_2')}},
  'turbo':('ghatraja/turbo_spool',{'lo':.5,'hi':1.}),'horn':('ghatraja/horn',{'tail':True})},
 'shared':{'apply':g('shared/air_brake_apply_1'),'release':g('shared/air_brake_release_1','shared/air_brake_release_2'),'parkOn':g('shared/parking_brake_on'),'parkOff':g('shared/parking_brake_off'),'purge':g('shared/air_purge'),'rattle':g('shared/cabin_rattle'),'connect':g('shared/trailer_connect'),'disconnect':g('shared/trailer_disconnect')},
}
