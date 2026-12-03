<script lang="ts">
	// "Report a fault" in a Sheet: what happened, when (now unless changed), which service and
	// whether it is stopping you. Posts to the gear page's `report` action; who reported it is
	// always the signed-in person, never a field here.
	import { enhance } from '$app/forms';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import {
		churchLocal,
		FAULT_SERVICES,
		FAULT_WHAT_MAX,
		serviceChoiceWords,
		type FaultProblems
	} from '#lib/faults.js';

	let {
		open = $bindable(false),
		itemName,
		onsent
	}: { open?: boolean; itemName: string; onsent: (message: string) => void } = $props();

	let what = $state('');
	let happenedAt = $state('');
	let service = $state('');
	let stopping = $state('');
	let busy = $state(false);
	let problems = $state<FaultProblems>({});
	let message = $state('');

	// "Now" is filled in each time the sheet opens.
	$effect(() => {
		if (open) happenedAt = churchLocal();
		else {
			problems = {};
			message = '';
		}
	});
</script>

<Sheet bind:open title="Report a fault: {itemName}">
	<form
		method="post"
		action="?/report"
		novalidate
		use:enhance={() => {
			busy = true;
			return async ({ result, update }) => {
				busy = false;
				if (result.type === 'success') {
					what = '';
					stopping = '';
					service = '';
					open = false;
					await update({ reset: false });
					onsent(String(result.data?.message ?? 'Reported.'));
				} else if (result.type === 'failure') {
					problems = (result.data?.problems ?? {}) as FaultProblems;
					message = String(result.data?.message ?? '');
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
		<Field
			label="When?"
			id="fault-when"
			name="happenedAt"
			type="datetime-local"
			error={problems.happenedAt}
			bind:value={happenedAt}
		/>
		<fieldset>
			<legend>Which service?</legend>
			{#each FAULT_SERVICES as s (s)}
				<ChoiceChip
					type="radio"
					name="service"
					value={s}
					label={serviceChoiceWords[s]}
					checked={service === s}
					onchange={() => (service = s)}
				/>
			{/each}
		</fieldset>
		<fieldset aria-describedby={problems.stopping ? 'fault-stop-err' : undefined}>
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
		{#if message}<p class="err" role="alert">{message}</p>{/if}
		<p class="note">
			This goes on the leaders' fault list. Nobody is emailed, so if you need someone now, go and
			find them.
		</p>
		<Button type="submit" size="lg" full {busy}>Send report</Button>
	</form>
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
</style>
