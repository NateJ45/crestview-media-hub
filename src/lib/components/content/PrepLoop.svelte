<script lang="ts">
	// The announcement loop: a list in loop order (countdown first), each slide with its dates and
	// whether it is on the loop today. Moving a slide is a pair of buttons (no drag). A slide past
	// its end date drops off the player by itself and waits under "Ended". Nothing is deleted.
	import { enhance } from '$app/forms';
	import { Button, Card, EmptyState, Field, Sheet } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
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

	let view = $state('live');
	const ordered = $derived(loopOrder(data.slides));
	const groups = $derived({
		live: ordered.filter((s) => slideLive(s, data.today)),
		ahead: ordered.filter((s) => s.startsOn > data.today),
		ended: ordered.filter((s) => !!s.endsOn && s.endsOn < data.today)
	});
	const rows = $derived(groups[view as keyof typeof groups] ?? []);
	const ending = $derived(endingWords(slidesEndingSoon(data.slides, data.today).length));
	const status = $derived(
		`${groups.live.length} on the loop today${ending ? `, ${ending}` : ''}. A slide with people in it needs its release.`
	);

	const columns: Column<Slide>[] = [
		{
			key: 'pos',
			label: 'Order',
			type: 'text',
			value: (s) => String(groups.live.indexOf(s) + 1 || '')
		},
		{ key: 'title', label: 'Slide', type: 'text', role: 'primary', value: (s) => s.title },
		{
			key: 'kind',
			label: 'Kind',
			type: 'text',
			value: (s) => SLIDE_KINDS.find((k) => k.key === s.kind)?.label ?? ''
		},
		{
			key: 'dates',
			label: 'Shows',
			type: 'text',
			value: (s) =>
				`From ${dayWords(s.startsOn)}${s.endsOn ? ` to ${dayWords(s.endsOn)}` : ', no end date'}`
		},
		{ key: 'secs', label: 'Seconds', type: 'text', value: (s) => `${s.seconds}` },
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
	const canMove = $derived(view === 'live');
	// The player has no frame, so it opens beside the hub (Button passes these to its link).
	const newTab = { target: '_blank', rel: 'noopener' };
</script>

{#snippet tools()}
	<Button href="/loop" {...newTab} variant="secondary" size="sm" icon="play">
		Open the player
	</Button>
	<Button href="/admin/prep/loop/zip" download variant="quiet" size="sm">Download as a ZIP</Button>
{/snippet}

<ContentList
	{status}
	{rows}
	{columns}
	rowKey={(s) => s.id}
	caption="Announcement loop slides"
	searchLabel="Search slides"
	searchHint="Slide title"
	searchText={(s) => s.title}
	views={[
		{ value: 'live', label: 'On the loop' },
		{ value: 'ahead', label: 'Coming up' },
		{ value: 'ended', label: 'Ended' }
	]}
	bind:view
	viewLegend="Which slides"
>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={openNew}>Add a slide</Button>
	{/snippet}
	{#snippet before()}
		<!-- The loop as the booth sees it: today's slides in order as a filmstrip, then the table
		     to change them. A slide's picture shows only to people who may open the library. -->
		<Card title="On the loop today" figure={groups.live.length || undefined} pad="md">
			{#snippet action()}
				<span class="tools head">{@render tools()}</span>
			{/snippet}
			{#if groups.live.length}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex (a scroll box must be keyboard reachable) -->
				<ol class="strip" aria-label="Slides on the loop today, in order" tabindex="0">
					{#each groups.live as sl, i (sl.id)}
						{@const pic = data.choices.find((c) => c.ref === `media:${sl.media}`)?.src}
						<li class="frame">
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
								{SLIDE_KINDS.find((k) => k.key === sl.kind)?.label ?? ''}{sl.endsOn
									? ` · to ${dayWords(sl.endsOn)}`
									: ''}
							</span>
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
	{/snippet}
	{#snippet actions(s: Slide)}
		{#if canMove}
			<form method="POST" action="?/move&id={s.id}&dir=up" use:enhance style="display: inline">
				<Button type="submit" variant="quiet" size="sm" aria-label="Move {s.title} earlier">
					Earlier
				</Button>
			</form>
			<form method="POST" action="?/move&id={s.id}&dir=down" use:enhance style="display: inline">
				<Button type="submit" variant="quiet" size="sm" aria-label="Move {s.title} later">
					Later
				</Button>
			</form>
		{/if}
		<Button
			type="button"
			variant="secondary"
			size="sm"
			aria-label="Edit {s.title}"
			onclick={() => openEdit(s)}
		>
			Edit
		</Button>
		<form method="POST" action="?/archive&id={s.id}" use:enhance style="display: inline">
			<Button type="submit" variant="quiet" size="sm" aria-label="Remove {s.title}">Remove</Button>
		</form>
	{/snippet}
	{#snippet empty()}
		<EmptyState title="No slides here" icon="slides">
			Add a slide from the library with the dates it should show. It drops off by itself after its
			end date.
		</EmptyState>
	{/snippet}
</ContentList>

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
			<span>{picked ? picked.title : media ? 'A library item' : 'Nothing picked yet'}</span>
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
		<div class="form-row">
			<Field label="Starts" id="slide-start" name="startsOn" type="date" bind:value={startsOn} />
			<Field
				label="Ends"
				id="slide-end"
				name="endsOn"
				type="date"
				bind:value={endsOn}
				optional
				hint="Leave empty to keep it going."
			/>
		</div>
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
		gap: var(--s-1);
		min-width: 0;
		scroll-snap-align: start;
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
		justify-content: space-between;
		gap: var(--s-2);
	}
</style>
