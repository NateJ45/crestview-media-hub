<script lang="ts">
	// "Call the service", for whoever holds `live.call`, on the day: one button per service not
	// finished, behind a confirm, with the pre-flight line as a reminder (never a block).
	import { serviceName } from '#lib/catalog.js';
	import Button from '../ui/Button.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import { withAmPm } from '#lib/team.js';
	import type { ServiceName } from '#lib/team.js';
	import type { LiveRunClient } from '#lib/live-run-client.svelte.js';

	let {
		lr,
		services
	}: {
		lr: LiveRunClient;
		/** `note` is the pre-flight line, when there is one. */
		services: { service: ServiceName; time: string | null; note?: string }[];
	} = $props();

	let asking = $state<(typeof services)[number] | null>(null);
	let open = $state(false);

	const name = (s: (typeof services)[number]) =>
		s.time ? `${withAmPm(s.time)} ${serviceName(s.service)}` : serviceName(s.service);

	async function start() {
		if (!asking) return;
		if (await lr.call('start', { service: asking.service })) open = false;
	}
</script>

{#if lr.state.canCall && !lr.live}
	{#each services as s (s.service)}
		<Button
			variant="secondary"
			icon="play"
			data-tour="call-start"
			onclick={() => {
				asking = s;
				open = true;
			}}
		>
			Call the {name(s)} service
		</Button>
	{/each}
{/if}

<Sheet bind:open title="Start calling?" width="narrow">
	{#if asking}
		<p>
			You will call the {name(asking)} service. Everyone's screens follow your Go until the last item
			or End.
		</p>
		{#if asking.note}<p><strong>Pre-flight:</strong> {asking.note}.</p>{/if}
		{#if lr.message}<p role="alert">{lr.message}</p>{/if}
	{/if}
	{#snippet footer()}
		<Button icon="play" busy={lr.busy} onclick={start}>Start now</Button>
		<Button variant="secondary" onclick={() => (open = false)}>Not yet</Button>
	{/snippet}
</Sheet>

<style>
	p {
		margin: 0;
	}
</style>
