// The module registry: every module the home can draw, by id. Order and who gets what live in
// persona.ts; each file decides for itself whether it has anything to say. To add a module
// (3 resume, 4 note and 8 invite in steps 4b and 4c): write `src/lib/home/<name>.ts` exporting a
// `ModuleDef`, add it here, add its view type to `ModuleView` (types.ts) and a block to
// the retired module home (no longer drawn). Its id is already in `MODULE_IDS` and in the persona orders.
import { chat } from './chat.js';
import { creative } from './creative.js';
import { greeting } from './greeting.js';
import { faith } from './faith.js';
import { help } from './help.js';
import { invite } from './invite.js';
import { newSince } from './new-since.js';
import { note } from './note.js';
import { nextSunday } from './next-sunday.js';
import { places } from './places.js';
import { pray } from './pray.js';
import { resume } from './resume.js';
import { setUp } from './set-up.js';
import { shootDay } from './shoot-day-module.js';
import { teamWeek } from './team-week.js';
import { together } from './together.js';
import { sundayAfter, sundayArrive, sundayDuring, sundayEve } from './sunday/modules.js';
import type { ModuleDef, ModuleId } from './types.js';

export const REGISTRY: readonly ModuleDef[] = [
	greeting,
	shootDay,
	sundayEve,
	sundayArrive,
	sundayDuring,
	sundayAfter,
	nextSunday,
	creative,
	places,
	resume,
	newSince,
	chat,
	pray,
	faith,
	note,
	invite,
	teamWeek,
	together,
	help,
	setUp
];

export const defOf = (id: ModuleId): ModuleDef | undefined => REGISTRY.find((m) => m.id === id);
