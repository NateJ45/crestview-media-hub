<script lang="ts">
	// "Report a fault" in a Sheet (docs/DESIGN.md "Gear and panic cards"): two asks, "What
	// happened?" and "Is it stopping you?", then one line saying when and which service ("Today
	// 9:42 AM, 9:30 service") that opens the two fields in place. The service is a guess from the
	// church clock (the service on now, else the next one today); with no guess, or when the
	// server finds a problem in either field, the fields show open. Send sits in the sheet's
	// pinned footer; afterwards the sheet stays open on a receipt and `onsent` is called once,
	// when it closes. Posts to the gear page's `report` action; who reported it is always the
	// signed-in person, never a field here.
	import { inTimeOrder } from '#lib/service-sort.js';
	import { serviceName } from '#lib/catalog.js';
	import { tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import {
		churchLocal,
		FAULT_SERVICES,
		FAULT_WHAT_MAX,
		serviceChoiceWords,
		SPECIAL_CHOICE,
		type FaultProblems
	} from '#lib/faults.js';
	import { currentService, type DayService } from '#lib/day-services.js';
	import { expand, rise } from '#lib/motion.js';

	let {
		open = $bindable(false),
		itemName,
		today = [],
		onsent
	}: {
		open?: boolean;
		itemName: string;
		/** Today's services (empty on any other day): the one on now is picked. */
		today?: DayService[];
		onsent: (message: string) => void;
	} = $props();

	const formId = 'fault-form';

	let what = $state('');
	let happenedAt = $state('');
	/** '', 'Traditional', 'Contemporary' or "special:<name>". */
	let service = $state('');
	let stopping = $state('');
	let busy = $state(false);
	let problems = $state<FaultProblems>({});
	let message = $state('');
	/** The when and service fields are showing (no guess, a problem, or "Change"). */
	let fieldsOpen = $state(false);
	/** Set once the report is in: the sheet then shows it instead of the form. */
	let receipt = $state<{ message: string; said: string } | null>(null);

	const choiceFor = (s: DayService) => (s.special ? `${SPECIAL_CHOICE}${s.name}` : s.name);
	const specials = $derived(today.filter((s) => s.special));
	const choices = $derived([
		...inTimeOrder(FAULT_SERVICES.filter(Boolean)).map((s) => ({
			value: s,
			label: serviceChoiceWords[s]
		})),
		...specials.map((s) => ({ value: choiceFor(s), label: serviceName(s.name) })),
		{ value: '', label: serviceChoiceWords[''] }
	]);

	// The service on now, else the next one today, else the last; none on any other day.
	function guessService(): string {
		const s = currentService(new Date(), today);
		return s ? choiceFor(s) : '';
	}

	// "Now" and the service guess are filled in each time the sheet opens. Closing (the Done
	// button, Esc or Close) tells the page once if a report went in.
	$effect(() => {
		if (open) {
			untrack(() => {
				happenedAt = churchLocal();
				service = guessService();
				fieldsOpen = !service;
			});
		} else {
			untrack(() => {
				problems = {};
				message = '';
				if (receipt) {
					const sent = receipt.message;
					receipt = null;
					what = '';
					stopping = '';
					onsent(sent);
				}
			});
		}
	});

	// "Today 9:42 AM", or "Mon, Dec 1 9:42 AM".
	function whenWords(v: string): string {
		const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(v);
		if (!m) return 'No time set';
		const h = Number(m[2]);
		const time = `${h % 12 || 12}:${m[3]} ${h < 12 ? 'AM' : 'PM'}`;
		if (m[1] === churchLocal().slice(0, 10)) return `Today ${time}`;
		const day = new Date(`${m[1]}T12:00:00Z`).toLocaleDateString('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
		return `${day} ${time}`;
	}
	function serviceWords(s: string): string {
		if (!s) return 'no service';
		if (s.startsWith(SPECIAL_CHOICE)) return s.slice(SPECIAL_CHOICE.length);
		const time = today.find((x) => x.name === s)?.time;
		return `${time ?? serviceName(s)} service`;
	}
	const summary = $derived(`${whenWords(happenedAt)}, ${serviceWords(service)}`);

	// The first field with a problem opens (if folded) and takes focus.
	async function focusProblem(p: FaultProblems) {
		const target = p.what
			? '#fault-what'
			: p.happenedAt
				? '#fault-when'
				: p.service
					? '#fault-service input'
					: p.stopping
						? '#fault-stopping input'
						: null;
		if (p.happenedAt || p.service) fieldsOpen = true;
		await tick();
		if (target) document.querySelector<HTMLElement>(target)?.focus();
	}
</script>

<Sheet bind:open title="Report a fault: {itemName}" size="tall">
	{#if receipt}
		<div class="receipt" in:rise>
			<p class="sent" role="status">
				<Icon name="check" size={26} />
				<span>Sent. It is on the leaders' list.</span>
			</p>
			<blockquote class="said">{receipt.said}</blockquote>
			<p class="note">Nobody was emailed, so find someone if you need them now.</p>
		</div>
	{:else}
		<form
			id={formId}
			method="post"
			action="?/report"
			novalidate
			use:enhance={() => {
				busy = true;
				return async ({ result, update }) => {
					busy = false;
					if (result.type === 'success') {
						receipt = {
							message: String(result.data?.message ?? 'Reported.'),
							said: what.trim()
						};
					} else if (result.type === 'failure') {
						problems = (result.data?.problems ?? {}) as FaultProblems;
						message = String(result.data?.message ?? '');
						await focusProblem(problems);
					} else await update({ reset: false });
				};
			}}
		>
			<Field
				label="What happened?"
				id="fault-what"
				name="what"
				type="textarea"
				rows={3}
				maxlength={FAULT_WHAT_MAX}
				placeholder="For example: it crackles when you move it"
				error={problems.what}
				bind:value={what}
			/>
			<fieldset
				id="fault-stopping"
				aria-describedby={problems.stopping ? 'fault-stop-err' : undefined}
			>
				<legend>Is it stopping you?</legend>
				<ChoiceChip
					type="radio"
					name="stopping"
					value="yes"
					label="Yes, it is stopping me"
					checked={stopping === 'yes'}
					onchange={() => (stopping = 'yes')}
				/>
				<ChoiceChip
					type="radio"
					name="stopping"
					value="no"
					label="No, I can carry on"
					checked={stopping === 'no'}
					onchange={() => (stopping = 'no')}
				/>
				{#if problems.stopping}<p class="err" id="fault-stop-err">{problems.stopping}</p>{/if}
			</fieldset>

			{#if !fieldsOpen}
				<!-- Folded: the same two values still go with the form. -->
				<input type="hidden" name="happenedAt" value={happenedAt} />
				<input type="hidden" name="service" value={service} />
				<p class="when">
					<span class="said-when">{summary}</span>
					<Button type="button" variant="quiet" size="sm" onclick={() => (fieldsOpen = true)}>
						Change when or which service
					</Button>
				</p>
			{/if}
			{#if fieldsOpen}
				<div class="fields" transition:expand>
					<Field
						label="When?"
						id="fault-when"
						name="happenedAt"
						type="datetime-local"
						error={problems.happenedAt}
						bind:value={happenedAt}
					/>
					<fieldset id="fault-service">
						<legend>Which service?</legend>
						{#each choices as c (c.value)}
							<ChoiceChip
								type="radio"
								name="service"
								value={c.value}
								label={c.label}
								checked={service === c.value}
								onchange={() => (service = c.value)}
							/>
						{/each}
						{#if problems.service}<p class="err">{problems.service}</p>{/if}
					</fieldset>
				</div>
			{/if}
			{#if message}<p class="err" role="alert">{message}</p>{/if}
		</form>
	{/if}

	{#snippet footer()}
		<div class="foot-in">
			{#if receipt}
				<Button type="button" size="lg" full onclick={() => (open = false)}>Done</Button>
			{:else}
				<p class="note">
					This goes on the leaders' fault list. Nobody is emailed, so if you need someone now, go
					and find them.
				</p>
				<Button type="submit" form={formId} size="lg" full {busy}>Send report</Button>
			{/if}
		</div>
	{/snippet}
</Sheet>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-bottom: var(--s-2);
		font-weight: var(--w-semi);
	}
	.fields {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.when {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
	}
	.said-when {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.err {
		width: 100%;
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--bad);
	}
	.note {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.foot-in {
		display: flex;
		flex: 1 1 100%;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.receipt {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.sent {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
	}
	.sent :global(svg) {
		flex: none;
	}
	.said {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}
</style>
