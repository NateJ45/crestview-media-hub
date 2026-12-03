<script lang="ts">
	// "I'm here": one tap at the booth (docs/SWITCH.md, DESIGN.md "I'm here"). Shown on the
	// next-shift card, This Sunday and /my/here, only while the window is open: from 60 minutes
	// before the arrive-by until the service ends. After the tap it says "You're checked in" with
	// an Undo for a few minutes. The server re-checks everything; this only decides what to draw.
	// `here` is null when the switch is off or the person is not on today's rota: nothing shows.
	// A page that docks the tap in its `ActionBar` (This Sunday, /my/here on a phone) passes
	// `formId` and `phone="hide"`: the form stays in the page, its own button is not drawn under
	// 1024px, and the bar's button submits it by id.
	import { onMount } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, StatusMark } from '#lib/components/ui/index.js';
	import { CHURCH_TZ } from '#lib/service-status.js';
	import type { ArrivalSource, HereState } from '#lib/arrivals.js';

	let {
		here,
		source = 'button',
		full = true,
		variant = 'secondary',
		size = 'md',
		formId,
		part = 'all',
		phone = 'show',
		busy = $bindable(false)
	}: {
		here: HereState | null;
		source?: ArrivalSource;
		full?: boolean;
		/** Primary only where the tap is the page's one job (/my/here). */
		variant?: 'primary' | 'secondary';
		size?: 'md' | 'lg';
		/** The check-in form's id, so a docked bar's button can submit it. */
		formId?: string;
		/** `done`: only the checked-in line with Undo (a docked bar's status). `button`: only the tap. */
		part?: 'all' | 'button' | 'done';
		/** Under 1024px: `hide` draws nothing (the docked bar shows both states), `done` draws only
		 *  the checked-in line (the bar holds the tap). */
		phone?: 'show' | 'hide' | 'done';
		busy?: boolean;
	} = $props();

	let now = $state(Date.now());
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
	{#if part !== 'button'}
		<div
			class="here"
			class:bare={part === 'done'}
			class:nophone={phone === 'hide'}
			data-tour={part === 'done' ? undefined : 'here'}
			role="status"
		>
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
	{/if}
{:else if open && part !== 'done'}
	<form
		id={formId}
		class="here"
		class:nophone={phone !== 'show'}
		data-tour="here"
		method="POST"
		action="/my/here?/checkin"
		use:busyEnhance={{ toast: true, busy: (b) => (busy = b) }}
	>
		<input type="hidden" name="source" value={source} />
		<Button type="submit" {variant} {size} icon="check" {full} disabled={busy}>I'm here</Button>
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
	.here.bare {
		flex: 1;
		margin-block-start: 0;
	}
	form.here {
		display: block;
	}
	/* Docked by the page under 1024px: the form stays (the bar's button submits it by id). */
	@media (max-width: 1023.98px) {
		.here.nophone {
			display: none;
		}
	}
</style>
