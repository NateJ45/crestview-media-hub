<script lang="ts">
	// Under 18s: the list, the supervision prompts and what the hub does. Coordinators and
	// admins only (the load checks). The words about policy are placeholders on purpose.
	import { Badge, Button, Card, DataTable, EmptyState } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import HubRules from '#lib/components/minors/HubRules.svelte';
	import PeopleChips from '#lib/components/minors/PeopleChips.svelte';
	import SupervisionList from '#lib/components/minors/SupervisionList.svelte';
	import { answerWords, CONSENT_SCOPES, CONSENT_WORDS } from '#lib/minors.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Row = (typeof data.minors)[number];
	type Scope = (typeof CONSENT_SCOPES)[number];

	const columns: Column<Row>[] = [
		{ key: 'person', label: 'Name', type: 'person', sortable: true },
		{ key: 'turns18', label: 'Turns 18', type: 'custom', value: (r) => r.turns18Words },
		{
			key: 'guardian',
			label: 'Guardian',
			type: 'custom',
			value: (r) => (r.guardianOnFile ? 'On file' : 'Missing')
		},
		...CONSENT_SCOPES.map((s): Column<Row> => ({
			key: s,
			label: CONSENT_WORDS[s],
			type: 'custom',
			value: (r) => answerWords(r.consent[s])
		})),
		{
			key: 'sharing',
			label: 'Contact sharing',
			type: 'custom',
			value: (r) => (r.sharing === true ? 'Agreed' : 'Locked off')
		}
	];
	const missing = $derived(data.minors.filter((m) => !m.guardianOnFile).length);
</script>

{#snippet answer(a: boolean | null)}
	<Badge tone={a === true ? 'ok' : a === false ? 'warn' : 'neutral'}>
		<Icon name={a === true ? 'check' : a === false ? 'info' : 'clock'} size={14} />
		{answerWords(a)}
	</Badge>
{/snippet}

<AdminHeader
	title="Under 18s"
	lede="Who is under 18, what is recorded for them, and what the hub does about it."
	status="{data.minors.length} under 18{missing ? `, ${missing} with no guardian contact` : ''}"
/>

<div class="stack">
	<PeopleChips on="under-18" count={data.minors.length} />
	<div>
		<Button href="/admin/people/safeguarding" variant="secondary" icon="shield">
			Safeguarding dates
		</Button>
	</div>

	<DataTable
		{columns}
		rows={data.minors}
		rowKey={(r) => r.person}
		caption="Everyone under 18"
		href={(r) => `/admin/people/${encodeURIComponent(r.person)}#under-18`}
	>
		{#snippet cell(r, col)}
			{#if col.key === 'turns18'}
				{r.turns18Words}{r.onRoster ? '' : ' (not on the Roster under this name)'}
			{:else if col.key === 'guardian'}
				<Badge tone={r.guardianOnFile ? 'ok' : 'warn'}>
					<Icon name={r.guardianOnFile ? 'check' : 'alert'} size={14} />
					{r.guardianOnFile ? 'On file' : 'Missing'}
				</Badge>
			{:else if col.key === 'sharing'}
				<Badge tone={r.sharing === true ? 'ok' : 'neutral'}>
					<Icon name={r.sharing === true ? 'check' : 'shield'} size={14} />
					{r.sharing === true ? 'Agreed' : 'Locked off'}
				</Badge>
			{:else}
				{@render answer(r.consent[col.key as Scope])}
			{/if}
		{/snippet}
		{#snippet empty()}
			<EmptyState title="Nobody is marked as under 18" icon="team">
				Open someone's page under Everyone and use the Under 18 card.
			</EmptyState>
		{/snippet}
	</DataTable>

	<div class="cols-2">
		<Card
			sem="supervision"
			title="Check supervision"
			figure={data.flags.length || undefined}
			pad={data.flags.length ? 'flush' : 'line'}
		>
			{#if data.flags.length}
				<SupervisionList flags={data.flags} />
			{:else}
				<EmptyState variant="line" title="Nothing to look at in the next eight weeks." />
			{/if}
		</Card>

		<HubRules />
	</div>
</div>
