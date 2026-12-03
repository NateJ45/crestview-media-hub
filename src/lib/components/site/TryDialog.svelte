<script lang="ts">
	import { page } from '$app/state';
	// "Try a Sunday" from any public page without leaving it: the same TryForm, posting to the
	// same /try action, inside the shared Sheet (a bottom sheet on phones, a centred panel from
	// 1024px). A refusal shows its words in the form; a save shows the thanks here. Without
	// scripts the links go to /try as before. See docs/DESIGN.md "Public shell".
	import { untrack } from 'svelte';
	import type { ActionResult } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import Sheet from '#lib/components/ui/Sheet.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { NETWORK_WORDS } from '#lib/forms/enhance.js';
	import { coordinatorList } from '#lib/content/involved.js';
	import type { TryJob } from './helpers.js';

	let {
		open = $bindable(false),
		job = 'any',
		sunday = null
	}: { open?: boolean; job?: TryJob; sunday?: string | null } = $props();

	type Answer = {
		values?: { name?: string; contact?: string; job?: string };
		errors?: { name?: string; contact?: string; job?: string };
		problem?: string | null;
	};
	let answer = $state<Answer>({});
	let done = $state(false);
	// A new form each time it opens for a different job (or after a thank you).
	let nonce = $state(0);
	let shownJob = $state<string | null>(null);
	let mounted = $state(false);

	$effect(() => {
		// Runs when it opens or the link's job changes, never when an answer comes back.
		if (!open) return;
		const wanted = `${job}:${sunday ?? ''}`;
		untrack(() => {
			mounted = true;
			if (done || shownJob !== wanted) {
				done = false;
				answer = {};
				nonce += 1;
			}
			shownJob = wanted;
		});
	});

	function onresult(result: ActionResult) {
		if (result.type === 'success' || result.type === 'redirect') {
			done = true;
		} else if (result.type === 'failure') {
			answer = (result.data ?? {}) as Answer;
		} else {
			answer = { problem: NETWORK_WORDS };
		}
	}
</script>

<Sheet bind:open title="Try a Sunday">
	{#if mounted}
		{#if done}
			<div class="done" role="status">
				<span class="tick" aria-hidden="true"><Icon name="check" size={32} stroke={2.6} /></span>
				<h3>Thank you, we've got it</h3>
				<p>
					{coordinatorList(page.data.coordinators)} will get in touch to find a Sunday that suits you.
					If Sunday comes first, find one of them after any service and say hello.
				</p>
				<Button variant="secondary" onclick={() => (open = false)}>Close</Button>
			</div>
		{:else}
			<div class="pub-btns">
				{#key nonce}
					<TryForm
						idPrefix="trydlg"
						{job}
						{sunday}
						values={answer.values}
						errors={answer.errors}
						problem={answer.problem ?? null}
						{onresult}
					/>
				{/key}
			</div>
		{/if}
	{/if}
</Sheet>

<style>
	.pub-btns {
		display: contents;
	}
	.done {
		display: grid;
		gap: var(--s-4);
		justify-items: start;
		padding-bottom: var(--s-2);
	}
	.tick {
		display: grid;
		place-items: center;
		width: 64px;
		height: 64px;
		border-radius: var(--r-pill);
		background: var(--okbg);
		color: var(--ok);
	}
	h3 {
		font-family: var(--serif);
		font-weight: var(--w-semi);
		font-size: var(--t-xl);
	}
	p {
		line-height: var(--lh-body);
		color: var(--ink2);
	}
</style>
