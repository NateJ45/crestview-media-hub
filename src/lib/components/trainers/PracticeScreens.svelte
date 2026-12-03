<script lang="ts">
	// The Academy home's one compact "Practice screens" card (DESIGN.md "Trainers"): every
	// trainer that is not the lead, as a row with its small drawn picture, its line, the short
	// "Being checked" chip and one link. Calm for someone on no relevant job: no lead, just this.
	import { Badge, Card } from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import { CHECKING_SHORT, type Trainer } from '#lib/trainers.js';
	import TrainerThumb from './TrainerThumb.svelte';

	let {
		trainers,
		tour = false,
		more = true
	}: {
		trainers: readonly Trainer[];
		tour?: boolean;
		/** The header link to Practice; off on Practice itself. */
		more?: boolean;
	} = $props();
</script>

<Card
	tour={tour ? 'trainer-cards' : undefined}
	title="Practice screens"
	sem="practice"
	pad="flush"
	link={more ? { href: '/my/learn/practice', label: 'Practice' } : undefined}
>
	<ul class="screens">
		{#each trainers as t (t.id)}
			<li>
				<a href={t.href}>
					<span class="thumb"><TrainerThumb id={t.id} /></span>
					<span class="text">
						<strong>{t.title}</strong>
						<span class="line">{t.line}</span>
					</span>
					{#if !page.data.settings.checked[t.id]}
						<span class="chip"><Badge tone="info">{CHECKING_SHORT}</Badge></span>
					{/if}
				</a>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.screens {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	a {
		display: grid;
		grid-template-columns: 4.5rem minmax(0, 1fr);
		grid-template-areas: 'thumb text' 'thumb chip';
		column-gap: var(--s-3);
		row-gap: var(--s-1);
		align-items: center;
		min-height: 48px;
		padding: var(--s-3) var(--gutter);
		color: var(--ink);
		text-decoration: none;
	}
	a:hover {
		background: var(--sf2);
	}
	.thumb {
		grid-area: thumb;
		display: block;
		aspect-ratio: 16 / 10;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--sf2);
	}
	.text {
		grid-area: text;
		display: grid;
		min-width: 0;
	}
	.line {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.chip {
		grid-area: chip;
		justify-self: start;
	}
</style>
