// Every sofa design modelled the way HomeLane's own are, one file each (generators/sofaDesign.ts).
import type { SofaDesign } from '../types.js';
import { yolo } from './yolo.js';
import { bae } from './bae.js';
import { mojo } from './mojo.js';
import { ease_plus } from './ease_plus.js';
import { kiki } from './kiki.js';
import { zivo_plus } from './zivo_plus.js';
import { eden } from './eden.js';
import { johanna } from './johanna.js';
import { tilt } from './tilt.js';
import { wright } from './wright.js';

export const SOFA_DESIGNS: SofaDesign[] = [yolo, bae, mojo, ease_plus, kiki, zivo_plus, eden, johanna, tilt, wright];
