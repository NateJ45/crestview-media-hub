<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// Build C's room tools, under the room header (DESIGN.md "Rooms that make themselves"): the
	// welcome and rules card on first entry ("I've read this", per person, D1), the room's links
	// (bookmarks), this person's own due reminders, the answer to a slash command (seen only by the
	// person who asked), and for the people who look after the room: room rules (slow mode,
	// leaders only, freeze), scheduled send (leaders) and, in a crew room, the pack-down note.
	// Message actions (edit, forward, the shortcuts, Answered on #help-desk) come from `actionsFor`
	// and open a sheet here. Everything goes through /my/chat/hub, which re-checks the room.
	import { untrack } from 'svelte';
	import { extrasUrls } from '#lib/chat-extras.js';
	import { roomExtras } from '#lib/chat-instant-client.js';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { can, type AnyRole, type Capability } from '#lib/capabilities.js';
	import { FORUM_TAGS, HANDOFF_FIELDS, SLOW_STEPS, slowWords } from '#lib/chat-hub.js';
	import { FORWARD_MAX, type ChatMessage } from '#lib/chat.js';
	import { clock } from '#lib/chat-ui.js';
	import { expand, rise } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import CanvasCard from './CanvasCard.svelte';
	import JumpDate from './JumpDate.svelte';

	type Info = {
		welcome: { rules: string[] } | null;
		forum: boolean;
		postsBy: 'all' | 'leaders';
		bookmarks: { id: string; label: string; href: string }[];
		rules: { slow: number; leadersOnly: boolean; frozen: boolean };
		reminders: { id: string; body: string; dueAt: string }[];
		scheduled: { id: string; body: string; sendAt: string }[];
		canvas: { title: string; body: string; rev: number; updatedAt: string; by: string } | null;
		canvasEdit: boolean;
		pin: boolean;
		oversee: boolean;
		crew: boolean;
	};
	type Reply = { words: string; links: { label: string; href: string }[]; rows: string[] };
	type Mode =
		'bookmark' | 'rules' | 'schedule' | 'handoff' | 'edit' | 'forward' | 'tag' | 'history' | null;

	let {
		room,
		label,
		onchange,
		onscheduled
	}: {
		/** A message was scheduled from the form: the composer's words are spoken for. */
		onscheduled?: () => void;
		room: string;
		label: string;
		/** Something in the room changed (an edit, a forward here, a rule): reload the messages. */
		onchange: () => void;
	} = $props();

	// Seeded as the strip is made, so the room's first paint (and the server's) already has it.
	let info = $state<Info | null>(
		untrack(() => {
			const s = (page.data as { strip?: (Info & { room?: string }) | null }).strip;
			return s && s.room === room ? s : (roomExtras?.peek<Info>(extrasUrls(room).hub) ?? null);
		})
	);
	let reply = $state<Reply | null>(null);
	let note = $state('');
	let mode = $state<Mode>(null);
	let sheetOpen = $state(false);
	function show(m: Exclude<Mode, null>) {
		problem = '';
		mode = m;
		sheetOpen = true;
	}
	const shut = () => (sheetOpen = false);
	/** Leaders: the schedule form with the typed words in it (the composer's "Send later"). */
	export function openSchedule(body = '') {
		if (body) schedBody = body;
		show('schedule');
	}
	/** The leader's own waiting messages for this room, for the line above the composer. */
	export function scheduledList() {
		return info?.scheduled ?? [];
	}
	export async function cancelScheduled(id: string) {
		await call('unschedule', { id });
		await load();
	}
	/** A quick time for the form: minutes from now, or the next church morning at 9:00. */
	function soonAt(kind: '1h' | 'tomorrow') {
		const d = new Date();
		if (kind === '1h') d.setMinutes(d.getMinutes() + 60);
		else {
			d.setDate(d.getDate() + 1);
			d.setHours(9, 0, 0, 0);
		}
		const p = (n: number) => String(n).padStart(2, '0');
		schedAt = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
	}
	let target = $state<ChatMessage | null>(null);
	let problem = $state('');
	// A refusal goes as soon as the words it was about are changed.
	$effect(() => {
		void [editBody, bmLabel, bmHref, schedBody, schedAt, fwdNote, fwdRooms, tag];
		problem = '';
	});
	let busy = $state(false);
	// Sheet fields
	let bmLabel = $state('');
	let bmHref = $state('');
	let slow = $state('0');
	let leadersOnly = $state(false);
	let frozen = $state(false);
	let schedBody = $state('');
	let schedAt = $state('');
	let hand = $state<Record<string, string>>({ left: '', away: '', broken: '' });
	let editBody = $state('');
	let fwdRooms = $state<string[]>([]);
	let fwdNote = $state('');
	let tag = $state('');
	let history = $state<{ body: string; at: string }[]>([]);

	const roles = $derived((page.data.myRoles ?? []) as AnyRole[]);
	const has = (c: Capability) => can(roles, c);
	const forwardRooms = $derived(
		(
			((
				page.data.chatRooms as { rooms?: { id: string; label: string; kind: string }[] } | undefined
			)?.rooms ?? []) as { id: string; label: string; kind: string }[]
		)
			.filter(
				(r) => r.id !== room && r.kind !== 'ask' && r.id !== 'hub:prayer' && r.kind !== 'first'
			)
			.map((r) => ({ value: r.id, label: `#${r.label}` }))
	);

	// The strip paints from the tab's last copy for this room (chat-extras.ts), so it is there
	// with the messages and does not push them down a moment later; the hub is then asked again.
	async function load() {
		const at = room;
		const url = extrasUrls(at).hub;
		const fresh = roomExtras
			? await roomExtras.load<Info>(url)
			: await fetch(url)
					.then((r) => (r.ok ? (r.json() as Promise<Info>) : null))
					.catch(() => null);
		if (fresh && room === at) info = fresh;
	}
	// It comes with the room's own answer (page data `strip`, server/chat-hub-strip.ts), so it is
	// in the first paint; only a room drawn another way asks for it here.
	const fromPage = () => {
		const s = (page.data as { strip?: (Info & { room?: string }) | null }).strip;
		return s && s.room === room ? s : null;
	};
	$effect(() => {
		const s = fromPage();
		if (s) {
			info = s;
			return;
		}
		const kept = roomExtras?.peek<Info>(extrasUrls(room).hub);
		if (kept) info = kept;
		void load();
	});

	async function call(op: string, body: Record<string, unknown> = {}) {
		busy = true;
		problem = '';
		try {
			const r = await fetch('/my/chat/hub', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ op, room, ...body })
			});
			const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
			if (!r.ok) {
				problem = String(j.message ?? 'That did not work. Try again.');
				return null;
			}
			return j;
		} finally {
			busy = false;
		}
	}

	/** The composer sent words starting with "/": answer it here, to the asker only. */
	export async function command(text: string): Promise<boolean> {
		if (!/^\/[a-z-]+/.test(text.trim())) return false;
		const j = await call('command', { text });
		if (j?.reply) {
			reply = j.reply as Reply;
			onchange();
		} else if (problem) reply = { words: problem, links: [], rows: [] };
		return true;
	}

	// A shortcut opens the existing form with the message's words filled in. Only the message's id
	// is in the link; the target page reads the words through the room's door (chat-prefill.ts).
	function shortcut(m: ChatMessage, href: string) {
		void goto(`${href}?msg=${m.id}`);
	}

	/** Extra items for a message's More menu. */
	export function actionsFor(m: ChatMessage): { label: string; onselect: () => void }[] {
		if (m.state !== 'shown') return [];
		const items: { label: string; onselect: () => void }[] = [];
		if (m.mine && m.body && !m.bot)
			items.push({
				label: 'Edit',
				onselect: () => {
					target = m;
					editBody = m.body ?? '';
					show('edit');
				}
			});
		if (m.edited && info?.oversee)
			items.push({
				label: 'See earlier words',
				onselect: () => {
					target = m;
					void call('history', { id: m.id }).then((j) => {
						history = (j?.history as typeof history) ?? [];
						show('history');
					});
				}
			});
		if (m.body && forwardRooms.length)
			items.push({
				label: 'Forward',
				onselect: () => {
					target = m;
					fwdRooms = [];
					fwdNote = '';
					show('forward');
				}
			});
		if (m.forum && m.forum.mayMark) {
			items.push({
				label: m.forum.answered ? 'Mark as not answered' : 'Mark as answered',
				onselect: () =>
					void call('answered', { id: m.id, on: !m.forum!.answered }).then((j) => j && onchange())
			});
			items.push({
				label: 'Tag the question',
				onselect: () => {
					target = m;
					tag = m.forum?.tag ?? '';
					show('tag');
				}
			});
		}
		if (m.body) {
			if (has('todos.read'))
				items.push({ label: 'Make a to-do', onselect: () => shortcut(m, '/my/todos') });
			if (has('faults.report'))
				items.push({ label: 'Report a fault', onselect: () => shortcut(m, '/my/problem') });
			if (has('guides.edit'))
				items.push({
					label: 'Start a guide draft',
					onselect: () => shortcut(m, '/admin/wiki/new')
				});
			if (has('shoots.manage'))
				items.push({
					label: 'Add to the shoot board',
					onselect: () => shortcut(m, '/admin/shoots')
				});
		}
		return items;
	}

	function openRules() {
		if (!info) return;
		slow = String(info.rules.slow);
		leadersOnly = info.rules.leadersOnly;
		frozen = info.rules.frozen;
		show('rules');
	}

	async function save() {
		let j: Record<string, unknown> | null = null;
		if (mode === 'bookmark') j = await call('bookmark', { label: bmLabel, href: bmHref });
		else if (mode === 'rules') j = await call('rules', { slow: Number(slow), leadersOnly, frozen });
		else if (mode === 'schedule') {
			const at = schedAt ? new Date(schedAt).toISOString() : '';
			j = await call('schedule', { body: schedBody, at });
		} else if (mode === 'handoff') {
			j = await call('handoff', { note: hand });
			if (j?.broken) note = 'Posted. Something is still broken: report it on the help page.';
		} else if (mode === 'edit' && target) j = await call('edit', { id: target.id, body: editBody });
		else if (mode === 'forward' && target)
			j = await call('forward', { id: target.id, rooms: fwdRooms, note: fwdNote });
		else if (mode === 'tag' && target) j = await call('tag', { id: target.id, tag });
		if (!j) return;
		// An edit shows itself on the message ("edited"), so it adds no line above the room.
		if (!note && mode !== 'edit')
			note =
				mode === 'forward'
					? fwdRooms.length === 1
						? 'Forwarded.'
						: `Forwarded to ${Number(j.sent ?? fwdRooms.length)} rooms.`
					: 'Saved.';
		shut();
		if (mode === 'schedule') onscheduled?.();
		bmLabel = bmHref = schedBody = schedAt = '';
		hand = { left: '', away: '', broken: '' };
		await load();
		onchange();
	}

	const titles: Record<Exclude<Mode, null>, string> = {
		bookmark: 'Add a link to the room',
		rules: 'Room rules',
		schedule: 'Schedule a message',
		handoff: 'Pack-down note',
		edit: 'Edit your message',
		forward: 'Forward to a room',
		tag: 'Tag the question',
		history: 'Earlier words'
	};
	const ruleWords = $derived.by(() => {
		if (!info) return '';
		const r = info.rules;
		if (r.frozen) return 'This room is frozen for now: it can be read, not posted in.';
		const bits = [
			r.leadersOnly || info.postsBy === 'leaders' ? 'Leaders post here' : '',
			r.slow ? slowWords(r.slow) : ''
		].filter(Boolean);
		return bits.join(' · ');
	});
</script>

{#if info}
	<div class="strip">
		{#if info.welcome}
			<section class="card" aria-label="About #{label}" transition:expand>
				<p class="head"><Icon name="info" size={16} /> About #{label}</p>
				<ul>
					{#each info.welcome.rules as r (r)}<li>{r}</li>{/each}
				</ul>
				<div class="row">
					<Button
						size="sm"
						disabled={busy}
						onclick={() => void call('welcome').then((j) => j && info && (info.welcome = null))}
					>
						I've read this
					</Button>
				</div>
			</section>
		{/if}

		<div class="bar" data-tour="chat-hub-tools">
			<CanvasCard
				{room}
				canvas={info.canvas}
				edit={info.canvasEdit}
				onsaved={() => void load().then(onchange)}
			/>
			{#each info.bookmarks as b (b.id)}
				<a class="bm" href={b.href} rel={b.href.startsWith('/') ? undefined : 'noopener'}>
					<Icon name="share-up" size={14} />
					<span>{b.label}</span>
				</a>
			{/each}
			{#if ruleWords}<span class="rules">{ruleWords}</span>{/if}
			<span class="tools">
				<JumpDate {room} />
				{#if info.pin}
					<button type="button" class="tool" onclick={() => show('bookmark')}> Add a link </button>
					<button type="button" class="tool" onclick={openRules}>Room rules</button>
				{/if}
				{#if info.oversee}
					<button type="button" class="tool" onclick={() => show('schedule')}>
						Schedule{info.scheduled.length ? ` (${info.scheduled.length})` : ''}
					</button>
				{/if}
				{#if info.crew}
					<button type="button" class="tool" onclick={() => show('handoff')}>
						Pack-down note
					</button>
				{/if}
			</span>
		</div>

		{#each info.reminders as r (r.id)}
			<div class="say" role="status" in:rise>
				<Icon name="bell" size={16} />
				<span class="sw">Reminder: {r.body}</span>
				<button
					type="button"
					class="tool"
					onclick={() => void call('reminderdone', { id: r.id }).then(load)}
				>
					Done
				</button>
			</div>
		{/each}

		{#if reply}
			<div class="say reply" role="status" in:rise>
				<Icon name="bolt" size={16} />
				<div class="sw">
					<p class="only">Hub · only you can see this</p>
					<p>{reply.words}</p>
					{#if reply.rows.length}
						<ul>
							{#each reply.rows as row (row)}<li>{row}</li>{/each}
						</ul>
					{/if}
					{#if reply.links.length}
						<p class="links">
							{#each reply.links as l (l.href)}<a href={l.href}>{l.label}</a>{/each}
						</p>
					{/if}
				</div>
				<button type="button" class="tool" onclick={() => (reply = null)}>Dismiss</button>
			</div>
		{/if}

		{#if note}
			<p class="note" role="status">
				{note}
				<button type="button" class="tool" onclick={() => (note = '')}>OK</button>
			</p>
		{/if}
	</div>
{/if}

<Sheet
	bind:open={sheetOpen}
	title={mode ? titles[mode] : ''}
	subtitle={mode === 'forward' ? 'Only rooms you can open are listed.' : undefined}
	width="default"
	closeLabel="Cancel"
>
	{#if mode === 'bookmark'}
		<div class="form">
			<Field label="Name" id="hb-label" bind:value={bmLabel} max={40} />
			<Field
				label="Link"
				id="hb-href"
				bind:value={bmHref}
				hint="A hub page like /my/gear, or an https link."
			/>
		</div>
	{:else if mode === 'rules'}
		<div class="form">
			<Field
				label="Slow mode"
				id="hb-slow"
				type="select"
				options={SLOW_STEPS.map((s) => ({ value: String(s), label: s ? slowWords(s) : 'Off' }))}
				bind:value={slow}
			/>
			<label class="tick">
				<input type="checkbox" bind:checked={leadersOnly} /> Only leaders post
			</label>
			<label class="tick">
				<input type="checkbox" bind:checked={frozen} /> Freeze the room for now
			</label>
		</div>
	{:else if mode === 'schedule'}
		<div class="form">
			{#if info?.scheduled.length}
				<ul class="plain">
					{#each info.scheduled as s (s.id)}
						<li>
							<span>{clock(s.sendAt)} · {s.body}</span>
							<button
								type="button"
								class="tool"
								onclick={() => void call('unschedule', { id: s.id }).then(load)}
							>
								Cancel
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<Field label="Message" id="hb-sched" type="textarea" bind:value={schedBody} max={2000} />
			<div class="quick" role="group" aria-label="Quick times">
				<button type="button" class="tool" onclick={() => soonAt('1h')}>In 1 hour</button>
				<button type="button" class="tool" onclick={() => soonAt('tomorrow')}>
					Tomorrow at 9:00
				</button>
			</div>
			<Field label="Send at" id="hb-at" type="datetime-local" bind:value={schedAt} />
		</div>
	{:else if mode === 'handoff'}
		<div class="form">
			{#each HANDOFF_FIELDS as f (f.key)}
				<Field label={f.label} id="hb-h-{f.key}" bind:value={hand[f.key]} max={200} />
			{/each}
			<p class="hint">
				Posted in this crew room for the next crew. Anything still broken can be reported as a fault
				too.
			</p>
		</div>
	{:else if mode === 'edit'}
		<div class="form">
			<Field label="Message" id="hb-edit" type="textarea" bind:value={editBody} max={2000} />
			<p class="hint">
				It shows "edited". Leaders who look after chat can still see the earlier words.
			</p>
		</div>
	{:else if mode === 'forward'}
		<div class="form">
			<fieldset class="rooms">
				<legend>Rooms, up to {FORWARD_MAX}</legend>
				{#each forwardRooms as r (r.value)}
					{@const on = fwdRooms.includes(r.value)}
					<label class="tick">
						<input
							type="checkbox"
							checked={on}
							disabled={!on && fwdRooms.length >= FORWARD_MAX}
							onchange={() =>
								(fwdRooms = on ? fwdRooms.filter((x) => x !== r.value) : [...fwdRooms, r.value])}
						/>
						{r.label}
					</label>
				{/each}
			</fieldset>
			<Field label="Add a note" id="hb-fwd-note" bind:value={fwdNote} max={280} />
			<p class="hint">
				It goes as a copy marked Forwarded. Editing the original later does not change it.
			</p>
		</div>
	{:else if mode === 'tag'}
		<div class="form">
			<Field
				label="Tag"
				id="hb-tag"
				type="select"
				options={[
					{ value: '', label: 'No tag' },
					...FORUM_TAGS.map((t) => ({ value: t, label: jobName(t) }))
				]}
				bind:value={tag}
			/>
		</div>
	{:else if mode === 'history'}
		<ul class="plain">
			{#each history as h (h.at)}
				<li><span>{clock(h.at)} · {h.body}</span></li>
			{:else}
				<li>No earlier words.</li>
			{/each}
		</ul>
	{/if}
	{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
	{#snippet footer()}
		{#if mode !== 'history'}
			<Button variant="secondary" onclick={shut}>Cancel</Button>
			<Button
				disabled={busy || (mode === 'forward' && !fwdRooms.length)}
				onclick={() => void save()}
			>
				{mode === 'forward' ? 'Forward' : mode === 'handoff' ? 'Post the note' : 'Save'}
			</Button>
		{:else}
			<Button variant="secondary" onclick={shut}>Close</Button>
		{/if}
	{/snippet}
</Sheet>

<style>
	.strip {
		display: grid;
		gap: var(--s-2);
		padding: 0 var(--gutter);
	}
	.strip:empty {
		display: none;
	}
	.card {
		display: grid;
		gap: var(--s-2);
		margin-top: var(--s-2);
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.card ul,
	.reply ul {
		margin: 0;
		padding-left: var(--s-5);
		color: var(--ink);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.row {
		display: flex;
		gap: var(--s-2);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		padding-top: var(--s-2);
	}
	.bm {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--input-h);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		color: var(--ink);
		font-size: var(--t-sm);
		text-decoration: none;
		transition: background var(--dur-1) var(--ease-out);
	}
	.bm:hover {
		background: var(--sf2);
	}
	.rules {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* The tools flow in the bar's own row, left to right, so one wrap rule covers every link
	   (no group wrapping inside the group, no link left alone on a line at 320). */
	.tools {
		display: contents;
	}
	.quick {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.tool {
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.tool:hover {
		background: var(--sf2);
	}
	.tool:focus-visible,
	.bm:focus-visible {
		outline: var(--ring-w-3) solid var(--acc);
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
	.say {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf2);
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.sw {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.sw p {
		margin: 0;
	}
	.only {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin-top: var(--s-1);
	}
	.note,
	.hint {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.form {
		display: grid;
		gap: var(--s-3);
	}
	.rooms {
		display: grid;
		gap: var(--s-1);
		max-height: 40vh;
		margin: 0;
		padding: 0;
		border: 0;
		overflow-y: auto;
	}
	.rooms legend {
		padding: 0;
		margin-bottom: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.tick {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--input-h);
		color: var(--ink);
	}
	.plain {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--t-sm);
	}
	.plain li {
		display: flex;
		justify-content: space-between;
		gap: var(--s-2);
		overflow-wrap: anywhere;
	}
	.problem {
		margin: var(--s-2) 0 0;
		color: var(--ink);
		font-weight: var(--w-semi);
	}
</style>
