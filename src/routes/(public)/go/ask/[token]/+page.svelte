<script lang="ts">
	// Answer one cover ask from the email: the question, what it is about, and two answers side by
	// side. The one the email pressed comes first and is the filled one; either answer is fine.
	import GoFacts from '#lib/components/go/GoFacts.svelte';
	import GoNotice from '#lib/components/go/GoNotice.svelte';
	import GoPage from '#lib/components/go/GoPage.svelte';
	import { Button, Hidden } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let sending = $state<string | null>(null);
	// The hub's own toast starts with the thanks; here the title has said it.
	const said = $derived(form?.message?.replace(/^Thank(s| you)[.!] /, ''));
	const order = $derived(
		data.state !== 'bad' && data.lead === 'no' ? ['no', 'yes'] : ['yes', 'no']
	);
</script>

<svelte:head><title>Can you cover? · Crestview Media &amp; Worship</title></svelte:head>

{#if data.state === 'bad'}
	<GoNotice
		title="This link does not work"
		body="Open the link from the email again, or ask a leader."
	/>
{:else if form?.done || data.state === 'closed'}
	<GoPage
		done={!!form?.done}
		answered={!!form}
		title={form?.done ? 'Thank you' : 'This ask has closed'}
		lede={said ??
			data.closed ??
			'Nothing more to do. A leader will be in touch if they still need you.'}
	/>
{:else}
	<GoPage
		prompt={false}
		title={data.choir
			? `Can you sing on ${data.day}?`
			: `Can you cover ${data.job} on ${data.day}?`}
		lede="Either answer is fine.{data.facts
			? ' You are only on the schedule if you say yes or a leader puts you on.'
			: ''}"
	>
		{#if form?.message}<p class="note-bad" role="alert">{form.message}</p>{/if}
		{#if data.facts}<GoFacts rows={data.facts} />{/if}
		<div class="answers">
			{#each order as answer, i (answer)}
				<form
					method="POST"
					action="?/answer"
					use:busyEnhance={{ busy: (b) => (sending = b ? answer : null) }}
				>
					<Hidden fields={{ answer }} />
					<Button
						type="submit"
						size="lg"
						full
						variant={i ? 'secondary' : 'primary'}
						busy={sending === answer}
						disabled={!!sending && sending !== answer}
					>
						{answer === 'yes' ? 'Yes, I can' : 'No, not this time'}
					</Button>
				</form>
			{/each}
		</div>
	</GoPage>
{/if}

<style>
	.answers {
		display: grid;
		gap: var(--s-3);
	}
	@media (min-width: 640px) {
		.answers {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
