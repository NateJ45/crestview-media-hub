<script lang="ts">
	// The week's nav and the "at a glance" strip: posted yes or not yet, and the week's mix.
	import { Badge, Button, StatusMark } from '#lib/components/ui/index.js';
	import type { postedLine } from '#lib/social.js';

	let {
		prev,
		next,
		isThisWeek,
		line,
		mix,
		account = 'main'
	}: {
		prev: string;
		next: string;
		isThisWeek: boolean;
		line: ReturnType<typeof postedLine>;
		mix: { key: string; label: string; usual?: number | null; planned: number }[];
		/** The youth board keeps its own tab while you change week; it has no mix line. */
		account?: 'main' | 'youth';
	} = $props();
	const q = $derived(account === 'youth' ? '&account=youth' : '');
</script>

<nav class="weeks" aria-label="Weeks">
	<Button href="/my/social?week={prev}{q}" variant="secondary" size="sm" icon="arrow-left">
		Last week
	</Button>
	{#if !isThisWeek}
		<Button
			href={account === 'youth' ? '/my/social?account=youth' : '/my/social'}
			variant="quiet"
			size="sm"
		>
			This week
		</Button>
	{/if}
	<Button href="/my/social?week={next}{q}" variant="secondary" size="sm" iconEnd="arrow-right">
		Next week
	</Button>
</nav>

<section class="glance" aria-label="This week at a glance" data-tour="social-glance">
	<p class="posted">
		<StatusMark tone={line.tone}>{line.words}</StatusMark>
	</p>
	{#if mix.length}
		<ul class="mix" aria-label="This week's mix">
			{#each mix as m (m.key)}
				<li>
					<Badge tone={m.usual && m.planned >= m.usual ? 'ok' : 'neutral'}>
						{m.label}: {m.usual ? `${m.planned} of ${m.usual}` : m.planned}
					</Badge>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.weeks {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
	.glance {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-5);
		margin-bottom: var(--s-4);
	}
	.posted {
		margin: 0;
		font-weight: var(--w-semi);
	}
	.mix {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
