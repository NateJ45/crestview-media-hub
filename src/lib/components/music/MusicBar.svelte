<script lang="ts">
	// What is playing, at the bottom of every signed-in page while its own row is out of sight
	// (DESIGN.md "Music player"), so a chart can be read with the part still sounding. It opens only
	// because the person pressed play, and "Stop" puts it away.
	import { onNavigate } from '$app/navigation';
	import { IconButton } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import { player } from '#lib/music-player.svelte.js';
	import MusicControls from './MusicControls.svelte';

	const shown = $derived(!!player.current && player.inView === 0);

	// Leaving the signed-in hub (signing out, a public page) stops it.
	onNavigate(({ to }) => {
		if (to && !/^\/(my|admin|worship-team|wiki)(\/|$)/.test(to.url.pathname)) player.close();
	});

	/** The page, a toast and a moment all stand above it (`--above-bar`, app.css). */
	function clears(node: HTMLElement) {
		const root = document.documentElement;
		const set = () => root.style.setProperty('--player-clear', `${node.offsetHeight}px`);
		set();
		const ro = new ResizeObserver(set);
		ro.observe(node);
		return {
			destroy() {
				ro.disconnect();
				root.style.removeProperty('--player-clear');
			}
		};
	}
</script>

{#if shown && player.current}
	<section class="bar" aria-label="Playing now" use:clears transition:rise>
		<div class="in">
			<div class="what">
				<p><b>{player.current.title}</b><span>{player.current.words}</span></p>
				<IconButton icon="close" label="Stop" onclick={() => player.close()} />
			</div>
			<MusicControls />
		</div>
	</section>
{/if}

<style>
	.bar {
		position: fixed;
		inset-inline: 0;
		bottom: calc(
			var(--tabbar-h) + env(safe-area-inset-bottom) + var(--strip-clear) + var(--action-clear)
		);
		z-index: var(--z-bar);
		border-top: 1px solid var(--ln);
		background: var(--sf);
		color: var(--ink);
	}
	.in {
		display: grid;
		gap: var(--s-1);
		max-width: 60rem;
		margin-inline: auto;
		padding: var(--s-2) var(--gutter);
	}
	.what {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-width: 0;
	}
	p {
		display: grid;
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
	}
	b {
		font-weight: var(--w-semi);
	}
	span {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (min-width: 1024px) {
		.in {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
			align-items: center;
		}
	}
</style>
