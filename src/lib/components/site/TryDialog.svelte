<script lang="ts">
	import { page } from '$app/state';
	// "Try a Sunday" from any public page without leaving it: the same TryForm, posting to the
	// same /try action, inside the shared Sheet (a bottom sheet on phones, a centred panel from
	// 1024px). A refusal shows its words in the form; a save shows the thanks here. Without
	// scripts the links go to /try as before. See docs/DESIGN.md "Public shell".
	// Wave 2.7: under 720px the Send button is docked in the sheet's footer (it posts the form by
	// its id), so it stays in reach above the keyboard; the thanks repeats what was asked for (the
	// job and the Sunday, never the name or contact) and Close sits in the footer.
	import { onMount, untrack } from 'svelte';
	import type { ActionResult } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import Sheet from '#lib/components/ui/Sheet.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { NETWORK_WORDS } from '#lib/forms/enhance.js';
	import { coordinatorList, creativeLeads, worshipLeads } from '#lib/content/involved.js';

	import { tryReceipt, type ReceiptRow, type TryJob } from './helpers.js';
	import Receipt from './Receipt.svelte';
	import { teamOfJob, teamOfPath, type FormTeam } from '#lib/content/teams.js';

	let {
		open = $bindable(false),
		job = 'any',
		sunday = null
	}: { open?: boolean; job?: TryJob; sunday?: string | null } = $props();

	// From the Creative or Worship page (or for one of their jobs) the thanks names that team's
	// leads (Hub settings); anywhere else, the AV leaders (Setup C10).
	// The team the dialog opens on: the job's own team, else the page's (teams.ts); home is 'all'.
	const team = $derived<FormTeam>(teamOfJob(job) ?? teamOfPath(page.url.pathname));
	const creative = $derived(team === 'creative');
	const worship = $derived(team === 'worship');
	const who = $derived(
		coordinatorList(
			worship
				? (page.data.settings?.worshipLeads ?? worshipLeads)
				: creative
					? (page.data.settings?.creativeLeads ?? creativeLeads)
					: page.data.coordinators
		)
	);

	type Answer = {
		values?: { name?: string; contact?: string; jobs?: string[]; question?: string };
		errors?: { name?: string; contact?: string; job?: string; question?: string };
		problem?: string | null;
	};
	let answer = $state<Answer>({});
	let done = $state(false);
	// A new form each time it opens for a different job (or after a thank you).
	let nonce = $state(0);
	let shownJob = $state<string | null>(null);
	let mounted = $state(false);
	let receipt = $state<ReceiptRow[] | null>(null);
	let sending = $state(false);
	// Phones: the Send button is docked in the footer. Wider, it stays at the end of the form.
	let phone = $state(false);
	onMount(() => {
		const mq = matchMedia('(max-width: 719.98px)');
		const sync = () => (phone = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});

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

	function onresult(result: ActionResult, asked?: { job: string; sunday: string | null }) {
		if (result.type === 'success' || result.type === 'redirect') {
			receipt = tryReceipt(asked?.job, asked?.sunday);
			sending = false;
			done = true;
		} else if (result.type === 'failure') {
			answer = (result.data ?? {}) as Answer;
		} else {
			answer = { problem: NETWORK_WORDS };
		}
	}
</script>

<!-- The footer sits outside the form's `.pub-btns`, so each snippet carries the class itself. -->
{#snippet closeFoot()}
	<div class="pub-btns dock">
		<Button variant="secondary" size="lg" onclick={() => (open = false)}>Close</Button>
	</div>
{/snippet}
{#snippet sendFoot()}
	<div class="pub-btns dock">
		<p class="small">
			We only use this to get in touch about joining a team. Nothing to sign, and no pressure to
			come back.
		</p>
		<Button type="submit" form="trydlg-form" size="lg" iconEnd="arrow-right" busy={sending}>
			Send it
		</Button>
	</div>
{/snippet}

<Sheet
	bind:open
	title="Try a Sunday"
	footer={!mounted ? undefined : done ? closeFoot : phone ? sendFoot : undefined}
>
	{#if mounted}
		{#if done}
			<div class="done" role="status">
				<span class="tick" aria-hidden="true"><Icon name="check" size={32} stroke={2.6} /></span>
				<h3>Thank you, we've got it</h3>
				<p class="who">
					{who} will get in touch to find a Sunday that suits you. If Sunday comes first, find one of
					them after any service and say hello.
				</p>
				{#if receipt}
					<Receipt rows={receipt} />
				{/if}
			</div>
		{:else}
			<div class="pub-btns">
				{#key nonce}
					<TryForm
						idPrefix="trydlg"
						{job}
						{team}
						{sunday}
						values={answer.values}
						errors={answer.errors}
						problem={answer.problem ?? null}
						dock={phone}
						onbusy={(b) => (sending = b)}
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
		font-family: var(--sans);
		font-weight: var(--w-bold);
		font-size: var(--t-xl);
	}
	.who {
		order: 1;
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	/* The docked footer: the reassurance over the full-width Send; Close keeps to the right
	   on a wide dialog. */
	.pub-btns.dock {
		flex: 1 1 100%;
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	@media (max-width: 1023.98px) {
		.dock :global(.btn) {
			width: 100%;
		}
	}
	@media (min-width: 1024px) {
		.dock {
			justify-items: end;
		}
	}
	.small {
		margin: 0;
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
</style>
