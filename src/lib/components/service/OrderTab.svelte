<script lang="ts">
	// The Order view (DESIGN.md "The order list"): one service's order as one list for everyone, with
	// the band's songs for it underneath. A line opens its item in the page's side panel. Someone
	// with `worship.manage` (the part carries `editor`) changes the same list in place once the order
	// has been started, and can look at it "As the team sees it". Which service, and that look, are
	// read here (`?service=`, `?mode=`), never in the load.
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import { reloadPage } from '#lib/reload.js';
	import {
		Button,
		EmptyState,
		IconButton,
		LoadProblem,
		Menu,
		StatusChip,
		WhoCan
	} from '#lib/components/ui/index.js';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import MusicSection from '#lib/components/music/MusicSection.svelte';
	import type OrderEditor from './order/OrderEditor.svelte';
	import OrderItemView from './order/OrderItemView.svelte';
	import OrderList from './order/OrderList.svelte';
	import LateNote from './order/LateNote.svelte';
	import LatePart from './LatePart.svelte';
	import { plannerDocs } from './late-parts.js';
	import { postOrder, whyNot } from './order/order-post.js';
	import { servicePanel, type PanelContent } from './service-panel.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { countMusic, noMusic } from '#lib/music.js';
	import { can } from '#lib/capabilities.js';
	import { editLinkFor } from '#lib/content-registry.js';
	import { expand, rise } from '#lib/motion.js';
	import { linesOf, orderTotal, viewWords, type OrderView } from '#lib/order-rows.js';
	import type { UsageKey } from '#lib/order-use.js';
	import { dayTitle, serviceFromParam, type OrderPart } from '#lib/service-page.js';
	import type { StartSource } from '#lib/service-order-edit.js';
	import type { ServiceName } from '#lib/team.js';
	import { toast } from '#lib/toast.svelte.js';
	import { viewParam } from '#lib/view-param.js';
	import { receivedLabel } from '#lib/worship.js';

	let {
		part,
		date,
		today,
		mine = [],
		shown = $bindable(''),
		lead = null,
		historyFrame
	}: {
		part: OrderPart;
		date: string;
		today: string;
		/** The services this person serves at, in words. */
		mine?: string[];
		/** The key of the service on screen. */
		shown?: string;
		/** The editor and its panels, for somebody who may change the order; null when they did not come. */
		lead?: typeof import('./order/order-lead.js') | null;
		/** Drawn around the order's history: the page's switch to People and Times. */
		historyFrame?: Snippet<[Snippet]>;
	} = $props();

	// svelte-ignore state_referenced_locally
	let serviceKey = $state(shown || (page.url.searchParams.get('service') ?? ''));
	// A link may name the service by its words (`?service=Traditional`) as well as by the key. With
	// none asked for it opens on the one this person serves at, else the first of the day.
	const view = $derived(
		part.views.find((v) => v.key === serviceKey) ??
			part.views.find((v) => v.service === serviceFromParam(serviceKey)) ??
			part.views.find((v) => v.mine.length || mine.includes(v.title)) ??
			part.views[0]
	);
	$effect(() => {
		shown = view.key;
	});
	type Mode = 'plan' | 'read';
	// svelte-ignore state_referenced_locally
	let mode = $state<Mode>(viewParam<Mode>(page.url, 'mode', ['plan', 'read'], 'plan'));
	const service = $derived(part.editor?.services.find((s) => s.key === view.key) ?? null);
	/** The editor did not come: the order is still here to read, and says so. */
	const stuck = $derived(!!part.editor && !lead);
	const editing = $derived(!!service?.order && mode === 'plan' && !stuck);

	const lines = $derived(linesOf(view.order, view.startAt));
	const total = $derived(orderTotal(view.order, view.startAt));
	const music = $derived(part.music[view.key] ?? noMusic());
	/** The items on screen: a leader's working copy while it is being changed, else what is shown. */
	const musicItems = $derived(
		editing && service?.order
			? service.order.items.filter((i) => !i.archived).map((i) => ({ id: i.id, title: i.title }))
			: view.from === 'hub'
				? lines.map((l) => ({ id: l.id, title: l.title }))
				: []
	);
	const setlists = $derived(
		part.setlists.filter((l) => (l.service ? l.service === view.service : l.label === view.title))
	);

	/** Where the order came from, in one line. */
	function sourceWords(v: OrderView): string {
		const at = v.at ? receivedLabel(v.at) : '';
		if (v.from === 'hub') return `Planned by the leaders, shown ${at}.`;
		if (v.from === 'planning-center')
			return `From this week's Planning Center plan, changed ${at}.`;
		if (v.from === 'document') return `From this week's order of worship, received ${at}.`;
		return "The usual order, not this week's.";
	}
	/** What is wrong with this one in particular: always on the page beside where it came from. */
	const notes = $derived([
		...(view.byAi
			? ['A computer picked these items out of the document. Check them against it.']
			: []),
		...(view.unplaced
			? [
					view.unplaced === 1
						? 'One line of the document could not be placed and is left out here.'
						: `${view.unplaced} lines of the document could not be placed and are left out here.`
				]
			: []),
		...(view.from === 'usual' && view.docs.length
			? [
					"The items could not be picked out of this week's document, so read it for what is different."
				]
			: []),
		...(view.from === 'usual' && view.changed
			? [`Changed: ${view.changed}${/[.!?]$/.test(view.changed) ? '' : '.'}`]
			: [])
	]);
	/** True of every order like this one, so it waits behind the "?". */
	const about = $derived([
		...(view.from === 'usual' ? ['On the day, the person leading wins.'] : []),
		...(view.from === 'usual' && !page.data.settings.checked.order
			? ['Still being checked by the leaders.']
			: []),
		...(service && !service.order
			? ['Change it here and only leaders see your changes until you show them on the page.']
			: [])
	]);
	let asked = $state(false);
	const editUsual = $derived(editLinkFor('order', page.data.myRoles ?? []));

	// ---------- the side panel: an item, the planner's document, the history ----------

	let openId = $state<string | null>(null);
	const openAt = $derived(lines.findIndex((l) => l.id === openId));
	const open = $derived(openAt < 0 ? null : lines[openAt]);
	const song = $derived(
		open?.kind === 'song'
			? (setlists
					.flatMap((l) => l.songs)
					.find((s) => s.title.trim().toLowerCase() === open.title.trim().toLowerCase()) ?? null)
			: null
	);
	const itemPanel: PanelContent = {
		get title() {
			return open?.title ?? '';
		},
		get subtitle() {
			return viewWords(view);
		},
		get body() {
			return itemBody;
		}
	};
	const docPanel: PanelContent = {
		title: "This week's document",
		get subtitle() {
			return viewWords(view);
		},
		get body() {
			return docBody;
		}
	};
	const historyPanel: PanelContent = {
		title: 'History',
		get body() {
			return historyBody;
		}
	};
	$effect(() => {
		if (!servicePanel.open || servicePanel.content !== itemPanel) openId = null;
	});
	$effect(() => {
		if (view.docs.length) plannerDocs.soon();
	});
	onDestroy(() => {
		if ([itemPanel, docPanel, historyPanel].some((c) => c === servicePanel.content))
			servicePanel.close();
	});

	function openItem(id: string) {
		openId = id;
		count('order.jump');
		if (!(servicePanel.open && servicePanel.content === itemPanel)) servicePanel.show(itemPanel);
	}
	let editor = $state<OrderEditor>();
	/** From the page's Actions menu. */
	export async function openHistory() {
		// What was typed a moment ago is part of the history too.
		await editor?.flush();
		servicePanel.show(historyPanel);
	}

	function pickService(key: string) {
		serviceKey = key;
		openId = null;
		if (servicePanel.content === itemPanel || servicePanel.content === docPanel)
			servicePanel.close();
		count('order.service');
	}

	// ---------- a late change ----------

	const late = $derived(part.late[view.key] ?? null);
	let seeing = $state(false);
	async function seenIt() {
		if (!late) return;
		seeing = true;
		const r = await postOrder('orderSeen', {
			date,
			serviceId: view.serviceId,
			service: view.service,
			alert: late.alertId,
			change: late.change
		});
		toast.show({
			message: r.type === 'success' ? String(r.data?.message ?? 'Done.') : whyNot(r),
			tone: r.type === 'success' ? 'ok' : 'error'
		});
		await reloadPage();
		seeing = false;
	}

	// ---------- starting an order ----------

	let starting = $state(false);
	/** The start that matches what is on screen, so "Change this order" changes what is seen. */
	const first = $derived.by(() => {
		const from: Partial<Record<OrderView['from'], StartSource>> = {
			document: 'document',
			'planning-center': 'plan',
			usual: 'usual'
		};
		const starts = service?.starts ?? [];
		return starts.find((s) => s.source === from[view.from]) ?? starts[0] ?? null;
	});
	async function start(source: StartSource) {
		if (!service) return;
		starting = true;
		const r = await postOrder('orderStart', {
			date,
			serviceId: service.serviceId,
			service: service.service,
			source
		});
		if (r.type !== 'success')
			toast.show({
				message: whyNot(r),
				tone: 'error'
			});
		mode = 'plan';
		await reloadPage();
		starting = false;
	}

	/** Use counts for the leaders' report: never who (docs/REFERENCE.md "Report"). */
	function count(key: UsageKey) {
		void fetch(`/my/schedule/${date}/use`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ key }),
			keepalive: true
		}).catch(() => {});
	}
	onMount(() => count('order.view'));

	let opened = $state<Record<number, boolean>>({});
</script>

{#snippet itemBody()}
	{#if open}
		<OrderItemView
			line={open}
			total={lines.length}
			jobs={view.order?.jobs ?? []}
			mine={view.mine}
			{song}
			music={view.from === 'hub' ? (music.items[open.id] ?? []) : []}
			onstep={(by) => (openId = lines[openAt + by]?.id ?? openId)}
		/>
	{/if}
{/snippet}
{#snippet sendMusic()}
	{#if lead && service && (service.order?.items.some((i) => i.kind === 'song' && !i.archived) || countMusic(music))}
		<lead.SendMusic
			{service}
			{date}
			on={part.musicOn}
			send={part.musicSends[view.key]}
			flush={async () => (editor ? editor.flush() : true)}
		/>
	{/if}
{/snippet}
{#snippet docBody()}
	<LatePart late={plannerDocs}>
		{#snippet children(m)}
			<m.default docs={view.docs} service={view.service as ServiceName} />
		{/snippet}
	</LatePart>
{/snippet}
{#snippet historyBody()}
	{#if historyFrame}{@render historyFrame(orderHistory)}{:else}{@render orderHistory()}{/if}
{/snippet}
{#snippet orderHistory()}
	{#if part.views.length > 1}<p class="of">{viewWords(view)}</p>{/if}
	{#if lead}
		{#key view.key}
			<lead.OrderHistory
				{date}
				serviceId={view.serviceId}
				service={view.service}
				canRestore={date >= today}
				settle={async () => (!editor ? 0 : (await editor.flush()) ? editor.savedVersion() : null)}
			/>
		{/key}
	{:else}
		<LoadProblem retry={() => location.reload()} />
	{/if}
{/snippet}

<div class="order">
	<div class="top">
		{#if part.views.length > 1}
			<Menu
				label="Service"
				value={viewWords(view)}
				compact
				align="start"
				items={part.views.map((v) => ({
					label: viewWords(v),
					selected: v.key === view.key,
					onselect: () => pickService(v.key)
				}))}
			/>
		{:else}
			<p class="one">{viewWords(view)}</p>
		{/if}
		{#if !editing && !stuck}
			{#if service?.order}
				<Button variant="secondary" icon="edit" onclick={() => (mode = 'plan')}>
					Back to changing it
				</Button>
			{:else if service && first}
				<Button
					variant="secondary"
					icon="edit"
					busy={starting}
					busyLabel="Starting"
					onclick={() => start(first.source)}
				>
					{view.order
						? 'Change this order'
						: first.source === 'blank'
							? 'Start the order'
							: first.label}
				</Button>
				{#if service.starts.length > 1}
					<Menu
						icon="more"
						label="Start another way"
						items={service.starts
							.filter((s) => s !== first)
							.map((s) => ({
								label: s.label,
								meta: s.count || '',
								onselect: () => start(s.source)
							}))}
					/>
				{/if}
			{/if}
		{/if}
		{#if view.docs.length}
			<Button variant="quiet" icon="doc" onclick={() => servicePanel.show(docPanel)}>
				Read this week's document
			</Button>
		{/if}
	</div>

	{#if stuck}
		<LoadProblem
			words="The part that changes the order did not load."
			retry={() => location.reload()}
		/>
	{/if}
	{#if late}
		{#key late.alertId}<LateNote {late} busy={seeing} onseen={seenIt} />{/key}
	{/if}

	{#if editing && service && part.editor && lead}
		{#key service.key}
			<lead.OrderEditor
				bind:this={editor}
				{service}
				data={part.editor}
				{date}
				late={late?.ids}
				music={music.items}
				{sendMusic}
				onread={() => (mode = 'read')}
			/>
		{/key}
	{:else}
		{#key view.key}
			<div class="read" in:rise={{ y: 4, duration: 160 }}>
				{#if service?.order}
					<p class="from">
						{service.order.sharedAt
							? 'This is what the team sees.'
							: 'This is what the team sees. Your draft is not on the page yet.'}
					</p>
				{/if}
				{#if view.order}
					<div class="from">
						<p>{[sourceWords(view), ...notes].join(' ')}</p>
						{#if about.length}
							<IconButton
								icon="help"
								label="About this order"
								aria-expanded={asked}
								aria-controls="about-order"
								onclick={() => (asked = !asked)}
							/>
						{/if}
						{#if view.from === 'usual' && editUsual}
							<EditThis
								href="{editUsual}/{view.service.toLowerCase()}"
								label="Edit the usual order"
							/>
						{/if}
					</div>
					{#if asked && about.length}
						<p class="from" id="about-order" transition:expand>{about.join(' ')}</p>
					{/if}
					<OrderList
						{lines}
						{total}
						label="Order of service, {viewWords(view)}"
						mine={view.mine}
						late={late?.ids}
						music={view.from === 'hub' ? music.items : {}}
						{openId}
						onopen={openItem}
					/>
				{:else}
					<EmptyState art="service" title="No order for this service yet" icon="list">
						{view.docs.length
							? "This week's document is in the hub, but its items could not be picked out of it."
							: 'It shows here as soon as it is planned.'}
					</EmptyState>
				{/if}
				{#if date >= today}
					<WhoCan
						can="order"
						team="worship"
						about="The order, {viewWords(view)}, {dayTitle(date)}"
					/>
				{/if}
			</div>
		{/key}
	{/if}

	<MusicSection
		{music}
		items={musicItems}
		service={view}
		words={viewWords(view)}
		{date}
		manage={part.editor ? lead?.MusicEdit : null}
		{editing}
	/>

	{#if setlists.length}
		<section class="songs" aria-labelledby="songs-h">
			<div class="songs-head">
				<h2 id="songs-h">Songs</h2>
				{#if can(page.data.myRoles, 'band.manage')}
					<a class="link" href="/worship-team/band/sets">Plan setlists</a>
				{/if}
			</div>
			{#each setlists as list (list.key)}
				<div class="list">
					<header>
						<h3>{list.label}</h3>
						{#if list.playlistUrl}
							<a class="link" href={list.playlistUrl} rel="noreferrer noopener" target="_blank">
								<Icon name="external" size={16} />Playlist
							</a>
						{/if}
					</header>
					{#if list.songs.length}
						<ol>
							{#each list.songs as song, i (song.id)}
								<li>
									{#if song.detail}
										<details bind:open={opened[song.id]}>
											<summary>
												<span class="n">{i + 1}</span>
												<span class="t">{song.title}</span>
												{#if song.songKey}<span class="k" title="Key">{song.songKey}</span>{/if}
												{#if song.detail.bpm}<span class="bpm">{song.detail.bpm} bpm</span>{/if}
												<Icon name="chevron" size={16} />
											</summary>
											<dl>
												{#if song.detail.myKey}
													<div>
														<dt>Your key</dt>
														<dd>{song.detail.myKey}</dd>
													</div>
												{/if}
												{#if song.detail.origKey}
													<div>
														<dt>Recording key</dt>
														<dd>
															{song.detail.origKey}
															{#if song.songKey && song.detail.origKey !== song.songKey}
																<StatusChip tone="warn" label="Not the band key" />
															{/if}
														</dd>
													</div>
												{/if}
												{#if song.detail.keys.length}
													<div>
														<dt>Singers' keys</dt>
														<dd>
															{song.detail.keys.map((k) => `${k.first} ${k.songKey}`).join(', ')}
														</dd>
													</div>
												{/if}
												{#if song.detail.notes}
													<div>
														<dt>Notes</dt>
														<dd class="notes">{song.detail.notes}</dd>
													</div>
												{/if}
											</dl>
											{#if song.detail.chartUrl || song.detail.recordingUrl}
												<p class="links">
													{#if song.detail.chartUrl}
														<a
															class="link"
															href={song.detail.chartUrl}
															rel="noreferrer noopener"
															target="_blank"
														>
															<Icon name="external" size={16} />Chart
														</a>
													{/if}
													{#if song.detail.recordingUrl}
														<a
															class="link"
															href={song.detail.recordingUrl}
															rel="noreferrer noopener"
															target="_blank"
														>
															<Icon name="external" size={16} />Recording
														</a>
													{/if}
												</p>
											{/if}
										</details>
									{:else}
										<div class="plain">
											<span class="n">{i + 1}</span>
											<span class="t">{song.title}</span>
											{#if song.songKey}<span class="k" title="Key">{song.songKey}</span>{/if}
										</div>
									{/if}
								</li>
							{/each}
						</ol>
					{:else}
						<p class="none">No songs yet.</p>
					{/if}
				</div>
			{/each}
		</section>
	{/if}
</div>

<style>
	.of {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.order {
		display: grid;
		/* A long special service name never makes the page wider than the phone. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		min-width: 0;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.one {
		margin: 0;
		font-weight: var(--w-semi);
	}
	.read {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.from {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.from p {
		margin: 0;
	}
	.songs {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.songs-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-1) var(--s-4);
	}
	.songs h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	.list {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.list header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-4);
		padding-bottom: var(--s-2);
		border-bottom: 1px solid var(--ln);
	}
	.list h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	ol {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		border-bottom: 1px solid var(--ln);
		min-width: 0;
	}
	summary,
	.plain {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding-block: var(--s-1);
		cursor: pointer;
		list-style: none;
	}
	.plain {
		cursor: default;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary :global(svg:last-child) {
		margin-inline-start: auto;
		flex: none;
		color: var(--ink3);
		transition: transform var(--dur-2) var(--ease-out);
	}
	details[open] summary :global(svg:last-child) {
		transform: rotate(90deg);
	}
	summary:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
	.n {
		min-width: var(--s-6);
		color: var(--ink3);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.t {
		min-width: 0;
		font-weight: var(--w-bold);
		overflow-wrap: anywhere;
	}
	.k,
	.bpm {
		color: var(--ink2);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	.k {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		box-shadow: var(--ring);
		font-weight: var(--w-bold);
	}
	dl {
		display: grid;
		gap: var(--s-2);
		margin: 0 0 var(--s-2);
		padding-inline-start: calc(var(--s-6) + var(--s-3));
	}
	dl div {
		display: grid;
		grid-template-columns: 8.5rem minmax(0, 1fr);
		gap: var(--s-3);
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	dd {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.notes {
		white-space: pre-line;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		margin: 0 0 var(--s-3);
		padding-inline-start: calc(var(--s-6) + var(--s-3));
	}
	.link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.none {
		margin: 0;
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		summary :global(svg:last-child) {
			transition: none;
		}
	}
	@media (max-width: 479.98px) {
		dl div {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}
	}
</style>
