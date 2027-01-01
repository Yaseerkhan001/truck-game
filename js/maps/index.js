import highway from './highway.js';
import goa from './goa.js';
export const MAPS = [
  goa,
  { ...highway, old: true }, // the first loop road. Not offered any more, only kept so that a drive saved on it can be finished
];
