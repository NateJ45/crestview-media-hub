<script lang="ts">
	// The announcement loop: today's slides as a filmstrip (a frame opens its slide), then one
	// toolbar (counted views and a search) over a table in loop order (countdown first): the
	// slide with its picture, its kind, the dates it shows and its seconds. Moving a slide is a
	// pair of arrow buttons (no drag). A row opens the one sheet, which also holds Remove. A
	// slide past its end date drops off the player by itself and waits under "Ended". Nothing is
	// deleted.
	import { enhance } from '$app/forms';
	import { menuAction } from '#lib/forms/enhance.js';
	import {
		Button,
		Card,
		DataTable,
		EmptyState,
		Field,
		IconButton,
		Sheet,
		Toolbar,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import MediaChoiceSheet from '#lib/components/content/MediaChoiceSheet.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		SLIDE_KINDS,
		dayWords,
		endingWords,
		loopOrder,
		slideLive,
		slidesEndingSoon,
		type Slide
	} from '#lib/prep.js';
	import type { PrepLoopData } from '#lib/prep.js';

	let { data, form }: { data: PrepLoopData; form?: { message?: string } | null } = $props();

	type View = 'live' | 'ahead' | 'ended';
	let view = $state<View>('live');
	let query = $state('');
	const q = $derived(query.trim().toLowerCase());
	const views: { value: View; label: string }[] = [
		{ value: 'live', label: 'On the loop' },
		{ value: 'ahead', label: 'Coming up' },
		{ value: 'ended', label: 'Ended' }
	];
	const ordered = $derived(loopOrder(data.slides));
	const groups = $derived({
		live: ordered.filter((s) => slideLive(s, data.today)),
		ahead: ordered.filter((s) => s.startsOn > data.today),
		ended: ordered.filter((s) => !!s.endsOn && s.endsOn < data.today)
	});
	const rows = $derived(groups[view].filter((s) => !q || s.title.toLowerCase().includes(q)));
	const srcOf = (s: Slide) => data.choices.find((c) => c.ref === `media:${s.media}`)?.src ?? null;
	const kindWords = (s: Slide) => SLIDE_KINDS.find((k) => k.key === s.kind)?.label ?? '';
	const ending = $derived(endingWords(slidesEndingSoon(data.slides, data.today).length));
	const status = $derived(
		`${groups.live.length} on the loop today${ending ? `, ${ending}` : ''}. A slide with people in it needs its release.`
	);

	const columns: Column<Slide>[] = [
		{
			key: 'pos',
			label: 'Order',
			type: 'custom',
			role: 'hide',
			value: (s) => String(groups.live.indexOf(s) + 1 || '')
		},
		{ key: 'title', label: 'Slide', type: 'custom', role: 'primary', value: (s) => s.title },
		{ key: 'kind', label: 'Kind', role: 'secondary', value: (s) => kindWords(s) },
		{
			key: 'dates',
			label: 'Shows',
			role: 'meta',
			value: (s) =>
				s.endsOn
					? `${dayWords(s.startsOn)} to ${dayWords(s.endsOn)}`
					: `From ${dayWords(s.startsOn)}, no end date`
		},
		{
			key: 'secs',
			label: 'On screen',
			role: 'meta',
			value: (s) => `${s.seconds} seconds`
		},
		{ key: 'act', label: 'Actions', type: 'actions' }
	];

	let open = $state(false);
	let busy = $state(false);
	let pickOpen = $state(false);
	let id = $state('');
	let title = $state('');
	let kind = $state('slide');
	let media = $state('');
	let noPeople = $state(false);
	let startsOn = $state('');
	let endsOn = $state('');
	let seconds = $state('10');

	function openNew() {
		id = '';
		title = media = endsOn = '';
		kind = 'slide';
		noPeople = false;
		startsOn = data.today;
		seconds = '10';
		open = true;
	}
	function openEdit(s: Slide) {
		id = s.id;
		title = s.title;
		kind = s.kind;
		media = s.media;
		noPeople = s.noPeople;
		startsOn = s.startsOn;
		endsOn = s.endsOn;
		seconds = String(s.seconds);
		open = true;
	}
	const picked = $derived(data.choices.find((c) => c.ref === `media:${media}`));
	const editing = $derived(data.slides.find((x) => x.id === id));
	const canMove = $derived(view === 'live');
	// The player has no frame, so it opens beside the hub (Button passes these to its link).
	const newTab = { target: '_blank', rel: 'noopener' };
</script>

{#snippet tools()}
	<Button href="/loop" {...newTab} variant="secondary" size="sm" icon="play">
		Open the player
	</Button>
	<Button href="/admin/prep/loop/zip" download variant="secondary" size="sm">
		Download as a ZIP
	</Button>
{/snippet}

<ContentHeader {status} back={{ href: '/my/schedule/next?tab=files', label: 'Files' }}>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={openNew}>Add a slide</Button>
	{/snippet}
</ContentHeader>

<!-- The loop as the booth sees it: today's slides in order as a filmstrip, then the table to
     change them. A slide's picture shows only to people who may open the library. -->
<Card title="On the loop today" figure={groups.live.length || undefined} pad="md">
	{#snippet action()}
		<span class="tools head">{@render tools()}</span>
	{/snippet}
	{#if groups.live.length}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex (a scroll box must be keyboard reachable) -->
		<ol class="strip" aria-label="Slides on the loop today, in order" tabindex="0">
			{#each groups.live as sl, i (sl.id)}
				{@const pic = srcOf(sl)}
				<li class="frame">
					<button type="button" class="open" onclick={() => openEdit(sl)}>
						<span class="pic">
							{#if pic}
								<img src={pic} alt="" loading="lazy" />
							{:else}
								<Icon name={sl.kind === 'slide' ? 'image' : 'video'} size={24} />
							{/if}
							<span class="n">{i + 1}</span>
							<span class="secs">{sl.seconds}s</span>
						</span>
						<span class="ft">{sl.title}</span>
						<span class="fm">
							{kindWords(sl)}{sl.endsOn ? ` · to ${dayWords(sl.endsOn)}` : ''}
						</span>
						<span class="visually-hidden">. Edit this slide.</span>
					</button>
				</li>
			{/each}
		</ol>
	{:else}
		<EmptyState
			variant="line"
			title="Nothing is on the loop today. Add a slide that starts today."
		/>
	{/if}
	<p class="tools foot">{@render tools()}</p>
</Card>
{#if form?.message && !open}<Notice bad>{form.message}</Notice>{/if}

<Toolbar tour="list-tools" label="Filter the slides">
	{#snippet start()}
		<ViewMenu
			options={views.map((v) => ({
				value: v.value,
				label: v.label,
				count: groups[v.value].length
			}))}
			value={view}
			onpick={(v) => (view = v as typeof view)}
		/>
	{/snippet}
	{#snippet search()}
		<Field
			label="Search slides"
			hideLabel
			id="slide-search"
			type="search"
			icon="search"
			placeholder="Search by slide title"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
</Toolbar>

<DataTable
	{columns}
	{rows}
	rowKey={(s) => s.id}
	caption="Announcement loop slides"
	onrowclick={openEdit}
	phoneFacts={3}
	rowmenu={(s) => {
		const at = groups.live.indexOf(s);
		const moves = canMove && !q;
		return [
			[
				moves &&
					at !== 0 && {
						label: 'Move earlier',
						icon: 'arrow-up',
						onselect: () => menuAction('?/move&id=' + s.id + '&dir=up', {})
					},
				moves &&
					at !== groups.live.length - 1 && {
						label: 'Move later',
						icon: 'arrow-down',
						onselect: () => menuAction('?/move&id=' + s.id + '&dir=down', {})
					},
				{ label: 'Edit', icon: 'edit', onselect: () => openEdit(s) }
			]
		];
	}}
>
	{#snippet cell(s, col)}
		{#if col.key === 'pos'}
			<span class="pos">{groups.live.indexOf(s) + 1 || ''}</span>
		{:else if col.key === 'title'}
			{@const src = srcOf(s)}
			<span class="slide">
				<span class="mini">
					{#if src}
						<img {src} alt="" loading="lazy" />
					{:else}
						<Icon name={s.kind === 'slide' ? 'image' : 'video'} size={16} />
					{/if}
				</span>
				<span class="st">{s.title}</span>
			</span>
		{/if}
	{/snippet}
	{#snippet actions(s)}
		<span class="acts">
			{#if canMove && !q}
				{@const at = groups.live.indexOf(s)}
				<form method="POST" action="?/move&id={s.id}&dir=up" use:enhance>
					<IconButton
						type="submit"
						icon="arrow-up"
						label="Move {s.title} earlier"
						disabled={at === 0}
					/>
				</form>
				<form method="POST" action="?/move&id={s.id}&dir=down" use:enhance>
					<IconButton
						type="submit"
						icon="arrow-down"
						label="Move {s.title} later"
						disabled={at === groups.live.length - 1}
					/>
				</form>
			{/if}
			<span class="from-720">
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
			</span>
		</span>
	{/snippet}
	{#snippet empty()}
		{#if q}
			<EmptyState kind="filtered" title="No slide matches" onclear={() => (query = '')}>
				Try fewer words, or look in another view.
			</EmptyState>
		{:else}
			<EmptyState
				title={view === 'ended'
					? 'No slide has ended yet'
					: view === 'ahead'
						? 'Nothing is coming up'
						: 'No slides on the loop'}
				icon="slides"
			>
				{view === 'ended'
					? 'A slide waits here after its end date. Nothing is deleted.'
					: 'Add a slide from the library with the dates it should show. It drops off by itself after its end date.'}
			</EmptyState>
		{/if}
	{/snippet}
</DataTable>

<Sheet bind:open title={id ? 'Edit the slide' : 'Add a slide'}>
	<form
		id="slide-form"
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
		<Field
			label="Title"
			id="slide-title"
			name="title"
			bind:value={title}
			hint="Only the booth sees this."
		/>
		<Field
			label="Kind"
			id="slide-kind"
			name="kind"
			type="select"
			options={SLIDE_KINDS.map((k) => ({ value: k.key, label: k.label }))}
			bind:value={kind}
			hint="A countdown always plays first."
		/>
		<input type="hidden" name="media" value={media} />
		<div class="art">
			{#if picked?.src}<img class="thumb" src={picked.src} alt="" />{/if}
			<span class="artname">
				<span class="lbl">Picture or clip</span>
				{picked ? picked.title : media ? 'A library item' : 'Nothing picked yet'}
			</span>
			<Button type="button" variant="secondary" size="sm" onclick={() => (pickOpen = true)}>
				{media ? 'Change picture or clip' : 'Pick a picture or clip'}
			</Button>
		</div>
		<Field
			type="checkbox"
			label="Nobody is in this picture"
			id="slide-nopeople"
			name="noPeople"
			bind:checked={noPeople}
			hint="Needed only when it has no release on file. A picture with people in it needs its release."
		/>
		<div class="pair">
			<Field label="Starts" id="slide-start" name="startsOn" type="date" bind:value={startsOn} />
			<Field label="Ends" id="slide-end" name="endsOn" type="date" bind:value={endsOn} optional />
		</div>
		<p class="adm-meta under">With no end date a slide keeps going until you remove it.</p>
		<Field
			label="Seconds on screen"
			id="slide-secs"
			name="seconds"
			type="number"
			min="3"
			max="60"
			bind:value={seconds}
			hint="Pictures only. A clip plays to its end."
		/>
	</form>
	{#if editing}
		<form
			method="POST"
			action="?/archive&id={id}"
			class="put-away"
			use:enhance={() =>
				async ({ update }) => {
					open = false;
					await update({ reset: false });
				}}
		>
			<Button type="submit" variant="quiet">Remove this slide</Button>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="slide-form" disabled={busy}>{busy ? 'Saving...' : 'Save'}</Button>
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<MediaChoiceSheet
	bind:open={pickOpen}
	title="Pick a picture or clip"
	items={data.choices}
	value={media ? `media:${media}` : null}
	none="Nothing"
	empty="No pictures in the library yet. Add one in the media library first."
	onpick={(ref) => {
		media = ref ? ref.replace(/^media:/, '') : '';
		pickOpen = false;
	}}
/>

<style>
	/* The two links ride in the card header from 640px and under the strip on a phone, where
	   the header keeps its title and count on one line. */
	.tools.foot {
		display: none;
		justify-content: flex-start;
		margin: var(--s-3) 0 0;
	}
	@media (max-width: 639.98px) {
		.tools.head {
			display: none;
		}
		.tools.foot {
			display: flex;
		}
	}
	.tools {
		display: inline-flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--s-2);
	}
	/* The filmstrip: 16:9 frames in loop order, scrolling sideways inside the card. */
	.strip {
		display: flex;
		gap: var(--s-3);
		margin: 0;
		padding: var(--s-1);
		list-style: none;
		overflow-x: auto;
		scroll-snap-type: x proximity;
	}
	.strip:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	.frame {
		flex: 0 0 clamp(9rem, 22%, 14rem);
		display: grid;
		min-width: 0;
		scroll-snap-align: start;
	}
	.open {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.open:hover .pic {
		box-shadow: 0 0 0 var(--ring-w-2) var(--acc);
	}
	.open:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.pic {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		color: var(--ink3);
		overflow: hidden;
	}
	.pic img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.n,
	.secs {
		position: absolute;
		top: var(--s-1);
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
	}
	.n {
		inset-inline-start: var(--s-1);
	}
	.secs {
		inset-inline-end: var(--s-1);
		font-weight: var(--w-semi);
	}
	.ft {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.fm {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.art {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.thumb {
		display: block;
		width: 5rem;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		border-radius: var(--r-xs);
		box-shadow: var(--ring);
	}
	.artname {
		flex: 1 1 8rem;
		display: grid;
		min-width: 0;
	}
	.lbl {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.under {
		margin: calc(var(--s-2) * -1) 0 0;
	}
	.put-away {
		margin-top: var(--s-4);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	/* The table: the slide with a small frame of its picture, its place in the loop, the moves. */
	.pos {
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
	}
	.slide {
		display: inline-flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.mini {
		flex: none;
		display: grid;
		place-items: center;
		width: 3rem;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-xs);
		background: var(--sf2);
		box-shadow: var(--ring);
		color: var(--ink3);
		overflow: hidden;
	}
	.mini img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.acts {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
	.acts form {
		display: contents;
	}
	.from-720 {
		display: none;
	}
	@media (min-width: 720px) {
		.from-720 {
			display: inline-flex;
			margin-inline-start: var(--s-2);
		}
	}
	/* Two short fields side by side, their boxes on one line (neither carries a hint). */
	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
	}
</style>
