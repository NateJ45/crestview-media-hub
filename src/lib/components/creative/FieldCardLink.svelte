<script lang="ts">
	// "Before you go" (docs/REFERENCE.md "Field cards"): on a shoot you have claimed, the field card for the
	// job you took, opened for that shoot so its before and after ticks are kept.
	import Icon from '../Icon.svelte';
	import { fieldCardPath, type FieldCardJob } from '#lib/field-cards.js';

	let { job, shoot }: { job: FieldCardJob; shoot: string } = $props();
</script>

<a
	class="fc-link"
	href="{fieldCardPath(job)}?shoot={encodeURIComponent(shoot)}"
	data-tour="shoot-field-card"
>
	<span class="ico" data-job={job}>
		<Icon name={job === 'video' ? 'video' : 'camera'} size={18} />
	</span>
	<span class="words">
		<strong>Before you go</strong>
		<span>Your {job} field card: settings, every shot and the fix list.</span>
	</span>
	<Icon name="arrow-right" size={16} />
</a>

<style>
	.fc-link {
		display: flex;
		align-items: center;
		gap: var(--s-2h);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border: var(--ring-w-1) solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		text-decoration: none;
		transition:
			border-color var(--dur-1) var(--ease-out),
			background var(--dur-1) var(--ease-out);
	}
	.fc-link:hover {
		border-color: var(--ln2);
		background: var(--hi);
	}
	.fc-link:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	.ico {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-sm);
		background: var(--photobg);
		color: var(--photo);
	}
	.ico[data-job='video'] {
		background: var(--videobg);
		color: var(--video);
	}
	.words {
		flex: 1 1 auto;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
	}
	.words span {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		.fc-link {
			transition: none;
		}
	}
</style>
