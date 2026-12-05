<script lang="ts">
	// Shoots as a list template: one row per shoot (day, title and place, photo or video, spots,
	// who has a spot, upload state, album link). "Post a shoot" and "Edit" open one sheet.
	// Archive and "Mark done" are buttons in the row; nothing is ever deleted.
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { Button, EmptyState, Field, Sheet } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		KIND_WORDS,
		MAX_NEEDS,
		isPast,
		spotsWords,
		timeWords,
		type Shoot,
		type ShootKind
	} from '#lib/shoots.js';
	import { fmtDay } from '../format.js';
	import MarkedNames from '#lib/components/minors/MarkedNames.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let view = $state('upcoming');
	const live = $derived(data.shoots.filter((s) => s.status !== 'archived'));
	const groups = $derived({
		upcoming: live.filter((s) => s.status === 'open' && !isPast(s, data.today)),
		past: live.filter((s) => s.status === 'done' || isPast(s, data.today)).reverse(),
		archived: data.shoots.filter((s) => s.status === 'archived')
	});
	const rows = $derived(groups[view as keyof typeof groups] ?? []);

	const uploads = (s: Shoot) => s.claims.filter((c) => c.uploadedAt).length;
	const needsLink = $derived(
		live.filter((s) => uploads(s) > 0 && !s.albumUrl && s.status !== 'archived').length
	);
	const waiting = $derived(
		live.filter((s) => isPast(s, data.today) && s.claims.some((c) => !c.uploadedAt)).length
	);
	const status = $derived(
		`${groups.upcoming.length} coming up, ${waiting} waiting for uploads, ${needsLink} without an album link. Nothing here emails anyone.`
	);

	const kindTone = (k: ShootKind) => (k === 'video' ? 'video' : 'photo');
	const columns: Column<Shoot>[] = [
		{
			key: 'when',
			label: 'When',
			type: 'text',
			sortable: true,
			value: (s) => `${fmtDay(s.date)}, ${timeWords(s)}`
		},
		{
			key: 'title',
			label: 'Shoot',
			type: 'text',
			role: 'primary',
			value: (s) => (s.place ? `${s.title}, ${s.place}` : s.title)
		},
		{
			key: 'kind',
			label: 'Kind',
			type: 'chip',
			value: (s) => KIND_WORDS[s.kind],
			tone: (s) => kindTone(s.kind)
		},
		{ key: 'spots', label: 'Spots', type: 'text', value: (s) => spotsWords(s) },
		{
			key: 'who',
			label: 'Who has a spot',
			type: 'custom',
			value: (s) =>
				s.claims.length
					? s.claims
							.map((c) => `${c.person} (${c.job})${c.uploadedAt ? ', uploaded' : ''}`)
							.join('; ')
					: 'Nobody yet'
		},
		{
			key: 'album',
			label: 'Album',
			type: 'text',
			value: (s) => (s.albumUrl ? 'Link added' : uploads(s) ? 'Needs a link' : 'None yet')
		},
		{ key: 'act', label: 'Actions', type: 'actions' }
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

	function openNew() {
		id = '';
		title = date = start = endTime = place = brief = albumUrl = '';
		kind = 'both';
		needs = '2';
		open = true;
	}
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
		open = true;
	}
	const kinds = (Object.keys(KIND_WORDS) as ShootKind[]).map((k) => ({
		value: k,
		label: KIND_WORDS[k]
	}));
</script>

<ContentList
	{status}
	{rows}
	{columns}
	rowKey={(s) => s.id}
	caption="Creative team shoots"
	searchLabel="Search shoots"
	searchHint="Title, place or a name"
	searchText={(s) => `${s.title} ${s.place} ${s.claims.map((c) => c.person).join(' ')}`}
	views={[
		{ value: 'upcoming', label: 'Coming up' },
		{ value: 'past', label: 'Past' },
		{ value: 'archived', label: 'Archived' }
	]}
	bind:view
	viewLegend="Which shoots"
>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={openNew}>Post a shoot</Button>
	{/snippet}
	{#snippet cell(s: Shoot)}
		{#if s.claims.length}
			<MarkedNames
				under18={data.under18}
				people={s.claims.map((c) => ({
					name: c.person,
					note: `(${c.job})${c.uploadedAt ? ', uploaded' : ''}`
				}))}
			/>
		{:else}
			Nobody yet
		{/if}
	{/snippet}
	{#snippet actions(s: Shoot)}
		<Button
			type="button"
			variant="secondary"
			size="sm"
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
	{/snippet}
</ContentList>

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
		{#if form?.message}<Notice bad>{form.message}</Notice>{/if}
		<Field
			label="What is it?"
			id="shoot-title"
			name="title"
			bind:value={title}
			hint="Like: Advent concert"
		/>
		<div class="form-row">
			<Field label="Day" id="shoot-date" name="date" type="date" bind:value={date} />
			<Field label="Starts" id="shoot-start" name="start" type="time" bind:value={start} />
		</div>
		<div class="form-row">
			<Field
				label="Ends (optional)"
				id="shoot-end"
				name="endTime"
				type="time"
				bind:value={endTime}
			/>
			<Field
				label="Where"
				id="shoot-place"
				name="place"
				bind:value={place}
				hint="Like: Sanctuary"
			/>
		</div>
		<div class="form-row">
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
		<Field
			label="Shot list"
			id="shoot-brief"
			name="brief"
			type="textarea"
			rows={6}
			bind:value={brief}
			hint="One shot or note per line. Volunteers see it as a checklist."
		/>
		<Field
			label="Album link (optional)"
			id="shoot-album"
			name="albumUrl"
			type="url"
			bind:value={albumUrl}
			hint="Where the pictures go. A volunteer can add it when they say they uploaded."
		/>
	</form>
	{#snippet footer()}
		<Button type="submit" form="shoot-form" disabled={busy}>
			{busy ? 'Saving...' : id ? 'Save changes' : 'Post the shoot'}
		</Button>
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
	{/snippet}
</Sheet>
