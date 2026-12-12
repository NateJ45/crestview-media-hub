<script lang="ts">
	// "Bring them in" on a Joined worship sign-up (flow audit package 6): one press gives the worship
	// role (the "Your team" write) and puts them in the band or choir they asked for, now or at
	// their first sign-in (server/bring-in.ts). A phone sign-up asks for the address first, since
	// signing in needs one. Nothing is emailed.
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
	<h3 id="bring-{id}">Bring {first} in</h3>
	{#if done?.placed}
		<p>On the worship team and in {WORDS[done.place]}. Nothing else to do here.</p>
	{:else if done}
		<p>
			On the worship team. They go into {WORDS[done.place]} as soon as they first sign in to the hub.
		</p>
	{:else}
		<p>
			Gives them the worship team in the hub and puts them in {WORDS[place]}, the place they asked
			for. Nobody is emailed: tell them they can sign in with their email.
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
					icon="user"
					{busy}
					busyLabel="Bringing them in"
					disabled={needsEmail && !email.includes('@')}
				>
					Bring {first} in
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
		border-top: 1px solid var(--line);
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
