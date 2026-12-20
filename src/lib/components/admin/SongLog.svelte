<script lang="ts">
	// The song use log and its report (docs/REFERENCE.md "Licensing"): a range, the counts per song, a CSV
	// for the CCLI reporting site, songs the orders of worship name that are not logged yet, and
	// the uses themselves. A streamed song whose streaming cover is "not checked" gets a calm
	// note, never a warning colour, with a button per song that opens it. A use can be removed
	// on a phone too. Nothing here holds lyrics.
	import { inTimeOrder } from '#lib/service-sort.js';
	import { serviceName } from '#lib/catalog.js';
	import type { Snippet } from 'svelte';
	import { fade } from 'svelte/transition';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { toast } from '#lib/toast.svelte.js';
	import { showFirstProblem } from '#lib/forms/first-problem.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		Button,
		Card,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		SectionHeader,
		Sheet,
		StatusChip,
		Toolbar,
		type Column
	} from '#lib/components/ui/index.js';
	import {
		COVERED,
		SERVICES,
		SONG_LIMITS,
		coveredWords,
		sourceWords,
		type Covered,
		type Song,
		type SongLine,
		type SongProblems,
		type SongReport,
		type SongSource,
		type SongUse
	} from '#lib/licensing.js';
	import { fitFrame } from '#lib/fit-frame.js';
	import { menuAction, postAction } from '#lib/forms/enhance.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { prefersReducedMotion } from '#lib/motion.js';

	type Use = SongUse & { title: string };
	type Suggestion = {
		title: string;
		date: string;
		service: string;
		source: SongSource;
		heading: string;
	};

	let {
		today,
		from,
		to,
		songs,
		archived,
		report,
		uses,
		suggestions,
		message = null,
		heading,
		lead
	}: {
		today: string;
		from: string;
		to: string;
		songs: Song[];
		archived: Song[];
		report: SongReport;
		uses: Use[];
		suggestions: Suggestion[];
		message?: string | null;
		/** The page title when this is one view of Reports (reports/SongsView.svelte). */
		heading?: string;
		/** The Reports "Show" menu, drawn first in the toolbar. */
		lead?: Snippet;
	} = $props();

	const day = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric',
			timeZone: 'UTC'
		});

	/** The Sunday on or before today, for the form's starting date. */
	function lastSunday(iso: string): string {
		const d = new Date(`${iso}T00:00:00Z`);
		d.setUTCDate(d.getUTCDate() - d.getUTCDay());
		return d.toISOString().slice(0, 10);
	}

	// ---- the log form
	let logOpen = $state(false);
	let title = $state('');
	let writers = $state('');
	let ccli = $state('');
	let covered = $state<string>('unchecked');
	let date = $state('');
	let service = $state<string>('Traditional');
	let streamed = $state(false);
	let recorded = $state(false);
	let problems = $state<SongProblems>({});
	let formMessage = $state('');
	let busy = $state(false);

	function openLog() {
		title = writers = ccli = '';
		covered = 'unchecked';
		date = lastSunday(today);
		service = 'Traditional';
		streamed = recorded = false;
		problems = {};
		formMessage = '';
		logOpen = true;
	}

	// Typing a title already on the list fills what is known about that song.
	function fromList() {
		const known = songs.find((s) => s.title.toLowerCase() === title.trim().toLowerCase());
		if (!known) return;
		writers ||= known.writers;
		ccli ||= known.ccli;
		covered = known.covered;
	}

	// ---- the song form
	let editOpen = $state(false);
	let editing = $state<Song | null>(null);
	let eTitle = $state('');
	let eWriters = $state('');
	let eCcli = $state('');
	let eCovered = $state<string>('unchecked');
	let eProblems = $state<SongProblems>({});
	let eBusy = $state(false);

	function edit(song: Song) {
		editing = song;
		eTitle = song.title;
		eWriters = song.writers;
		eCcli = song.ccli;
		eCovered = song.covered;
		eProblems = {};
		editOpen = true;
	}

	let saved = $state('');
	const coveredOptions = COVERED.map((c) => ({ value: c, label: coveredWords(c as Covered) }));
	const serviceOptions = inTimeOrder(SERVICES).map((s) => ({ value: s, label: serviceName(s) }));

	const lineColumns: Column<SongLine>[] = [
		{
			key: 'title',
			label: 'Song',
			value: (l) => l.song.title,
			sortable: true,
			role: 'primary',
			minWidth: '12rem'
		},
		{ key: 'ccli', label: 'CCLI number', value: (l) => l.song.ccli, role: 'secondary' },
		{ key: 'times', label: 'Times sung', type: 'number', sortable: true, role: 'status' },
		{
			key: 'shared',
			label: 'Shared',
			value: (l) => sharedWords(l),
			role: 'meta'
		},
		{ key: 'last', label: 'Last sung', type: 'date', role: 'meta', minWidth: '8rem' },
		{ key: 'cover', label: 'Streaming cover', type: 'custom', role: 'meta', minWidth: '11rem' },
		{ key: 'act', label: 'Edit', type: 'actions', role: 'hide' }
	];

	/** Streamed and recorded counts as one cell: "3 streamed, 1 recorded". */
	const sharedWords = (l: SongLine) =>
		[l.streamed ? `${l.streamed} streamed` : '', l.recorded ? `${l.recorded} recorded` : '']
			.filter(Boolean)
			.join(', ');

	const useColumns: Column<Use>[] = [
		{
			key: 'date',
			label: 'Date',
			type: 'date',
			sortable: true,
			role: 'secondary',
			minWidth: '8rem'
		},
		{ key: 'service', label: 'Service', role: 'meta' },
		{ key: 'title', label: 'Song', role: 'primary', minWidth: '12rem' },
		{
			key: 'shared',
			label: 'Shared',
			value: (u) =>
				[u.streamed ? 'Streamed' : '', u.recorded ? 'Recorded' : ''].filter(Boolean).join(', ') ||
				'In the room only',
			role: 'detail'
		},
		{
			key: 'source',
			label: 'Where it came from',
			value: (u) => sourceWords(u.source),
			role: 'hide'
		},
		{ key: 'act', label: 'Remove', type: 'actions' }
	];

	const status = $derived(
		report.lines.length
			? `${report.lines.length} ${report.lines.length === 1 ? 'song' : 'songs'} across ${report.services} ${report.services === 1 ? 'service' : 'services'}, ${day(from)} to ${day(to)}.`
			: `No songs logged between ${day(from)} and ${day(to)}.`
	);
	const monthsAgo = (n: number) => {
		const d = new Date(`${today}T00:00:00Z`);
		d.setUTCMonth(d.getUTCMonth() - n);
		return d.toISOString().slice(0, 10);
	};
	const presets = $derived([
		{ label: 'Last 3 months', from: monthsAgo(3), to: today },
		{ label: 'Last 6 months', from: monthsAgo(6), to: today },
		{ label: 'Last 12 months', from: monthsAgo(12), to: today },
		{ label: 'This year', from: `${today.slice(0, 4)}-01-01`, to: today }
	]);
	const onPreset = (p: { from: string; to: string }) => p.from === from && p.to === to;
	const isCustom = $derived(!presets.some(onPreset));
	let customOpen = $state(false);
	const csvHref = $derived(`/admin/songs/csv?from=${from}&to=${to}`);
	/** Remove is one tap, so the toast offers the entry back. */
	const offerBack = (id: string, title: string) =>
		toast.show({
			message: `Removed ${title}.`,
			undo: () => postAction('?/restoreUse', { id })
		});
	const removing =
		(id: string, title: string): SubmitFunction =>
		() =>
		async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'success') offerBack(id, title);
		};
</script>

<ContentHeader {status} title={heading}>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={openLog}>Log a song</Button>
		<Button href={csvHref} variant="secondary" icon="list" data-sveltekit-reload>
			Download for CCLI
		</Button>
	{/snippet}
</ContentHeader>
{#if lead}<div class="cluster">{@render lead()}</div>{/if}

{#if saved || message}<Notice>{saved || message}</Notice>{/if}

{#if report.unchecked.length}
	<p class="flag" in:fade={{ duration: prefersReducedMotion() ? 0 : 160 }}>
		<StatusChip label="Not checked" />
		<span class="words">
			{report.unchecked.length === 1 ? 'One song was' : `${report.unchecked.length} songs were`}
			streamed or recorded without its streaming cover being checked. {report.unchecked.length === 1
				? 'Open it'
				: 'Open each'} and say yes or no.
		</span>
		<span class="todo">
			{#each report.unchecked as u (u.id)}
				<Button type="button" size="sm" variant="secondary" icon="edit" onclick={() => edit(u)}>
					{u.title}
				</Button>
			{/each}
		</span>
	</p>
{/if}

{#if suggestions.length}
	<Card label="From the orders of worship">
		<SectionHeader
			title="In the orders of worship, not logged yet"
			lede="Songs the planner's order names. Say how each was shared, then add it. Nothing is added by itself."
		/>
		<ul class="sugg">
			{#each suggestions as s (`${s.date}|${s.service}|${s.title}`)}
				<li>
					<form method="post" action="?show=songs&/suggest" use:enhance>
						<input type="hidden" name="title" value={s.title} />
						<input type="hidden" name="date" value={s.date} />
						<input type="hidden" name="service" value={s.service} />
						<span class="what">
							<strong>{s.title}</strong>
							<span class="meta">{day(s.date)}, {serviceName(s.service)}</span>
						</span>
						<span class="flags">
							<Field
								type="checkbox"
								name="streamed"
								label="Streamed"
								id="sg-s-{s.date}-{s.service}-{s.title}"
							/>
							<Field
								type="checkbox"
								name="recorded"
								label="Recorded"
								id="sg-r-{s.date}-{s.service}-{s.title}"
							/>
						</span>
						<Button type="submit" size="sm" variant="secondary" icon="plus">Add to log</Button>
					</form>
				</li>
			{/each}
		</ul>
	</Card>
{/if}

<DataTable
	columns={lineColumns}
	rows={report.lines}
	rowKey={(l) => l.song.id}
	caption="Songs sung between {from} and {to}"
	onrowclick={(l) => edit(l.song)}
	rowmenu={(l) => [[{ label: 'Edit', icon: 'edit', onselect: () => edit(l.song) }]]}
>
	{#snippet toolbar()}
		<Toolbar label="Choose the dates">
			{#snippet start()}
				<ChipRow label="Quick ranges">
					{#each presets as p (p.label)}
						<Chip
							label={p.label}
							selected={onPreset(p)}
							href="?show=songs&from={p.from}&to={p.to}"
							replace
						/>
					{/each}
					<Chip
						label="Custom range"
						selected={isCustom}
						onclick={() => (customOpen = !customOpen)}
					/>
				</ChipRow>
			{/snippet}
			{#snippet trail()}
				{#if customOpen || isCustom}
					<form class="range" method="get">
						<input type="hidden" name="show" value="songs" />
						<Field label="From" id="songs-from" name="from" type="date" hideLabel value={from} />
						<Field label="To" id="songs-to" name="to" type="date" hideLabel value={to} />
						<Button type="submit" variant="secondary">Show</Button>
					</form>
				{/if}
			{/snippet}
		</Toolbar>
	{/snippet}
	{#snippet cell(l, col)}
		{#if col.key === 'cover'}
			<StatusChip
				label={coveredWords(l.song.covered)}
				tone={l.song.covered === 'yes' ? 'ok' : l.song.covered === 'no' ? 'warn' : 'neutral'}
			/>
		{/if}
	{/snippet}
	{#snippet actions(l)}
		<Button
			type="button"
			size="sm"
			variant="secondary"
			icon="edit"
			aria-label="Edit {l.song.title}"
			onclick={() => edit(l.song)}
		>
			Edit
		</Button>
	{/snippet}
	{#snippet empty()}
		<div class="fill" use:fitFrame data-tour="song-log">
			<EmptyState art="music" icon="list" title="No songs in this range">
				Log a song, or add one from the orders of worship. The CCLI file is made from what is here.
				{#snippet action()}
					<Button type="button" icon="plus" onclick={openLog}>Log a song</Button>
				{/snippet}
			</EmptyState>
		</div>
	{/snippet}
</DataTable>

{#if uses.length}
	<Card tour="song-log" label="Every use in this range">
		<SectionHeader
			title="Every use in this range"
			lede="Newest first. Remove a mistake; the song stays."
		/>
		<DataTable
			columns={useColumns}
			rows={uses}
			rowKey={(u) => u.id}
			caption="Songs logged between {from} and {to}"
			sticky={false}
			rowmenu={(u) => [
				[
					{
						label: 'Remove',
						icon: 'trash',
						danger: true,
						onselect: async () => {
							await menuAction('?/removeUse', { id: u.id });
							offerBack(u.id, u.title);
						}
					}
				]
			]}
		>
			{#snippet actions(u)}
				<form method="post" action="?show=songs&/removeUse" use:enhance={removing(u.id, u.title)}>
					<input type="hidden" name="id" value={u.id} />
					<Button
						type="submit"
						size="sm"
						variant="quiet"
						aria-label="Remove {u.title} on {day(u.date)}"
					>
						Remove
					</Button>
				</form>
			{/snippet}
		</DataTable>
		<p class="csv">
			<a href="/admin/songs/csv?from={from}&to={to}&rows=uses" data-sveltekit-reload>
				Download every use as a CSV
			</a>
		</p>
	</Card>
{/if}

{#if archived.length}
	<details class="arch">
		<summary>Archived songs ({archived.length})</summary>
		<ul>
			{#each archived as s (s.id)}
				<li
					use:contextMenu={() => ({
						label: s.title,
						groups: [
							[
								{
									label: 'Bring back',
									icon: 'history',
									onselect: () => menuAction('?/unarchiveSong', { id: s.id })
								}
							]
						]
					})}
				>
					<span>{s.title}</span>
					<form method="post" action="?show=songs&/unarchiveSong" use:enhance>
						<input type="hidden" name="id" value={s.id} />
						<Button type="submit" size="sm" variant="secondary">Bring back</Button>
					</form>
				</li>
			{/each}
		</ul>
	</details>
{/if}

<Sheet bind:open={logOpen} title="Log a song" side="right">
	<form
		method="post"
		action="?show=songs&/log"
		novalidate
		use:enhance={() => {
			busy = true;
			return async ({ result, update, formElement }) => {
				busy = false;
				if (result.type === 'failure') {
					problems = (result.data?.problems ?? {}) as SongProblems;
					formMessage = String(result.data?.message ?? '');
					await showFirstProblem(formElement);
					return;
				}
				await update({ reset: false });
				if (result.type === 'success') {
					logOpen = false;
					saved = String(result.data?.message ?? 'Logged.');
				}
			};
		}}
	>
		<Field
			label="Song title"
			id="song-title"
			name="title"
			list="song-titles"
			maxlength={SONG_LIMITS.title}
			hint="The title as printed. Never the words of the song."
			error={problems.title}
			bind:value={title}
			onchange={fromList}
		/>
		<datalist id="song-titles">
			{#each songs as s (s.id)}<option value={s.title}></option>{/each}
		</datalist>
		<div class="two">
			<Field label="Date" id="song-date" name="date" type="date" bind:value={date} />
			<Field
				label="Service"
				id="song-service"
				name="service"
				type="select"
				options={serviceOptions}
				bind:value={service}
			/>
		</div>
		<div class="flags">
			<Field
				type="checkbox"
				name="streamed"
				id="song-streamed"
				label="Streamed"
				bind:checked={streamed}
			/>
			<Field
				type="checkbox"
				name="recorded"
				id="song-recorded"
				label="Recorded"
				bind:checked={recorded}
			/>
		</div>
		<Field
			label="Writers"
			id="song-writers"
			name="writers"
			maxlength={SONG_LIMITS.writers}
			hint="As given on the song's page. Leave empty if you do not know."
			error={problems.writers}
			bind:value={writers}
		/>
		<div class="two">
			<Field
				label="CCLI song number"
				id="song-ccli"
				name="ccli"
				inputmode="numeric"
				maxlength={SONG_LIMITS.ccli}
				error={problems.ccli}
				bind:value={ccli}
			/>
			<Field
				label="Covered for streaming?"
				id="song-covered"
				name="covered"
				type="select"
				options={coveredOptions}
				error={problems.covered}
				bind:value={covered}
			/>
		</div>
		{#if formMessage}<p class="err" role="alert">{formMessage}</p>{/if}
		<Button type="submit" size="lg" full {busy}>Add to the log</Button>
	</form>
</Sheet>

<Sheet bind:open={editOpen} title={editing ? `Edit ${editing.title}` : 'Edit song'} side="right">
	<form
		method="post"
		action="?show=songs&/saveSong"
		novalidate
		use:enhance={() => {
			eBusy = true;
			return async ({ result, update, formElement }) => {
				eBusy = false;
				if (result.type === 'failure') {
					eProblems = (result.data?.problems ?? {}) as SongProblems;
					await showFirstProblem(formElement);
					return;
				}
				await update({ reset: false });
				if (result.type === 'success') {
					editOpen = false;
					saved = String(result.data?.message ?? 'Saved.');
				}
			};
		}}
	>
		<input type="hidden" name="id" value={editing?.id ?? ''} />
		<Field
			label="Song title"
			id="e-title"
			name="title"
			maxlength={SONG_LIMITS.title}
			error={eProblems.title}
			bind:value={eTitle}
		/>
		<Field
			label="Writers"
			id="e-writers"
			name="writers"
			maxlength={SONG_LIMITS.writers}
			error={eProblems.writers}
			bind:value={eWriters}
		/>
		<div class="two">
			<Field
				label="CCLI song number"
				id="e-ccli"
				name="ccli"
				inputmode="numeric"
				maxlength={SONG_LIMITS.ccli}
				error={eProblems.ccli}
				bind:value={eCcli}
			/>
			<Field
				label="Covered for streaming?"
				id="e-covered"
				name="covered"
				type="select"
				options={coveredOptions}
				error={eProblems.covered}
				bind:value={eCovered}
			/>
		</div>
		<Button type="submit" size="lg" full busy={eBusy}>Save changes</Button>
	</form>
	{#if editing}
		<form
			method="post"
			action="?show=songs&/archiveSong"
			use:enhance={() =>
				async ({ update }) => {
					await update();
					editOpen = false;
				}}
		>
			<input type="hidden" name="id" value={editing.id} />
			<Button type="submit" variant="quiet" full>Archive this song</Button>
		</form>
	{/if}
</Sheet>

<style>
	.range {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: var(--s-2);
	}
	.fill {
		display: grid;
		place-content: center;
		padding: var(--s-6) var(--s-4);
	}
	@media (min-width: 1024px) {
		.fill {
			min-height: var(--fit-h, auto);
		}
	}
	.flag {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--ink);
		font-size: var(--t-base);
		overflow-wrap: anywhere;
	}
	.flag .words {
		flex: 1 1 18rem;
		min-width: 0;
	}
	.todo {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.sugg {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.sugg form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.what {
		display: flex;
		flex-direction: column;
		flex: 1 1 12rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.flags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4);
	}
	.csv {
		margin: var(--s-3) 0 0;
		font-size: var(--t-sm);
	}
	.arch {
		font-size: var(--t-base);
	}
	.arch summary {
		cursor: pointer;
		min-height: var(--btn-h-sm);
		display: flex;
		align-items: center;
	}
	.arch ul {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.arch li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		overflow-wrap: anywhere;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.range,
	.sugg form {
		flex-direction: row;
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		gap: var(--s-3);
	}
	.err {
		margin: 0;
		color: var(--ink);
		font-weight: var(--w-semi);
	}
</style>
