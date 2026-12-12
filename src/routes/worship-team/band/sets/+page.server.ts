// Setlists (docs/REFERENCE.md "Worship band rota", step 4): the songs for each needed band service
// with key, tempo and links, each singer's own key, and "I've learned the set". Everyone with
// `band.read` reads; a band member writes only their own key and tick (`bandWho(locals)`); `band.manage`
// writes the list. Every load AND action goes through `requireBand`. Dark behind `bandRota`.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { parseServiceKey } from '#lib/band.js';
import { addDays, todayIso } from '#lib/server/db.js';
import { listBandServices, listPositions } from '#lib/server/band-rota.js';
import {
	learnedFor,
	listSetlist,
	moveSetlistRow,
	playlistsFor,
	removeSetlistRow,
	saveSetlistRow,
	setLearned,
	setPlaylist,
	setSingerKey
} from '#lib/server/band-setlist.js';
import {
	addRunItem,
	moveRunItem,
	removeRunItem,
	rehearsalResponses,
	rehearsalsFor,
	saveRehearsal
} from '#lib/server/band-rehearsal.js';
import { listSongs, songSuggestions } from '#lib/server/licensing.js';
import { bandBy, requireBand, bandWho } from '#lib/server/band-route.js';
import type { Actions, PageServerLoad } from './$types';

const WEEKS = 6;
const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const num = (f: FormData, k: string) => Number.parseInt(text(f, k), 10);

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	await requireBand(locals, url, 'band.read');
	depends('band:data');
	const today = todayIso();
	const to = addDays(today, WEEKS * 7 - 1);
	const rota = bandWho(locals);
	const manage = can(locals.roles, 'band.manage');
	// Everyone else reads the songs on Setlists, the one page per Sunday (flow audit 8).
	if (!manage) redirect(307, '/worship-team/band/practice');
	const [services, positions] = await Promise.all([
		listBandServices(env.DB, today, to),
		listPositions(env.DB)
	]);
	const needed = services.filter((s) => s.needed);
	const keys = needed.map((s) => s.key);
	const [rehearsals, responses] = manage
		? await Promise.all([rehearsalsFor(env.DB, keys), rehearsalResponses(env.DB, keys, rota, true)])
		: [new Map<string, never>(), new Map<string, never>()];
	const [lists, learned, songs, offered, playlists] = await Promise.all([
		Promise.all(needed.map((s) => listSetlist(env.DB, s.key, rota))),
		learnedFor(env.DB, keys, rota),
		manage ? listSongs(env.DB) : [],
		manage ? songSuggestions(env.DB, today, to) : [],
		playlistsFor(env.DB, keys)
	]);
	return {
		manage,
		rota,
		titles: [...new Set([...songs.map((s) => s.title), ...offered.map((s) => s.title)])].sort(),
		positions: positions.map((p) => ({ id: p.id, name: p.name, kind: p.kind })),
		services: needed.map((s, i) => ({
			key: s.key,
			date: s.date,
			kind: s.kind,
			name: s.name,
			// A singer sets a key only on a service they hold a seat on; a leader on any.
			mySeat: s.seats.some((x) => x.person === rota),
			songs: lists[i],
			playlistUrl: playlists.get(s.key) ?? '',
			// The leaders' rehearsal desk: the rehearsal, its answers by first name, how many are seated.
			rehearsal: manage ? (rehearsals.get(s.key) ?? null) : null,
			responses: manage
				? (responses.get(s.key) ?? { mine: '', yes: [], no: [], notYet: [] })
				: null,
			seated: new Set(s.seats.map((x) => x.person).filter(Boolean)).size,
			learned: learned.get(s.key) ?? { mine: false, names: [] }
		}))
	};
};

const REHEARSAL_PROBLEM: Record<string, string> = {
	date: 'The day looks wrong. Pick it from the calendar.',
	time: 'The time looks wrong. Use hours and minutes.',
	place: 'Keep the place under 120 characters.',
	note: 'Keep the note under 300 characters.'
};

const PROBLEM: Record<string, string> = {
	title: 'Give the song a name.',
	key: 'A key looks like C, F#, Bb or Am.',
	origKey: 'A key looks like C, F#, Bb or Am.',
	playlist: 'Paste a Spotify playlist link (open.spotify.com/playlist/...).',
	bpm: 'Tempo is a number from 30 to 260.',
	chart: 'The chart link must be an https address.',
	recording: 'The recording link must be an https address.'
};

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const serviceKey = text(f, 'serviceKey');
		if (!parseServiceKey(serviceKey)) return fail(400, { message: 'That service is not there.' });
		const id = num(f, 'id');
		const r = await saveSetlistRow(env.DB, {
			serviceKey,
			id: id > 0 ? id : undefined,
			title: text(f, 'title'),
			songKey: text(f, 'songKey'),
			bpm: text(f, 'bpm'),
			chartUrl: text(f, 'chartUrl'),
			recordingUrl: text(f, 'recordingUrl'),
			origKey: text(f, 'origKey'),
			notes: String(f.get('notes') ?? ''),
			by: bandBy(w)
		});
		if (!r.ok)
			return fail(r.reason === 'gone' ? 404 : 400, {
				message:
					r.reason === 'gone' ? 'That song is not there any more.' : PROBLEM[r.field ?? 'title']
			});
		return { message: id > 0 ? 'Saved.' : 'Song added.' };
	},
	// A service's rehearsal (a blank day takes it away), then its run order. Leaders only.
	setRehearsal: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const serviceKey = text(f, 'serviceKey');
		if (!parseServiceKey(serviceKey)) return fail(400, { message: 'That service is not there.' });
		const r = await saveRehearsal(env.DB, {
			serviceKey,
			input: {
				date: text(f, 'date'),
				time: text(f, 'time'),
				place: text(f, 'place'),
				note: String(f.get('note') ?? '')
			},
			by: bandBy(w)
		});
		if (!r.ok)
			return fail(400, {
				message:
					r.reason === 'no-service' ? 'That service is not there.' : REHEARSAL_PROBLEM[r.field]
			});
		return { message: r.cleared ? 'No rehearsal for that Sunday.' : 'Rehearsal saved.' };
	},
	runAdd: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const serviceKey = text(f, 'serviceKey');
		if (!parseServiceKey(serviceKey)) return fail(400, { message: 'That service is not there.' });
		const free = text(f, 'kind') === 'free';
		const id = num(f, 'setlistId');
		if (!free && !text(f, 'all') && !(id > 0)) return fail(400, { message: 'Pick a song first.' });
		const r = await addRunItem(env.DB, {
			serviceKey,
			kind: free ? 'free' : 'song',
			setlistId: !free && id > 0 ? id : undefined,
			title: text(f, 'title'),
			by: bandBy(w)
		});
		if (!r.ok)
			return fail(r.reason === 'invalid' ? 400 : 409, {
				message:
					r.reason === 'invalid'
						? 'Write what to do, in up to 80 characters.'
						: r.reason === 'no-rehearsal'
							? 'Set the rehearsal day first.'
							: 'That song is not on the list any more.'
			});
		return { message: r.added ? 'Added to the run order.' : 'Those songs are already in it.' };
	},
	runMove: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		await moveRunItem(env.DB, {
			serviceKey: text(f, 'serviceKey'),
			id: num(f, 'id'),
			dir: text(f, 'dir') === 'up' ? 'up' : 'down',
			by: bandBy(w)
		});
		return { message: 'Moved.' };
	},
	runRemove: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		await removeRunItem(env.DB, {
			serviceKey: text(f, 'serviceKey'),
			id: num(f, 'id'),
			by: bandBy(w)
		});
		return { message: 'Taken off the run order.' };
	},
	// The week's Spotify playlist for a service; a blank link clears it.
	playlist: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		const r = await setPlaylist(env.DB, {
			serviceKey: text(f, 'serviceKey'),
			url: text(f, 'playlistUrl'),
			by: bandBy(w)
		});
		if (!r.ok) return fail(400, { message: PROBLEM.playlist });
		return { message: text(f, 'playlistUrl') ? 'Playlist saved.' : 'Playlist taken off.' };
	},
	remove: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		await removeSetlistRow(env.DB, {
			serviceKey: text(f, 'serviceKey'),
			id: num(f, 'id'),
			by: bandBy(w)
		});
		return { message: 'Song taken off.' };
	},
	move: async ({ request, locals, url }) => {
		const w = await requireBand(locals, url, 'band.manage');
		const f = await request.formData();
		await moveSetlistRow(env.DB, {
			serviceKey: text(f, 'serviceKey'),
			id: num(f, 'id'),
			dir: text(f, 'dir') === 'up' ? 'up' : 'down',
			by: bandBy(w)
		});
		return { message: 'Moved.' };
	},
	// A person's own key; the person is `bandWho(locals)`, never a form field.
	myKey: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const r = await setSingerKey(env.DB, {
			setlistId: num(f, 'id'),
			rota: bandWho(locals),
			songKey: text(f, 'songKey'),
			by: bandWho(locals)
		});
		if (!r.ok)
			return fail(400, {
				message: r.reason === 'invalid' ? PROBLEM.key : 'That song is not there any more.'
			});
		return { message: 'Your key is saved.' };
	},
	learned: async ({ request, locals, url }) => {
		await requireBand(locals, url, 'band.read');
		if (!bandWho(locals)) return fail(403, { message: 'You are not on the band rota.' });
		const f = await request.formData();
		const on = text(f, 'on') !== 'no';
		const ok = await setLearned(env.DB, {
			rota: bandWho(locals),
			serviceKey: text(f, 'serviceKey'),
			on
		});
		if (!ok) return fail(409, { message: 'You are not on that service.' });
		return { message: on ? 'Thanks, noted.' : 'Taken back.' };
	}
} satisfies Actions;
