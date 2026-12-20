<script lang="ts">
	// "Tours and help": the tours of this page and the welcome tour, each replayable any time,
	// Feedback, the off switch and the way to the help pages. A side panel from 1024px (the right
	// rail's Help), the whole screen on a phone (the person menu's "Tours and help").
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { preferFor } from '#lib/frame-space.svelte.js';
	import Sheet from '../ui/Sheet.svelte';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import TourSwitch from './TourSwitch.svelte';
	import SuggestFix from '../feedback/SuggestFix.svelte';
	import { openFeedback } from '../feedback/feedback-state.svelte.js';
	import { can } from '#lib/capabilities.js';
	import { railWorkspace } from '#lib/top-rail.js';
	import { toursFor, welcomeFor } from '#lib/tours/rules.js';
	import { findTarget } from '#lib/tours/screen.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import { pageKeys } from '#lib/page-keys.svelte.js';
	import type { Tour } from '#lib/tours/types.js';

	const roles = $derived(page.data.myRoles);
	const path = $derived(page.url.pathname);

	// Read when the sheet opens: only tours whose first steps are on this screen.
	let here = $state<Tour[]>([]);
	$effect(() => {
		if (!tourStore.helpOpen) return;
		here = toursFor(path, roles).filter((t) =>
			t.steps.some((s) => s.target && findTarget(s.target))
		);
	});
	const welcome = $derived(welcomeFor(railWorkspace(roles, path, preferFor(page.data)), roles));

	const shut = () => {
		tourStore.helpOpen = false;
	};

	async function replay(id: string) {
		tourStore.helpOpen = false;
		await tick();
		// Let the sheet finish closing, so focus has gone home first.
		setTimeout(() => tourStore.start(id), 60);
	}
</script>

{#snippet full()}
	{#if can(roles, 'gear.read')}
		<Button variant="secondary" href="/my/help" iconEnd="chevron" onclick={shut}>
			Open quick help
		</Button>
	{:else if can(roles, 'guides.read')}
		<Button variant="secondary" href="/wiki" iconEnd="chevron" onclick={shut}>
			Open the guides
		</Button>
	{/if}
{/snippet}

<Sheet
	bind:open={tourStore.helpOpen}
	title="Tours and help"
	side="right"
	size="full"
	veil="light"
	footer={full}
>
	<ul class="list">
		{#each here as t (t.id)}
			<li>
				<button type="button" class="row" onclick={() => replay(t.id)}>
					<Icon name="play" size={20} />
					<span>Tour of this page<small>{t.name}</small></span>
				</button>
			</li>
		{:else}
			<li class="none">There is no tour for this page.</li>
		{/each}
		{#if welcome}
			<li>
				<button type="button" class="row" onclick={() => replay(welcome.id)}>
					<Icon name="home" size={20} />
					<span>{welcome.name}<small>A quick walk round the hub</small></span>
				</button>
			</li>
		{/if}
		<li class="keys">
			<button
				type="button"
				class="row"
				onclick={() => {
					tourStore.helpOpen = false;
					pageKeys.listOpen = true;
				}}
			>
				<Icon name="keyboard" size={20} />
				<span>Keyboard shortcuts<small>The keys for this page</small></span>
			</button>
		</li>
		{#if can(roles, 'feedback.send')}
			<li>
				<button
					type="button"
					class="row"
					onclick={() => {
						tourStore.helpOpen = false;
						openFeedback();
					}}
				>
					<Icon name="mail" size={20} />
					<span>Feedback<small>Tell us what is confusing</small></span>
				</button>
			</li>
		{/if}
	</ul>
	{#if here.length}
		<p class="fix">
			<SuggestFix
				doing={`Words in the tour "${here[0].name}"`}
				label="Suggest a fix to this tour"
				onopen={() => (tourStore.helpOpen = false)}
			/>
		</p>
	{/if}
	<TourSwitch />
</Sheet>

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: 0 0 var(--s-2);
		display: grid;
		gap: var(--s-h);
		border-bottom: 1px solid var(--ln);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--btn-h-lg);
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}
	.row :global(svg) {
		flex: none;
		color: var(--acc);
	}
	/* A phone or tablet has no keys to list. */
	@media (pointer: coarse) and (max-width: 1023.98px) {
		.keys {
			display: none;
		}
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	span {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: var(--lh-snug);
	}
	small {
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	.fix {
		margin: 0;
		padding: var(--s-1) var(--s-2);
	}
	.none {
		padding: var(--s-2) var(--s-3);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
