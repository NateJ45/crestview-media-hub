<script lang="ts">
	// The Choir view of People (docs/DESIGN.md "Band desk", docs/REFERENCE.md "Choir"; it was /admin/worship/band/choir): the list first, one
	// row per person with "Take off" (a button and the row menu, the same post), "Add someone" in
	// the header opening a sheet (like the AV Roster), then who can sing the next four Sundays. The
	// choir has no rota, so there is nothing else to set. First name and last initial only.
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import {
		AutoGrid,
		Button,
		Card,
		EmptyState,
		Field,
		Hidden,
		ListRow,
		Sheet
	} from '#lib/components/ui/index.js';
	import { menuAction } from '#lib/forms/enhance.js';
	import { fmtDay } from '#lib/admin-format.js';
	import AnswerRow from '#lib/components/worship/AnswerRow.svelte';
	import type { ChoirDesk } from '#lib/server/choir-route.js';

	let { desk, form = null }: { desk: ChoirDesk; form?: { message?: string } | null } = $props();
	let adding = $state(page.url.searchParams.get('add') === '1');
	// One Sunday's answers, person by person: opened from its card.
	let answersFor = $state('');
	let answersOpen = $state(false);
	const sunday = $derived(desk.sundays.find((s) => s.date === answersFor));
</script>

<div class="bar">
	<span class="adm-meta">{desk.members.length} on the choir list</span>
	<Button type="button" icon="plus" onclick={() => (adding = true)}>Add someone</Button>
</div>

{#if form?.message}
	<p class="adm-meta" role="status">{form.message}</p>
{/if}

<Card title="The choir" figure={desk.members.length || undefined} pad="flush">
	{#if !desk.members.length}
		<EmptyState art="music" title="Nobody is on the choir list yet" icon="user-plus">
			Press Add someone. They get a welcome, a note each Thursday about Sunday, and one each month.
		</EmptyState>
	{:else}
		<ul class="ui-list">
			{#each desk.members as m (m.key)}
				<ListRow
					title={m.label}
					menu={() => ({
						label: m.label,
						groups: [
							[
								{
									label: 'Take off the choir list',
									danger: true,
									onselect: () => menuAction('?/choirEnd', { person: m.key })
								}
							]
						]
					})}
				>
					{#snippet trailing()}
						<form method="POST" action="?/choirEnd" use:enhance>
							<Hidden fields={{ person: m.key }} />
							<Button type="submit" variant="quiet" size="sm">Take off</Button>
						</form>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{/if}
</Card>

{#if desk.members.length}
	<AutoGrid gap="var(--gutter)">
		{#each desk.sundays as s (s.date)}
			<Card title={fmtDay(s.date)}>
				<p>Can sing: {s.yes.length ? s.yes.join(', ') : 'no one yet'}</p>
				<p>Can't: {s.no.length ? s.no.join(', ') : 'no one'}</p>
				<p class="adm-meta">{s.waiting} not answered</p>
				<Button
					variant="quiet"
					size="sm"
					type="button"
					onclick={() => {
						answersFor = s.date;
						answersOpen = true;
					}}
				>
					Answers<span class="visually-hidden">, {fmtDay(s.date)}</span>
				</Button>
			</Card>
		{/each}
	</AutoGrid>
{/if}

<Sheet
	bind:open={answersOpen}
	title={sunday ? `Answers for ${fmtDay(sunday.date)}` : 'Answers'}
	width="narrow"
>
	{#if sunday}
		<ul class="ui-list">
			{#each sunday.people as p (p.key)}
				<AnswerRow
					name={p.label}
					answer={p.answer}
					kind="choir"
					action="choirRecord"
					fields={{ date: sunday.date, person: p.key }}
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
</Sheet>

<Sheet bind:open={adding} title="Add someone to the choir" width="narrow">
	<form
		method="POST"
		action="?/choirAdd"
		class="stack"
		use:enhance={() =>
			async ({ result, update }) => {
				await update();
				if (result.type === 'success') adding = false;
			}}
	>
		<Field
			type="select"
			id="choir-add"
			name="person"
			label="Who"
			value=""
			hint="Anyone on the Roster, or anyone on the Worship team. They get the choir emails at the address they were added with."
			options={[
				{ value: '', label: 'Pick a name' },
				...desk.picks.map((p) => ({ value: p.key, label: p.label }))
			]}
		/>
		<Button type="submit">Add to the choir list</Button>
	</form>
</Sheet>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		margin-block-end: var(--s-3);
	}
</style>
