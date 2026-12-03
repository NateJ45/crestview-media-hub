<script lang="ts">
	// The Academy home's lead trainer card (DESIGN.md "Trainers"): a picture of the practice
	// screen, one line, the "Being checked" chip while the trainer is not yet checked, and one
	// action. The desk shows its own render through the guarded image route (the light twin in
	// the light theme); slides and stream show their drawn thumbnail. A missing or broken render
	// falls back to the drawing.
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import { CHECKING_CHIP, type Trainer } from '#lib/trainers.js';
	import type { DeskPicture } from '#lib/desk-entry.js';
	import TrainerThumb from './TrainerThumb.svelte';

	let { trainer, picture = null }: { trainer: Trainer; picture?: DeskPicture | null } = $props();

	let broken = $state({ dark: false, light: false });
	const showPic = $derived(trainer.id === 'desk' && !!picture && !broken.dark);
	const paired = $derived(!!picture?.light && !broken.light);
</script>

<Card tour="trainer-cards" title={trainer.title} sem={trainer.sem} pad="md">
	<div class="lead">
		<a class="pic" href={trainer.href} tabindex="-1" aria-hidden="true">
			{#if showPic && picture}
				<img
					class="studio"
					class:paired
					src={picture.dark}
					alt=""
					width="640"
					height="400"
					loading="eager"
					decoding="async"
					onerror={() => (broken = { ...broken, dark: true })}
				/>
				{#if picture.light && !broken.light}
					<img
						class="lightpic"
						src={picture.light}
						alt=""
						width="640"
						height="400"
						loading="eager"
						decoding="async"
						onerror={() => (broken = { ...broken, light: true })}
					/>
				{/if}
			{:else}
				<TrainerThumb id={trainer.id} />
			{/if}
		</a>
		<div class="words">
			<p class="line">{trainer.line}</p>
			{#if !page.data.settings.checked[trainer.id]}
				<p class="status"><Badge tone="info">{CHECKING_CHIP}</Badge></p>
			{/if}
			<Button href={trainer.href} iconEnd="arrow-right">{trainer.action}</Button>
		</div>
	</div>
</Card>

<style>
	.lead {
		display: grid;
		gap: var(--gutter, var(--s-4));
		grid-template-columns: minmax(0, 1fr);
		align-items: center;
		min-width: 0;
	}
	@media (min-width: 720px) {
		.lead {
			/* Wide, not tall: the picture stays about 12rem high so the dashboard below is near. */
			grid-template-columns: minmax(0, 19rem) minmax(0, 1fr);
		}
	}
	.pic {
		display: block;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--sf2);
		aspect-ratio: 16 / 10;
	}
	.pic img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/* Light theme shows the light-backdrop twin where there is one; dark the studio picture.
	   The shared theme switch (DESIGN.md "Theme"), never a bare prefers-color-scheme. */
	.studio.paired {
		display: none;
	}
	:global(:root[data-theme='dark']) .studio.paired {
		display: block;
	}
	:global(:root[data-theme='dark']) .lightpic {
		display: none;
	}
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .studio.paired {
			display: block;
		}
		:global(:root:not([data-theme='light'])) .lightpic {
			display: none;
		}
	}
	.words {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-3);
		justify-items: start;
		min-width: 0;
	}
	.line,
	.status {
		margin: 0;
	}
	.line {
		font-size: var(--t-lg, 1.125rem);
	}
</style>
