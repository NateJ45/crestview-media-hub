<script lang="ts">
	// A quiet "Suggest a fix" link-button: opens the Feedback sheet with a starting line, so a
	// volunteer can say a drill, tour or screen reads wrong without hunting for the menu. Shown
	// only to people who may send feedback. docs/DESIGN.md "Feedback sheet".
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import { can } from '#lib/capabilities.js';
	import { openFeedback } from './feedback-state.svelte.js';

	let {
		doing = 'Words on this screen',
		kind = 'confusing',
		label = 'Suggest a fix',
		onopen
	}: {
		/** The starting "What were you doing?" line. */
		doing?: string;
		/** A kind id from FEEDBACK_KINDS. */
		kind?: string;
		label?: string;
		/** Runs just before the sheet opens (close another sheet first). */
		onopen?: () => void;
	} = $props();
</script>

{#if can(page.data.myRoles, 'feedback.send')}
	<button
		type="button"
		class="fix"
		onclick={() => {
			onopen?.();
			openFeedback({ kind, doing });
		}}
	>
		<Icon name="edit" size={16} />{label}
	</button>
{/if}

<style>
	.fix {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
		transition: color var(--dur-1) var(--press);
	}
	.fix:hover {
		color: var(--ink);
	}
	.fix:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
</style>
