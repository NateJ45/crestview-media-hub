// Every page gets This Sunday from the D1 copy of the rota (sidebar, home, Sunday, Watch),
// so the card moves on by itself each week. Falls back to the copy in hub.ts.
// It also carries the coordinators' names (Setup C10) and the hub settings (the player,
// "Being checked" marks), so no page reads them from a code constant.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { catalog } from '#lib/catalog.js';
import { currentTeamNames } from '#lib/team-names.js';
import { currentTeamFeatureRows } from '#lib/team-features.js';
import { hubHome } from '#lib/hub-home.js';
import { getCoordinatorNames } from '#lib/server/coordinator-names.js';
import { todayIso } from '#lib/server/db.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { leaderFaces } from '#lib/server/leader-faces.js';
import { getTrainingLinks } from '#lib/server/training-links.js';
import { getGlossary } from '#lib/server/glossary.js';
import { publicOrigin } from '#lib/server/origin.js';
import { ownerMark } from '#lib/server/owner-mark.js';
import { loadPublicSunday } from '#lib/server/public-sunday.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ depends, locals, url }) => {
	depends('rota:data');
	const hub = getHubSettings(env.DB);
	const [sunday, coordinators, settings, faces, links, terms] = await Promise.all([
		loadPublicSunday(env.DB, todayIso()),
		getCoordinatorNames(env.DB),
		hub,
		// Reads the library only once a leader photo has been chosen in Hub settings.
		hub.then((s) => leaderFaces(env.DB, s.leaderPhotos)),
		getTrainingLinks(env.DB),
		locals.user ? getGlossary(env.DB) : Promise.resolve([])
	]);
	// Whose unsent words a long form may keep on this device (form-draft.ts): an opaque mark,
	// and none on a shared or booth computer. A leader looking as someone has their own.
	const draftOwner =
		locals.user && !locals.shared
			? await ownerMark(locals.actor ? `${locals.user.id}:${locals.rota}` : locals.user.id)
			: null;
	return {
		/** The hub address from PUBLIC_ORIGIN, for canonical and Open Graph tags. */
		origin: publicOrigin(env, url),
		/** The realtime sidecar WebSocket address (REALTIME_URL), used by the signed-in areas. */
		realtimeUrl: env.REALTIME_URL,
		sunday,
		/** Places and each service's name, room and livestream (Rota setup). */
		catalog: catalog(),
		/** The teams' own words from the `teams` table (hooks read them); the browser draws the same. */
		teamNames: [...currentTeamNames()],
		/** What each team has (`team_features`), so the browser's menus agree with the server's `can()`. */
		teamFeatures: currentTeamFeatureRows(),
		/** Coordinators' first names from Setup C10 (fixture fallback in content/involved.ts). */
		coordinators,
		/** Hub settings: the published `settings`/`hub` document over the code defaults. */
		settings,
		/** Public-ready faces for the leaders' names, from Hub settings (`leader-faces.ts`). */
		leaderFaces: faces,
		/** Training links: the published lists over the code defaults. */
		links,
		/** Glossary terms (published over the code default) for anyone signed in; BlockBody marks them. */
		terms,
		/** Someone on the team is signed in. */
		signedIn: Boolean(locals.user && locals.rota),
		draftOwner,
		/** May edit public pages: the public pages show the "Edit this section" pill. */
		canEditPages: Boolean(locals.user) && can(locals.roles, 'pages.edit'),
		/** Their workspace home (church staff included), for the public pages' "Back to the hub". */
		hubHome: locals.user ? hubHome(locals.roles, '/') : null,
		/** The chosen look (cookie `theme`); null follows the device. */
		theme: locals.theme,
		/** The chosen text size (cookie `text`); null = Standard. */
		text: locals.text
	};
};
