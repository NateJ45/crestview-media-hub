<script lang="ts">
	// "Next up" on Progress: up to three concrete next things, each a quiet row with its kind, its XP
	// and a link straight to it. Nothing here expires and nothing is "behind". Rows glide when the
	// list changes. The card round them is flush: the rows bring their own padding.
	import { flip } from 'svelte/animate';
	import Icon from '../Icon.svelte';
	import { prefersReducedMotion } from '#lib/motion.js';
	import { QUEST_INFO, type Quest } from '#lib/xp.js';

	let { quests }: { quests: Quest[] } = $props();
	const glide = (n: Element, f: { from: DOMRect; to: DOMRect }) =>
		prefersReducedMotion() ? { duration: 0 } : flip(n, f, { duration: 200 });
</script>

{#if quests.length}
	<ul>
		{#each quests as q (q.id)}
			{@const info = QUEST_INFO[q.type]}
			<li animate:glide>
				<a href={q.href}>
					<span class="ic" aria-hidden="true"><Icon name={info.icon as never} size={20} /></span>
					<span class="tx">
						{q.title}
						<span class="kind">{info.label}{q.xp ? `, +${q.xp} XP` : ''}</span>
					</span>
					<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
				</a>
			</li>
		{/each}
	</ul>
{:else}
	<p>You are all caught up. Open a course or a job path whenever you fancy more.</p>
{/if}

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	a {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-3) var(--card-pad);
		color: var(--ink);
		text-decoration: none;
		transition: background var(--dur-2) var(--ease-out);
	}
	a:hover {
		background: var(--sf2);
	}
	.ic,
	.chev {
		display: grid;
		flex: none;
		color: var(--ink2);
	}
	.chev {
		color: var(--ink3);
	}
	.tx {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.kind {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	p {
		margin: 0;
		padding: var(--card-pad);
		color: var(--ink2);
	}
</style>
