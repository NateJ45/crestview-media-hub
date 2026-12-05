<script lang="ts">
	// "Go to <item>?" (DESIGN.md "Booth lamps", docs/REFERENCE.md "Booth bridge"): ProPresenter has moved to
	// a presentation that names the next item, so the caller is offered the move. An offer only:
	// nothing moves until it is pressed, and the press is the same guarded Go as the big button
	// (it names the item it saw, so a stale offer is refused, never a skip). "Not now" hides this
	// one offer on this screen.
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import { expand } from '#lib/motion.js';
	import { sem } from '#lib/semantics.js';
	import type { LiveRunClient } from '#lib/live-run-client.svelte.js';

	let { lr }: { lr: LiveRunClient } = $props();

	let hidden = $state<string[]>([]);
	const offer = $derived(lr.state.offer);
	const key = $derived(offer ? `${offer.from}:${offer.to}:${offer.title}` : '');
	const shown = $derived(!!offer && !hidden.includes(key));
	const s = sem('booth-pp');

	async function go() {
		if (!offer) return;
		await lr.call('go', { from: offer.from, to: offer.to });
	}
</script>

{#if shown && offer}
	<div class="offer" role="status" transition:expand>
		<span class="ic" data-hue={s.hue}><Icon name={s.icon} size={20} stroke={2.2} /></span>
		<p>
			<strong>The slides are on {offer.title}.</strong>
			<span>Go to it now?</span>
		</p>
		<div class="acts">
			<Button size="sm" iconEnd="arrow-right" disabled={lr.busy} onclick={go}>
				Go to {offer.title}
			</Button>
			<Button variant="quiet" size="sm" onclick={() => (hidden = [...hidden, key])}>Not now</Button>
		</div>
	</div>
{/if}

<style>
	.offer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1), var(--ring-acc);
	}
	.ic {
		display: inline-flex;
		color: var(--hue);
	}
	p {
		flex: 1 1 14rem;
		margin: 0;
		display: grid;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	strong {
		color: var(--ink);
		font-size: var(--t-base);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
