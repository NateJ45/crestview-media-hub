<script lang="ts">
	// "I'm here": one tap at the booth (docs/SWITCH.md, DESIGN.md "I'm here"). Shown on the
	// next-shift card, This Sunday and /my/here, only while the window is open: from 60 minutes
	// before the arrive-by until the service ends. After the tap it says "You're checked in" with
	// an Undo for a few minutes. The server re-checks everything; this only decides what to draw.
	// `here` is null when the switch is off or the person is not on today's rota: nothing shows.
	import { onMount } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, StatusMark } from '#lib/components/ui/index.js';
	import { CHURCH_TZ } from '#lib/service-status.js';
	import type { ArrivalSource, HereState } from '#lib/arrivals.js';

	let {
		here,
		source = 'button',
		full = true,
		label = "I'm here"
	}: {
		here: HereState | null;
		source?: ArrivalSource;
		full?: boolean;
		/** This Sunday already has a station "I'm here" in the live boards, so it says "I've arrived". */
		label?: string;
	} = $props();

	let now = $state(Date.now());
	let busy = $state(false);
	onMount(() => {
		const t = setInterval(() => (now = Date.now()), 15_000);
		return () => clearInterval(t);
	});

	const open = $derived(
		!!here && now >= Date.parse(here.opensAt) && now <= Date.parse(here.closesAt)
	);
	const canUndo = $derived(!!here?.undoUntil && now < Date.parse(here.undoUntil));
	const at = $derived(
		here?.checkedInAt
			? new Intl.DateTimeFormat('en-US', {
					timeZone: CHURCH_TZ,
					hour: 'numeric',
					minute: '2-digit'
				}).format(new Date(here.checkedInAt))
			: ''
	);
</script>

{#if here?.checkedInAt}
	<div class="here" data-tour="here" role="status">
		<StatusMark>You're checked in, {at}</StatusMark>
		{#if canUndo}
			<form
				method="POST"
				action="/my/here?/undo"
				use:busyEnhance={{ toast: true, busy: (b) => (busy = b) }}
			>
				<Button type="submit" variant="quiet" disabled={busy}>Undo</Button>
			</form>
		{/if}
	</div>
{:else if open}
	<form
		class="here"
		data-tour="here"
		method="POST"
		action="/my/here?/checkin"
		use:busyEnhance={{ toast: true, busy: (b) => (busy = b) }}
	>
		<input type="hidden" name="source" value={source} />
		<Button type="submit" variant="secondary" icon="check" {full} disabled={busy}>{label}</Button>
	</form>
{/if}

<style>
	.here {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		margin-block-start: var(--s-3);
	}
	form.here {
		display: block;
	}
</style>
