// counts.mjs — verifies every number claimed in the entry title and README.
import { ISLANDS, RUNWAYS } from '../game/src/archipelago.js';
import { MISSIONS, TOTAL_RINGS, ringCourse } from '../game/src/missions.js';

const volcanoes = ISLANDS.filter(i => i.volcano).length;
const towns = ISLANDS.reduce((s, i) => s + i.town, 0);
const kinds = [...new Set(MISSIONS.map(m => m.kind))];
const times = [...new Set(MISSIONS.map(m => m.time))];
let ringCheck = 0;
for (const m of MISSIONS) ringCheck += ringCourse(m).length;
console.log(`islands=${ISLANDS.length} volcanoes=${volcanoes} runways=${RUNWAYS.length}`);
console.log(`sorties=${MISSIONS.length} kinds=${kinds.join(',')} timesOfDay=${times.join(',')}`);
console.log(`rings=${TOTAL_RINGS} ringCourseCheck=${ringCheck} townHouseSlots=${towns}`);
console.log(`totalPay=$${MISSIONS.reduce((s, m) => s + m.pay, 0)}`);
if (ISLANDS.length !== 9 || volcanoes !== 4 || MISSIONS.length !== 8 || TOTAL_RINGS !== 42 || ringCheck !== 42) {
  console.error('COUNT MISMATCH'); process.exit(1);
}
console.log('COUNTS OK');
