// Switches (split from Rota setup, 2026-12-02): what is switched on in the hub, search upkeep
// and its AI switches, notifications to phones, the "Switching it on" cards and the booth code.
// Since step 11 part 5 it also holds Links and checks (`?show=links`) and Booth links
// (`?show=booth`). Who gets which part, and the actions, are in switches-route.ts.
import { switchesActions, switchesLoad } from '#lib/server/switches-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = switchesLoad;

export const actions: Actions = switchesActions;
