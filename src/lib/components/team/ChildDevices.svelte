<script lang="ts">
	// "Sam's devices" (docs/REFERENCE.md "Signing in through a guardian"): the sessions a linked
	// child has signed in on themselves, with one "Sign out everywhere". Shown to a leader
	// (`guardians.manage`, /admin/people/children) and to the guardian (My details, and while looking
	// at the child's hub). Only a rough device name, when and the shared flag: never a token or an
	// address. The button posts to `action`; the server checks the capability or the live link.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { agoWords } from '#lib/admin-queue.js';
	import { Button } from '../ui/index.js';

	let {
		name,
		linkId,
		devices,
		action
	}: {
		/** The child's first name. */
		name: string;
		linkId: number;
		devices: { id: string; name: string; lastSeen: string; shared: boolean }[];
		action: string;
	} = $props();
	let busy = $state(false);
	const now = Date.now();
</script>

<section class="dev" aria-label="{name}'s devices">
	<h4>{name}'s devices</h4>
	{#if devices.length}
		<ul>
			{#each devices as d (d.id)}
				<li>
					<span class="n">{d.name}</span>
					<span class="m">
						{d.lastSeen ? `Last used ${agoWords(d.lastSeen, now)}` : 'Signed in'}{d.shared
							? ', shared computer'
							: ''}
					</span>
				</li>
			{/each}
		</ul>
		<form method="POST" {action} use:busyEnhance={{ busy: (b) => (busy = b), toast: true }}>
			<input type="hidden" name="id" value={linkId} />
			<Button type="submit" size="sm" variant="secondary" {busy}>Sign out everywhere</Button>
		</form>
	{:else}
		<p class="m">{name} is not signed in on any device.</p>
	{/if}
</section>

<style>
	.dev {
		display: grid;
		gap: var(--s-2);
	}
	h4,
	p {
		margin: 0;
	}
	h4 {
		font-size: var(--t-base);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	li {
		display: grid;
		gap: var(--s-1);
	}
	.n {
		font-weight: var(--w-semi);
	}
	.m {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
