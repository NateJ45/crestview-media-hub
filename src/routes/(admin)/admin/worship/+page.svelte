<script lang="ts">
	// Worship documents: what came in per Sunday, newest first, as one table. Coordinators can
	// move a file to another Sunday, service or kind (side panel), or archive or re-read it
	// (the "More" menu). Archive and Read again are plain form actions sent from the menu.
	import { applyAction, deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import {
		Button,
		DataTable,
		DetailPanel,
		EmptyState,
		Field,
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
	const files = $derived(
		data.sundays
			.flatMap((w) => w.files.map((f): Doc => ({ ...f, sunday: w.sunday })))
			.filter((f) => view === 'all' || f.status === 'active')
	);

	const size = (n: number) =>
		n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;
	const columns = $derived<Column<Doc>[]>([
		{ key: 'sunday', label: 'Sunday', type: 'date' },
		{ key: 'fileName', label: 'File', type: 'custom' },
		{
			key: 'service',
			label: 'Service',
			type: 'chip',
			tone: (f) => (f.service === 'Contemporary' ? 'svcC' : 'svcT')
		},
		{ key: 'kind', label: 'What it is', type: 'text', value: (f) => kindName(f.kind) },
		{
			key: 'detail',
			label: 'Details',
			type: 'text',
			value: (f) =>
				[
					f.status === 'archived' ? 'Archived' : '',
					`${size(f.bytes)}, received ${receivedLabel(f.receivedAt)}`,
					f.read ?? '',
					f.updatedBy !== 'Import' ? `Changed by ${f.updatedBy}` : ''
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
		moveService = f.service;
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
	/** Archive, bring back or read again: the same form actions, sent from the menu. */
	async function send(action: 'archive' | 'unarchive' | 'reread', id: string) {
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
	status="The planner's Wednesday email is collected every two hours on Wednesday and Thursday afternoons. The last five weeks are here."
/>

{#if form?.done}<p class="adm-saved" role="status">{form.done}</p>{/if}
{#if form?.problem}<p class="adm-problem" role="alert">{form.problem}</p>{/if}

{#if !data.sundays.length}
	<EmptyState title="Nothing has come in yet" icon="book">
		The first documents arrive after the next Wednesday email.
	</EmptyState>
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
		<DataTable {columns} rows={files} rowKey={(f) => f.id} caption="Worship documents">
			{#snippet cell(f)}
				<a
					href="/worship/{f.id}{f.ext === 'pdf' ? '' : '?download'}"
					target={f.ext === 'pdf' ? '_blank' : undefined}
					rel="noopener"
				>
					{f.fileName}
				</a>
			{/snippet}
			{#snippet actions(f)}
				<Button variant="secondary" onclick={() => startMove(f)}>Move</Button>
				<Menu
					items={[
						f.status === 'active'
							? { label: 'Archive', onselect: () => send('archive', f.id) }
							: { label: 'Bring back', onselect: () => send('unarchive', f.id) },
						...(f.ext === 'docx'
							? [{ label: 'Read again', onselect: () => send('reread', f.id) }]
							: [])
					]}
				/>
			{/snippet}
			{#snippet empty()}
				<EmptyState title="No files to show" icon="book" />
			{/snippet}
		</DataTable>
	</div>

	<DetailPanel bind:open={panelOpen} title="Move {moving?.fileName ?? 'file'}">
		<form id="move-form" class="stack" method="POST" action="?/move" use:enhance={moved}>
			<input type="hidden" name="id" value={moving?.id ?? ''} />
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
				options={WORSHIP_SERVICES.map((s) => ({ value: s, label: s }))}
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
