<script lang="ts">
	// Shoots: the Creative team's board. Upcoming, Mine and Past are view tabs (never columns, so
	// nothing scrolls sideways on a phone). Each row is a date block, the shoot, a photo or video
	// chip beside its word, and the spots left; "Details" opens a sheet with the shot list, who
	// has a spot (first names), and Claim, "I can't now" or "I've uploaded". States are calm: a
	// full shoot is "Full", never red. Nothing here emails anyone.
	import { enhance } from '$app/forms';
	import {
		Badge,
		Button,
		EmptyState,
		Field,
		ListRow,
		PageHeader,
		Sheet,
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
	import Notice from '#lib/components/content/Notice.svelte';
	import DateTile from '#lib/components/team/DateTile.svelte';
	import { fmtDay } from '../../../(admin)/admin/format.js';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Row = (typeof data.upcoming)[number];
	const shown = $derived(data[data.tab] as Row[]);
	const everything = $derived([...data.upcoming, ...data.mine, ...data.past]);
	const tabs = $derived([
		{ href: '/my/shoots', label: `Upcoming ${data.upcoming.length}`, sem: 'next-sundays' },
		{ href: '/my/shoots?tab=mine', label: `Mine ${data.mine.length}`, sem: 'details' },
		{ href: '/my/shoots?tab=past', label: `Past ${data.past.length}`, sem: 'logs' }
	]);
	const currentHref = $derived(
		data.tab === 'upcoming' ? '/my/shoots' : `/my/shoots?tab=${data.tab}`
	);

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

	const tone = (k: ShootKind) => (k === 'video' ? 'video' : 'photo');
	const mine = (s: Row) => s.claims.find((c) => c.mine);
	const run = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
		};
	};
	const problem = $derived(
		form && 'message' in form && form.id === selectedId ? form.message : null
	);
</script>

<svelte:head><title>Shoots · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Shoots"
		lede="Photo and video shoots for the Creative team. Take a spot, and say when your pictures are up."
	>
		{#snippet actions()}
			{#if data.canManage}
				<Button href="/admin/shoots" variant="secondary" icon="edit">Post a shoot</Button>
			{/if}
		{/snippet}
	</PageHeader>

	<Tabs items={tabs} current={currentHref} label="Shoot views" />

	{#if shown.length}
		<ul class="ui-list">
			{#each shown as s (s.id)}
				{@const m = mine(s)}
				<ListRow
					title={s.title}
					meta={`${fmtDay(s.date)}, ${timeWords(s)}${s.place ? `. ${s.place}` : ''}`}
				>
					{#snippet leading()}
						<DateTile date={s.date} />
					{/snippet}
					{#snippet status()}
						<Badge tone={tone(s.kind)}>
							<Icon name={s.kind === 'video' ? 'video' : 'camera'} size={14} />{KIND_WORDS[s.kind]}
						</Badge>
						{#if m?.uploadedAt}
							<Badge tone="ok">You uploaded</Badge>
						{:else if m}
							<Badge tone="info">You have a spot</Badge>
						{:else if isClosed(s, data.today)}
							<Badge>Closed</Badge>
						{:else}
							<Badge>{spotsWords(s)}</Badge>
						{/if}
					{/snippet}
					{#snippet trailing()}
						<Button
							type="button"
							variant={!m && !isClosed(s, data.today) && spotsLeft(s) > 0 ? 'primary' : 'secondary'}
							size="sm"
							aria-label="Details for {s.title}"
							onclick={() => show(s)}
						>
							{!m && !isClosed(s, data.today) && spotsLeft(s) > 0
								? "I'll take it"
								: m && !m.uploadedAt
									? 'Open'
									: 'Details'}
						</Button>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{:else}
		<EmptyState
			title={data.tab === 'mine'
				? 'You have no shoots yet'
				: data.tab === 'past'
					? 'No past shoots yet'
					: 'No shoots posted yet'}
			icon="camera"
		>
			{data.tab === 'mine'
				? 'When you take a spot on a shoot, it shows here until your pictures are up.'
				: 'When a coordinator posts a shoot, you will see it here and in For you.'}
		</EmptyState>
	{/if}
</div>

<Sheet bind:open title={selected?.title ?? 'Shoot'}>
	{#if selected}
		{@const m = mine(selected)}
		{@const closed = isClosed(selected, data.today)}
		<div class="detail stack">
			<p>
				<strong>
					{fmtDay(selected.date)}, {timeWords(selected)}{selected.place
						? `. ${selected.place}`
						: ''}
				</strong>
			</p>
			<p class="chips">
				<Badge tone={tone(selected.kind)}>{KIND_WORDS[selected.kind]}</Badge>
				<Badge>{closed ? 'Closed' : spotsWords(selected)}</Badge>
			</p>

			{#if problem}<Notice bad>{problem}</Notice>{/if}

			{#if briefLines(selected.brief).length}
				<h3>Shot list</h3>
				<ul class="shots">
					{#each briefLines(selected.brief) as line, i (i)}<li>{line}</li>{/each}
				</ul>
			{/if}

			<h3>Who has a spot</h3>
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

			{#if !m && !closed && spotsLeft(selected) > 0}
				<form method="POST" action="?/claim&id={selected.id}" use:enhance={run} class="stack">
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
					{/if}
					<Button type="submit" disabled={busy}>I'll take a spot</Button>
				</form>
			{:else if !m && !closed}
				<p class="quiet">All the spots are taken. Check back: people sometimes give one back.</p>
			{/if}

			{#if m && !m.uploadedAt}
				<form method="POST" action="?/uploaded&id={selected.id}" use:enhance={run} class="stack">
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
					<Button type="submit" disabled={busy}>I've uploaded</Button>
				</form>
				<form method="POST" action="?/unclaim&id={selected.id}" use:enhance={run}>
					<Button type="submit" variant="quiet" disabled={busy}>I can't now</Button>
				</form>
			{:else if m?.uploadedAt}
				<p class="quiet">
					Thank you. You said your pictures are up{m.uploadNote ? `: ${m.uploadNote}` : '.'}
				</p>
			{/if}
		</div>
	{/if}
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Close</Button>
	{/snippet}
</Sheet>

<style>
	.detail h3 {
		margin: 0;
		font-size: 1rem;
	}
	.detail p,
	.detail ul {
		margin: 0;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.shots,
	.who {
		padding-left: 1.25rem;
	}
	.quiet {
		color: var(--ink2);
	}
	.album {
		color: var(--acc);
		font-weight: 600;
	}
</style>
