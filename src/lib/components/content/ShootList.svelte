<script lang="ts">
	// Shoots for leaders: one toolbar (Coming up, Past and Archived as counted views, then a
	// search) over a table with one row per shoot: the day over its time, the title, the place,
	// photo or video, spots, who has a spot and the album. A row opens the one sheet that also
	// posts a new shoot; Archive sits in the row from 720px and at the foot of the sheet, so a
	// phone row is the shoot and nothing else. Nothing is ever deleted.
	import { enhance } from '$app/forms';
	import { untrack, type ComponentProps } from 'svelte';
	import ShotListEditor from '#lib/components/shoots/ShotListEditor.svelte';
	import type { ShootTemplate } from '#lib/shoot-templates.js';
	import { SITUATIONS, cleanSituations, type SituationKey } from '#lib/shot-list.js';
	import {
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		Sheet,
		StatusChip,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		KIND_WORDS,
		MAX_NEEDS,
		addDays,
		isPast,
		spotsWords,
		timeWords,
		type Shoot,
		type ShootKind
	} from '#lib/shoots.js';
	import { dayWords as fmtDay } from '#lib/prep.js';
	import { menuAction } from '#lib/forms/enhance.js';
	import MarkedNames from '#lib/components/minors/MarkedNames.svelte';

	let {
		data,
		form
	}: {
		data: {
			shoots: Shoot[];
			today: string;
			under18: ComponentProps<typeof MarkedNames>['under18'];
			prefill?: string | null;
			/** "Start from a template": the published list, else the built-in ones. */
			templates?: ShootTemplate[];
		};
		form?: { message?: string } | null;
	} = $props();

	type View = 'upcoming' | 'past' | 'archived';
	let view = $state<View>('upcoming');
	let query = $state('');
	const q = $derived(query.trim().toLowerCase());
	const live = $derived(data.shoots.filter((s) => s.status !== 'archived'));
	const groups = $derived({
		upcoming: live.filter((s) => s.status === 'open' && !isPast(s, data.today)),
		past: live.filter((s) => s.status === 'done' || isPast(s, data.today)).reverse(),
		archived: data.shoots.filter((s) => s.status === 'archived')
	});
	const rows = $derived(
		groups[view].filter(
			(s) =>
				!q ||
				`${s.title} ${s.place} ${s.claims.map((c) => c.person).join(' ')}`.toLowerCase().includes(q)
		)
	);
	const views: { value: View; label: string }[] = [
		{ value: 'upcoming', label: 'Coming up' },
		{ value: 'past', label: 'Past' },
		{ value: 'archived', label: 'Archived' }
	];

	const uploads = (s: Shoot) => s.claims.filter((c) => c.uploadedAt).length;
	const needsLink = $derived(
		live.filter((s) => uploads(s) > 0 && !s.albumUrl && s.status !== 'archived').length
	);
	const waiting = $derived(
		live.filter((s) => isPast(s, data.today) && s.claims.some((c) => !c.uploadedAt)).length
	);
	const status = $derived(
		[
			`${groups.upcoming.length} coming up`,
			waiting ? `${waiting} waiting for uploads` : '',
			needsLink ? `${needsLink} without an album link` : ''
		]
			.filter(Boolean)
			.join(', ') + '. Nothing here emails anyone.'
	);

	const kindTone = (k: ShootKind) => (k === 'video' ? 'video' : 'photo');
	const columns: Column<Shoot>[] = [
		{
			key: 'when',
			label: 'When',
			type: 'custom',
			role: 'secondary',
			sortable: true,
			value: (s) => `${s.date} ${s.start}`
		},
		{
			key: 'title',
			label: 'Shoot',
			role: 'primary',
			value: (s) => s.title
		},
		{ key: 'place', label: 'Where', role: 'meta', value: (s) => s.place },
		{
			key: 'kind',
			label: 'Kind',
			type: 'chip',
			role: 'status',
			value: (s) => KIND_WORDS[s.kind],
			tone: (s) => kindTone(s.kind)
		},
		{ key: 'spots', label: 'Spots', type: 'custom', role: 'meta', value: (s) => spotsWords(s) },
		{
			key: 'who',
			label: 'Who has a spot',
			type: 'custom',
			role: 'detail',
			phoneHide: (s) => !s.claims.length,
			value: (s) => s.claims.map((c) => c.person).join(', ')
		},
		{
			key: 'album',
			label: 'Album',
			type: 'custom',
			role: 'detail',
			phoneHide: (s) => !s.albumUrl && !uploads(s),
			value: (s) => (s.albumUrl ? 'Open the album' : uploads(s) ? 'Needs a link' : '')
		},
		{ key: 'act', label: 'Actions', type: 'actions', role: 'hide' }
	];

	let open = $state(false);
	let busy = $state(false);
	let id = $state('');
	let title = $state('');
	let date = $state('');
	let start = $state('');
	let endTime = $state('');
	let place = $state('');
	let kind = $state('both');
	let needs = $state('2');
	let brief = $state('');
	let albumUrl = $state('');
	let uploadBy = $state('');
	let situations = $state<SituationKey[]>([]);
	// Pictures are due the day plus 3 until someone sets the date themselves.
	let uploadTouched = false;
	let template = $state('');

	function openNew() {
		id = '';
		title = date = start = endTime = place = brief = albumUrl = uploadBy = template = '';
		kind = 'both';
		needs = '2';
		situations = [];
		uploadTouched = false;
		open = true;
	}
	$effect(() => {
		if (!id && date && !uploadTouched) uploadBy = addDays(date, 3);
	});
	// "Start from a template" fills the form once; nothing is linked afterwards.
	$effect(() => {
		const t = template && data.templates?.find((x) => x.id === template);
		if (!t) return;
		untrack(() => {
			title = t.name;
			kind = t.kind;
			brief = t.brief;
			situations = [...t.situations];
			template = '';
		});
	});
	const toggleSituation = (k: SituationKey) =>
		(situations = situations.includes(k)
			? situations.filter((x) => x !== k)
			: cleanSituations([...situations, k]));
	// A chat message's "Add to the shoot board": the New shoot sheet opens with its words as the
	// brief (server/chat-prefill.ts); the save is the same action and checks as a typed one.
	let prefilled = false;
	$effect(() => {
		const words = data.prefill;
		if (prefilled || !words) return;
		prefilled = true;
		untrack(() => {
			openNew();
			brief = words;
		});
	});
	function openEdit(s: Shoot) {
		id = s.id;
		title = s.title;
		date = s.date;
		start = s.start;
		endTime = s.endTime ?? '';
		place = s.place;
		kind = s.kind;
		needs = String(s.needs);
		brief = s.brief;
		albumUrl = s.albumUrl ?? '';
		uploadBy = s.uploadBy ?? '';
		uploadTouched = true;
		situations = [...s.situations];
		open = true;
	}
	const editing = $derived(data.shoots.find((s) => s.id === id));
	const kinds = (Object.keys(KIND_WORDS) as ShootKind[]).map((k) => ({
		value: k,
		label: KIND_WORDS[k]
	}));
</script>

<ContentHeader {status}>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={openNew}>Post a shoot</Button>
	{/snippet}
</ContentHeader>

{#if form?.message && !open}<Notice bad>{form.message}</Notice>{/if}

<Toolbar tour="list-tools" label="Filter the shoots">
	{#snippet start()}
		<ChipRow label="Which shoots">
			{#each views as v (v.value)}
				<Chip
					label={v.label}
					count={groups[v.value].length}
					selected={view === v.value}
					onclick={() => (view = v.value)}
				/>
			{/each}
		</ChipRow>
	{/snippet}
	{#snippet search()}
		<Field
			label="Search shoots"
			hideLabel
			id="shoot-search"
			type="search"
			icon="search"
			placeholder="Search by title, place or name"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
</Toolbar>

<DataTable
	{columns}
	{rows}
	rowKey={(s) => s.id}
	caption="Creative team shoots"
	onrowclick={openEdit}
	phoneFacts={3}
	rowmenu={(s) => [
		[
			{ label: 'Edit', icon: 'edit', onselect: () => openEdit(s) },
			!!s.albumUrl && { label: 'Open the album', icon: 'external', href: s.albumUrl, newTab: true },
			{
				label: s.status === 'archived' ? 'Bring back' : 'Archive',
				icon: 'archive',
				onselect: () =>
					menuAction(`?/status&id=${s.id}&to=${s.status === 'archived' ? 'open' : 'archived'}`, {})
			}
		]
	]}
>
	{#snippet cell(s, col)}
		{#if col.key === 'when'}
			<span class="when">
				<span class="day">{fmtDay(s.date)}</span>
				<span class="time">{timeWords(s)}</span>
			</span>
		{:else if col.key === 'spots'}
			<span class="nw">{spotsWords(s)}</span>
		{:else if col.key === 'who'}
			{#if s.claims.length}
				<MarkedNames
					under18={data.under18}
					people={s.claims.map((c) => ({
						name: c.person,
						note: `(${c.job})${c.uploadedAt ? ', uploaded' : ''}`
					}))}
				/>
			{/if}
		{:else if col.key === 'album'}
			{#if s.albumUrl}
				<a class="album" href={s.albumUrl} target="_blank" rel="noopener noreferrer">
					Open the album<span class="visually-hidden"> (opens a new tab)</span>
				</a>
			{:else if uploads(s)}
				<StatusChip label="Needs a link" tone="info" />
			{/if}
		{/if}
	{/snippet}
	{#snippet actions(s)}
		<Button
			type="button"
			variant="secondary"
			size="sm"
			icon="edit"
			aria-label="Edit {s.title}"
			onclick={() => openEdit(s)}
		>
			Edit
		</Button>
		<form
			method="POST"
			action="?/status&id={s.id}&to={s.status === 'archived' ? 'open' : 'archived'}"
			use:enhance
			style="display: inline"
		>
			<Button
				type="submit"
				variant="quiet"
				size="sm"
				aria-label="{s.status === 'archived' ? 'Bring back' : 'Archive'} {s.title}"
			>
				{s.status === 'archived' ? 'Bring back' : 'Archive'}
			</Button>
		</form>
	{/snippet}
	{#snippet empty()}
		{#if q}
			<EmptyState kind="filtered" title="No shoot matches" onclear={() => (query = '')}>
				Try fewer words, or look in another view.
			</EmptyState>
		{:else}
			<EmptyState
				title={view === 'archived'
					? 'Nothing is archived'
					: view === 'past'
						? 'No past shoots yet'
						: 'No shoots coming up'}
				icon="camera"
			>
				{view === 'archived'
					? 'An archived shoot waits here until you bring it back.'
					: 'Post a shoot and the Creative team sees it on their Shoots page and in For you.'}
			</EmptyState>
		{/if}
	{/snippet}
</DataTable>

<Sheet bind:open title={id ? 'Edit the shoot' : 'Post a shoot'}>
	<form
		id="shoot-form"
		method="POST"
		action={id ? `?/save&id=${id}` : '?/save'}
		class="stack"
		use:enhance={() => {
			busy = true;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') open = false;
				busy = false;
			};
		}}
	>
		{#if form?.message && open}<Notice bad>{form.message}</Notice>{/if}
		{#if !id && data.templates?.length}
			<Field
				label="Start from a template"
				id="shoot-template"
				type="select"
				optional
				options={[
					{ value: '', label: 'Pick one (or start empty)' },
					...data.templates.map((t) => ({ value: t.id, label: t.name }))
				]}
				bind:value={template}
				hint="Fills the title, photo or video, the shot list and the tricky bits. You can change all of it."
			/>
		{/if}
		<Field
			label="What is it?"
			id="shoot-title"
			name="title"
			bind:value={title}
			placeholder="Like: Advent concert"
		/>
		<div class="times">
			<Field label="Day" id="shoot-date" name="date" type="date" bind:value={date} />
			<Field label="Starts" id="shoot-start" name="start" type="time" bind:value={start} />
			<Field label="Ends" id="shoot-end" name="endTime" type="time" optional bind:value={endTime} />
		</div>
		<Field
			label="Where"
			id="shoot-place"
			name="place"
			bind:value={place}
			placeholder="Like: Sanctuary"
		/>
		<div class="pair">
			<Field
				label="Photo, video or both"
				id="shoot-kind"
				name="kind"
				type="select"
				options={kinds}
				bind:value={kind}
			/>
			<Field
				label="People needed"
				id="shoot-needs"
				name="needs"
				type="number"
				min="1"
				max={MAX_NEEDS}
				bind:value={needs}
			/>
		</div>
		<div class="tricky" role="group" aria-labelledby="shoot-tricky">
			<span class="lbl" id="shoot-tricky">Tricky bits</span>
			<ChipRow label="Tricky bits" wrap>
				{#each SITUATIONS as sit (sit.key)}
					<Chip
						label={sit.label}
						selected={situations.includes(sit.key)}
						onclick={() => toggleSituation(sit.key)}
					/>
				{/each}
			</ChipRow>
			<input type="hidden" name="situations" value={situations.join(',')} />
			<p class="hint">The field card has a how-to for each one, and the shoot sheet links to it.</p>
		</div>
		<ShotListEditor bind:value={brief} name="brief" id="shoot-brief" label="Shot list" />
		<Field
			label="Pictures up by"
			id="shoot-upload"
			name="uploadBy"
			type="date"
			optional
			bind:value={uploadBy}
			onchange={() => (uploadTouched = true)}
			hint="Suggested: three days after the shoot."
		/>
		<Field
			label="Album link"
			id="shoot-album"
			name="albumUrl"
			type="url"
			optional
			bind:value={albumUrl}
			hint="Where the pictures go. A volunteer can add it when they say they uploaded."
		/>
	</form>
	{#if id}
		<form
			method="POST"
			action="?/status&id={id}&to={editing?.status === 'archived' ? 'open' : 'archived'}"
			class="put-away"
			use:enhance={() =>
				async ({ update }) => {
					open = false;
					await update({ reset: false });
				}}
		>
			<Button type="submit" variant="quiet">
				{editing?.status === 'archived' ? 'Bring this shoot back' : 'Archive this shoot'}
			</Button>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="shoot-form" disabled={busy}>
			{busy ? 'Saving...' : id ? 'Save changes' : 'Post the shoot'}
		</Button>
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<style>
	.when {
		display: grid;
		white-space: nowrap;
	}
	.time {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.nw,
	.album {
		white-space: nowrap;
	}
	/* The day and its two times share a row; on a phone the day takes the first line. */
	.times {
		display: grid;
		grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
	}
	.tricky {
		display: grid;
		gap: var(--s-2);
	}
	.tricky .lbl {
		font-weight: var(--w-semi);
	}
	.tricky .hint {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.put-away {
		margin-top: var(--s-4);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	@media (max-width: 719.98px) {
		/* The phone row's one muted line: the day and its time side by side. */
		.when {
			display: inline;
		}
		.time {
			font-size: inherit;
		}
	}
	@media (max-width: 479.98px) {
		.times {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
		.times > :global(:first-child) {
			grid-column: 1 / -1;
		}
	}
	/* Two short fields side by side, their boxes on one line (neither carries a hint). */
	.pair {
		display: grid;
		/* The kind's longest choice ("Photo and video") needs more room than a small number. */
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: var(--s-3);
		align-items: start;
	}
</style>
