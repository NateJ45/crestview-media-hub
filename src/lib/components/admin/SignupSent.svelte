<script lang="ts">
	// After "Reply": the leader's mail (or messages) should have opened with a note started. The hub
	// cannot see whether it was sent, and sends nothing itself, so it asks. Where no mail app is set
	// up nothing opens at all, so the address and the note can be copied.
	import { Button } from '../ui/index.js';
	import { copyText } from '../ui/context-menu.svelte.js';
	import { expand } from '#lib/motion.js';

	let {
		first,
		by,
		contact,
		note,
		onsent,
		onnot
	}: {
		/** The first name of whoever gets the note. */
		first: string;
		by: 'email' | 'text';
		contact: string;
		note: string;
		onsent: () => void;
		onnot: () => void;
	} = $props();
</script>

<div class="sent" transition:expand role="group" aria-label="Did you send it?">
	<p>
		<strong>Did you send it?</strong>
		Your {by === 'email' ? 'email' : 'messages'} should have opened with a note to {first} started.
	</p>
	<div class="acts">
		<Button type="button" size="sm" icon="check" onclick={onsent}>I sent it</Button>
		<Button type="button" size="sm" variant="quiet" onclick={onnot}>Not yet</Button>
	</div>
	<div class="acts">
		<span class="sub">Nothing opened?</span>
		<span class="pair">
			<Button
				type="button"
				size="sm"
				variant="quiet"
				icon="copy"
				onclick={() => void copyText(contact)}
			>
				Copy {by === 'email' ? 'address' : 'number'}
			</Button>
			<Button
				type="button"
				size="sm"
				variant="quiet"
				icon="copy"
				onclick={() => void copyText(note)}
			>
				Copy note
			</Button>
		</span>
	</div>
</div>

<style>
	.sent {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--well);
	}
	p {
		margin: 0;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	/* Both on one line; on a line of their own their icons start where the words do. */
	.pair {
		display: flex;
		flex-wrap: wrap;
		margin-inline-start: calc(var(--s-4) * -1);
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
