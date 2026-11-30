<script lang="ts">
	// The Academy home's "Sound desk" card (DESIGN.md "Ways into the sound desk"): a small
	// picture of the desk, one line and one primary action into the trainer. `lead` is the
	// large card high on the page for someone learning or doing Sound; otherwise it is a slim
	// card lower down. The picture is the trainer's own render through its guarded image route,
	// the light twin in the light theme; no picture (or one that fails) shows the flat drawing.
	import DeskSketch from '#lib/components/desk/DeskSketch.svelte';
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import { DESK_HREF, deskLine, type DeskPicture } from '#lib/desk-entry.js';

	let {
		lead = false,
		picture,
		checked
	}: { lead?: boolean; picture: DeskPicture | null; checked: boolean } = $props();

	let broken = $state({ dark: false, light: false });
	const showPic = $derived(!!picture && !broken.dark);
	const paired = $derived(!!picture?.light && !broken.light);
</script>

<Card tour="desk-card" title="Sound desk" sem="job-sound" pad="md" class={lead ? 'lead' : ''}>
	<div class="desk" class:lead>
		<a class="pic" href={DESK_HREF} tabindex="-1" aria-hidden="true">
			{#if showPic && picture}
				<img
					class="studio"
					class:paired
					src={picture.dark}
					alt=""
					width="640"
					height="400"
					loading={lead ? 'eager' : 'lazy'}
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
						loading={lead ? 'eager' : 'lazy'}
						decoding="async"
						onerror={() => (broken = { ...broken, light: true })}
					/>
				{/if}
			{:else}
				<span class="sketch"><DeskSketch /></span>
			{/if}
		</a>
		<div class="words">
			<p class="line">{deskLine()}</p>
			{#if !checked}
				<!-- The slim card sits in a narrow column: the short form of the trainer's own words. -->
				<p class="status">
					<Badge tone="info">{lead ? 'Being checked against the booth' : 'Being checked'}</Badge>
				</p>
			{/if}
			<div class="act">
				<Button href={DESK_HREF} iconEnd="arrow-right">Open the desk</Button>
			</div>
		</div>
	</div>
</Card>

<style>
	.desk {
		display: grid;
		gap: var(--gutter, 16px);
		grid-template-columns: minmax(0, 7rem) minmax(0, 1fr);
		align-items: center;
		min-width: 0;
	}
	.desk.lead {
		grid-template-columns: 1fr;
	}
	@media (min-width: 720px) {
		.desk.lead {
			/* Wide, not tall: the picture stays about 14rem high so the dashboard below is near. */
			grid-template-columns: minmax(0, 22rem) minmax(0, 1fr);
		}
	}
	.pic {
		display: block;
		border-radius: var(--r-md, 12px);
		overflow: hidden;
		background: var(--sf2);
		aspect-ratio: 16 / 10;
	}
	.pic img,
	.sketch {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.sketch {
		padding: 8px;
		box-sizing: border-box;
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
		/* Never wider than its track: the line wraps instead of running under the card's edge. */
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		justify-items: start;
		min-width: 0;
	}
	.line,
	.status {
		margin: 0;
	}
	.lead .line {
		font-size: var(--t-lg, 1.125rem);
	}
</style>
