<script lang="ts">
	// Under 18s: the list, the supervision prompts and what the hub does. Coordinators and
	// admins only (the load checks). The words about policy are placeholders on purpose.
	import { Badge, Card, DataTable, EmptyState } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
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

	<div class="dash">
		<Card
			class="s-6 m-12"
			sem="supervision"
			title="Check supervision"
			figure={data.flags.length || undefined}
			pad={data.flags.length ? 'flush' : 'line'}
		>
			{#if data.flags.length}
				<SupervisionList flags={data.flags} />
			{:else}
				Nothing to look at in the next eight weeks.
			{/if}
		</Card>

		<Card class="s-6 m-12" sem="guides" title="What the hub does for under 18s">
			<p class="stub">
				<Icon name="info" size={20} />
				<span>
					<strong>Placeholder wording, to be replaced with the church's own policy.</strong> This is not
					a policy and not legal advice.
				</span>
			</p>
			<h3>Enforced by the hub</h3>
			<ul>
				<li>Email and phone sharing stays off until a guardian's agreement is recorded.</li>
				<li>
					A picture noted as having them in it stays off public pages without website consent, and
					its words cannot name them.
				</li>
				<li>No team-area photo of them where "team area" is not agreed.</li>
				<li>Guardian details are shown to coordinators and admins only.</li>
				<li>The marker ends the month after they turn 18. The record is kept, not deleted.</li>
			</ul>
			<h3>Only prompted, for a person to decide</h3>
			<ul>
				<li>"Check supervision" on the rota and first-Sunday pairings. Nothing is blocked.</li>
				<li>Social media consent: the hub posts nothing, so check before you post.</li>
				<li>Noting who is in a picture. The hub cannot tell by itself.</li>
				<li>A guardian's wish for copies of notices is stored. Nothing is sent.</li>
			</ul>
			<p class="hint">
				The prompts only see the rota and first-Sunday plans, not who else is in the building.
			</p>
		</Card>
	</div>
</div>

<style>
	p,
	h3,
	ul {
		margin: 0;
	}
	h3 {
		font-size: var(--t-base);
	}
	ul {
		padding-left: 1.2em;
		display: grid;
		gap: var(--s-1);
	}
	.stub {
		display: flex;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
	}
	.hint {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
