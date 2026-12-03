// Level registry. Each film level lives in its own file and only that file.
import { TestRoom } from './testroom.js';
import { Hub } from './hub.js';
import { Tenent } from './tenent.js';
import { Insception } from './insception.js';
import { Momento } from './momento.js';
import { Interstellah } from './interstellah.js';
import { FinalReel } from './finalreel.js';
import { Backlot } from './backlot.js';
import { BONUS } from './bonus.js';
import { Lab } from './lab.js';

export const LEVELS = { lab: Lab, hub: Hub, testroom: TestRoom, tenent: Tenent, insception: Insception, momento: Momento, interstellah: Interstellah, finalreel: FinalReel, backlot: Backlot, ...BONUS };

export const LEVEL_INFO = {
  tenent: { name: 'Tenent', color: 0xe23b2e, tag: 'Forward, then backward' },
  insception: { name: 'Insception', color: 0xd9a441, tag: 'Four layers, four speeds' },
  momento: { name: 'Momento', color: 0xf2f2f2, tag: 'Last scene first' },
  interstellah: { name: 'Interstellah', color: 0x4ea8ff, tag: 'Gravity bends time' },
};
