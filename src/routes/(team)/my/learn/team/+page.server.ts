// Team training, the leaders' place in the Academy (DESIGN.md "Team training", docs/REFERENCE.md
// "Team training"): the AV sign-off board and the levels table (`rota.read`, changed with
// `rota.edit`), who has passed which course (`rota.read`) and assigned learning
// (`learning.assign`). It was /admin/training and /admin/training/assigned, which now forward here.
// The load and the actions are in #lib/server/training-route.ts, shared with those two addresses.
// The view and the job are picked in the page (`viewParam`), never read here, so a switch costs no
// request (docs/PERFORMANCE.md "Academy and guides").
import { teamTrainingActions, trainingLoad } from '#lib/server/training-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => trainingLoad(event);

export const actions: Actions = teamTrainingActions;
