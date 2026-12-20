<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	import { countLabel } from '#lib/components/ui/zero.js';
	// Shoots: the Creative team's board. Upcoming, Mine and Past are views (chips below 1024px,
	// tabs from there; never columns, so nothing scrolls sideways on a phone). Each shoot is a
	// `ShootCard` (date tile, title, time and place, kind, the spots as faces); what you have out
	// and the field cards sit beside the list from 1280px (`today-cols`). A one-kind shoot
	// with a free spot is taken in one tap from the row ("Take a spot": the same guarded claim, a
	// toast, the row's words change in place); a both-kinds shoot opens the sheet at "Which would
	// you shoot?". The sheet (from the right from 1024px) has the facts, the shot list, who has a
	// spot (first names), the receipt, and "I can't now" or "I've uploaded" with the one primary
	// in its footer. States are calm: a full shoot is "Full", pictures not up yet is neutral,
	// never red. Nothing here emails anyone. A leader (`shoots.manage`) also has "Manage" (the
	// table of every shoot, archived too) and "Post a shoot": one sheet (`ShootSheet`) posts, changes,
	// asks someone and archives, and `?new=1` opens it (docs/REFERENCE.md "Shoot board").
	import { enhance } from '$app/forms';
	import {
		Button,
		EmptyState,
		Field,
		Hidden,
		PageHeader,
		Sheet,
		Streamed,
		StatusChip,
		Tabs
	} from '#lib/components/ui/index.js';
	import {
		KIND_WORDS,
		isClosed,
		jobsFor,
		spotsLeft,
		spotsWords,
		timeWords,
		uploadByWords,
		type ShootJob
	} from '#lib/shoots.js';
	import TrickyBits from '#lib/components/shoots/TrickyBits.svelte';
	import ShotList from '#lib/components/shoots/ShotList.svelte';
	import { onMount } from 'svelte';

	import FieldCardLink from '#lib/components/creative/FieldCardLink.svelte';
	import WhereToStand from '#lib/components/creative/WhereToStand.svelte';
	import ChatThread from '#lib/components/chat/ChatThread.svelte';
	import TalkButton from '#lib/components/chat/TalkButton.svelte';
	import WhatIHave from '#lib/components/gear/WhatIHave.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import ShootAsks from '#lib/components/creative/ShootAsks.svelte';
	import ShootCard from '#lib/components/creative/ShootCard.svelte';
	import OnTheDay from '#lib/components/creative/OnTheDay.svelte';
	import ShootList from '#lib/components/content/ShootList.svelte';
	import ShootSheet from '#lib/components/content/ShootSheet.svelte';

	import Facts from '#lib/components/events/Facts.svelte';
	import ShootPipeline from '#lib/components/team/ShootPipeline.svelte';
	import { toast } from '#lib/toast.svelte.js';
	import { menuAction, postAction } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { shownTicks } from '#lib/components/shoots/shot-marks.js';
	import { fmtDay } from '../../../(admin)/admin/format.js';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { viewParam } from '#lib/view-param.js';
	import { withFrom } from '#lib/back-link.js';
	import { editLinkFor } from '#lib/content-registry.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The view is the URL's ?tab=, read here and not by the load, so a tab click re-slices what
	// the page already holds and never waits for the server (src/lib/view-param.ts).
	const wanted = $derived(
		viewParam(
			page.url,
			'tab',
			['upcoming', 'mine', 'past', 'pipeline', 'manage'] as const,
			'upcoming'
		)
	);
	// "Manage" is for leaders; for anyone else its address shows the first view.
	const tab = $derived(wanted === 'manage' && !data.leader ? 'upcoming' : wanted);
	let sheet = $state<ReturnType<typeof ShootSheet>>();
	// A leader's save or ask that was refused speaks inside the sheet; a plain refusal (archive) here.
	const plainForm = $derived(
		form && 'message' in form && !('id' in form) && !('values' in form) && !('ask' in form)
			? { message: String(form.message) }
			: null
	);
	const sheetForm = $derived(
		form && 'message' in form && !('id' in form) ? { message: String(form.message) } : null
	);

	type Row = (typeof data.upcoming)[number];
	const shown = $derived(tab === 'pipeline' || tab === 'manage' ? [] : (data[tab] as Row[]));
	const everything = $derived([...data.upcoming, ...data.mine, ...data.past]);
	const tabs = $derived([
		{
			href: '/my/shoots',
			label: countLabel('Upcoming', data.upcoming.length),
			sem: 'next-sundays'
		},
		{ href: '/my/shoots?tab=mine', label: countLabel('Mine', data.mine.length), sem: 'details' },
		{ href: '/my/shoots?tab=past', label: countLabel('Past', data.past.length), sem: 'logs' },
		// Where each recent shoot's pictures have got to (read only, counts only).
		{ href: '/my/shoots?tab=pipeline', label: 'Pipeline', sem: 'social-ready' },
		// Every shoot as a table, archived too, for a leader.
		...(data.leader ? [{ href: '/my/shoots?tab=manage', label: 'Manage', sem: 'shoots' }] : [])
	]);
	const currentHref = $derived(tab === 'upcoming' ? '/my/shoots' : `/my/shoots?tab=${tab}`);

	let selectedId = $state<string | null>(null);
	let open = $state(false);
	const selected = $derived(everything.find((s) => s.id === selectedId) ?? null);
	let pickedJob = $state<ShootJob>('photo');
	let note = $state('');
	let albumUrl = $state('');
	let busy = $state(false);

	// A search result links here with ?open=<id>.
	afterNavigate(() => {
		const id = page.url.searchParams.get('open');
		const row = id ? everything.find((s) => s.id === id) : undefined;
		if (row) show(row);
	});

	function show(s: Row) {
		selectedId = s.id;
		pickedJob = jobsFor(s.kind)[0];
		note = '';
		albumUrl = '';
		open = true;
	}

	let chatOpen = $state(false);

	// Shared shot ticks: the crew's ticks come with the list (first names), and one tap writes
	// one tick (the server needs a live spot on the shoot). Only shoots in Upcoming or Mine carry
	// them; the progress line and the ticks are not drawn for a past one.
	const tickable = $derived(new Set([...data.upcoming, ...data.mine].map((s) => s.id)));
	// A shot tick shows at once (DESIGN.md "Saves that show at once") and goes back with an
	// error toast if the hub refuses it. Keyed by shoot, so another shoot's list is untouched.
	const shotMarks = new Overlay<boolean>();
	function tick(s: Row, key: string, on: boolean) {
		void shotMarks.run(`${s.id}|${key}`, on, () =>
			postAction(`?/tick&id=${s.id}`, { key, on: on ? '1' : '0' })
		);
	}
	// The clock, for the section that fits the time (only on the day of the shoot).
	const hhmm = () => {
		const d = new Date();
		return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
	};
	let clock = $state(hhmm());
	onMount(() => {
		const t = setInterval(() => (clock = hhmm()), 60_000);
		return () => clearInterval(t);
	});

	const mine = (s: Row) => s.claims.find((c) => c.mine);
	type Done = {
		result: { type: string; data?: Record<string, unknown> };
		update: (o?: { reset?: boolean }) => Promise<void>;
	};
	const run =
		(took = false) =>
		() => {
			busy = true;
			return async ({ result, update }: Done) => {
				await update({ reset: false });
				busy = false;
				if (took && result.type === 'success')
					toast.show({ message: 'You have a place.', tone: 'ok' });
			};
		};
	// One tap on the row. A spot that has just gone says so calmly, in a toast.
	let rowBusy = $state<string | null>(null);
	const takeFromRow = (s: Row) => () => {
		rowBusy = s.id;
		return async ({ result, update }: Done) => {
			await update({ reset: false });
			rowBusy = null;
			if (result.type === 'success') toast.show({ message: 'You have a place.', tone: 'ok' });
			else if (result.type === 'failure')
				toast.show({ message: String(result.data?.message ?? 'That did not work.') });
		};
	};
	const takeFromMenu = (s: Row) => {
		if (s.kind === 'both') return show(s);
		return menuAction('?/claim&id=' + s.id, { job: jobsFor(s.kind)[0] }, 'You have a place.');
	};
	// The header's count: how many upcoming shoots still have a free spot.
	const status = $derived.by(() => {
		const n = data.upcoming.length;
		if (!n) return undefined;
		const open = data.upcoming.filter((s) => spotsLeft(s) > 0 && !mine(s)).length;
		return `${n} coming up${open ? `, ${open} with a spot free` : ''}`;
	});
	const free = (s: Row) =>
		data.canClaim && !mine(s) && !isClosed(s, data.today) && spotsLeft(s) > 0;
	// "I've uploaded" cannot be taken back, so it waits for the shoot day: before it, the one
	// thing a person holding a spot can still do is give it back.
	const shootable = (s: Row) => s.date <= data.today;
	// The sheet's one primary: take a spot, or say the pictures are up.
	const primary = $derived(
		!selected
			? null
			: free(selected)
				? { form: 'shoot-claim', label: "I'll take a spot", busyLabel: 'Taking' }
				: mine(selected) && !mine(selected)?.uploadedAt && shootable(selected)
					? { form: 'shoot-up', label: "I've uploaded", busyLabel: 'Saving' }
					: null
	);
	const problem = $derived(
		form && 'message' in form && form.id === selectedId ? form.message : null
	);
	// Leaders who may change the reminder words get the link in the page's Actions menu.
	const reminderEdit = $derived.by(() => {
		const href = editLinkFor('shoot-reminders', page.data.myRoles ?? []);
		return href ? withFrom(href, page.url.pathname + page.url.search) : null;
	});
</script>

<svelte:head><title>Shoots · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Shoots"
		{status}
		primary={data.leader
			? { label: 'Post a shoot', icon: 'plus', onclick: () => sheet?.openNew() }
			: undefined}
		menu={reminderEdit
			? [{ label: 'Edit the reminders', icon: 'edit', href: reminderEdit }]
			: undefined}
	/>

	<Tabs items={tabs} current={currentHref} label="Shoot views" phone="chips" />

	<!-- A leader asked this person to take a spot ("Ask someone"). -->
	<ShootAsks asks={data.asks} />

	<div class="today-cols" class:solo={tab === 'manage'}>
		<div class="stack">
			{#if tab === 'manage' && data.leader}
				<ShootList data={data.leader} form={plainForm} onedit={(s) => sheet?.openEdit(s)} />
			{:else if tab === 'pipeline'}
				<!-- Streamed with the page (it is usually in before the tab is opened); the outline
				     only shows if it is still on its way. -->
				<Streamed
					value={data.pipelines}
					label="Loading the pipeline"
					words="The pipeline did not load."
				>
					{#snippet children(rows)}
						{#if rows.length}
							<ShootPipeline
								rows={rows.map((r) => ({
									...r,
									uploadWords: uploadByWords(r, data.today, fmtDay)
								}))}
							/>
						{:else}
							<EmptyState title="No recent shoots yet" icon="camera">
								When a shoot has happened, this shows how far its pictures have got: uploaded,
								details, released, on the social desk and posted.
							</EmptyState>
						{/if}
					{/snippet}
				</Streamed>
			{:else if shown.length}
				<div class="stack" role="list" aria-label="Shoots">
					{#each shown as s (s.id)}
						{@const m = mine(s)}
						{@const closed = isClosed(s, data.today)}
						<div role="listitem">
							<ShootCard
								{s}
								{closed}
								onopen={() => show(s)}
								menu={[
									free(s) && {
										label: 'Take a spot',
										icon: 'plus',
										onselect: () => takeFromMenu(s)
									},
									m && {
										label: 'Field card',
										icon: m.job === 'video' ? 'video' : 'camera',
										href: `/my/shoots/card/${m.job}?shoot=${encodeURIComponent(s.id)}`
									},
									m &&
										!closed && {
											label: 'Add just this one to my calendar',
											icon: 'calendar',
											href: `/my/shoots/shoot.ics?id=${encodeURIComponent(s.id)}`
										}
								]}
							>
								{#snippet action()}
									{#if free(s) && s.kind !== 'both'}
										<form
											id="take-{s.id}"
											method="POST"
											action="?/claim&id={s.id}"
											use:enhance={takeFromRow(s)}
										>
											<Hidden fields={{ job: jobsFor(s.kind)[0] }} />
											<Button
												type="submit"
												size="sm"
												icon="plus"
												busy={rowBusy === s.id}
												aria-label="Take a spot on {s.title}"
											>
												Take a spot
											</Button>
										</form>
									{:else if free(s)}
										<Button
											type="button"
											size="sm"
											icon="plus"
											aria-label="Take a spot on {s.title}"
											onclick={() => show(s)}
										>
											Take a spot
										</Button>
									{/if}
								{/snippet}
							</ShootCard>
						</div>
					{/each}
				</div>
			{:else}
				<EmptyState
					title={tab === 'mine'
						? 'You have no shoots yet'
						: tab === 'past'
							? 'No past shoots yet'
							: 'No shoots posted yet'}
					icon="camera"
					art="tray"
				>
					{tab === 'mine'
						? 'When you take a spot on a shoot, it shows here until your pictures are up.'
						: 'When a leader posts a shoot, you will see it here and in For you.'}
				</EmptyState>
			{/if}
		</div>
		{#if tab !== 'manage'}
			<div class="stack side">
				<WhatIHave
					kit={data.kit}
					shoots={data.mine.filter((s) => s.date >= data.today)}
					today={data.today}
					canTake={data.canClaim}
					leader={data.kitLeader}
				/>
				<OnTheDay />
			</div>
		{/if}
	</div>
</div>

{#if data.leader}
	<ShootSheet bind:this={sheet} data={data.leader} form={sheetForm} />
{/if}

{#snippet foot()}
	{#if primary}
		<Button type="submit" form={primary.form} {busy} busyLabel={primary.busyLabel}>
			{primary.label}
		</Button>
	{/if}
{/snippet}

<Sheet
	bind:open
	title={selected?.title ?? 'Shoot'}
	side="right"
	veil="light"
	closeLabel="Close"
	footer={primary ? foot : undefined}
>
	{#if selected}
		{@const m = mine(selected)}
		{@const closed = isClosed(selected, data.today)}
		<div class="detail stack">
			<Facts
				rows={[
					{ label: 'When', value: `${fmtDay(selected.date)}, ${timeWords(selected)}` },
					{ label: 'Where', value: selected.place },
					{ label: 'Kind', value: KIND_WORDS[selected.kind] },
					...(selected.uploadBy
						? [{ label: 'Pictures', value: uploadByWords(selected, data.today, fmtDay) }]
						: [])
				]}
			/>

			{#if problem}<Notice bad>{problem}</Notice>{/if}

			{#if selected.situations.length}
				<h3>Tricky bits</h3>
				<TrickyBits
					situations={selected.situations}
					shoot={selected.id}
					job={m?.job ?? (selected.kind === 'video' ? 'video' : 'photo')}
				/>
			{/if}

			{#if selected.brief.trim()}
				<h3>Shot list</h3>
				<ShotList
					brief={selected.brief}
					job={m?.job ?? null}
					ticks={tickable.has(selected.id)
						? shownTicks(data.ticks[selected.id] ?? {}, shotMarks, `${selected.id}|`)
						: undefined}
					canTick={!!m && tickable.has(selected.id)}
					onTick={(key, on) => tick(selected, key, on)}
					now={selected.date === data.today ? clock : null}
				/>
			{/if}

			{#if m}<FieldCardLink job={m.job} shoot={selected.id} />{/if}

			{#if !closed}
				<WhereToStand
					where={data.where[selected.id] ?? null}
					shoot={selected.id}
					canManage={data.canManage}
				/>
			{/if}

			<h3 class="cluster">
				Who has a spot
				<StatusChip label={closed ? 'Closed' : spotsWords(selected)} />
			</h3>
			{#if selected.claims.length}
				<ul class="who">
					{#each selected.claims as c (c.who + c.job)}
						<li>
							{c.who}{c.mine ? ' (you)' : ''}, {c.job}{c.uploadedAt ? '. Uploaded' : ''}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="quiet">Nobody yet.</p>
			{/if}

			{#if selected.albumUrl}
				<p>
					<a class="album" href={selected.albumUrl} target="_blank" rel="noopener">
						Open the album
					</a>
				</p>
			{/if}

			{#if data.canClaim && !m && !closed && spotsLeft(selected) > 0}
				<form
					id="shoot-claim"
					method="POST"
					action="?/claim&id={selected.id}"
					use:enhance={run(true)}
					class="stack"
				>
					{#if selected.kind === 'both'}
						<Field
							label="Which would you shoot?"
							id="job"
							name="job"
							type="select"
							options={[
								{ value: 'photo', label: jobName('photo') },
								{ value: 'video', label: jobName('video') }
							]}
							bind:value={pickedJob}
						/>
					{:else}
						<Hidden fields={{ job: jobsFor(selected.kind)[0] }} />
					{/if}
				</form>
			{:else if !m && !closed && spotsLeft(selected) <= 0}
				<p class="quiet">All the spots are taken. Check back: people sometimes give one back.</p>
			{:else if !m && !closed && !data.canClaim}
				<p class="quiet">Spots are taken by the Photo and Video team. Ask a leader to join it.</p>
			{/if}

			{#if m && !closed}
				<p class="cluster receipt">
					<span>It is in your calendar feed, if you subscribed.</span>
					<Button
						href="/my/shoots/shoot.ics?id={encodeURIComponent(selected.id)}"
						download
						data-sveltekit-reload
						variant="secondary"
						size="sm"
						icon="calendar"
					>
						Add just this one
					</Button>
				</p>
			{/if}

			{#if m && !m.uploadedAt && !shootable(selected)}
				<p class="quiet">Once you have shot it, come back here to say your pictures are up.</p>
				<form method="POST" action="?/unclaim&id={selected.id}" use:enhance={run()}>
					<Button type="submit" variant="quiet" disabled={busy}>I can't now</Button>
				</form>
			{:else if m && !m.uploadedAt}
				<form
					id="shoot-up"
					method="POST"
					action="?/uploaded&id={selected.id}"
					use:enhance={run()}
					class="stack"
				>
					<h3>Done shooting?</h3>
					{#if !selected.albumUrl}
						<Field
							label="Album link (optional)"
							id="album"
							name="albumUrl"
							type="url"
							bind:value={albumUrl}
							hint="Where you put the pictures."
						/>
					{/if}
					<Field
						label="A note (optional)"
						id="note"
						name="note"
						bind:value={note}
						hint="Like: 40 edited photos, the choir ones are the best."
					/>
				</form>
				<form method="POST" action="?/unclaim&id={selected.id}" use:enhance={run()}>
					<Button type="submit" variant="quiet" disabled={busy}>I can't now</Button>
				</form>
			{:else if m?.uploadedAt}
				<p class="quiet">
					Thank you. You said your pictures are up{m.uploadNote ? `: ${m.uploadNote}` : '.'}
				</p>
			{/if}

			{#if data.chat}
				<div class="talk">
					<Button variant="secondary" icon="chat" onclick={() => (chatOpen = true)}>
						Talk about this
					</Button>
				</div>
			{/if}
		</div>
	{/if}
</Sheet>

{#if selected && data.chat}
	<ChatThread kind="shoot" id={selected.id} bind:open={chatOpen} subtitle={selected.title} />
{/if}

<style>
	.detail h3 {
		margin: 0;
		font-size: var(--t-base);
	}
	.detail p,
	.detail ul {
		margin: 0;
	}
	.who {
		padding-left: var(--s-5);
	}
</style>
