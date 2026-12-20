<script lang="ts">
	// The one-tap buttons of a notification: I'll be there, Yes or No to a cover ask, and the
	// answer to a meeting (the chosen one stays marked and can be changed).
	import { Button } from '../ui/index.js';
	import type { NoticeAction } from '#lib/notices.js';
	import { noWords, oneAnswer, runAction, yesWords } from './send.js';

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
	{#if oneAnswer(action)}
		<Button busy={busy === 'yes'} onclick={() => go('yes')}>{yesWords(action)}</Button>
	{:else}
		<Button
			variant={action.type === 'rsvp' && chosen !== 'yes' && chosen ? 'secondary' : 'primary'}
			icon={chosen === 'yes' ? 'check' : undefined}
			aria-pressed={action.type === 'rsvp' ? chosen === 'yes' : undefined}
			busy={busy === 'yes'}
			disabled={!!busy}
			onclick={() => go('yes')}
		>
			{yesWords(action)}
		</Button>
		<Button
			variant="secondary"
			icon={chosen === 'no' ? 'check' : undefined}
			aria-pressed={action.type === 'rsvp' ? chosen === 'no' : undefined}
			busy={busy === 'no'}
			disabled={!!busy}
			onclick={() => go('no')}
		>
			{noWords(action)}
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
