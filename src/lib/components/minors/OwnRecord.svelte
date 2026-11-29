<script lang="ts">
	// An under-18's own view on My details: what is recorded about consent, whether a guardian
	// contact is on file (yes or no, never the details) and how to ask for a change. Adults are
	// given no data, so nothing is drawn for them.
	import { Card } from '../ui/index.js';
	import ConsentRow from './ConsentRow.svelte';
	import { CONSENT_SCOPES, CONSENT_WORDS, monthWords } from '#lib/minors.js';
	import type { OwnMinorView } from '#lib/server/minors.js';

	let { view }: { view: OwnMinorView } = $props();

	const ask = $derived(
		view.coordinators.length
			? new Intl.ListFormat('en-US', { type: 'disjunction' }).format(view.coordinators)
			: 'a coordinator'
	);
</script>

<Card sem="under-18" title="Because you're under 18">
	<p>
		The hub has you as under 18 until the end of {monthWords(view.turns18)}. Nobody else on the team
		can see this.
	</p>
	<div>
		<h3>Photos of you</h3>
		{#each CONSENT_SCOPES as s (s)}
			<ConsentRow label={CONSENT_WORDS[s]} value={view.consent[s]} />
		{/each}
	</div>
	<p>
		<strong>Guardian contact on file:</strong>
		{view.guardianOnFile ? 'Yes' : 'No'}
	</p>
	<p>
		<strong>Sharing your email and phone:</strong>
		{view.sharingLocked ? 'Off and locked' : 'You can choose'}
	</p>
	<p class="hint">Something wrong, or want it changed? Ask {ask}. Only they can change it.</p>
</Card>

<style>
	p,
	h3 {
		margin: 0;
	}
	h3 {
		font-size: var(--t-base);
		margin-bottom: var(--s-2);
	}
	.hint {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
