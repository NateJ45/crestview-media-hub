<script lang="ts">
	// What somebody who signed up asked, and how to reach them: the same facts in the same look in their
	// panel on Sign-ups (EnquiryPanel) and on home's "Needs you" (SignupAnswer).
	import { contactHref } from '#lib/contact-link.js';

	let {
		contact,
		job,
		question = null,
		more = []
	}: {
		contact: string;
		job: string;
		/** "Anything you'd like to ask?", as typed; null when they left it empty. */
		question?: string | null;
		/** What else this screen knows about them, each with its name. */
		more?: readonly (readonly [string, string])[];
	} = $props();

	// The bare address or the digits only, never anything typed after them.
	const href = $derived(contactHref(contact));
</script>

<dl>
	<dt>Reach them</dt>
	<dd>
		{#if href}<a {href}>{contact}</a>{:else}{contact}{/if}
	</dd>
	<dt>Signed up for</dt>
	<dd>{job}</dd>
	{#if question}
		<dt>They asked</dt>
		<dd class="q">{question}</dd>
	{/if}
	{#each more as [name, words] (name)}
		<dt>{name}</dt>
		<dd>{words}</dd>
	{/each}
</dl>

<style>
	dl {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: var(--s-2) var(--s-4);
		margin: 0;
	}
	dt {
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	/* Their question, as typed: line breaks kept. */
	.q {
		white-space: pre-line;
	}
</style>
