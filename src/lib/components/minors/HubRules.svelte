<script lang="ts">
	// What the hub enforces and what it only prompts. The policy words are placeholders on purpose.
	import { Card } from '../ui/index.js';
	import Icon from '../Icon.svelte';

	let { class: extra = '' }: { class?: string } = $props();
</script>

<Card class={extra} sem="guides" title="What the hub does for under 18s">
	<p class="stub">
		<Icon name="info" size={20} />
		<span>
			<strong>Placeholder wording, to be replaced with the church's own policy.</strong> This is not a
			policy and not legal advice.
		</span>
	</p>
	<h3>Enforced by the hub</h3>
	<ul>
		<li>Email and phone sharing stays off until a guardian's agreement is recorded.</li>
		<li>
			A picture noted as having them in it stays off public pages without website consent, and its
			words cannot name them.
		</li>
		<li>No team-area photo of them where "team area" is not agreed.</li>
		<li>Guardian details are shown to leaders and admins only.</li>
		<li>The marker ends the month after they turn 18. The record is kept, not deleted.</li>
	</ul>
	<h3>Only prompted, for a person to decide</h3>
	<ul>
		<li>"Check supervision" on the schedule and first-Sunday pairings. Nothing is blocked.</li>
		<li>Social media consent: the hub posts nothing, so check before you post.</li>
		<li>Noting who is in a picture. The hub cannot tell by itself.</li>
		<li>A guardian's wish for copies of notices is stored. Nothing is sent.</li>
	</ul>
	<p class="hint">
		The prompts only see the schedule and first-Sunday plans, not who else is in the building.
	</p>
</Card>

<style>
	p,
	h3,
	ul {
		margin: 0;
	}
	h3 {
		font-size: var(--t-base);
	}
	ul {
		padding-left: 1.2em;
		display: grid;
		gap: var(--s-1);
	}
	.stub {
		display: flex;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
	}
	.hint {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
