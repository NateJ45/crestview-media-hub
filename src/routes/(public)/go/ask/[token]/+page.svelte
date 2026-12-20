<script lang="ts">
	// Answer one cover ask from the email. Two buttons; the one the email pressed comes first.
	import GoPage from '#lib/components/go/GoPage.svelte';
	import { Button, Card, EmptyState, Hidden } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let saving = $state(false);
	const busy = (v: boolean) => (saving = v);
	const order = $derived(
		data.state !== 'bad' && data.lead === 'no' ? ['no', 'yes'] : ['yes', 'no']
	);
</script>

<svelte:head><title>Can you cover? · Crestview Media &amp; Worship</title></svelte:head>

<GoPage prompt={false}>
	{#if data.state === 'bad'}
		<Card pad="lg" label="This link does not work">
			<EmptyState art={null} title="This link does not work" icon="mail">
				Open the link from the email again, or ask a leader.
			</EmptyState>
		</Card>
	{:else if form?.done || data.state === 'closed'}
		<Card pad="lg" label="Cover">
			<EmptyState title={form?.done ? 'Thank you' : 'This ask has closed'} icon="check">
				{form?.message ??
					data.closed ??
					'Nothing more to do. A leader will be in touch if they still need you.'}
			</EmptyState>
		</Card>
	{:else}
		<Card pad="lg" label="Can you cover?">
			<EmptyState
				title={data.choir
					? `Can you sing on ${data.day}?`
					: `Can you cover ${data.job} on ${data.day}?`}
				icon="team"
			>
				{#if data.facts}
					{#each data.facts as [k, v] (k)}{k}: <strong>{v}</strong><br />{/each}
					<br />
					Either answer is fine. You are only on the rota if you say yes or a leader puts you on.
				{:else}
					Either answer is fine.
				{/if}
				{#if form?.message}<br /><strong role="alert">{form.message}</strong>{/if}
				{#snippet action()}
					{#each order as answer, i (answer)}
						<form method="POST" action="?/answer" use:busyEnhance={{ busy }}>
							<Hidden fields={{ answer }} />
							<Button type="submit" size="lg" full variant={i ? 'quiet' : undefined} busy={saving}>
								{answer === 'yes' ? 'Yes, I can' : 'No, not this time'}
							</Button>
						</form>
					{/each}
				{/snippet}
			</EmptyState>
		</Card>
	{/if}
</GoPage>
