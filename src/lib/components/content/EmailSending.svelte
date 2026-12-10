<script lang="ts">
	// Sending, on one email's control page: on or off, the day and time, a test to yourself and,
	// where the email has one, "Send now" behind a confirm. The Worker switch stays the master off.
	import { enhance } from '$app/forms';
	import { Button, Card, ConfirmSheet, Field } from '#lib/components/ui/index.js';
	import { fmtStamp } from '../../../routes/(admin)/admin/format.js';

	let {
		label,
		sending,
		note
	}: {
		label: string;
		sending: {
			toggle: boolean;
			enabled: boolean;
			secretOn: boolean;
			/** No sender and no switch: the Sheet's script used to send it (retired 2026-12-09). */
			paused: boolean;
			every: 'weekly' | 'monthly' | 'daily' | null;
			day: number;
			hour: number;
			days: { value: string; label: string }[];
			hours: { value: string; label: string }[];
			sendNow: { waiting: boolean; again: string | null } | null;
		};
		note?: string;
	} = $props();

	let enabled = $state(false);
	let day = $state('');
	let hour = $state('');
	$effect.pre(() => {
		enabled = sending.enabled;
		day = String(sending.day);
		hour = String(sending.hour);
	});
	let confirming = $state(false);
	let nowForm = $state<HTMLFormElement>();
	const canSend = $derived(sending.secretOn && sending.enabled && !sending.sendNow?.again);
</script>

<Card title="Sending" label="Sending">
	{#if sending.paused}
		<p>
			Nothing sends this one at the moment: the rota Sheet used to, and it was retired on 9
			December. Its words and picture are kept here, and a test still works.
		</p>
	{:else if !sending.secretOn}
		<p>Not switched on yet, so the hub sends none of these whatever is chosen here.</p>
	{/if}
	{#if sending.toggle}
		<form
			method="POST"
			action="?/sending"
			use:enhance={() =>
				({ update }) =>
					update({ reset: false })}
		>
			<div class="cluster">
				<Field
					type="checkbox"
					label="Send this email"
					id="em-on"
					name="enabled"
					bind:checked={enabled}
				/>
				{#if sending.every === 'weekly' || sending.every === 'monthly'}
					<Field
						type="select"
						label="Day"
						id="em-day"
						name="day"
						bind:value={day}
						options={sending.days}
					/>
				{/if}
				{#if sending.every}
					<Field
						type="select"
						label="From (church time)"
						id="em-hour"
						name="hour"
						bind:value={hour}
						options={sending.hours}
					/>
				{/if}
				<Button type="submit" variant="secondary">Save</Button>
			</div>
		</form>
	{/if}
	<div class="cluster">
		<form method="POST" action="?/test" use:enhance>
			<Button type="submit" variant="quiet" icon="mail">Send me a test</Button>
		</form>
		{#if sending.sendNow}
			<form method="POST" action="?/sendNow" bind:this={nowForm} use:enhance>
				<Button
					type="button"
					variant="secondary"
					disabled={!canSend}
					onclick={() => (confirming = true)}
				>
					Send now
				</Button>
			</form>
		{/if}
	</div>
	{#if sending.sendNow?.again}
		<p>
			{sending.sendNow.waiting ? 'On its way.' : ''}
			Can send again at {fmtStamp(sending.sendNow.again)}.
		</p>
	{/if}
	{#if note}<p role="status">{note}</p>{/if}
</Card>

<ConfirmSheet
	bind:open={confirming}
	title="Send the {label} now"
	body="It goes in the next few minutes (between 9 am and 8 pm) to everyone due it who has not had this one. It cannot be called back, and Send now rests for 12 hours."
	confirmLabel="Send now"
	onconfirm={() => {
		confirming = false;
		nowForm?.requestSubmit();
	}}
/>
