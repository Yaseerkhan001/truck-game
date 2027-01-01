// Written by tools/audio/build.py from the list of cuts. Only files that exist in assets/audio are listed; sources and licences are in
// assets/audio/CREDITS.md. rpm: engine speed of the recording, in: ways of running it is used for, ls and le: loop in seconds.
// start: from, lead = where the starter motor is heard, at = first firing, tail = seconds until the engine runs steadily.
export const BANKS = {
  summit: {
    loops: [
      { f: 'summit/idle', ls: 0.06, le: 4.661, rpm: 600, in: ['light', 'load', 'coast'] },
      { f: 'summit/light_1050', ls: 0.06, le: 4.37277, rpm: 1057, in: ['light'] },
      { f: 'summit/light_1700', ls: 0.06, le: 5.34764, rpm: 1633, in: ['light'] },
      { f: 'summit/load_0800', ls: 0.06, le: 5.58168, rpm: 826, in: ['load'] },
      { f: 'summit/load_1050', ls: 0.06, le: 6.85973, rpm: 1059, in: ['load'] },
      { f: 'summit/load_1250', ls: 0.06, le: 6.63329, rpm: 1223, in: ['load'] },
      { f: 'summit/load_1600', ls: 0.06, le: 5.75213, rpm: 1645, in: ['load'] },
      { f: 'summit/load_2050', ls: 0.06, le: 6.45599, rpm: 2251, in: ['load'] },
      { f: 'summit/coast_1150', ls: 0.06, le: 5.80508, rpm: 1148, in: ['coast'] },
      { f: 'summit/coast_1550', ls: 0.06, le: 5.97703, rpm: 1601, in: ['coast'] },
      { f: 'summit/engine_brake_1300', ls: 0.06, le: 4.50621, rpm: 1321, in: ['brake'] },
    ],
    start: { f: 'summit/startup', from: 0.05, lead: 0.1, at: 0.66, tail: 3.0 },
    stop: { f: 'summit/shutdown' },
    shift: {
      auto: {
        out: [
          { f: 'summit/gear_shift_1', g: 0.45 },
        ],
        in: [
          { f: 'summit/gear_shift_2', g: 0.45 },
        ],
      },
      manual: {
        out: [
          { f: 'summit/gear_shift_1', g: 0.45 },
        ],
        in: [
          { f: 'summit/gear_shift_2', g: 0.45 },
        ],
      },
    },
    turbo: { f: 'summit/turbo_spool', ls: 0.06, le: 4.56923, lo: 0.55, hi: 1.2 },
    retarder: { f: 'summit/retarder', ls: 0.06, le: 4.52592 },
    horn: { f: 'summit/horn', ls: 0.36, le: 1.38762, tail: true },
  },
  ghatraja: {
    loops: [
      { f: 'ghatraja/idle', ls: 0.06, le: 9.07034, rpm: 599, in: ['light', 'load', 'coast'] },
      { f: 'ghatraja/light_0900', ls: 0.06, le: 10.20163, rpm: 875, in: ['light'] },
      { f: 'ghatraja/light_1100', ls: 0.06, le: 4.23202, rpm: 1122, in: ['light'] },
      { f: 'ghatraja/light_1350', ls: 0.06, le: 8.41222, rpm: 1351, in: ['light'] },
      { f: 'ghatraja/load_0900', ls: 0.06, le: 6.25141, rpm: 891, in: ['load'] },
      { f: 'ghatraja/load_1250', ls: 0.06, le: 6.5637, rpm: 1311, in: ['load'] },
      { f: 'ghatraja/load_1550', ls: 0.06, le: 7.52968, rpm: 1606, in: ['load'] },
      { f: 'ghatraja/load_1750', ls: 0.06, le: 5.08798, rpm: 1696, in: ['load'] },
      { f: 'ghatraja/load_1950', ls: 0.06, le: 5.19973, rpm: 1914, in: ['load'] },
      { f: 'ghatraja/coast_1050', ls: 0.06, le: 5.99823, rpm: 1090, in: ['coast'] },
      { f: 'ghatraja/coast_1500', ls: 0.06, le: 5.63252, rpm: 1550, in: ['coast'] },
      { f: 'ghatraja/engine_brake_0900', ls: 0.06, le: 6.58016, rpm: 884, in: ['brake'] },
      { f: 'ghatraja/engine_brake_1250', ls: 0.06, le: 6.18156, rpm: 1234, in: ['brake'] },
    ],
    start: { f: 'ghatraja/startup', from: 0.05, lead: 0.15, at: 1.9, tail: 3.3 },
    stop: { f: 'ghatraja/shutdown' },
    shift: {
      manual: {
        out: [
          { f: 'ghatraja/gear_shift_1' },
        ],
        in: [
          { f: 'ghatraja/gear_shift_2' },
        ],
      },
    },
    turbo: { f: 'ghatraja/turbo_spool', ls: 0.06, le: 4.11177, lo: 0.5, hi: 1.0 },
    horn: { f: 'ghatraja/horn', ls: 0.3, le: 1.14707, tail: true },
  },
};
export const SHARED = {
  apply: [
    { f: 'shared/air_brake_apply_1' },
  ],
  release: [
    { f: 'shared/air_brake_release_1' },
    { f: 'shared/air_brake_release_2' },
  ],
  parkOn: [
    { f: 'shared/parking_brake_on' },
  ],
  parkOff: [
    { f: 'shared/parking_brake_off' },
  ],
  purge: [
    { f: 'shared/air_purge' },
  ],
  rattle: [
    { f: 'shared/cabin_rattle', ls: 0.06, le: 13.96 },
  ],
  connect: [
    { f: 'shared/trailer_connect' },
  ],
  disconnect: [
    { f: 'shared/trailer_disconnect' },
  ],
};
