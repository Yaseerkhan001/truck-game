import highway from './highway.js';
import goa from './goa.js';
export const MAPS = [
  highway,
  goa,
  { id: 'offroad', name: 'Offroad', soon: true, blurb: 'Mud, river crossings, steep climbs and a winch.' },
  { id: 'expressway', name: 'Expressway', soon: true, blurb: 'Fast multi-lane traffic, tolls and weigh stations.' },
];
