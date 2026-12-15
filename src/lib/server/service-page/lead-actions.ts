// The page's actions for a leader (slice 6: Fill, ask, suggest, undo). The route spreads this
// object and `own-actions.ts`. Every one will check the team on the server (`requireDesk`).
import type { Actions } from '@sveltejs/kit';

export const leadActions: Actions = {};
