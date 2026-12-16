<script lang="ts">
	// The Order tab (docs/SERVICE-PAGE-PLAN.md section 2 "Order"): the run of service, the shared
	// OrderSheet drawn `bare` (no page header, back link or live run of its own), and the band's
	// songs for the date. Someone who reads both the booth cues and the songs picks one with "Show";
	// a worship person gets the order without cues and the songs under it. A song row opens to
	// tempo, links, notes and keys. Someone with `worship.manage` (the part carries `editor`) gets
	// "Plan" first: the order editor (slice 8), one service at a time, beside "As the team sees it",
	// which is the read-only tab everyone else gets. `?mode=` and `?service=` are read here, never
	// in the load.
	import { page } from '$app/state';
	import OrderSheet from '#lib/components/team/OrderSheet.svelte';
	import { Menu, Segmented, StatusChip, ViewMenu } from '#lib/components/ui/index.js';
	import OrderEditor from './order/OrderEditor.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { expand } from '#lib/motion.js';
	import { serviceFromParam, type OrderPart } from '#lib/service-page.js';
	import { viewParam } from '#lib/view-param.js';
	import { can } from '#lib/capabilities.js';

	let { part, date, mine = [] }: { part: OrderPart; date: string; mine?: string[] } = $props();

	type Show = 'booth' | 'songs';
	const choices = $derived<Show[]>([
		...(part.booth ? ['booth' as const] : []),
		...(part.songs ? ['songs' as const] : [])
	]);
	const both = $derived(part.booth && part.songs);
	// Read in the page, never in the load. Picking one here is the person's own, for this visit.
	// svelte-ignore state_referenced_locally
	let picked = $state<Show | null>(
		viewParam<Show | ''>(page.url, 'show', ['booth', 'songs', ''], '') || null
	);
	const show = $derived<Show>(
		picked && choices.includes(picked) ? picked : (choices[0] ?? 'booth')
	);
	// The booth reading draws cues; every other reading is the worship one (first names, no cues).
	const worship = $derived(!(part.booth && show === 'booth'));
	const songsShown = $derived(part.songs && (show === 'songs' || !part.booth));
	let opened = $state<Record<number, boolean>>({});

	// The editor: "Plan" or "As the team sees it", and which service when the date has several.
	type Mode = 'plan' | 'read';
	// svelte-ignore state_referenced_locally
	let mode = $state<Mode>(viewParam<Mode>(page.url, 'mode', ['plan', 'read'], 'plan'));
	const editing = $derived(!!part.editor && mode === 'plan');
	const services = $derived(part.editor?.services ?? []);
	// svelte-ignore state_referenced_locally
	let serviceKey = $state(page.url.searchParams.get('service') ?? '');
	// A link may name the service by its words (`?service=Traditional`) as well as by the key.
	const current = $derived(
		services.find((s) => s.key === serviceKey) ??
			services.find((s) => s.service === serviceFromParam(serviceKey)) ??
			// No service asked for: open on the one the person serves that day, else the first.
			services.find((s) => !serviceKey && mine.includes(s.service)) ??
			services[0] ??
			null
	);
	const serviceWords = (s: (typeof services)[number]) =>
		s.time ? `${s.title}, ${s.time}` : s.title;
</script>

<div class="order">
	{#if part.editor}
		<div class="show">
			<ViewMenu
				label="View"
				value={mode}
				options={[
					{ value: 'plan', label: 'Plan' },
					{ value: 'read', label: 'As the team sees it' }
				]}
				onpick={(v) => (mode = v as Mode)}
			/>
			{#if editing && services.length > 1 && current}
				<Menu
					label="Service"
					value={serviceWords(current)}
					compact
					align="start"
					items={services.map((s) => ({
						label: serviceWords(s),
						selected: s.key === current.key,
						meta: s.order ? (s.order.sharedAt ? 'On the page' : 'Draft') : 'Not started',
						onselect: () => (serviceKey = s.key)
					}))}
				/>
			{/if}
		</div>
	{/if}

	{#if editing && part.editor && current}
		{#key current.key}
			<OrderEditor service={current} data={part.editor} {date} />
		{/key}
	{:else}
		{#if both}
			<div class="show">
				<span class="show-l" id="order-show">Show</span>
				<Segmented
					name="order-show"
					legend="Show"
					value={show}
					options={[
						{ value: 'booth', label: 'Booth cues' },
						{ value: 'songs', label: 'Songs' }
					]}
					onchange={(v) => (picked = v as Show)}
				/>
			</div>
		{/if}

		<OrderSheet
			data={part.order}
			back={{ href: `/my/schedule/${date}`, label: 'Service' }}
			countUrl="/my/schedule/{date}/use"
			{worship}
			bare
		/>

		{#if songsShown}
			<section class="songs" aria-labelledby="songs-h" transition:expand>
				<div class="songs-head">
					<h2 id="songs-h">Songs</h2>
					{#if can(page.data.myRoles, 'band.manage')}
						<a class="link" href="/worship-team/band/sets">Plan setlists</a>
					{/if}
				</div>
				{#each part.setlists as list (list.key)}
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
	{/if}
</div>

<style>
	.order {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.show {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.show-l {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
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
