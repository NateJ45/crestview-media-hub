<script lang="ts">
	// A /go link that cannot do its job: it has run out, or the Sunday has changed. Always words,
	// never an error, and one button to where the answer is: sign in, or My Schedule for someone this
	// browser already knows. `current` is what the rota says now.
	import { Button } from '#lib/components/ui/index.js';
	import GoPage from './GoPage.svelte';

	const WORDS = {
		expired: {
			title: 'This link has run out',
			body: "Email links only work for a few days, and for one thing each. Sign in and it's all there."
		},
		gone: { title: 'That Sunday has changed', body: 'Here is what the schedule says now.' }
	} as const;

	let {
		kind = 'expired',
		title = WORDS[kind].title,
		body = WORDS[kind].body,
		current = null,
		viewer = 'none',
		action = viewer === 'same'
			? { label: 'Open My Schedule', href: '/my' }
			: { label: 'Sign in to see your Sundays', href: '/sign-in?next=/my' }
	}: {
		kind?: keyof typeof WORDS;
		title?: string;
		body?: string;
		current?: string | null;
		viewer?: 'same' | 'other' | 'none';
		action?: { label: string; href: string };
	} = $props();
</script>

<GoPage {title} lede={body} prompt={false}>
	{#if current}<p class="now">{current}</p>{/if}
	<p class="act"><Button size="lg" href={action.href}>{action.label}</Button></p>
</GoPage>

<style>
	.now {
		margin: 0;
		padding-block: var(--s-4);
		border-block: 1px solid var(--pub-rule);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		color: var(--pub-ink);
	}
	.act {
		margin: 0;
	}
	@media (max-width: 719.98px) {
		.act :global(.btn) {
			width: 100%;
		}
	}
</style>
