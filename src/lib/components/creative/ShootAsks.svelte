<script lang="ts">
	// "Ask someone" from the asked person's side (flow audit package 7): a leader asked this person
	// to take a spot on a shoot. Yes takes it through the same guarded claim, No hands it back and
	// tells the leader. The same buttons as the For you item (NoticeActions, shoot-ask).
	import { Card } from '#lib/components/ui/index.js';
	import NoticeActions from '#lib/components/notices/NoticeActions.svelte';
	import { fmtDay } from '#lib/admin-format.js';

	type Ask = { id: string; title: string; date: string; when: string; job: string; by: string };
	let { asks }: { asks: Ask[] } = $props();
</script>

{#if asks.length}
	<section class="asks" aria-label="Asked of you">
		{#each asks as a (a.id)}
			<Card tone="tint">
				<div class="ask">
					<p class="ask-words">
						<strong>{a.by} asked you to do {a.job}</strong>
						<span>{a.title}, {fmtDay(a.date)}, {a.when}</span>
					</p>
					<NoticeActions action={{ type: 'shoot-ask', askId: a.id }} title="{a.job} at {a.title}" />
				</div>
			</Card>
		{/each}
	</section>
{/if}

<style>
	.asks {
		display: grid;
		gap: var(--s-2);
	}
	.ask {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.ask-words {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		min-width: 0;
	}
	.ask-words span {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
