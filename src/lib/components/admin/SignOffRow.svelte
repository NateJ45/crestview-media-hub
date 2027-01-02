<script lang="ts">
	// "Sign someone off" on the leaders' Today page (DESIGN.md "Leaders on a phone", 2026-12-06):
	// one row under Needs you that is always there, so a leader never has to know where training
	// lives. It opens a sheet of who is learning a job (ready first); a name opens that person's
	// Learning tab with the job in view, where the sign-off button is. Finding only: nothing is
	// written here, the sign-off stays the person page's own action.
	import { Button, Card, EmptyState, ListRow, Sheet } from '#lib/components/ui/index.js';
	import { pickWords, type SignOffPick } from '#lib/signoff-pick.js';

	let { picks, class: extra = '' }: { picks: SignOffPick[]; class?: string } = $props();

	let open = $state(false);
	const ready = $derived(picks.filter((p) => p.ready));
	const learning = $derived(picks.filter((p) => !p.ready));
	const people = $derived(new Set(picks.map((p) => p.person)).size);
	const meta = $derived(
		ready.length
			? `${ready.length} waiting for you`
			: people
				? `${people} ${people === 1 ? 'person is' : 'people are'} learning a job`
				: 'When someone has learned a job'
	);
</script>

{#snippet group(title: string, id: string, rows: SignOffPick[])}
	{#if rows.length}
		<section aria-labelledby={id}>
			<h3 {id} class="gh">{title}</h3>
			<ul class="ui-list">
				{#each rows as p (`${p.person}:${p.job}`)}
					<ListRow title={p.person} meta={pickWords(p)} href={p.href} />
				{/each}
			</ul>
		</section>
	{/if}
{/snippet}

<Card class={extra} pad="flush" label="Training sign-off">
	<ul class="ui-list">
		<ListRow sem="need-signoffs" title="Sign someone off" {meta} onclick={() => (open = true)} />
	</ul>
</Card>

<Sheet
	bind:open
	title="Sign someone off"
	subtitle="Pick who. You choose the Sunday on their page."
	closeLabel="Close"
>
	{#if picks.length === 0}
		<EmptyState title="Nobody is learning a job right now" icon="route" compact>
			Pick anyone from People to start them on a job.
		</EmptyState>
	{:else}
		<div class="groups">
			{@render group('Waiting for you', 'so-ready', ready)}
			{@render group('Learning a job', 'so-learning', learning)}
		</div>
	{/if}
	{#snippet footer()}
		<Button variant="secondary" href="/my/team/people?team=av&view=roster">Someone else</Button>
		<Button variant="quiet" href="/my/learn/team?view=board">Training board</Button>
	{/snippet}
</Sheet>

<style>
	.groups {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.gh {
		margin: 0 0 var(--s-1);
		/* In line with the rows' own inset. */
		padding-inline: var(--card-pad);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
</style>
