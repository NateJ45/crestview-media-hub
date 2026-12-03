<script lang="ts">
	// The youth account's end-of-term review (README "Social desk", youth account; DESIGN.md
	// "Social desk"). Counts from the youth cards on the left (posts made, how many people made
	// them, anything taken down and why), the written part on the right (what went well, what to
	// change, a count of worries raised). No list of who made what, no ranking, nothing red: a
	// quiet term is just a quiet term.
	import { enhance, type SubmitFunction } from '$app/forms';
	import Notice from '#lib/components/content/Notice.svelte';
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import { Button, Card, Field, Hidden, PageHeader, StatTile } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const message = $derived(form && 'message' in form ? form.message : null);
	const savedNow = $derived(!!(form && 'saved' in form && form.saved));

	let wentWell = $state('');
	let change = $state('');
	let worries = $state('');
	$effect.pre(() => {
		wentWell = data.words.wentWell;
		change = data.words.change;
		worries = data.words.worries === null ? '' : String(data.words.worries);
	});
	const dirty = $derived(
		wentWell !== data.words.wentWell ||
			change !== data.words.change ||
			worries !== (data.words.worries === null ? '' : String(data.words.worries))
	);

	let busy = $state(false);
	const run: SubmitFunction = () => {
		busy = true;
		return async ({ update }) => {
			await update({ reset: false });
			busy = false;
		};
	};
	const day = (iso: string) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	const when = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	const f = $derived(data.facts);
</script>

<svelte:head><title>Term review · Youth social · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Term review"
		sem="social-youth"
		status={`${data.term.words}, ${day(data.term.from)} to ${day(data.term.to)}`}
		lede="A look back at the youth account for the review with church leadership."
		back={{ href: '/my/social?account=youth', label: 'Youth board' }}
	/>

	<SocialTabs current="/my/social?account=youth" />

	<nav class="terms" aria-label="Terms">
		<Button
			href="/my/social/term?term={data.prev.slug}"
			variant="secondary"
			size="sm"
			icon="arrow-left"
		>
			{data.prev.words}
		</Button>
		{#if data.next}
			<Button href="/my/social/term?term={data.next.slug}" variant="secondary" size="sm">
				{data.next.words}
			</Button>
		{/if}
	</nav>

	{#if message}<Notice bad>{message}</Notice>{/if}
	{#if savedNow && !dirty}<Notice>Saved. Every version is kept.</Notice>{/if}

	<div class="grid">
		<div class="facts">
			<div class="tiles">
				<StatTile label="Posts made" value={f.posted} hint="Marked as posted this term" />
				<StatTile
					label="Made by"
					value={f.makers}
					hint={f.makers === 1 ? 'person' : 'different people'}
				/>
				<StatTile label="Taken down" value={f.takenDownTotal} hint="Recorded this term" />
			</div>
			<Card title="Taken down and why" titleId="term-down" sem="social-youth" level={2}>
				{#if f.takenDown.length === 0}
					<p class="quiet">Nothing was taken down this term.</p>
				{:else}
					<ul class="reasons" aria-labelledby="term-down">
						{#each f.takenDown as r (r.key)}
							<li><span>{r.label}</span><strong class="readout">{r.count}</strong></li>
						{/each}
					</ul>
				{/if}
				<p class="quiet">
					Counts only. Who made each post stays on its card, and nobody is ranked.
				</p>
			</Card>
		</div>

		<Card title="Looking back" titleId="term-words" sem="social-youth" level={2}>
			<form method="POST" action="?/save" use:enhance={run} class="stack">
				<Hidden fields={{ term: data.term.slug }} />
				<Field
					label="What went well"
					id="term-well"
					name="wentWell"
					type="textarea"
					bind:value={wentWell}
					max={data.textMax}
					optional
					hint="Posts people liked, things the students learned, what worked about checking."
				/>
				<Field
					label="What to change"
					id="term-change"
					name="change"
					type="textarea"
					bind:value={change}
					max={data.textMax}
					optional
					hint="Rules, the checklist, timing, who approves. Anything to bring to leadership."
				/>
				<Field
					label="Worries raised"
					id="term-worries"
					name="worries"
					type="number"
					inputmode="numeric"
					min="0"
					max="99"
					bind:value={worries}
					optional
					hint="How many, as a number. Never details: those go to the child protection lead."
				/>
				<Button {busy} full icon="check" disabled={!dirty}>Save the review</Button>
				{#if data.saved}
					<p class="quiet">Last saved by {data.saved.by}, {when(data.saved.at)}.</p>
				{/if}
			</form>
		</Card>
	</div>
</div>

<style>
	.terms {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
	.grid {
		display: grid;
		gap: var(--gutter);
		align-items: start;
	}
	@media (min-width: 1024px) {
		.grid {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
	}
	.facts {
		display: grid;
		gap: var(--gutter);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: var(--gutter);
	}
	.reasons {
		display: grid;
		margin: 0 0 var(--s-3);
		padding: 0;
		list-style: none;
	}
	.reasons li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-table);
		border-top: 1px solid var(--ln);
	}
	.reasons li:first-child {
		border-top: 0;
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
