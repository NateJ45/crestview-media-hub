<script lang="ts">
	// "Add to the band" (or the choir) in a worship sign-up's panel (flow audit package 6): one press
	// gives the worship role (the "Your team" write), puts them in the band or choir they asked for,
	// now or at their first sign-in, and says Joined (server/bring-in.ts). A phone sign-up asks for
	// the address first, since signing in needs one. Nothing is emailed.
	import { Button, Field } from '../ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { rise } from '#lib/motion.js';

	type Place = 'band' | 'choir' | 'both';
	let {
		id,
		name,
		place,
		done,
		needsEmail
	}: {
		id: string;
		name: string;
		place: Place;
		done: { place: Place; placed: boolean } | null;
		needsEmail: boolean;
	} = $props();

	const WORDS: Record<Place, string> = {
		band: 'the band',
		choir: 'the choir',
		both: 'the band and the choir'
	};
	const first = $derived(name.trim().split(/\s+/)[0] || 'them');
	let email = $state('');
	let busy = $state(false);
</script>

<section class="bring" aria-labelledby="bring-{id}" in:rise={{ duration: 180 }}>
	<h3 id="bring-{id}">{done ? 'On the worship team' : `Add ${first} to ${WORDS[place]}`}</h3>
	{#if done?.placed}
		<p>{first} is in {WORDS[done.place]}. Nothing else to do here.</p>
	{:else if done}
		<p>{first} goes into {WORDS[done.place]} as soon as they first sign in to the hub.</p>
	{:else}
		<p>
			They asked for {WORDS[place]}. They can sign in to the hub from now on, and nothing is sent to
			them, so tell them in your reply.
		</p>
		<form
			method="POST"
			action="?/bringIn"
			class="form"
			use:busyEnhance={{ toast: true, reset: false, busy: (b) => (busy = b) }}
		>
			<input type="hidden" name="id" value={id} />
			{#if needsEmail}
				<Field
					label="Their email"
					id="bring-email-{id}"
					name="email"
					type="email"
					autocomplete="off"
					bind:value={email}
					hint="They gave a phone number. Signing in needs an email address."
				/>
			{/if}
			<div>
				<Button
					type="submit"
					icon="plus"
					{busy}
					busyLabel="Adding"
					disabled={needsEmail && !email.includes('@')}
				>
					Add {first}
				</Button>
			</div>
		</form>
	{/if}
</section>

<style>
	.bring {
		display: grid;
		gap: var(--s-2);
		margin-top: var(--s-4);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	h3 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	p {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.form {
		display: grid;
		gap: var(--s-3);
	}
</style>
