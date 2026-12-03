<script lang="ts">
	// One line: your level, title and XP, linking to Progress in the Academy. The only game
	// element on My Sundays (learning lives in the Academy).
	import LevelMark from './LevelMark.svelte';

	let { level, title, xp }: { level: number; title: string; xp: number } = $props();
</script>

<a class="chip sweep" href="/my/learn/progress">
	<LevelMark {level} size={28} />
	<span>
		<strong>Level {level}, {title}</strong>
		<small>{xp} XP. See your progress</small>
	</span>
</a>

<style>
	.chip {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 48px;
		padding: var(--s-2) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--elev-flat);
		color: var(--ink);
		text-decoration: none;
		transition: background var(--dur-1) var(--ease-out);
	}
	.chip:hover {
		background: var(--accbg);
	}
	.chip:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	span {
		display: flex;
		flex-direction: column;
		line-height: var(--lh-head);
	}
	small {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
