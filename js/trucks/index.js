// Truck registry. Add a truck by giving it a spec and a build(options) that returns the shared rig interface.
import * as GR from './ghatraja.js';
import * as SU from './himadri.js';
import { buildRig, DEFAULTS } from './parts/rig.js';
import { PAINTS, TRIMS } from './parts/materials.js';
import { RIMS } from './parts/wheels.js';
import { CHASSIS, TANKS } from './parts/chassis.js';
import { ACCESS } from './parts/interior.js';
const names = o => Object.entries(o).map(([k, v]) => [k, v.name ?? v]);
export const TRUCKS = [
  { id: 'summit', name: 'Himadri Summit 770', about: SU.SPEC.about, defaults: { ...DEFAULTS, gearbox: 'amt' }, build: buildRig, slots: [
    ['chassis', 'Chassis', names(CHASSIS)], ['drive', 'Steering side', [['rhd', 'Right-hand drive'], ['lhd', 'Left-hand drive']]], ['mirrors', 'Mirrors', [['glass', 'Mirror glass'], ['digital', 'Digital mirror cameras']]], ['gearbox', 'Gearbox', [['amt', '14-speed automated'], ['at', '7-speed torque converter']]], ['paint', 'Paint', names(PAINTS)], ['interior', 'Interior', names(TRIMS)], ['rims', 'Wheels', names(RIMS)], ['grille', 'Grille', names(SU.GRILLES)], ['tank', 'Fuel tanks', names(TANKS)], ['skirts', 'Side skirts', names(SU.SKIRTS)], ['stacks', 'Exhaust', names(SU.STACKS)], ['bar', 'Bull bar', names(SU.BARS)], ['roofbar', 'Roof lights', names(SU.ROOFBARS)], ['accessory', 'Dashboard', names(ACCESS)], ['plate', 'Number plate', null]] },
  { id: 'ghatraja', name: 'Ghat Raja', about: GR.SPEC.about, defaults: {}, build: GR.build, slots: [] },
];
