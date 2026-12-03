<script lang="ts">
	// Draft rota: the hub's helper suggests who could fill open jobs (nothing is written until a
	// suggestion is accepted); under it the Sheet's own Draft Rota tab (contract 1.9). Coordinators
	// make a new draft (the Sheet's fillDraftRota), change any cell (a row opens a side panel with
	// the same EditCell as the Schedule, each save checked against what the Sheet holds), and copy
	// it into the Schedule (applyDraftRota: only empty jobs, away and same-service checks kept).
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { plural } from '#lib/format.js';
	import { NOT_NEEDED, SERVICE_SLOT_KEYS, type ServiceSlotKey } from '#lib/rota-types.js';
	import { SLOT_INFO, cellKey, shown } from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import {
		Badge,
		Button,
		Card,
		DataTable,
		DetailPanel,
		EmptyState,
		Field,
		JobCell,
		ListRow,
		SectionHeader,
		StatusMark
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import DraftHelper from '#lib/components/admin/DraftHelper.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import EditCell from '../EditCell.svelte';
	import { fmtDay, fmtStamp, rowLabel } from '../format.js';
	import type { PageProps } from './$types';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let { data }: PageProps = $props();
	type Row = (typeof data.draft)[number];

	const edits = new CellEdits();
	const gaps = $derived(
		data.draft.reduce((n, s) => n + SERVICE_SLOT_KEYS.filter((k) => s.slots[k] === '').length, 0)
	);
	const neededIn = (s: Row) => SERVICE_SLOT_KEYS.filter((k) => s.slots[k] === '').length;

	// The side panel: one draft row at a time.
	let panelOpen = $state(false);
	let selId = $state('');
	const sel = $derived(data.draft.find((s) => s.id === selId));
	const open = (s: Row) => {
		selId = s.id;
		panelOpen = true;
	};

	// The Schedule's own pick lists, so the draft offers exactly what the Sheet accepts.
	function slotOptions(k: ServiceSlotKey) {
		const list = data.choices.slots?.[k]?.length
			? data.choices.slots[k]!
			: [NOT_NEEDED, ...data.names];
		return [
			{ value: '', label: 'Needed' },
			...list.filter((v) => v !== '').map((v) => ({ value: v, label: shown(v) }))
		];
	}
	const options = $derived(
		Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [k, slotOptions(k)])) as Record<
			ServiceSlotKey,
			{ value: string; label: string }[]
		>
	);
	const personOptions = $derived([
		{ value: '', label: 'Nobody yet' },
		{ value: NOT_NEEDED, label: 'Nobody (—)' },
		...data.names.map((n) => ({ value: n, label: n }))
	]);

	// Make a new draft / copy it into the Schedule.
	let weeks = $state('');
	let until = $state('');
	let making = $state(false);
	let copying = $state(false);
	let confirmCopy = $state(false);
	let said = $state<{ run: string; message: string; ok: boolean } | null>(null);
	const watch = (run: 'fill' | 'apply', busy: (b: boolean) => void) => ({
		busy,
		reset: false,
		after: (r: { type: string; data?: Record<string, unknown> }) => {
			confirmCopy = false;
			const message = typeof r.data?.message === 'string' ? r.data.message : '';
			if (message) said = { run, message, ok: r.type === 'success' };
		}
	});

	const madeLine = $derived(
		data.draftMeta?.filledAt
			? `Made ${fmtStamp(data.draftMeta.filledAt)}.`
			: data.draft.length
				? 'Made in the Sheet.'
				: ''
	);
	const untilLine = $derived(
		data.draftMeta?.until
			? `The Sheet's "Apply until" is ${fmtDay(data.draftMeta.until)}.`
			: 'The Sheet has no "Apply until" date, so a blank date copies the whole draft.'
	);

	// A phone row per Sunday: the date, one chip (N needed or All filled), the jobs two to a
	// line (Not needed left out), then standby and learning when there are any.
	const columns: Column<Row>[] = [
		{
			key: 'date',
			label: 'Sunday',
			type: 'text',
			value: (s) => rowLabel(s, data.draft),
			role: 'primary',
			minWidth: '8.5rem'
		},
		{
			key: 'needed',
			label: 'Still needed',
			type: 'chip',
			role: 'status',
			value: (s) => (neededIn(s) ? `${neededIn(s)} needed` : 'All filled'),
			tone: (s) => (neededIn(s) ? 'warn' : 'ok')
		},
		...SERVICE_SLOT_KEYS.map((k): Column<Row> => ({
			key: k,
			label: `${SLOT_INFO[k].service} ${SLOT_INFO[k].job}`,
			type: 'custom',
			role: 'tile',
			phoneHide: (s) => s.slots[k] === NOT_NEEDED
		})),
		{ key: 'standby', label: 'Standby', type: 'text', role: 'detail' },
		{ key: 'learning', label: 'Learning', type: 'text', role: 'detail' }
	];
</script>

<AdminHeader
	status={data.helper
		? `${plural(data.helper.open, 'open job')} in the next ${data.helper.weeks} weeks.`
		: 'Read only.'}
/>

{#if data.helper}
	<DraftHelper helper={data.helper} canEdit={data.canEdit} />
{/if}

<SectionHeader title="The Sheet's own draft" />
<p class="fine">
	{data.draft.length
		? `${plural(data.draft.length, 'service')}, ${plural(gaps, 'job')} still needed. ${madeLine}`
		: 'Nothing in the Draft Rota tab yet.'}
	{data.canEdit && data.draft.length ? 'Open a Sunday to change it.' : ''}
</p>

{#if data.canRun}
	<div class="dash" data-tour="draft-runs">
		<Card class="s-6 m-12" sem="draft" title="Make a new draft" level={3}>
			<form
				method="POST"
				action="?/fill"
				class="stack"
				use:busyEnhance={watch('fill', (b) => (making = b))}
			>
				<p class="fine">
					The Sheet plans every open job from this Sunday on, using who is trained, away dates and
					wishes. It replaces the draft below. The Schedule is not touched.
				</p>
				<Field
					id="draft-weeks"
					label="Weeks ahead"
					type="number"
					optional
					hint="Blank plans to the end of next year."
					bind:value={weeks}
					min="1"
					max="80"
					inputmode="numeric"
				/>
				<div class="cluster">
					<Button type="submit" busy={making} disabled={copying}>
						{making ? 'Making the draft' : 'Make a new draft'}
					</Button>
					{#if making}<span class="fine" role="status">This can take up to a minute.</span>{/if}
				</div>
				{#if said?.run === 'fill'}
					<p role="status"><StatusMark tone={said.ok ? 'ok' : 'bad'}>{said.message}</StatusMark></p>
				{/if}
			</form>
		</Card>

		<Card class="s-6 m-12" sem="schedule" title="Copy into the Schedule" level={3}>
			<form
				method="POST"
				action="?/apply"
				class="stack"
				use:busyEnhance={watch('apply', (b) => (copying = b))}
			>
				<p class="fine">
					Fills only empty jobs in the Schedule. Nobody already there is replaced, and nobody away
					or already on that service is put in. {untilLine}
				</p>
				<Field
					id="draft-until"
					label="Copy up to"
					type="date"
					optional
					hint="Blank uses the Sheet's own date."
					bind:value={until}
					min={data.today}
				/>
				<div class="cluster">
					{#if confirmCopy}
						<Button type="submit" busy={copying} disabled={making}>
							{copying ? 'Copying' : 'Yes, copy it now'}
						</Button>
						<Button variant="secondary" type="button" onclick={() => (confirmCopy = false)}>
							Not now
						</Button>
					{:else}
						<Button
							variant="secondary"
							type="button"
							disabled={making || !data.draft.length}
							onclick={() => (confirmCopy = true)}
						>
							Copy into the Schedule
						</Button>
					{/if}
				</div>
				{#if confirmCopy && !copying}
					<p class="fine" role="status">
						This writes names into the live rota. Each one is in the Change Log.
					</p>
				{/if}
				{#if said?.run === 'apply'}
					<p role="status"><StatusMark tone={said.ok ? 'ok' : 'bad'}>{said.message}</StatusMark></p>
				{/if}
			</form>
		</Card>
	</div>
{/if}

{#if data.draftMeta?.open.length}
	<Card
		sem="open-jobs"
		title="Still open after this draft"
		figure={String(data.draftMeta.open.length)}
		pad="flush"
	>
		<ul class="adm-list">
			{#each data.draftMeta.open as o, i (i)}
				<ListRow title={o.day} meta={[o.service, o.job, o.why].filter(Boolean).join(', ')} />
			{/each}
		</ul>
	</Card>
{/if}

{#if data.draft.length === 0}
	<EmptyState title="The Draft Rota tab is empty" icon="slides">
		{data.canRun
			? 'Make a new draft above. Nothing goes on the Schedule until you copy it in.'
			: 'A coordinator makes the draft. Nothing goes on the Schedule until it is copied in.'}
	</EmptyState>
{:else}
	<DataTable
		{columns}
		rows={data.draft}
		rowKey={(s) => s.id}
		caption="Draft rota"
		onrowclick={data.canEdit ? open : undefined}
	>
		{#snippet cell(s, col)}
			{@const v = s.slots[col.key as ServiceSlotKey]}
			{#if v === ''}<Badge tone="warn">Needed</Badge>{:else}{shown(v)}{/if}
		{/snippet}
	</DataTable>
{/if}

{#if data.canEdit}
	<DetailPanel bind:open={panelOpen} title={sel ? rowLabel(sel, data.draft) : 'Draft'}>
		{#if sel}
			{@const day = rowLabel(sel, data.draft)}
			<div class="stack">
				<p class="fine">Changes go into the Sheet's Draft Rota only, not the Schedule.</p>
				{#if sel.special}<p><Badge tone="info">Special service</Badge></p>{/if}
				{#each SERVICE_SLOT_KEYS as k (k)}
					<div class="stack">
						<span class="cluster">
							<JobCell job={SLOT_INFO[k].tone as Job} name={SLOT_INFO[k].job} />
							<span class="adm-meta">{SLOT_INFO[k].service}</span>
						</span>
						<EditCell
							{edits}
							key={cellKey.draft(sel.id, k)}
							server={sel.slots[k] ?? ''}
							action="?/draft"
							label="Draft {SLOT_INFO[k].service} {SLOT_INFO[k].job}, {day}"
							fields={{ id: sel.id, slot: k }}
							options={options[k]}
							needed
							shownValue={shown}
						/>
					</div>
				{/each}
				<h3>Standby and learning</h3>
				{#each [['standby', 'Standby'], ['learning', 'Learning']] as const as [k, label] (k)}
					<div class="stack">
						<strong>{label}</strong>
						<EditCell
							{edits}
							key={cellKey.draft(sel.id, k)}
							server={sel[k]}
							action="?/draft"
							label="Draft {label}, {day}"
							fields={{ id: sel.id, slot: k }}
							options={personOptions}
						/>
					</div>
				{/each}
			</div>
		{/if}
	</DetailPanel>
{/if}
