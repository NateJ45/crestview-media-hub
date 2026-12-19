<script lang="ts">
	// Worship documents: what came in per Sunday, newest first, as one table. Coordinators can
	// move a file to another Sunday, service or kind (side panel), or archive or re-read it
	// (the "More" menu). Archive and Read again are plain form actions sent from the menu.
	// "Add a file" (side panel) stores a file by hand through the same import as the email.
	import { inTimeOrder } from '#lib/service-sort.js';
	import { serviceName } from '#lib/catalog.js';
	import { applyAction, deserialize, enhance } from '$app/forms';
	import { rise } from '#lib/motion.js';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import OrderWatch from '#lib/components/admin/OrderWatch.svelte';
	import WorshipAiCard from '#lib/components/team/WorshipAiCard.svelte';
	import PlanningCenterCard from '#lib/components/team/PlanningCenterCard.svelte';
	import {
		Button,
		Card,
		DataTable,
		DetailPanel,
		EmptyState,
		Field,
		Hidden,
		Menu,
		Segmented,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { kindName, receivedLabel, WORSHIP_KINDS, WORSHIP_SERVICES } from '#lib/worship.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const manage = $derived(can(page.data.myRoles, 'worship.manage'));

	type Doc = (typeof data.sundays)[number]['files'][number] & { sunday: string };
	let view = $state('all');
	const total = $derived(data.sundays.reduce((n, w) => n + w.files.length, 0));
	const files = $derived(
		data.sundays
			.flatMap((w) => w.files.map((f): Doc => ({ ...f, sunday: w.sunday })))
			.filter((f) => view === 'all' || f.status === 'active')
	);

	const size = (n: number) =>
		n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;
	const columns = $derived<Column<Doc>[]>([
		{ key: 'sunday', label: 'Sunday', type: 'date', minWidth: '7rem' },
		{ key: 'fileName', label: 'File', type: 'custom', minWidth: '13rem' },
		{
			key: 'service',
			label: 'Service',
			type: 'chip',
			value: (f) => f.serviceTitle || serviceName(f.service),
			tone: (f) => (f.serviceTitle ? 'neutral' : f.service === 'Contemporary' ? 'svcC' : 'svcT')
		},
		{
			key: 'kind',
			label: 'What it is',
			type: 'text',
			minWidth: '9rem',
			value: (f) => kindName(f.kind)
		},
		{
			key: 'detail',
			label: 'Details',
			type: 'text',
			minWidth: '16rem',
			value: (f) =>
				[
					f.status === 'archived' ? 'Archived' : '',
					`${size(f.bytes)}, received ${receivedLabel(f.receivedAt)}`,
					f.read ?? (f.words ? 'Words read, no items' : 'Not read: the page shows the file'),
					f.updatedBy !== 'Import' ? `Changed by ${f.updatedBy}` : '',
					f.checkedBy ? `Looked at by ${f.checkedBy}` : ''
				]
					.filter(Boolean)
					.join('. ')
		},
		...(manage ? [{ key: 'acts', label: 'Actions', type: 'actions' } as Column<Doc>] : [])
	]);

	// The Move panel.
	let moving = $state<Doc | null>(null);
	let panelOpen = $state(false);
	let moveSunday = $state('');
	let moveService = $state('Traditional');
	let moveKind = $state('order');
	function startMove(f: Doc) {
		moving = f;
		moveSunday = f.sunday;
		moveService = f.target || f.service;
		moveKind = f.kind;
		panelOpen = true;
	}
	let busy = $state(false);
	const moved = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
			panelOpen = false;
		};
	};
	// The Add a file panel.
	let addOpen = $state(false);
	let addSunday = $state('');
	let addService = $state('');
	let addKind = $state('');
	const added = () => {
		busy = true;
		return async ({
			result,
			update
		}: {
			result: { type: string };
			update: (o?: { reset?: boolean }) => Promise<void>;
		}) => {
			// A refusal keeps the sheet and the picked file, so only the thing at fault changes.
			await update({ reset: result.type === 'success' });
			busy = false;
			if (result.type === 'success') addOpen = false;
		};
	};
	/** A file's "More" list: the button's menu and the row's context menu are this one list. */
	const fileMenu = (f: Doc) => [
		f.status === 'active'
			? { label: 'Archive', onselect: () => void send('archive', f.id) }
			: { label: 'Bring back', onselect: () => void send('unarchive', f.id) },
		{ label: 'Read again', onselect: () => void send('reread', f.id) },
		...(f.alert ? [{ label: 'Looks right', onselect: () => void send('checked', f.id) }] : [])
	];
	/**
	 * "Service" on a date: the usual two, then that date's special and added services, and the one the
	 * file already has there, which may have gone from the date since.
	 */
	const serviceOptions = (date: string, f?: Doc | null) => {
		const all = datedOptions(date);
		return f?.target && f.sunday === date && !all.some((o) => o.value === f.target)
			? [...all, { value: f.target, label: f.serviceTitle }]
			: all;
	};
	const datedOptions = (date: string) => [
		...inTimeOrder(WORSHIP_SERVICES, date).map((s) => ({ value: s, label: serviceName(s) })),
		// A kept copy of the page from an older version has no list.
		...(data.services ?? [])
			.filter((s) => s.date === date)
			.map((s) => ({ value: s.key, label: s.title }))
	];
	// A special service is on one date: another date in the panel drops it.
	$effect(() => {
		if (moving && !serviceOptions(moveSunday, moving).some((o) => o.value === moveService))
			moveService = moving.service;
	});
	$effect(() => {
		if (addService && !serviceOptions(addSunday).some((o) => o.value === addService))
			addService = '';
	});
	const FROM_FILE = { value: '', label: 'Work it out from the file' };
	/** Archive, bring back or read again: the same form actions, sent from the menu. */
	async function send(
		action: 'archive' | 'unarchive' | 'reread' | 'rereadAll' | 'checked',
		id = ''
	) {
		const body = new FormData();
		body.set('id', id);
		const res = await fetch(`?/${action}`, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		await applyAction(deserialize(await res.text()));
		await invalidateAll();
	}
</script>

<AdminHeader
	status={total
		? `${total} ${total === 1 ? 'file' : 'files'} from the last five weeks.`
		: 'Nothing has come in yet.'}
	primary={manage
		? { label: 'Add a file', icon: 'plus', onclick: () => (addOpen = true) }
		: undefined}
	menu={manage && total
		? [{ label: 'Read every file again', onselect: () => send('rereadAll') }]
		: undefined}
>
	{#snippet actions()}
		{#if can(page.data.myRoles, 'order.edit')}
			<Button variant="secondary" href="/admin/content/order">Usual order</Button>
		{/if}
	{/snippet}
</AdminHeader>

{#if form?.done}<p class="adm-saved" role="status">{form.done}</p>{/if}
{#if form?.problem && !addOpen}<p
		class="adm-problem"
		role="alert"
		in:rise={{ duration: 160, y: 4 }}
	>
		{form.problem}
	</p>{/if}

<OrderWatch alerts={data.alerts} />

{#if !data.sundays.length}
	<Card pad="lg" label="No files">
		<EmptyState title="Nothing has come in yet" icon="book">
			The planner's Wednesday email is collected for you, and its files land here by themselves.
			{#if manage}Have one already? Add it now.{/if}
			{#snippet action()}
				{#if manage}
					<Button variant="secondary" icon="plus" onclick={() => (addOpen = true)}>
						Add a file
					</Button>
				{/if}
			{/snippet}
		</EmptyState>
	</Card>
{:else}
	<div class="stack">
		<Toolbar tour="list-tools" label="Which files">
			{#snippet start()}
				<Segmented
					name="worship-view"
					legend="Which files to show"
					bind:value={view}
					options={[
						{ value: 'all', label: 'All files' },
						{ value: 'active', label: 'Not archived' }
					]}
				/>
			{/snippet}
		</Toolbar>
		<DataTable
			{columns}
			rows={files}
			rowKey={(f) => f.id}
			caption="Worship documents"
			rowmenu={(f) => [[{ label: 'Move', onselect: () => startMove(f) }, ...fileMenu(f)]]}
		>
			{#snippet cell(f)}
				<a
					href="/worship-team/{f.id}{f.ext === 'pdf' ? '' : '?download'}"
					target={f.ext === 'pdf' ? '_blank' : undefined}
					rel="noopener"
				>
					{f.fileName}
				</a>
			{/snippet}
			{#snippet actions(f)}
				<Button variant="secondary" onclick={() => startMove(f)}>Move</Button>
				<Menu items={fileMenu(f)} />
			{/snippet}
			{#snippet empty()}
				<EmptyState title="No files to show" icon="book" />
			{/snippet}
		</DataTable>
	</div>

	<DetailPanel bind:open={panelOpen} title="Move {moving?.fileName ?? 'file'}">
		<form id="move-form" class="stack" method="POST" action="?/move" use:enhance={moved}>
			<Hidden fields={{ id: moving?.id ?? '' }} />
			<Field
				id="mv-sunday"
				label="Sunday"
				type="date"
				name="sunday"
				bind:value={moveSunday}
				required
			/>
			<Field
				id="mv-service"
				label="Service"
				type="select"
				name="service"
				bind:value={moveService}
				options={serviceOptions(moveSunday, moving)}
			/>
			<Field
				id="mv-kind"
				label="What it is"
				type="select"
				name="kind"
				bind:value={moveKind}
				options={WORSHIP_KINDS.map((k) => ({ value: k, label: kindName(k) }))}
			/>
		</form>
		{#snippet footer()}
			<Button type="submit" form="move-form" disabled={busy}>Save</Button>
		{/snippet}
	</DetailPanel>
{/if}

{#if data.ai}<WorshipAiCard ai={data.ai} />{/if}
{#if data.pco}<PlanningCenterCard pco={data.pco} />{/if}

{#if manage}
	<DetailPanel bind:open={addOpen} title="Add a file">
		<form
			id="add-form"
			class="stack"
			method="POST"
			action="?/upload"
			enctype="multipart/form-data"
			use:enhance={added}
		>
			{#if form?.problem}<p class="adm-problem" role="alert">{form.problem}</p>{/if}
			<Field
				id="add-file"
				label="The file"
				hint="A PDF or a Word file, up to 10 MB. The same file name on the same day replaces the one before."
			>
				{#snippet children(a)}
					<input class="input" type="file" name="file" accept=".pdf,.docx,.doc" required {...a} />
				{/snippet}
			</Field>
			<Field
				id="add-sunday"
				label="Sunday"
				type="date"
				name="sunday"
				optional
				hint="Leave empty to take the date from the file name, else the coming Sunday."
				bind:value={addSunday}
			/>
			<Field
				id="add-service"
				label="Service"
				type="select"
				name="service"
				bind:value={addService}
				options={[FROM_FILE, ...serviceOptions(addSunday)]}
			/>
			<Field
				id="add-kind"
				label="What it is"
				type="select"
				name="kind"
				bind:value={addKind}
				options={[FROM_FILE, ...WORSHIP_KINDS.map((k) => ({ value: k, label: kindName(k) }))]}
			/>
		</form>
		{#snippet footer()}
			<Button type="submit" form="add-form" disabled={busy}>Add the file</Button>
		{/snippet}
	</DetailPanel>
{/if}
