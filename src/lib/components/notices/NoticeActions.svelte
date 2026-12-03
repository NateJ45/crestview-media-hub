<script lang="ts">
	// The one-tap buttons of a notification: I'll be there, Yes or No to a cover ask, and the
	// answer to a meeting (the chosen one stays marked and can be changed).
	import { Button } from '../ui/index.js';
	import type { NoticeAction } from '#lib/notices.js';
	import { runAction } from './send.js';

	let {
		action,
		title,
		onanswered
	}: {
		action: NoticeAction;
		title: string;
		/** The answer went through: the words to show on the row for a moment. */
		onanswered?: (words: string) => void;
	} = $props();
	let busy = $state<'' | 'yes' | 'no'>('');

	async function go(answer: 'yes' | 'no') {
		busy = answer;
		try {
			await runAction(action, answer, onanswered);
		} finally {
			busy = '';
		}
	}
	const chosen = $derived(action.type === 'rsvp' ? action.answer : null);
</script>

<span class="acts" role="group" aria-label="Answer: {title}">
	{#if action.type === 'confirm'}
		<Button busy={busy === 'yes'} onclick={() => go('yes')}>I'll be there</Button>
	{:else}
		<Button
			variant={action.type === 'rsvp' && chosen !== 'yes' && chosen ? 'secondary' : 'primary'}
			icon={chosen === 'yes' ? 'check' : undefined}
			aria-pressed={action.type === 'rsvp' ? chosen === 'yes' : undefined}
			busy={busy === 'yes'}
			disabled={!!busy}
			onclick={() => go('yes')}
		>
			{action.type === 'cover'
				? 'Yes, I can'
				: action.type === 'swap'
					? 'Yes, swap'
					: "I'll be there"}
		</Button>
		<Button
			variant="secondary"
			icon={chosen === 'no' ? 'check' : undefined}
			aria-pressed={action.type === 'rsvp' ? chosen === 'no' : undefined}
			busy={busy === 'no'}
			disabled={!!busy}
			onclick={() => go('no')}
		>
			{action.type === 'cover' || action.type === 'swap' ? 'No' : "Can't"}
		</Button>
	{/if}
</span>

<style>
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
