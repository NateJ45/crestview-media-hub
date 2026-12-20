<script lang="ts">
	import { sundayShelved } from '#lib/sunday-shelf.js';
	// The two-minute show report, for whoever can call: what went well, what did not, anything
	// to fix, each optional, with the faults logged during the run already listed. Opens by
	// itself when the service you were calling ends. docs/DESIGN.md "Live Sunday".
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import Button from '../ui/Button.svelte';
	import Field from '../ui/Field.svelte';
	import LoadProblem from '../ui/LoadProblem.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Skeleton from '../ui/Skeleton.svelte';
	import { readPart } from '#lib/time-limit.js';
	import Icon from '../Icon.svelte';
	import { runName } from '#lib/run-name.js';
	import { REPORT_MAX, RESUME_WINDOW_MS } from '#lib/live-run.js';
	import type { LiveRunClient } from '#lib/live-run-client.svelte.js';
	import type { RunSummary } from '#lib/server/live-summary.js';

	let { lr }: { lr: LiveRunClient } = $props();

	const run = $derived(lr.state.run);
	let open = $state(false);
	let summary = $state<RunSummary | null>(null);
	let failed = $state(false);
	let saved = $state(false);
	// The recap is its own page for coordinators: one tap from here, for today's service.
	const recapHref = $derived(
		run && can(page.data.myRoles ?? [], 'recap.manage') ? `/admin/recap?date=${run.date}` : ''
	);
	// Thanks for the team live on the recap page (a second sheet over this one would stack overlays).
	const thanksHref = $derived(
		run && can(page.data.myRoles ?? [], 'thanks.give') ? `/admin/recap?date=${run.date}` : ''
	);
	let good = $state('');
	let bad = $state('');
	let fix = $state('');

	// Did this screen call the run that has just ended?
	let calling = '';
	$effect(() => {
		if (run?.state === 'live') {
			calling = run.youAreCaller ? run.id : '';
		} else if (run && calling === run.id) {
			calling = '';
			void show();
		}
	});

	// The End can be taken back for two minutes: the report sheet says so while that is true.
	let resumable = $state(false);
	function watchResume() {
		const ended = run?.endedAt ? Date.parse(run.endedAt) - lr.offset : 0;
		const left = ended + RESUME_WINDOW_MS - Date.now();
		resumable = left > 0 && run?.endReason !== 'stale';
		if (resumable) setTimeout(() => (resumable = false), left);
	}

	async function resume() {
		if (await lr.call('resume', { runId: run?.id })) open = false;
	}

	// While the sheet is open the Undo toast would sit under it: the sheet carries the same control,
	// and the toast comes back (for what is left of the two minutes) when the sheet closes.
	$effect(() => {
		const isOpen = open;
		const ended = run?.state === 'ended' ? run.id : '';
		untrack(() => {
			lr.reportOpen = isOpen;
			if (isOpen) {
				lr.dismissEnd();
				return;
			}
			// Closed with a recent End still takeable (and not already on screen as a toast).
			if (!ended || !lr.state.canCall || run?.endReason === 'stale') return;
			const at = run?.endedAt ? Date.parse(run.endedAt) - lr.offset : 0;
			const left = at + RESUME_WINDOW_MS - Date.now();
			if (left > 1000) lr.announceEnd(ended, left);
		});
	});

	async function show() {
		watchResume();
		open = true;
		saved = false;
		failed = false;
		summary = null;
		try {
			const s = await readPart<RunSummary>(`/live/report?run=${encodeURIComponent(run?.id ?? '')}`);
			summary = s;
			good = s.report?.good ?? '';
			bad = s.report?.bad ?? '';
			fix = s.report?.fix ?? '';
		} catch {
			failed = true;
		}
	}

	async function save() {
		saved = await lr.call('report', { runId: summary?.id, good, bad, fix });
		if (saved) open = false;
	}
</script>

{#if !sundayShelved('problem-report') && lr.state.canCall && run?.state === 'ended'}
	<Button data-tour="show-report" variant="secondary" icon="clipboard" onclick={show}>
		{runName(run)} show report
	</Button>
{/if}

<Sheet bind:open title="Show report">
	{#if summary}
		<p>
			{runName(summary)}: {summary.minutes} min, {summary.reached} of {summary.planned} items. Every box
			is optional.
		</p>
		<div>
			<h3>Faults logged during the service</h3>
			{#if summary.faults.length}
				<ul>
					{#each summary.faults as f (f.id)}
						<li>
							<Icon name={f.fixed ? 'check' : 'wrench'} size={18} stroke={2.3} />
							<span>
								{f.what}
								<small>
									{f.itemTitle ? `During ${f.itemTitle}` : ''}{f.stopping
										? ' · Was stopping them'
										: ''}
								</small>
							</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p>None logged.</p>
			{/if}
		</div>
		<Field
			type="textarea"
			rows={2}
			id="live-good"
			label="What went well"
			bind:value={good}
			maxlength={REPORT_MAX}
		/>
		<Field
			type="textarea"
			rows={2}
			id="live-bad"
			label="What did not"
			bind:value={bad}
			maxlength={REPORT_MAX}
		/>
		<Field
			type="textarea"
			rows={2}
			id="live-fix"
			label="Anything to fix"
			bind:value={fix}
			maxlength={REPORT_MAX}
		/>
		{#if lr.message}<p role="alert">{lr.message}</p>{/if}
	{:else if failed}
		<LoadProblem words="The report did not load. Check the connection." retry={show} />
	{:else}
		<Skeleton variant="lines" lines={6} delay={0} label="Loading the report" />
	{/if}
	{#snippet footer()}
		<Button icon="check" busy={lr.busy} disabled={!summary} onclick={save}>Save report</Button>
		{#if recapHref}
			<Button variant="secondary" icon="note" href={recapHref}>Make the recap</Button>
		{/if}
		{#if thanksHref}
			<Button variant="secondary" icon="heart" href={thanksHref}>Thank the team</Button>
		{/if}
		{#if resumable}
			<Button variant="quiet" busy={lr.busy} onclick={resume}>Take the End back</Button>
		{/if}
		<Button variant="quiet" onclick={() => (open = false)}>Not now</Button>
	{/snippet}
</Sheet>

<style>
	p,
	h3 {
		margin: 0;
	}
	h3 {
		font-size: var(--t-base);
		margin-bottom: var(--s-2);
	}
	ul {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		gap: var(--s-2);
		align-items: flex-start;
	}
	small {
		display: block;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
