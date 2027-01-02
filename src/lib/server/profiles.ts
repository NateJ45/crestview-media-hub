// Member profiles over D1 (table `profiles`, migration 0036) and avatar files in R2 (binding
// MEDIA, prefix `avatars/`). docs/REFERENCE.md "Profiles and team directory".
//
// These helpers do not check who is asking: every load and action calls requireCan first.
// `person` is always the viewer's own key (personKey(locals)), never a form field, except in
// `setHidden`, where a coordinator (profiles.moderate) names whose picture or words to hide.
// Nothing here writes to the Sheet.
import { imageSize } from '#lib/editor/image-size.js';
import {
	AVATAR_MIMES,
	EMPTY_TEXT,
	faceKey,
	isEmblem,
	isTone,
	PROFILE_LIMITS,
	type AvatarMime,
	type AvatarTone,
	type DirectoryJob,
	type DirectoryPerson,
	type Face,
	type Faces,
	type ProfileText
} from '#lib/profiles.js';
import { catalog, FIRST_JOB_STEM, type Job } from '#lib/catalog.js';
import { byDirectoryOrder, leaderTags, withSurname } from '#lib/people-list.js';
import { contactLocked, minorKey, teamPhotoAllowed } from '#lib/minors.js';
import type { Person, Training } from '#lib/rota-types.js';
import { isEligible, parseCoordinators } from './access.js';
import {
	addedMarks,
	audit,
	getMeta,
	listPeople,
	listTraining,
	servicesInRange,
	todayIso
} from './db.js';
import {
	resolveStaff,
	STAFF_KIND,
	STAFF_SLUG,
	staffPhotoFor,
	type StaffMember
} from '#lib/church-staff.js';
import { minorsNow, sharingIsLocked, type MinorSummary } from './minors.js';
import { listGrants } from './role-grants.js';
import { listTeamMembers } from './team-members.js';
import {
	derivedSince,
	parseTeamRole,
	teamRoleOf,
	teamsFor,
	type StoredTeam,
	type TeamId
} from '#lib/teams.js';
import { keptWhile } from './timing.js';
import { trainingRow } from './training-paths.js';

export interface Profile extends ProfileText {
	person: string;
	phone: string;
	showEmail: boolean;
	showPhone: boolean;
	avatarKind: '' | 'initial' | 'emblem' | 'photo';
	avatarRef: string;
	avatarTone: AvatarTone;
	avatarMime: string;
	pictureHidden: boolean;
	textHidden: boolean;
	nudged: boolean;
}

interface Row {
	person: string;
	display_name: string;
	bio: string;
	does: string;
	fact: string;
	phone: string;
	show_email: number;
	show_phone: number;
	avatar_kind: Profile['avatarKind'];
	avatar_ref: string;
	avatar_tone: string;
	avatar_mime: string;
	picture_hidden_at: string | null;
	text_hidden_at: string | null;
	nudged_at: string | null;
}

const toProfile = (r: Row): Profile => ({
	person: r.person,
	displayName: r.display_name,
	bio: r.bio,
	does: r.does,
	fact: r.fact,
	phone: r.phone,
	showEmail: !!r.show_email,
	showPhone: !!r.show_phone,
	avatarKind: r.avatar_kind,
	avatarRef: r.avatar_ref,
	avatarTone: isTone(r.avatar_tone) ? r.avatar_tone : '',
	avatarMime: r.avatar_mime,
	pictureHidden: !!r.picture_hidden_at,
	textHidden: !!r.text_hidden_at,
	nudged: !!r.nudged_at
});

export const blankProfile = (person: string): Profile => ({
	...EMPTY_TEXT,
	person,
	phone: '',
	showEmail: false,
	showPhone: false,
	avatarKind: '',
	avatarRef: '',
	avatarTone: '',
	avatarMime: '',
	pictureHidden: false,
	textHidden: false,
	nudged: false
});

export async function getProfile(db: D1Database, person: string): Promise<Profile> {
	const r = await db.prepare(`SELECT * FROM profiles WHERE person = ?`).bind(person).first<Row>();
	return r ? toProfile(r) : blankProfile(person);
}

export async function listProfiles(db: D1Database): Promise<Profile[]> {
	const { results } = await db.prepare(`SELECT * FROM profiles`).all<Row>();
	return results.map(toProfile);
}

/** Has this person said anything about themselves yet? Drives the gentle prompts. */
export const isEmptyProfile = (p: Profile): boolean =>
	!p.displayName && !p.bio && !p.does && !p.fact && !p.avatarKind;

async function ensureRow(db: D1Database, person: string, now: string): Promise<void> {
	if (!person) throw new Error('No person to save a profile for.');
	await db
		.prepare(
			`INSERT INTO profiles (person, updated_at) VALUES (?, ?) ON CONFLICT (person) DO NOTHING`
		)
		.bind(person, now)
		.run();
}

/** A display name may not be another Roster person's rota name (nobody poses as someone). */
export function nameTaken(people: readonly Person[], person: string, displayName: string): boolean {
	const wanted = faceKey(displayName);
	return (
		!!wanted &&
		wanted !== faceKey(person) &&
		people.some((p) => faceKey(p.rota) === wanted && faceKey(p.rota) !== faceKey(person))
	);
}

export async function saveText(
	db: D1Database,
	person: string,
	t: ProfileText,
	now = new Date()
): Promise<void> {
	const at = now.toISOString();
	await ensureRow(db, person, at);
	await db
		.prepare(
			`UPDATE profiles SET display_name = ?, bio = ?, does = ?, fact = ?, updated_at = ?
			 WHERE person = ?`
		)
		.bind(t.displayName, t.bio, t.does, t.fact, at, person)
		.run();
}

/**
 * The two contact switches and the person's own number. Saving also ends the nudge. For an
 * under-18 without a guardian's agreement the switches are stored OFF whatever was asked.
 */
export async function saveSharing(
	db: D1Database,
	person: string,
	s: { showEmail: boolean; showPhone: boolean; phone: string },
	now = new Date()
): Promise<void> {
	const at = now.toISOString();
	await ensureRow(db, person, at);
	const locked = await sharingIsLocked(db, person, todayIso(now));
	await db
		.prepare(
			`UPDATE profiles SET show_email = ?, show_phone = ?, phone = ?,
			 nudged_at = COALESCE(nudged_at, ?), updated_at = ? WHERE person = ?`
		)
		.bind(!locked && s.showEmail, !locked && s.showPhone && !!s.phone, s.phone, at, at, person)
		.run();
}

export async function dismissNudge(
	db: D1Database,
	person: string,
	now = new Date()
): Promise<void> {
	const at = now.toISOString();
	await ensureRow(db, person, at);
	await db
		.prepare(`UPDATE profiles SET nudged_at = COALESCE(nudged_at, ?) WHERE person = ?`)
		.bind(at, person)
		.run();
}

// ---- Avatar files ----

export const avatarKey = (id: string, size: number) => `avatars/${id}/${size}`;

export interface AvatarFile {
	mime: string;
	bytes: Uint8Array;
}

export type AvatarProblem = 'no-file' | 'type' | 'too-big' | 'size' | 'metadata';
export const AVATAR_PROBLEM_WORDS: Record<AvatarProblem, string> = {
	'no-file': 'No picture came through. Please pick it again.',
	type: 'That file is not a picture we can use. Try a JPEG, PNG or WebP photo.',
	'too-big': 'That picture came out too large. Try another one.',
	size: 'That picture came out the wrong shape. Please crop it again.',
	metadata: 'That picture still carries camera details. Please crop it here before saving.'
};

const has = (b: Uint8Array, text: string, from = 0, to = b.length): boolean => {
	const end = Math.min(to, b.length) - text.length;
	for (let i = from; i <= end; i++) {
		let j = 0;
		while (j < text.length && b[i + j] === text.charCodeAt(j)) j++;
		if (j === text.length) return true;
	}
	return false;
};

/** What the bytes really are; the declared type is never trusted on its own. */
export function sniffAvatar(b: Uint8Array): AvatarMime | null {
	if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
	if (has(b, 'RIFF', 0, 4) && has(b, 'WEBP', 8, 12)) return 'image/webp';
	return null;
}

/**
 * Camera details (EXIF, XMP: where and when) must not be stored. A canvas writes neither.
 * Walks the file's own parts, so compressed picture data can never look like one.
 */
export function hasMetadata(b: Uint8Array): boolean {
	if (sniffAvatar(b) === 'image/webp') {
		for (let i = 12; i + 8 <= b.length;) {
			if (has(b, 'EXIF', i, i + 4) || has(b, 'XMP ', i, i + 4)) return true;
			const len = (b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24)) >>> 0;
			i += 8 + len + (len % 2);
		}
		return false;
	}
	// JPEG: any APP1 segment (EXIF or XMP) before the picture data starts.
	for (let i = 2; i + 4 <= b.length && b[i] === 0xff;) {
		const marker = b[i + 1];
		if (marker === 0xda || marker === 0xd9) break;
		if (marker === 0xe1) return true;
		i += 2 + ((b[i + 2] << 8) | b[i + 3]);
	}
	return false;
}

export function checkAvatarFile(
	file: AvatarFile | null,
	side: number,
	maxBytes: number
): AvatarProblem | null {
	if (!file || file.bytes.byteLength === 0) return 'no-file';
	if (file.bytes.byteLength > maxBytes) return 'too-big';
	const real = sniffAvatar(file.bytes);
	if (!real || real !== file.mime || !(AVATAR_MIMES as readonly string[]).includes(file.mime))
		return 'type';
	const dim = imageSize(real, file.bytes);
	if (!dim || dim.width !== side || dim.height !== side) return 'size';
	if (hasMetadata(file.bytes)) return 'metadata';
	return null;
}

async function dropFiles(bucket: R2Bucket, p: Profile): Promise<void> {
	// A picture a coordinator hid is kept (nothing is deleted by or around a hide).
	if (p.avatarKind !== 'photo' || !p.avatarRef || p.pictureHidden) return;
	await bucket.delete([
		avatarKey(p.avatarRef, PROFILE_LIMITS.big),
		avatarKey(p.avatarRef, PROFILE_LIMITS.small)
	]);
}

async function setAvatarColumns(
	db: D1Database,
	person: string,
	kind: Profile['avatarKind'],
	ref: string,
	tone: AvatarTone,
	mime: string,
	now: Date
): Promise<void> {
	const at = now.toISOString();
	await ensureRow(db, person, at);
	await db
		.prepare(
			`UPDATE profiles SET avatar_kind = ?, avatar_ref = ?, avatar_tone = ?, avatar_mime = ?,
			 updated_at = ? WHERE person = ?`
		)
		.bind(kind, ref, tone, mime, at, person)
		.run();
}

export async function savePhoto(
	db: D1Database,
	bucket: R2Bucket,
	person: string,
	files: { big: AvatarFile | null; small: AvatarFile | null },
	now = new Date()
): Promise<{ ok: true; id: string } | { ok: false; problem: AvatarProblem }> {
	const problem =
		checkAvatarFile(files.big, PROFILE_LIMITS.big, PROFILE_LIMITS.bigBytes) ??
		checkAvatarFile(files.small, PROFILE_LIMITS.small, PROFILE_LIMITS.smallBytes);
	if (problem) return { ok: false, problem };
	const before = await getProfile(db, person);
	const id = crypto.randomUUID().replaceAll('-', '');
	const put = (side: number, f: AvatarFile) =>
		bucket.put(avatarKey(id, side), f.bytes, { httpMetadata: { contentType: f.mime } });
	await put(PROFILE_LIMITS.big, files.big!);
	await put(PROFILE_LIMITS.small, files.small!);
	await setAvatarColumns(db, person, 'photo', id, '', files.big!.mime, now);
	await dropFiles(bucket, before);
	return { ok: true, id };
}

/** A drawn avatar instead of a photo: the initial on a job colour, or an emblem. */
export async function saveDrawn(
	db: D1Database,
	bucket: R2Bucket,
	person: string,
	choice: { kind: unknown; emblem: unknown; tone: unknown },
	now = new Date()
): Promise<boolean> {
	if (!isTone(choice.tone)) return false;
	if (choice.kind !== 'initial' && choice.kind !== 'emblem') return false;
	if (choice.kind === 'emblem' && !isEmblem(choice.emblem)) return false;
	const before = await getProfile(db, person);
	await setAvatarColumns(
		db,
		person,
		choice.kind,
		choice.kind === 'emblem' ? String(choice.emblem) : '',
		choice.tone,
		'',
		now
	);
	await dropFiles(bucket, before);
	return true;
}

/** "Remove my picture": back to the plain initial. */
export async function removePicture(
	db: D1Database,
	bucket: R2Bucket,
	person: string,
	now = new Date()
): Promise<void> {
	const before = await getProfile(db, person);
	await setAvatarColumns(db, person, '', '', '', '', now);
	await dropFiles(bucket, before);
}

// ---- Coordinators: hide and show again ----

export async function setHidden(
	db: D1Database,
	by: string,
	person: string,
	what: 'picture' | 'text',
	hidden: boolean,
	now = new Date()
): Promise<boolean> {
	const at = what === 'picture' ? 'picture_hidden_at' : 'text_hidden_at';
	const who = what === 'picture' ? 'picture_hidden_by' : 'text_hidden_by';
	const r = await db
		.prepare(`UPDATE profiles SET ${at} = ?, ${who} = ? WHERE person = ?`)
		.bind(hidden ? now.toISOString() : null, hidden ? by : null, person)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, hidden ? 'profile.hide' : 'profile.show', { person, what });
	return true;
}

// ---- Reading ----

export function faceOf(p: Profile): Face | null {
	if (p.pictureHidden || !p.avatarKind) return null;
	if (p.avatarKind === 'photo') return p.avatarRef ? { kind: 'photo', id: p.avatarRef } : null;
	if (p.avatarKind === 'emblem')
		return isEmblem(p.avatarRef)
			? { kind: 'emblem', emblem: p.avatarRef, tone: p.avatarTone }
			: null;
	return { kind: 'initial', tone: p.avatarTone };
}

/** The face as the team may see it: no photo where "team area" was answered not agreed. */
function teamFace(p: Profile, minor: MinorSummary | undefined): Face | null {
	const face = faceOf(p);
	return face?.kind === 'photo' && !teamPhotoAllowed(minor && { team: minor.consent.team.value })
		? null
		: face;
}

/** The published Church staff list, or none (never throws). */
async function publishedStaff(db: D1Database): Promise<StaffMember[]> {
	try {
		const row = await db
			.prepare(
				`SELECT published_meta AS meta FROM documents
				 WHERE kind = ? AND slug = ? AND status = 'published'`
			)
			.bind(STAFF_KIND, STAFF_SLUG)
			.first<{ meta: string | null }>();
		return row?.meta ? resolveStaff(JSON.parse(row.meta)) : [];
	} catch {
		return [];
	}
}

/**
 * Every chosen avatar, for signed-in team pages only (never a public page). A Roster person
 * with no picture of their own who is on the published Church staff list gets that photo
 * (`staff` face). Never for anyone the minors list holds, nor over a hidden picture.
 */
export function loadFaces(db: D1Database, today = todayIso()): Promise<Faces> {
	// Nearly every page asks for it: kept until a picture, a young person's answers, the Roster or
	// the staff page changes (timing.ts `keptWhile`), so a hidden picture is gone at the next request.
	return keptWhile(db, `faces:${today}`, FACE_TABLES, () => readFaces(db, today));
}

/** Every table `readFaces` reads; chat-people-kept.spec.ts fails when one is missing. */
export const FACE_TABLES = ['profiles', 'minors', 'people', 'documents'] as const;

async function readFaces(db: D1Database, today: string): Promise<Faces> {
	const out: Faces = {};
	const [profiles, minors, people, staff] = await Promise.all([
		listProfiles(db),
		minorsNow(db, today),
		listPeople(db).catch(() => [] as Person[]),
		publishedStaff(db)
	]);
	const hidden = new Set<string>();
	for (const p of profiles) {
		if (p.pictureHidden) hidden.add(faceKey(p.person));
		const face = teamFace(p, minors.get(minorKey(p.person)));
		if (face) out[faceKey(p.person)] = face;
	}
	if (!staff.length) return out;
	for (const p of people) {
		const key = faceKey(p.rota);
		if (out[key]?.kind === 'photo' || out[key]?.kind === 'emblem') continue;
		if (hidden.has(key) || minors.has(minorKey(p.rota))) continue;
		const id = staffPhotoFor(p, staff);
		if (id) out[key] = { kind: 'staff', id };
	}
	return out;
}

/** The stored file of a photo that may be shown just now; null when removed or hidden. */
export async function visiblePhoto(
	db: D1Database,
	id: string,
	today = todayIso()
): Promise<{ mime: string } | null> {
	const r = await db
		.prepare(
			`SELECT person, avatar_mime AS mime FROM profiles
			 WHERE avatar_ref = ? AND avatar_kind = 'photo' AND picture_hidden_at IS NULL`
		)
		.bind(id)
		.first<{ person: string; mime: string }>();
	if (!r) return null;
	const minor = (await minorsNow(db, today)).get(minorKey(r.person));
	if (!teamPhotoAllowed(minor && { team: minor.consent.team.value })) return null;
	return { mime: r.mime };
}

const TEAM_ORDER: readonly TeamId[] = ['av', 'creative', 'worship', 'youth'];

const onRota = (p: Person) => p.status.trim().toLowerCase() === 'on rota';

/** What somebody can do and is learning, in the order of these jobs: one answer for the directory's
 *  rows and the Scheduling table. `marks` is for a mark with no training row (`addedMarks`). */
export const jobsHeld = (
	jobs: readonly Job[],
	row: Training | null | undefined,
	marks: (job: string, full: string) => string,
	full: string
): DirectoryJob[] =>
	jobs.flatMap(({ key: job, name: label, icon, hue }) => {
		const level = (row?.[job] || marks(job, full)).trim().toLowerCase();
		if (level !== 'trained' && level !== 'training') return [];
		return [{ job, label, icon, tone: FIRST_JOB_STEM[job] ?? hue, level }];
	});

/**
 * The team directory: Roster people On rota, anyone Setup names as a coordinator (an AV
 * leader), and anyone on a team (a stored row, a team grant, the Roster's Creative or band
 * column, or, for someone On rota, their Training tab and recent Sundays), so a
 * Creative or Worship lead who is not on the AV rota is still listed. Each person carries their
 * teams, which the page groups by.
 * Contact details are included only where the person's own switch is on, for every viewer
 * (coordinators keep seeing the Roster on /admin/people), and never for an under-18 whose
 * sharing is locked. Nothing here says who is under 18. Never away dates.
 */
export async function loadDirectory(
	db: D1Database,
	viewer: {
		person: string;
		moderate: boolean;
		/** Teams added in the hub whose people this viewer may see (people-teams.ts). Left out: none. */
		added?: readonly TeamId[];
		/** Teams whose members this viewer may take off: their row numbers come with the people. */
		manages?: readonly TeamId[];
		/** This viewer reads the whole list of people (`rota.read`): whoever is on no team and not on
		 * the schedule comes too, marked `off`, so a person just added can be opened. */
		all?: boolean;
	},
	today = todayIso()
): Promise<DirectoryPerson[]> {
	const [people, training, marks, meta, profiles, grants, minors, teamRows, services] =
		await Promise.all([
			listPeople(db),
			listTraining(db),
			// Somebody with a mark only on a job added in the hub may have no training row.
			addedMarks(db),
			getMeta(db),
			listProfiles(db),
			listGrants(db),
			minorsNow(db, today),
			listTeamMembers(db),
			// The schedule rows teamsFor derives from, so a Photo or Video slot holder is Creative.
			servicesInRange(db, derivedSince(today), '9999-12-31')
		]);
	const teamOrder = [...TEAM_ORDER, ...(viewer.added ?? [])];
	const jobs = catalog().jobs.filter((j) => !j.retired && teamOrder.includes(j.team));
	const coordinators = parseCoordinators(meta?.setup?.coordinators);
	const byPerson = new Map(profiles.map((p) => [faceKey(p.person), p]));
	const live = grants.filter((g) => !g.revokedAt);
	const isThem = (p: Person, m: { kind: string; subject: string }) =>
		m.kind === 'rota'
			? faceKey(m.subject) === faceKey(p.rota)
			: !!p.email && faceKey(m.subject) === faceKey(p.email);
	return people
		.map((p) => {
			const row = trainingRow(training, p);
			const coordinator = coordinators.includes(faceKey(p.rota));
			const mine = live.filter((g) => isThem(p, g));
			// Stored team rows plus (until they are archived) the old team grants.
			const stored: StoredTeam[] = [
				...teamRows.filter((m) => isThem(p, m)).map((m) => ({ team: m.team, level: m.level })),
				...mine.flatMap((g) => {
					const r = teamRoleOf(g.role);
					const parsed = r ? parseTeamRole(r) : null;
					return parsed ? [parsed] : [];
				})
			];
			// The same rule as Roles and teams (teamsScreen in teams-screen.ts): the Training tab
			// and the schedule count only for someone On rota for AV, so a past AV slot does not
			// put someone who has left the AV rota back on the AV team.
			const avRead = isEligible(p);
			const held = teamsFor({
				rota: p.rota,
				stored,
				training: avRead ? (row ?? null) : null,
				services: avRead ? services : [],
				today,
				creativeRota: p.creativeRota,
				bandRota: p.bandRota
			});
			const teams = new Set<TeamId>(held.map((m) => m.team));
			// AV leaders, and anyone on the AV rota with no other team, are on the AV team.
			if (coordinator || (onRota(p) && !teams.size)) teams.add('av');
			const leads = new Set<string>(
				held.filter((m) => m.level === 'lead').map((m) => `${m.team}:lead`)
			);
			if (coordinator) leads.add('av:lead');
			const rows = memberRows(
				teamRows.filter((m) => isThem(p, m) && !held.find((h) => h.team === m.team)?.derived),
				viewer.manages
			);
			const off = !onRota(p) && !coordinator && !teams.size;
			return { p, row, coordinator, mine, teams, leads, rows, off };
		})
		.filter(({ off }) => !off || viewer.all)
		.map(({ p, row, coordinator, mine, teams, leads, rows, off }): DirectoryPerson => {
			const prof = byPerson.get(faceKey(p.rota)) ?? blankProfile(p.rota);
			const leading = teamOrder.filter((t) => leads.has(`${t}:lead`));
			const tags = [
				// An AV leader is whoever sign-in reads as one, so not from the team row alone.
				...leaderTags(leading.filter((t) => t !== 'av' || coordinator)),
				...(mine.some((g) => g.role === 'editor') ? ['Editor'] : [])
			];
			const words = prof.textHidden ? EMPTY_TEXT : prof;
			const minor = minors.get(faceKey(p.rota));
			const locked = contactLocked(minor && { sharing: minor.sharing.value });
			return {
				rota: p.rota,
				// Everyone alike: a name that differed for under-18s would tell who they are.
				name: withSurname(words.displayName || p.rota, p.full),
				you: faceKey(p.rota) === faceKey(viewer.person),
				coordinator,
				tags,
				teams: teamOrder.filter((t) => teams.has(t)),
				leads: leading,
				...(off ? { off } : {}),
				...rows,
				jobs: jobsHeld(jobs, row, marks, p.full),
				bio: words.bio,
				does: words.does,
				fact: words.fact,
				email: prof.showEmail && !locked ? p.email.trim() : '',
				phone: prof.showPhone && !locked ? prof.phone : '',
				hidden: viewer.moderate ? { picture: prof.pictureHidden, text: prof.textHidden } : null,
				has: viewer.moderate
					? {
							picture: !!prof.avatarKind,
							text: !!(prof.displayName || prof.bio || prof.does || prof.fact)
						}
					: null
			};
		})
		.concat(offRosterTeam(people, teamRows, live, teamOrder, viewer.manages))
		.sort(byDirectoryOrder);
}

/** `{ rows }` for the teams a viewer may change: each member row's number. A lead's row never. */
function memberRows(
	rows: readonly { id: number; team: TeamId; level: string }[],
	manages: readonly TeamId[] = []
): Pick<DirectoryPerson, 'rows'> {
	const mine = rows.filter((m) => m.level === 'member' && manages.includes(m.team));
	return mine.length ? { rows: Object.fromEntries(mine.map((m) => [m.team, m.id])) } : {};
}

/**
 * People on a team who are not on the Roster (a band or choir member who signs in off it: a stored
 * team row of kind 'email'). Their whole name, as Roster people show (Nathan, 2026-12-14), never an
 * email, phone or profile words: they have no Roster row, so nothing else about them is held here.
 * The directory tells people apart by `rota`, so a name somebody already has gets a number there
 * ("Jordan Lee (2)"), never in the shown name: else the page breaks on two people with one name, and
 * this one would be given the other's picture and leaders' notes.
 */
function offRosterTeam(
	people: readonly Person[],
	rows: readonly {
		id: number;
		kind: string;
		subject: string;
		team: TeamId;
		level: string;
		name: string | null;
	}[],
	grants: readonly { kind: string; subject: string; role: string; name: string | null }[],
	order: readonly TeamId[],
	manages?: readonly TeamId[]
): DirectoryPerson[] {
	const rostered = new Set(people.map((p) => p.email.trim().toLowerCase()).filter(Boolean));
	const byEmail = new Map<
		string,
		{ subject: string; name: string; teams: Set<TeamId>; leads: Set<TeamId> }
	>();
	// A team grant off the Roster counts like a stored team row. Youth is never listed here: a young
	// person off the Roster has no under-18 record to check, so they stay out of the directory.
	const fromGrants = grants.flatMap((g) => {
		const r = teamRoleOf(g.role as never);
		const parsed = r ? parseTeamRole(r) : null;
		return parsed ? [{ kind: g.kind, subject: g.subject, name: g.name, ...parsed }] : [];
	});
	for (const m of [...rows, ...fromGrants].filter((x) => x.team !== 'youth')) {
		if (m.kind !== 'email' || rostered.has(m.subject.trim().toLowerCase())) continue;
		const e = byEmail.get(m.subject) ?? {
			subject: m.subject,
			name: m.name ?? '',
			teams: new Set<TeamId>(),
			leads: new Set<TeamId>()
		};
		e.name = e.name || (m.name ?? '');
		e.teams.add(m.team);
		if (m.level === 'lead') e.leads.add(m.team);
		byEmail.set(m.subject, e);
	}
	const taken = new Set(people.map((p) => faceKey(p.rota)));
	const ownKey = (name: string) => {
		let key = name;
		for (let n = 2; taken.has(faceKey(key)); n++) key = `${name} (${n})`;
		taken.add(faceKey(key));
		return key;
	};
	return [...byEmail.values()]
		.filter((e) => e.name.trim())
		.map((e): DirectoryPerson => {
			const shown = e.name.trim().replace(/\s+/g, ' ');
			return {
				rota: ownKey(shown),
				name: shown,
				you: false,
				coordinator: false,
				// Nobody off the Roster is an AV leader: that list is made of people on it.
				tags: leaderTags(order.filter((t) => t !== 'av' && e.leads.has(t))),
				teams: order.filter((t) => e.teams.has(t)),
				leads: order.filter((t) => e.leads.has(t)),
				...memberRows(
					rows.filter((m) => m.kind === 'email' && m.subject === e.subject && !e.leads.has(m.team)),
					manages
				),
				jobs: [],
				bio: '',
				does: '',
				fact: '',
				email: '',
				phone: '',
				hidden: null,
				has: null,
				offRoster: true
			};
		});
}
