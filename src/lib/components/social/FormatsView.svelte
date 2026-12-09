<script lang="ts">
	// The format library (docs/REFERENCE.md "Social desk"): one card per format, a drawn example beside its
	// name, the board kind it fits, a short recipe and a shot list. "Plan one this week" adds an
	// Idea to this week's board; coordinators can also "Ask for a shoot", a sheet with the brief
	// already filled from the shot list. Calm: nothing here is posted, emailed or counted.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import FormatSketch from '#lib/components/social/FormatSketch.svelte';
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import {
		Badge,
		Button,
		Card,
		EmptyState,
		Field,
		Hidden,
		PageHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import { editLinkFor } from '#lib/content-registry.js';
	import type { ActionData, PageData } from '../../../routes/(team)/my/social/formats/$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	type Format = (typeof data.formats)[number];

	const editLists = $derived(editLinkFor('social', page.data.myRoles));
	const planned = $derived(form && 'planned' in form ? form.planned : null);
	const message = $derived(form && 'message' in form ? form.message : null);
	const asked = $derived(form && 'asked' in form ? form.asked : null);
	const shootMessage = $derived(form && 'shootMessage' in form ? form.shootMessage : null);
	const KINDS = [
		{ value: 'photo', label: 'Photo' },
		{ value: 'video', label: 'Video' },
		{ value: 'both', label: 'Photo and video' }
	];

	let planning = $state('');
	let asking = $state<Format | null>(null);
	let sheet = $state(false);
	let busy = $state(false);
	let date = $state('');
	let start = $state('');
	let endTime = $state('');
	let place = $state('');
	let kind = $state('both');
	let needs = $state('1');

	function ask(f: Format) {
		asking = f;
		kind = f.shootKind;
		sheet = true;
	}
</script>

<svelte:head><title>Formats · Social · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Formats"
		status={data.formats.length === 1 ? '1 format' : `${data.formats.length} formats`}
		lede="How we make each kind of post: a picture of the shape, a short recipe and a shot list."
	>
		{#snippet actions()}
			{#if editLists}<EditThis href={editLists} label="Edit the format library" />{/if}
		{/snippet}
	</PageHeader>

	<SocialTabs current="/my/social/formats" canManage={data.canManage} />

	{#if planned}
		<Notice>
			Added "{planned}" to this week's board as an idea.
			<a href="/my/social?week={data.week}">Open the board</a>
		</Notice>
	{/if}
	{#if asked}
		<Notice>
			Asked for a shoot for "{asked}". <a href="/my/shoots">See the shoots</a>
		</Notice>
	{/if}
	{#if message}<Notice bad>{message}</Notice>{/if}

	{#if data.formats.length}
		<ul class="grid" aria-label="Formats">
			{#each data.formats as f (f.id)}
				<li>
					<Card as="article" sem="social" class="fmt">
						<div class="top">
							<FormatSketch kind={f.drawing} />
							<div class="head">
								<h2>{f.title}</h2>
								<Badge tone="neutral">Fits: {f.fitsLabel}</Badge>
							</div>
						</div>
						<p class="recipe">{f.recipe}</p>
						{#if f.shots.length}
							<h3>Shot list</h3>
							<ul class="shots">
								{#each f.shots as s, n (n)}
									<li>{s}</li>
								{/each}
							</ul>
						{/if}
						<div class="buttons">
							<form
								method="POST"
								action="?/plan"
								use:enhance={() => {
									planning = f.id;
									return async ({ update }) => {
										await update({ reset: false });
										planning = '';
									};
								}}
							>
								<Hidden fields={{ id: f.id }} />
								<Button
									type="submit"
									icon="plus"
									variant="secondary"
									size="sm"
									busy={planning === f.id}
								>
									Plan this week<span class="visually-hidden">: {f.title}</span>
								</Button>
							</form>
							{#if data.canManage}
								<Button icon="camera" variant="quiet" size="sm" onclick={() => ask(f)}>
									Ask for a shoot<span class="visually-hidden">: {f.title}</span>
								</Button>
							{/if}
						</div>
					</Card>
				</li>
			{/each}
		</ul>
	{:else}
		<EmptyState title="No formats yet" icon="layers">
			{#if editLists}
				Add one in <a href={editLists}>the social lists</a>.
			{:else}
				A leader can add formats to the library.
			{/if}
		</EmptyState>
	{/if}
</div>

{#if data.canManage}
	<Sheet bind:open={sheet} title="Ask for a shoot">
		{#if asking}
			<form
				method="POST"
				action="?/shoot"
				class="stack"
				use:enhance={() => {
					busy = true;
					return async ({ result, update }) => {
						await update({ reset: false });
						busy = false;
						if (result.type === 'success') sheet = false;
					};
				}}
			>
				<Hidden fields={{ id: asking.id }} />
				{#if shootMessage}<Notice bad>{shootMessage}</Notice>{/if}
				<p class="sheet-lede">
					For "{asking.title}". The brief is filled in from the recipe and the shot list.
				</p>
				<Field label="Day" id="ask-date" name="date" type="date" bind:value={date} />
				<div class="row">
					<Field label="Starts" id="ask-start" name="start" type="time" bind:value={start} />
					<Field
						label="Ends (optional)"
						id="ask-end"
						name="endTime"
						type="time"
						bind:value={endTime}
					/>
				</div>
				<Field label="Where" id="ask-place" name="place" bind:value={place} max={120} />
				<div class="row">
					<Field
						label="Photo or video"
						id="ask-kind"
						name="kind"
						type="select"
						bind:value={kind}
						options={KINDS}
					/>
					<Field
						label="How many people"
						id="ask-needs"
						name="needs"
						type="number"
						bind:value={needs}
					/>
				</div>
				<Field
					label="Brief"
					id="ask-brief"
					type="textarea"
					value={asking.brief}
					readonly
					hint="From the recipe and shot list. Change the format library to change it."
				/>
				<Button type="submit" {busy} icon="camera" full>Ask for a shoot</Button>
			</form>
		{/if}
	</Sheet>
{/if}

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
		gap: var(--gutter, var(--s-4));
		margin: var(--s-4) 0 0;
		padding: 0;
		list-style: none;
	}
	.grid > li {
		display: flex;
		min-width: 0;
	}
	:global(.fmt) {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		width: 100%;
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.head {
		display: grid;
		gap: var(--s-2);
		justify-items: start;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: var(--t-lg);
	}
	h3 {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.recipe {
		margin: 0;
		line-height: var(--lh-body);
	}
	.shots {
		margin: 0;
		padding-left: var(--s-5);
		display: grid;
		gap: var(--s-1);
		color: var(--ink2);
	}
	/* The actions close every card on the same line across a row, however long its recipe. */
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		align-items: center;
		margin-top: auto;
		padding-top: var(--s-2);
	}
	.row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
		gap: var(--s-3);
	}
	.sheet-lede {
		margin: 0;
		color: var(--ink2);
	}
</style>
