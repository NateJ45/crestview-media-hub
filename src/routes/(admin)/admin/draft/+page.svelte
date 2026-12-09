<script lang="ts">
	// Draft rota: the hub's helper suggests who could fill open jobs (nothing is written until a
	// suggestion is accepted); under it the saved draft (the hub's av_draft since 2026-12-09, the
	// Sheet's Draft Rota tab before). Coordinators change any cell (a row opens a side panel with the
	// same EditCell as the Schedule, each save checked against what the draft holds) and copy it
	// into the Schedule (only empty jobs, away and same-service checks kept). "Make a new draft"
	// shows only while the Sheet is the master (sheetFill).
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { plural } from '#lib/format.js';
	import { NOT_NEEDED, SERVICE_SLOT_KEYS, type ServiceSlotKey } from '#lib/rota-types.js';
	import { SLOT_INFO, cellKey, shown } from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import {
		Badge,
		Button,
		Card,
		ConfirmSheet,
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
	import { copyPreview, emptyJobs, resultLine } from '#lib/draft-copy.js';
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
	let copyForm = $state<HTMLFormElement>();
	// The Schedule's empty jobs when the copy was confirmed, to say how many it filled.
	let copied = $state<{ before: number; until: string } | null>(null);
	let newsSlug = $state('');
	let makingNews = $state(false);
	// The date the copy runs to: the one typed, else the Sheet's own "Apply until", else the whole draft.
	const effUntil = $derived(until || data.draftMeta?.until || '');
	const preview = $derived(copyPreview(data.draft, data.schedule, effUntil));
	const emptyNow = $derived(copied ? emptyJobs(data.schedule, data.today, copied.until) : 0);
	const confirmRows = $derived([
		{ label: 'Fills', value: `about ${plural(preview.filled, 'empty job')}` },
		{ label: 'Up to', value: effUntil ? fmtDay(effUntil) : 'the whole draft' },
		{
			label: 'Stay open',
			value: preview.open ? `${preview.open} (${preview.reasons})` : 'None'
		}
	]);
	function confirmNow() {
		copied = { before: emptyJobs(data.schedule, data.today, effUntil), until: effUntil };
		copyForm?.requestSubmit();
	}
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
			? `The draft's "Apply until" is ${fmtDay(data.draftMeta.until)}.`
			: 'The draft has no "Apply until" date, so a blank date copies the whole draft.'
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
			tone: (s) => (neededIn(s) ? 'warn' : 'ok'),
			minWidth: '9rem'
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

<SectionHeader title="The saved draft" />
<p class="fine">
	{data.draft.length
		? `${plural(data.draft.length, 'service')}, ${plural(gaps, 'job')} still needed. ${madeLine}`
		: 'No saved draft yet.'}
	{data.canEdit && data.draft.length ? 'Open a Sunday to change it.' : ''}
	{data.canRun && data.sheetFill
		? 'For a whole quarter, make a draft here, look it over, then copy it in.'
		: ''}
</p>

{#if data.canRun}
	<div class="dash" data-tour="draft-runs">
		{#if data.sheetFill}<Card class="s-6 m-12" sem="draft" title="Make a new draft" level={3}>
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
					<div class="adm-short">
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
					</div>
					<div class="cluster">
						<Button type="submit" busy={making} disabled={copying}>
							{making ? 'Making the draft' : 'Make a new draft'}
						</Button>
						{#if making}<span class="fine" role="status">This can take up to a minute.</span>{/if}
					</div>
					{#if said?.run === 'fill'}
						<p role="status">
							<StatusMark tone={said.ok ? 'ok' : 'bad'}>{said.message}</StatusMark>
						</p>
					{/if}
				</form>
			</Card>{/if}

		<Card class="s-6 m-12" sem="schedule" title="Copy into the Schedule" level={3}>
			<form
				method="POST"
				action="?/apply"
				class="stack"
				bind:this={copyForm}
				use:busyEnhance={watch('apply', (b) => (copying = b))}
			>
				<p class="fine">
					Fills only empty jobs in the Schedule. Nobody already there is replaced, and nobody away
					or already on that service is put in. {untilLine}
				</p>
				<div class="adm-short">
					<Field
						id="draft-until"
						label="Copy up to"
						type="date"
						optional
						hint="Blank uses the draft's own date."
						bind:value={until}
						min={data.today}
					/>
				</div>
				<div class="cluster">
					<Button
						variant="secondary"
						type="button"
						disabled={making || !data.draft.length}
						onclick={() => (confirmCopy = true)}
					>
						Copy into the Schedule
					</Button>
				</div>
				{#if said?.run === 'apply'}
					<p role="status"><StatusMark tone={said.ok ? 'ok' : 'bad'}>{said.message}</StatusMark></p>
					{#if said.ok && copied}
						<p class="fine" role="status">
							{resultLine(copied.before, emptyNow)}.
							<a href="/admin/logs">See the Change Log</a>
						</p>
					{/if}
				{/if}
			</form>
			{#if said?.run === 'apply' && said.ok && data.canNews}
				<form
					method="POST"
					action="?/newsDraft"
					class="cluster"
					use:busyEnhance={{
						busy: (b) => (makingNews = b),
						reset: false,
						after: (r) => {
							if (r.type === 'success' && typeof r.data?.slug === 'string') newsSlug = r.data.slug;
						}
					}}
				>
					{#if newsSlug}
						<span class="fine" role="status">
							A draft is ready, nothing has been sent.
							<a href="/admin/news/{newsSlug}">Open it in Team news</a>
						</span>
					{:else}
						<Button variant="quiet" type="submit" busy={makingNews}>Draft a Team news item</Button>
					{/if}
				</form>
			{/if}
		</Card>
	</div>

	<ConfirmSheet
		bind:open={confirmCopy}
		title="Copy into the Schedule"
		body="Only empty jobs are filled. Nobody is emailed. Each name is in the Change Log."
		rows={confirmRows}
		confirmLabel={preview.filled ? `Copy ${preview.filled} names in` : 'Copy names in'}
		cancelLabel="Not now"
		busy={copying}
		busyLabel="Copying"
		onconfirm={confirmNow}
	/>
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
			? `${data.sheetFill ? 'Make a new draft above. ' : ''}Nothing goes on the Schedule until you copy it in.`
			: 'A leader makes the draft. Nothing goes on the Schedule until it is copied in.'}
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
				<p class="fine">Changes go into the draft only, not the Schedule.</p>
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
