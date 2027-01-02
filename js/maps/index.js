import highway from './highway.js';
import goa from './goa.js';
import belagavi from './belagavi.js';
export const MAPS = [
  goa,
  belagavi,
  { ...highway, old: true }, // the first loop road. Not offered any more, only kept so that a drive saved on it can be finished
];
