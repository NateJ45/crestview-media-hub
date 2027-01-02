<script lang="ts">
	// The choir on the service page's Teams (docs/REFERENCE.md "Choir"): who can sing this Sunday,
	// who can't and how many have not answered, and, for a leader who may (`choir.manage`; the part
	// is not in anyone else's data), each member's answer with the form that writes down one they
	// were told. It was the choir list's four Sundays; here it is the one date. First name and last
	// initial only. Nobody is messaged by writing an answer down.
	import { Button, Card } from '#lib/components/ui/index.js';
	import AnswerRow from '#lib/components/worship/AnswerRow.svelte';
	import { expand } from '#lib/motion.js';
	import type { ChoirPart } from '#lib/service-page.js';

	let { choir }: { choir: ChoirPart } = $props();
	let open = $state(false);
</script>

<Card title="Choir" figure={choir.people.length}>
	<p>Can sing: {choir.yes.length ? choir.yes.join(', ') : 'no one yet'}</p>
	<p>Can't: {choir.no.length ? choir.no.join(', ') : 'no one'}</p>
	<p class="meta">{choir.waiting} not answered</p>
	<Button
		variant="quiet"
		size="sm"
		type="button"
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		Answers
	</Button>
	{#if open}
		<ul class="ui-list" transition:expand>
			{#each choir.people as p (p.key)}
				<AnswerRow
					name={p.label}
					answer={p.answer}
					kind="choir"
					action="choirRecord"
					fields={{ date: choir.date, person: p.key }}
					info={{
						told: '',
						by: p.recordedBy,
						reason: p.reason,
						suggested: p.suggested,
						own: p.own
					}}
				/>
			{/each}
		</ul>
	{/if}
</Card>

<style>
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
