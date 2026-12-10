<script lang="ts">
	// The choir list (docs/DESIGN.md "Band desk", docs/REFERENCE.md "Choir"): one card to add
	// someone, then who can sing the next four Sundays, then one small card per person with a "Take off" button. The choir has no rota, so
	// there is nothing else to set. First name and last initial only.
	import { enhance } from '$app/forms';
	import { AutoGrid, Button, Card, EmptyState, Field, Hidden } from '#lib/components/ui/index.js';
	import { fmtDay } from '#lib/admin-format.js';
	import AdminHeader from '../../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">{data.members.length} on the choir list</span>
	{/snippet}
</AdminHeader>

{#if form?.message}
	<p class="adm-meta" role="status">{form.message}</p>
{/if}

<Card title="Add someone">
	<form method="POST" action="?/add" use:enhance class="stack">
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
		<Button type="submit" variant="secondary">Add to the choir list</Button>
	</form>
</Card>

{#if data.members.length}
	<AutoGrid>
		{#each data.sundays as s (s.date)}
			<Card title={fmtDay(s.date)}>
				<p>Can sing: {s.yes.length ? s.yes.join(', ') : 'no one yet'}</p>
				<p>Can't: {s.no.length ? s.no.join(', ') : 'no one'}</p>
				<p class="adm-meta">{s.waiting} not answered</p>
			</Card>
		{/each}
	</AutoGrid>
{/if}

{#if !data.members.length}
	<Card title="The choir">
		<EmptyState title="Nobody is on the choir list yet" icon="user-plus">
			Add someone above. They get a welcome, a note each Thursday about Sunday, and one each month.
		</EmptyState>
	</Card>
{:else}
	<AutoGrid>
		{#each data.members as m (m.key)}
			<Card title={m.label}>
				<form method="POST" action="?/end" use:enhance>
					<Hidden fields={{ person: m.key }} />
					<Button type="submit" variant="quiet">Take off the choir list</Button>
				</form>
			</Card>
		{/each}
	</AutoGrid>
{/if}
