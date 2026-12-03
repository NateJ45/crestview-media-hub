<script lang="ts">
	// The Sheet's Setup tab, read only: service times (before and after the swap), the next
	// swap date, who the coordinators are and any special services, as tables. Under it, "What's
	// switched on" says in words what is on, off or not set up, and each row links to the card
	// that changes it.
	import { Button, Card, DataTable, EmptyState, SetupSteps } from '#lib/components/ui/index.js';
	import SwitchSummary from '#lib/components/admin/SwitchSummary.svelte';
	import type { Look, Row } from '#lib/components/admin/SwitchSummary.svelte';
	import { AI_WORDS } from '#lib/search/ai-words.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { splitCoordinators } from '#lib/coordinators.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import PushAdminCard from '#lib/components/pwa/PushAdminCard.svelte';
	import SearchSetup from '#lib/components/search/SearchSetup.svelte';
	import { fmtAgo, fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const coordinators = $derived(
		splitCoordinators(data.setup?.coordinators).map((name) => ({ name }))
	);

	const cardOpen = (id: string) => data.cards.some((c) => c.id === id);
	const aiLook = (f: 'ask' | 'meaning' | 'ocr'): { look: Look; word: string } => {
		const s = data.search.ai.find((a) => a.feature === f);
		if (s?.on) return { look: 'on', word: 'On' };
		if (s?.wanted) return { look: 'waiting', word: 'Not set up' };
		return { look: 'off', word: 'Off' };
	};
	const summaryWide = $derived(data.cards.length % 2 === 0);
	const switched = $derived.by<Row[]>(() => {
		const keys = data.push.keys;
		const mode = data.push.mode;
		const rows: Row[] = [
			{
				key: 'push',
				sem: 'phone-push',
				name: 'Phone notices',
				...(!keys
					? { look: 'waiting', word: 'Not set up' }
					: mode === 'on'
						? { look: 'on', word: 'On' }
						: mode === 'test'
							? { look: 'on', word: 'On for test only' }
							: { look: 'off', word: 'Off' }),
				href: '#push-card'
			},
			{
				key: 'forms',
				sem: 'act-report',
				name: 'Forms in the hub',
				...(data.formsInApp ? { look: 'on', word: 'On' } : { look: 'off', word: 'Off' }),
				href: cardOpen('setup-forms') ? '#ss-setup-forms' : '/my/check-in'
			},
			{
				key: 'emails',
				sem: 'emails',
				name: 'Short emails',
				...(data.emailsTried
					? { look: 'waiting', word: 'Being tried' }
					: { look: 'off', word: 'Off' }),
				href: cardOpen('setup-emails') ? '#ss-setup-emails' : '/admin/emails'
			}
		] as Row[];
		for (const f of ['ask', 'meaning', 'ocr'] as const)
			rows.push({
				key: f,
				sem: 'searches',
				name: AI_WORDS[f].title,
				...aiLook(f),
				href: '#search'
			});
		rows.push({
			key: 'here',
			sem: 'confirm',
			name: "I'm here at the booth",
			...(data.arrivals ? { look: 'on', word: 'On' } : { look: 'off', word: 'Off' }),
			href: data.arrivals ? '#booth-card' : '#push-card'
		} as Row);
		return rows;
	});

	type Svc = { name: string; before: string; after: string };
	type Special = { service: string; when: string; times: string };
	const svcCols: Column<Svc>[] = [
		{ key: 'name', label: 'Service' },
		{ key: 'before', label: 'Before the swap' },
		{ key: 'after', label: 'After the swap' }
	];
	const spCols: Column<Special>[] = [
		{ key: 'service', label: 'Service' },
		{ key: 'when', label: 'When' },
		{ key: 'times', label: 'Times' }
	];
	const whoCols: Column<{ name: string }>[] = [{ key: 'name', label: 'Name', type: 'person' }];
</script>

<ContentHeader status="Read only. Change these in the Setup tab of the Sheet." />

{#if !data.setup}
	<Card>
		<EmptyState title="No rota copy yet" icon="clock">
			It appears here after the first sync from the Sheet.
		</EmptyState>
	</Card>
{:else}
	<div class="dash">
		<Card
			tour="setup-services"
			class="s-6 m-12"
			sem="services"
			title="Services"
			level={3}
			pad="flush"
		>
			<DataTable
				sticky={false}
				columns={svcCols}
				rows={data.setup.services}
				rowKey={(s) => s.name}
				caption="Services"
			/>
		</Card>

		<Card tour="setup-swap" class="s-6 m-12" sem="swap-date" title="Next swap date" level={3}>
			{#if data.setup.swapDate}
				<p><strong>{fmtDay(data.setup.swapDate)}</strong></p>
				<p>Service times change from this Sunday.</p>
			{:else}
				<p>None set.</p>
			{/if}
		</Card>

		<Card
			class="s-6 m-12"
			sem="coordinators"
			tour="setup-coordinators"
			title="Coordinators"
			level={3}
			figure={coordinators.length}
		>
			<DataTable
				sticky={false}
				columns={whoCols}
				rows={coordinators}
				rowKey={(c) => c.name}
				caption="Coordinators"
			>
				{#snippet empty()}<p>None named in Setup.</p>{/snippet}
			</DataTable>
			<p>Only the people named here can change the Schedule from the hub.</p>
		</Card>

		<Card
			class="s-6 m-12"
			sem="specials"
			title="Special services"
			level={3}
			figure={data.setup.specials.length}
			pad="flush"
		>
			<DataTable
				sticky={false}
				columns={spCols}
				rows={data.setup.specials}
				rowKey={(s) => `${s.service}${s.when}${s.times}`}
				caption="Special services"
			>
				{#snippet empty()}
					<EmptyState title="None listed" icon="calendar">
						Christmas Eve, Easter and the like go in the Setup tab.
					</EmptyState>
				{/snippet}
			</DataTable>
		</Card>
	</div>
{/if}

<div class="dash" data-tour="setup-more">
	<!-- With an odd number of switch cards the summary takes the free half of a row, so no card
	     runs alone across the page; otherwise it spans the row with its rows in two columns. -->
	<Card
		class={summaryWide ? 's-12 m-12' : 's-6 m-12'}
		sem="confirm"
		title="What's switched on"
		level={3}
	>
		<SwitchSummary rows={switched} wide={summaryWide} />
	</Card>
	{#each data.cards as c (c.id)}
		<SetupSteps
			class="s-6 m-12"
			id={c.id}
			title={c.title}
			lede={c.lede}
			steps={c.steps}
			dismissAction="/admin/setup?/setupAway"
		/>
	{/each}
	<SearchSetup
		units={data.search.units}
		built={data.search.builtAt ? fmtAgo(data.search.builtAt, Date.now()).toLowerCase() : ''}
		ai={data.search.ai}
		voice={data.search.voice}
		canReindex={data.search.canReindex}
		canSwitch={data.search.canSwitch}
		message={form?.message ?? null}
	/>
	<PushAdminCard class="s-12 m-12" push={data.push} />
	{#if data.arrivals}
		<Card class="s-12 m-12" sem="confirm" title="Booth check-in code" titleId="booth-card" pad="lg">
			<p>
				A code to print and put up in the booth. Scanning it opens the I'm here page; the person
				still signs in and taps the button.
			</p>
			<Button variant="secondary" icon="print" href="/admin/setup/booth-code">
				Open the printable code
			</Button>
		</Card>
	{/if}
</div>
