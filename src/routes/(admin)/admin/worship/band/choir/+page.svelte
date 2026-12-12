<script lang="ts">
	// The choir list (docs/DESIGN.md "Band desk", docs/REFERENCE.md "Choir"): the list first, one
	// row per person with "Take off" (a button and the row menu, the same post), "Add someone" in
	// the header opening a sheet (like the AV Roster), then who can sing the next four Sundays. The
	// choir has no rota, so there is nothing else to set. First name and last initial only.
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
	import AdminHeader from '../../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let adding = $state(false);
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">{data.members.length} on the choir list</span>
	{/snippet}
	{#snippet actions()}
		<Button type="button" icon="plus" onclick={() => (adding = true)}>Add someone</Button>
	{/snippet}
</AdminHeader>

{#if form?.message}
	<p class="adm-meta" role="status">{form.message}</p>
{/if}

<Card title="The choir" figure={data.members.length || undefined} pad="flush">
	{#if !data.members.length}
		<EmptyState title="Nobody is on the choir list yet" icon="user-plus">
			Press Add someone. They get a welcome, a note each Thursday about Sunday, and one each month.
		</EmptyState>
	{:else}
		<ul class="ui-list">
			{#each data.members as m (m.key)}
				<ListRow
					title={m.label}
					menu={() => ({
						label: m.label,
						groups: [
							[
								{
									label: 'Take off the choir list',
									danger: true,
									onselect: () => menuAction('?/end', { person: m.key })
								}
							]
						]
					})}
				>
					{#snippet trailing()}
						<form method="POST" action="?/end" use:enhance>
							<Hidden fields={{ person: m.key }} />
							<Button type="submit" variant="quiet" size="sm">Take off</Button>
						</form>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{/if}
</Card>

{#if data.members.length}
	<AutoGrid gap="var(--gutter)">
		{#each data.sundays as s (s.date)}
			<Card title={fmtDay(s.date)}>
				<p>Can sing: {s.yes.length ? s.yes.join(', ') : 'no one yet'}</p>
				<p>Can't: {s.no.length ? s.no.join(', ') : 'no one'}</p>
				<p class="adm-meta">{s.waiting} not answered</p>
			</Card>
		{/each}
	</AutoGrid>
{/if}

<Sheet bind:open={adding} title="Add someone to the choir" width="narrow">
	<form
		method="POST"
		action="?/add"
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
			hint="Anyone on the Roster, or a worship person who has signed in. They get the choir emails at the address they sign in with."
			options={[
				{ value: '', label: 'Pick a name' },
				...data.picks.map((p) => ({ value: p.key, label: p.label }))
			]}
		/>
		<Button type="submit">Add to the choir list</Button>
	</form>
</Sheet>
