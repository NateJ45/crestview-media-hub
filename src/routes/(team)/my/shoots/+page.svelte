<script lang="ts">
	import { countLabel } from '#lib/components/ui/zero.js';
	// Shoots: the Creative team's board. Upcoming, Mine and Past are views (chips below 1024px,
	// tabs from there; never columns, so nothing scrolls sideways on a phone). Each row is a date
	// tile, the shoot, a photo or video chip beside its word, and the spots left. A one-kind shoot
	// with a free spot is taken in one tap from the row ("Take a spot": the same guarded claim, a
	// toast, the row's words change in place); a both-kinds shoot opens the sheet at "Which would
	// you shoot?". The sheet (from the right from 1024px) has the facts, the shot list, who has a
	// spot (first names), the receipt, and "I can't now" or "I've uploaded" with the one primary
	// in its footer. States are calm: a full shoot is "Full", pictures not up yet is neutral,
	// never red. Nothing here emails anyone.
	import { enhance } from '$app/forms';
	import {
		Badge,
		Button,
		EmptyState,
		Field,
		Hidden,
		IconButton,
		ListRow,
		PageHeader,
		Sheet,
		StatusChip,
		Tabs
	} from '#lib/components/ui/index.js';
	import {
		KIND_WORDS,
		briefLines,
		isClosed,
		jobsFor,
		spotsLeft,
		spotsWords,
		timeWords,
		type ShootJob,
		type ShootKind
	} from '#lib/shoots.js';
	import Icon from '#lib/components/Icon.svelte';
	import FieldCardLink from '#lib/components/creative/FieldCardLink.svelte';
	import WhereToStand from '#lib/components/creative/WhereToStand.svelte';
	import ChatThread from '#lib/components/chat/ChatThread.svelte';
	import TalkButton from '#lib/components/chat/TalkButton.svelte';
	import WhatIHave from '#lib/components/gear/WhatIHave.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import DateTile from '#lib/components/team/DateTile.svelte';
	import DayGroups from '#lib/components/team/DayGroups.svelte';
	import Facts from '#lib/components/events/Facts.svelte';
	import ShootPipeline from '#lib/components/team/ShootPipeline.svelte';
	import { toast } from '#lib/toast.svelte.js';
	import { menuAction } from '#lib/forms/enhance.js';
	import { fmtDay } from '../../../(admin)/admin/format.js';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { viewParam } from '#lib/view-param.js';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The view is the URL's ?tab=, read here and not by the load, so a tab click re-slices what
	// the page already holds and never waits for the server (src/lib/view-param.ts).
	const tab = $derived(
		viewParam(page.url, 'tab', ['upcoming', 'mine', 'past', 'pipeline'] as const, 'upcoming')
	);
	type Row = (typeof data.upcoming)[number];
	const shown = $derived(tab === 'pipeline' ? [] : (data[tab] as Row[]));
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
		{ href: '/my/shoots?tab=pipeline', label: 'Pipeline', sem: 'social-ready' }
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

	const tone = (k: ShootKind) => (k === 'video' ? 'video' : 'photo');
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
	const free = (s: Row) =>
		data.canClaim && !mine(s) && !isClosed(s, data.today) && spotsLeft(s) > 0;
	// The sheet's one primary: take a spot, or say the pictures are up.
	const primary = $derived(
		!selected
			? null
			: free(selected)
				? { form: 'shoot-claim', label: "I'll take a spot", busyLabel: 'Taking' }
				: mine(selected) && !mine(selected)?.uploadedAt
					? { form: 'shoot-up', label: "I've uploaded", busyLabel: 'Saving' }
					: null
	);
	const problem = $derived(
		form && 'message' in form && form.id === selectedId ? form.message : null
	);
</script>

<svelte:head><title>Shoots · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Shoots"
		lede="Photo and video shoots for the Creative team. Take a spot, and say when your pictures are up."
		menu={[
			{ label: 'Photo field card', href: '/my/shoots/card/photo', icon: 'camera' },
			{ label: 'Video field card', href: '/my/shoots/card/video', icon: 'video' },
			{ label: 'Shot spots', href: '/my/shoots/spots', icon: 'pin' },
			...(data.canManage
				? [{ label: 'Post a shoot', href: '/admin/shoots', icon: 'edit' as const }]
				: [])
		]}
	/>

	<WhatIHave
		kit={data.kit}
		shoots={data.mine.filter((s) => s.date >= data.today)}
		today={data.today}
		canTake={data.canClaim}
		leader={data.kitLeader}
	/>

	<Tabs items={tabs} current={currentHref} label="Shoot views" phone="chips" />

	{#if tab === 'pipeline'}
		<!-- Streamed with the page (it is usually in before the tab is opened); the stand-in
		     only shows if it is still on its way after 300ms. -->
		{#await data.pipelines}
			<Skeleton variant="rows" lines={4} label="Loading the pipeline" />
		{:then rows}
			{#if rows.length}
				<ShootPipeline {rows} />
			{:else}
				<EmptyState title="No recent shoots yet" icon="camera">
					When a shoot has happened, this shows how far its pictures have got: uploaded, details,
					released, on the social desk and posted.
				</EmptyState>
			{/if}
		{/await}
	{:else if shown.length}
		<DayGroups items={shown} today={data.today} label="Shoots, by day">
			{#snippet row(s)}
				{@const m = mine(s)}
				<ListRow
					title={s.title}
					facts={[timeWords(s), s.place]}
					menu={() => ({
						label: s.title,
						groups: [
							[
								{ label: 'Details', icon: 'chevron', onselect: () => show(s) },
								free(s) && {
									label: 'Take a spot',
									icon: 'plus',
									onselect:
										s.kind !== 'both'
											? () =>
													menuAction(
														'?/claim&id=' + s.id,
														{ job: jobsFor(s.kind)[0] },
														'You have a place.'
													)
											: () => show(s)
								}
							]
						]
					})}
				>
					{#snippet leading()}
						<DateTile date={s.date} tone={s.kind === 'both' ? 'none' : tone(s.kind)} />
					{/snippet}
					{#snippet status()}
						<Badge tone={tone(s.kind)}>
							<Icon name={s.kind === 'video' ? 'video' : 'camera'} size={14} />{KIND_WORDS[s.kind]}
						</Badge>
						{#if m?.uploadedAt}
							<StatusChip state="state-done" label="You uploaded" />
						{:else if m && isClosed(s, data.today)}
							<StatusChip state="state-not-yet" label="Pictures not up yet" />
						{:else if m}
							<StatusChip state="state-confirmed" label="You have a spot" />
						{:else if isClosed(s, data.today)}
							<StatusChip label="Closed" />
						{:else}
							<StatusChip label={spotsWords(s)} />
						{/if}
					{/snippet}
					{#snippet trailing()}
						<!-- Every row ends with the same chevron, so the buttons line up row to row. -->
						<span class="cluster tight">
							{#if free(s) && s.kind !== 'both'}
								<form method="POST" action="?/claim&id={s.id}" use:enhance={takeFromRow(s)}>
									<Hidden fields={{ job: jobsFor(s.kind)[0] }} />
									<Button
										type="submit"
										size="sm"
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
									aria-label="Take a spot on {s.title}"
									onclick={() => show(s)}
								>
									Take a spot
								</Button>
							{/if}
							<IconButton icon="chevron" label="Details for {s.title}" onclick={() => show(s)} />
						</span>
					{/snippet}
				</ListRow>
			{/snippet}
		</DayGroups>
	{:else}
		<EmptyState
			title={tab === 'mine'
				? 'You have no shoots yet'
				: tab === 'past'
					? 'No past shoots yet'
					: 'No shoots posted yet'}
			icon="camera"
		>
			{tab === 'mine'
				? 'When you take a spot on a shoot, it shows here until your pictures are up.'
				: 'When a leader posts a shoot, you will see it here and in For you.'}
		</EmptyState>
	{/if}
</div>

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
					{ label: 'Kind', value: KIND_WORDS[selected.kind] }
				]}
			/>

			{#if problem}<Notice bad>{problem}</Notice>{/if}

			{#if briefLines(selected.brief).length}
				<h3>Shot list</h3>
				<ul class="shots">
					{#each briefLines(selected.brief) as line, i (i)}<li>{line}</li>{/each}
				</ul>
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
								{ value: 'photo', label: 'Photo' },
								{ value: 'video', label: 'Video' }
							]}
							bind:value={pickedJob}
						/>
					{:else}
						<Hidden fields={{ job: jobsFor(selected.kind)[0] }} />
					{/if}
				</form>
			{:else if !m && !closed}
				<p class="quiet">All the spots are taken. Check back: people sometimes give one back.</p>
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

			{#if m && !m.uploadedAt}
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
	.shots,
	.who {
		padding-left: var(--s-5);
	}
	.quiet {
		color: var(--ink2);
	}
	.album {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
</style>
