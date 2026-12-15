<script lang="ts">
	// The order editor for one service (docs/SERVICE-PAGE-PLAN.md section 4, slice 8), for people
	// with `worship.manage`. Rows like a table: start time (worked out, never stored), length,
	// title with its key, who leads. Section names are plain labels between rows. Each row moves
	// with Move up and Move down in its menu or in the item's panel, and with Alt and the arrows on
	// the keyboard, so a whole order is planned on a phone with no drag. Tapping a row opens the
	// item beside the list on a wide screen, in a sheet on a phone, with Previous and Next.
	//
	// It saves as you go, one call at a time, with "Saved" in words. Every save names the version
	// it was loaded at: a stale one changes nothing, says who changed it, and keeps these words
	// until the person chooses. A working copy is a private draft until "Show on the page". "Send"
	// (SendOrder, slice 9) only opens a review; a leader's press there is the only way an email goes.
	import { tick, untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { deserialize } from '$app/forms';
	import {
		Button,
		ConfirmSheet,
		IconButton,
		Menu,
		Sheet,
		StaleNote
	} from '#lib/components/ui/index.js';
	import { listFlip, rise } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { checkServiceItems, type ServiceItem } from '#lib/service-order.js';
	import {
		blankItem,
		clockWords,
		insertAfter,
		lengthWords,
		liveItems,
		moveItem,
		moveItemTo,
		moveKey,
		runningTimes,
		sectionsOf,
		totalLength,
		totalWords,
		type EditorService,
		type OrderEditorData
	} from '#lib/service-order-edit.js';
	import OrderItemPanel from './OrderItemPanel.svelte';
	import StartOrder from './StartOrder.svelte';
	import SendOrder from './SendOrder.svelte';
	import { orderSig } from '#lib/order-send.js';

	let { service, data, date }: { service: EditorService; data: OrderEditorData; date: string } =
		$props();

	type SaveState =
		'idle' | 'waiting' | 'saving' | 'saved' | 'naming' | 'invalid' | 'error' | 'stale';

	// The working copy lives here; the page's data seeds it and refreshes it only when the server
	// has something newer and nothing typed here is waiting.
	// svelte-ignore state_referenced_locally
	let items = $state<ServiceItem[]>(structuredClone(service.order?.items ?? []));
	// svelte-ignore state_referenced_locally
	let version = $state(service.order?.version ?? 0);
	// svelte-ignore state_referenced_locally
	let sharedAt = $state<string | null>(service.order?.sharedAt ?? null);
	// svelte-ignore state_referenced_locally
	let changed = $state(service.order?.changedSinceShared ?? false);
	let saving = $state<SaveState>('idle');
	let message = $state('');
	let problems = $state<Record<string, Record<string, string>>>({});
	let stale = $state<{
		words: string;
		version: number;
		items: ServiceItem[];
		sharedAt: string | null;
	} | null>(null);
	let openId = $state<string | null>(null);
	let busy = $state<'' | 'start' | 'share' | 'unshare' | 'restart' | 'setlist'>('');
	let confirmRestart = $state(false);
	let wide = $state(false);
	/** The phone's sheet is open (bound to the Sheet, so its own Close, Esc and drag close it). */
	let sheetOpen = $state(false);
	let root = $state<HTMLElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let inFlight: Promise<void> | null = null;
	let again = false;

	$effect(() => {
		const o = service.order;
		if (!o) return;
		if (o.version > version && (saving === 'idle' || saving === 'saved')) {
			items = structuredClone(o.items);
			version = o.version;
			sharedAt = o.sharedAt;
			changed = o.changedSinceShared;
		}
	});

	// Wide enough for the list and the panel side by side: measured on the editor, not the window,
	// so a narrow page beside the sidebar still gets the sheet.
	$effect(() => {
		if (!root) return;
		const ro = new ResizeObserver(([e]) => (wide = e.contentRect.width >= 760));
		ro.observe(root);
		return () => ro.disconnect();
	});

	const live = $derived(liveItems(items));
	const removed = $derived(items.filter((i) => i.archived));
	const starts = $derived(runningTimes(items, service.startAt));
	const total = $derived(totalLength(items));
	// A column with nothing in it keeps its place but not its label.
	const hasLength = $derived(live.some((i) => i.length > 0));
	const hasWho = $derived(live.some((i) => i.who));
	const sections = $derived(sectionsOf(items));
	const openAt = $derived(openId ? live.findIndex((i) => i.id === openId) : -1);
	const open = $derived(openAt >= 0 ? live[openAt] : null);
	const keyOf = (i: ServiceItem) =>
		i.kind !== 'song'
			? ''
			: i.setlistId !== null
				? (service.setlist.find((s) => s.id === i.setlistId)?.songKey ?? i.songKey)
				: i.songKey;

	const url = (name: string) => `/my/schedule/${date}?/${name}`;

	async function post(name: string, fields: Record<string, string | number>) {
		const body = new FormData();
		body.set('date', date);
		body.set('serviceId', service.serviceId);
		body.set('service', service.service);
		for (const [k, v] of Object.entries(fields)) body.set(k, String(v));
		const res = await fetch(url(name), {
			method: 'POST',
			body,
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
		});
		return deserialize(await res.text());
	}

	// ---------- saving ----------

	/**
	 * The checker's words for what is on screen now, so a problem goes as soon as it is fixed. A new
	 * item that has no name yet is not a problem while it is open: it is being named.
	 */
	function recheck() {
		const check = checkServiceItems($state.snapshot(items));
		if (check.ok) {
			problems = {};
			return check;
		}
		const shown = structuredClone(check.problems);
		const naming = openId ? items.find((i) => i.id === openId && !i.title.trim()) : null;
		if (naming && shown[naming.id]) {
			delete shown[naming.id].title;
			if (!Object.keys(shown[naming.id]).length) delete shown[naming.id];
		}
		problems = shown;
		return check;
	}

	function change(next: ServiceItem[]) {
		items = next;
		recheck();
		if (saving === 'stale') return; // Kept here until the person chooses.
		saving = 'waiting';
		clearTimeout(timer);
		timer = setTimeout(save, 700);
	}

	async function save(): Promise<void> {
		clearTimeout(timer);
		if (saving === 'stale') return;
		if (inFlight) {
			again = true;
			return inFlight;
		}
		const check = recheck();
		if (!check.ok) {
			const naming = !Object.keys(problems).length;
			message = naming ? 'Give the new item a name and it saves.' : check.message;
			saving = naming ? 'naming' : 'invalid';
			return;
		}
		saving = 'saving';
		inFlight = (async () => {
			try {
				const r = await post('orderSave', {
					items: JSON.stringify(check.items),
					version
				});
				if (r.type === 'success') {
					version = Number(r.data?.version ?? version + 1);
					if (sharedAt) changed = true;
					saving = again ? 'waiting' : 'saved';
				} else if (r.type === 'failure' && r.data?.stale) {
					const s = r.data.stale as {
						version: number;
						items: ServiceItem[];
						sharedAt: string | null;
					};
					stale = { words: String(r.data.message ?? ''), ...s };
					saving = 'stale';
					again = false;
				} else if (r.type === 'failure') {
					problems = (r.data?.problems as typeof problems) ?? {};
					message = String(r.data?.message ?? 'That did not save.');
					saving = 'invalid';
				} else {
					message = 'That did not save. Check your connection; your words are still here.';
					saving = 'error';
				}
			} catch {
				message = 'That did not save. Check your connection; your words are still here.';
				saving = 'error';
			}
		})();
		await inFlight;
		inFlight = null;
		if (again) {
			again = false;
			return save();
		}
	}

	/** Finish any save waiting before a step that needs the newest version. */
	async function flush(): Promise<boolean> {
		if (saving === 'waiting' || saving === 'saving') await save();
		if (inFlight) await inFlight;
		return saving === 'saved' || saving === 'idle';
	}

	function loadTheirs() {
		if (!stale) return;
		items = structuredClone(stale.items);
		version = stale.version;
		sharedAt = stale.sharedAt;
		stale = null;
		saving = 'idle';
		if (openId && !items.some((i) => i.id === openId)) openId = null;
	}

	function keepMine() {
		if (!stale) return;
		version = stale.version;
		sharedAt = stale.sharedAt;
		stale = null;
		saving = 'waiting';
		void save();
	}

	// ---------- the list ----------

	function openItem(id: string) {
		openId = id;
		if (!wide) sheetOpen = true;
	}

	// Leaving an item that is still being named: try again, so its problem shows beside it.
	$effect(() => {
		void openId;
		untrack(() => {
			if (saving === 'naming') void save();
		});
	});

	// The sheet closed itself (Done, Esc, a drag down): nothing is open any more.
	$effect(() => {
		if (!sheetOpen && !wide) untrack(() => (openId = null));
	});
	// The open item went (removed, or their version loaded): the sheet closes with it.
	$effect(() => {
		if (!open && sheetOpen) sheetOpen = false;
	});

	async function focusRow(id: string) {
		await tick();
		root?.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus();
	}

	function move(id: string, dir: 'up' | 'down' | 'top' | 'bottom') {
		const next = moveItem(items, id, dir);
		if (next.every((i, n) => i === items[n])) return;
		change(next);
	}

	// A move from the row's menu: the menu closes, so focus goes to the moved row (not the page).
	function moveAndFocus(id: string, dir: 'up' | 'down') {
		move(id, dir);
		void focusRow(id);
	}

	// Drag to reorder (pointer). The grip is only a shortcut: Alt and the arrows, "Move up" and
	// "Move down" in the row's menu and the item's panel do the same, so nothing needs a drag
	// (WCAG 2.5.7). A drop saves through `change`, the same path as every other edit.
	let drag = $state<{ id: string; before: string | null } | null>(null);
	let listEl = $state<HTMLElement | null>(null);
	const lastOther = $derived(live.findLast((i) => i.id !== drag?.id)?.id);

	function dragStart(e: PointerEvent, id: string) {
		if (e.button !== 0) return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		drag = { id, before: id };
	}
	function dragMove(e: PointerEvent) {
		if (!drag || !listEl) return;
		let before: string | null = null;
		for (const li of listEl.querySelectorAll<HTMLElement>('li.item')) {
			if (li.dataset.id === drag.id) continue;
			const r = li.getBoundingClientRect();
			if (e.clientY < r.top + r.height / 2) {
				before = li.dataset.id ?? null;
				break;
			}
		}
		if (before !== drag.before) drag = { id: drag.id, before };
	}
	function dragEnd(e: PointerEvent, commit: boolean) {
		const d = drag;
		drag = null;
		(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
		if (!d || !commit) return;
		const next = moveItemTo(items, d.id, d.before);
		if (next.every((i, n) => i === items[n])) return;
		change(next);
	}

	function onRowKey(e: KeyboardEvent, id: string) {
		const dir = moveKey(e);
		if (!dir) return;
		e.preventDefault();
		move(id, dir);
		void focusRow(id);
	}

	function add(afterId: string | null) {
		const after = afterId ? live.find((i) => i.id === afterId) : live[live.length - 1];
		const item = blankItem(after?.section ?? '');
		change(insertAfter(items, afterId ?? after?.id ?? null, item));
		openItem(item.id);
		// The new item is named next: focus goes to its Title, not back to the menu that added it.
		void tick().then(() =>
			requestAnimationFrame(() => document.getElementById(`oi-${item.id}-title`)?.focus())
		);
	}

	function remove(id: string) {
		const before = items;
		const it = items.find((i) => i.id === id);
		if (!it) return;
		const at = live.findIndex((i) => i.id === id);
		change(items.map((i) => (i.id === id ? { ...i, archived: true } : i)));
		if (openId === id) openId = live[at + 1]?.id ?? live[at - 1]?.id ?? null;
		toast.show({
			message: `Removed ${it.title ? `“${it.title}”` : 'the item'}.`,
			undo: () => change(before)
		});
	}

	function putBack(id: string) {
		const back = items.find((i) => i.id === id);
		if (!back) return;
		change([...live, { ...back, archived: false }, ...removed.filter((i) => i.id !== id)]);
	}

	function update(next: ServiceItem) {
		change(items.map((i) => (i.id === next.id ? next : i)));
	}

	function walk(step: 1 | -1) {
		const n = live[openAt + step];
		if (n) openId = n.id;
	}

	async function addToSetlist() {
		const it = open;
		if (!it) return;
		busy = 'setlist';
		const r = await post('orderSetlist', { title: it.title, songKey: it.songKey });
		busy = '';
		if (r.type === 'success' && r.data?.setlistId) {
			update({ ...it, setlistId: Number(r.data.setlistId) });
			toast.show({ message: "On the band's setlist.", tone: 'ok' });
			await invalidateAll();
		} else
			toast.show({
				message: String((r.type === 'failure' && r.data?.message) || 'That did not work.'),
				tone: 'error'
			});
	}

	// ---------- start, show, take off, start again ----------

	async function step(
		name: 'orderStart' | 'orderShare' | 'orderUnshare' | 'orderRestart',
		fields: Record<string, string | number>,
		kind: typeof busy
	) {
		busy = kind;
		try {
			const r = await post(name, fields);
			if (r.type === 'success') {
				// A new start brings its items with it; the page's data catches up after.
				if (name === 'orderStart' && Array.isArray(r.data?.items))
					items = structuredClone(r.data.items as ServiceItem[]);
				if (r.data?.version) version = Number(r.data.version);
				if (r.data && 'sharedAt' in r.data) sharedAt = (r.data.sharedAt as string | null) ?? null;
				if (name === 'orderShare') changed = false;
				if (name !== 'orderStart')
					toast.show({ message: String(r.data?.message ?? 'Done.'), tone: 'ok' });
				await invalidateAll();
				return true;
			}
			if (r.type === 'failure' && r.data?.stale) {
				const s = r.data.stale as {
					version: number;
					items: ServiceItem[];
					sharedAt: string | null;
				};
				stale = { words: String(r.data.message ?? ''), ...s };
				saving = 'stale';
			} else
				toast.show({
					message: String(
						(r.type === 'failure' && r.data?.message) || 'That did not work. Try again.'
					),
					tone: 'error'
				});
			return false;
		} finally {
			busy = '';
		}
	}

	async function share() {
		if (!(await flush())) return;
		await step('orderShare', { version }, 'share');
	}

	async function unshare() {
		if (!(await flush())) return;
		await step('orderUnshare', { version }, 'unshare');
	}

	async function restart() {
		if (!(await flush())) return;
		if (await step('orderRestart', { version }, 'restart')) {
			confirmRestart = false;
			openId = null;
		}
	}

	const saveWords = $derived(
		saving === 'saving' || saving === 'waiting'
			? 'Saving'
			: saving === 'saved'
				? 'Saved'
				: saving === 'naming'
					? 'Not saved yet'
					: saving === 'invalid' || saving === 'error'
						? 'Not saved'
						: ''
	);
	/** The order on screen differs from what was last sent ("Send an update" only then). */
	const sentChanged = $derived(!!service.send && orderSig(items) !== service.send.sig);
	/** Send is the region's one solid button while it is offered. */
	const sendOffered = $derived(
		!service.send ||
			service.send.state === 'stopped' ||
			(sentChanged && service.send.state === 'sent')
	);
	const shareWords = $derived(
		!sharedAt
			? 'Draft: only leaders can see it.'
			: changed
				? 'Changed since it went on the page.'
				: 'On the page for everyone.'
	);
</script>

{#if !service.order}
	<StartOrder
		title={service.title}
		starts={service.starts}
		busy={busy === 'start'}
		onstart={(source) => step('orderStart', { source }, 'start')}
	/>
{:else}
	<div class="ed" class:wide bind:this={root}>
		<div class="bar">
			<div class="state">
				<p class="share" class:draft={!sharedAt || changed}>{shareWords}</p>
				<p class="saved" aria-live="polite">{saveWords}</p>
			</div>
			<div class="acts">
				{#if !sharedAt || changed}
					<Button
						icon="eye"
						variant={sendOffered ? 'secondary' : 'primary'}
						busy={busy === 'share'}
						busyLabel="Showing"
						disabled={!live.length}
						onclick={share}
					>
						{sharedAt ? 'Show the changes' : 'Show on the page'}
					</Button>
				{/if}
				<SendOrder
					{service}
					{date}
					mail={data.mail}
					hasItems={live.length > 0}
					changed={sentChanged}
					{flush}
				/>
				<Menu
					icon="more"
					label="More for this order"
					items={[
						...(sharedAt ? [{ label: 'Take it off the page', onselect: unshare }] : []),
						{ label: 'Start again', danger: true, onselect: () => (confirmRestart = true) }
					]}
				/>
			</div>
		</div>

		{#if saving === 'stale' && stale}
			<div transition:rise>
				<StaleNote title={stale.words} action="Load their version" onuse={loadTheirs}>
					Your changes are still here and not saved.
					<Button variant="quiet" size="sm" onclick={keepMine}>Keep mine and save</Button>
				</StaleNote>
			</div>
		{:else if saving === 'invalid' || saving === 'error'}
			<p class="err" role="alert" in:rise>{message}</p>
		{/if}

		<div class="grid">
			<div class="list-wrap">
				{#if live.length}
					<div class="cols" aria-hidden="true">
						<span>Start</span><span>{hasLength ? 'Length' : ''}</span><span>Item</span><span>
							{hasWho ? 'Leads' : ''}
						</span><span></span>
					</div>
				{/if}
				<ol
					class="list"
					class:dragged={drag !== null}
					bind:this={listEl}
					aria-label="Order of service, {service.title}"
				>
					{#each live as item, i (item.id)}
						<li
							class="item"
							class:sec-start={i === 0 || live[i - 1].section !== item.section}
							class:dragging={drag?.id === item.id}
							class:drop-before={drag !== null && drag.id !== item.id && drag.before === item.id}
							class:drop-end={drag !== null && drag.before === null && item.id === lastOther}
							data-id={item.id}
							animate:listFlip
						>
							{#if i === 0 || live[i - 1].section !== item.section}
								<p class="sec">{item.section}</p>
							{/if}
							<div class="row" class:open={openId === item.id} class:bad={!!problems[item.id]}>
								<span
									class="grip"
									aria-hidden="true"
									role="presentation"
									onpointerdown={(e) => dragStart(e, item.id)}
									onpointermove={dragMove}
									onpointerup={(e) => dragEnd(e, true)}
									onpointercancel={(e) => dragEnd(e, false)}
								>
									<Icon name="grip" size={18} stroke={2.2} />
								</span>
								<button
									type="button"
									class="hit"
									data-row={item.id}
									aria-current={openId === item.id ? 'true' : undefined}
									aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
									onclick={() => openItem(item.id)}
									onkeydown={(e) => onRowKey(e, item.id)}
								>
									<span class="t-start">{starts.get(item.id)}</span>
									<span class="t-len">{lengthWords(item.length)}</span>
									<span class="t-title">
										<span class="name" class:empty={!item.title}>
											{item.title || 'Untitled item'}
										</span>
										{#if keyOf(item)}<span class="k" title="Key">{keyOf(item)}</span>{/if}
									</span>
									<span class="t-who">{item.who}</span>
									<span class="sr">. Alt and the arrow keys move it.</span>
								</button>
								<div class="menu">
									<Menu
										icon="more"
										label="More for {item.title || 'this item'}"
										items={[
											{ label: 'Open', onselect: () => openItem(item.id) },
											...(i > 0
												? [{ label: 'Move up', onselect: () => moveAndFocus(item.id, 'up') }]
												: []),
											...(i < live.length - 1
												? [{ label: 'Move down', onselect: () => moveAndFocus(item.id, 'down') }]
												: []),
											{ label: 'Add an item below', onselect: () => add(item.id) },
											{ label: 'Remove', danger: true, onselect: () => remove(item.id) }
										]}
									/>
								</div>
							</div>
						</li>
					{/each}
				</ol>
				{#if !live.length}
					<p class="none">No items yet. Add the first one.</p>
				{/if}
				<div class="foot">
					<Button variant="secondary" icon="plus" onclick={() => add(null)}>Add an item</Button>
					<p class="total">
						<span>Total {totalWords(total)}</span>
						{#if service.startAt !== null && live.length}
							<span>Ends about {clockWords(service.startAt + total / 60)}</span>
						{/if}
					</p>
				</div>
				{#if removed.length}
					<details class="removed">
						<summary>Removed ({removed.length})</summary>
						<ul>
							{#each removed as r (r.id)}
								<li>
									<span>{r.title || 'Untitled item'}</span>
									<Button variant="quiet" size="sm" onclick={() => putBack(r.id)}>Put back</Button>
								</li>
							{/each}
						</ul>
					</details>
				{/if}
			</div>

			<!-- Drawn from the first paint and shown by the editor's own width, so a wide page never
			     shifts when the script wakes; the panel itself fills in once it knows it is wide. -->
			<aside class="side" aria-label="Item">
				{#if wide && open}
					{#key open.id}
						<div class="side-in" in:rise={{ y: 4, duration: 160 }}>
							<div class="side-head">
								<h3>{open.title || 'Untitled item'}</h3>
								<IconButton icon="close" label="Close the item" onclick={() => (openId = null)} />
							</div>
							<OrderItemPanel
								item={open}
								index={openAt}
								total={live.length}
								{sections}
								songs={data.songs}
								setlist={service.setlist}
								people={data.people}
								problems={problems[open.id]}
								setlistEdit={data.setlistEdit}
								bandPlays={!!service.bandKey}
								addingToSetlist={busy === 'setlist'}
								onchange={update}
								onprev={() => walk(-1)}
								onnext={() => walk(1)}
								onmove={(d) => move(open.id, d)}
								onremove={() => remove(open.id)}
								onsetlist={addToSetlist}
							/>
						</div>
					{/key}
				{:else}
					<p class="pick">
						Choose an item to change it. Alt and the arrow keys move the item you are on.
					</p>
				{/if}
			</aside>
		</div>
	</div>

	{#if !wide}
		<Sheet
			bind:open={sheetOpen}
			title={open?.title || 'Untitled item'}
			subtitle={open ? `${service.title}, item ${openAt + 1} of ${live.length}` : undefined}
			size="tall"
			closeLabel="Done"
		>
			{#if open}
				{#key open.id}
					<OrderItemPanel
						item={open}
						index={openAt}
						total={live.length}
						{sections}
						songs={data.songs}
						setlist={service.setlist}
						people={data.people}
						problems={problems[open.id]}
						setlistEdit={data.setlistEdit}
						bandPlays={!!service.bandKey}
						addingToSetlist={busy === 'setlist'}
						heading={false}
						onchange={update}
						onprev={() => walk(-1)}
						onnext={() => walk(1)}
						onmove={(d) => move(open.id, d)}
						onremove={() => remove(open.id)}
						onsetlist={addToSetlist}
					/>
				{/key}
			{/if}
		</Sheet>
	{/if}

	<ConfirmSheet
		bind:open={confirmRestart}
		title="Start this order again?"
		body="This order is put away, not deleted, and comes off the page if it is on it. Then you choose where to start again."
		confirmLabel="Start again"
		tone="danger"
		busy={busy === 'restart'}
		busyLabel="Putting away"
		onconfirm={restart}
	/>
{/if}

<style>
	.ed {
		container: order-ed / inline-size;
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.state {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-3);
		min-width: 0;
	}
	.share,
	.saved {
		margin: 0;
		font-size: var(--t-sm);
	}
	.share {
		font-weight: var(--w-bold);
	}
	.share.draft {
		color: var(--ink2);
	}
	.saved {
		color: var(--ink2);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-2);
	}
	.err {
		margin: 0;
		color: var(--badink);
		font-size: var(--t-sm);
	}
	.grid {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	@container order-ed (min-width: 760px) {
		.grid {
			grid-template-columns: minmax(0, 1fr) minmax(20rem, 24rem);
			align-items: start;
		}
		.grid > .side {
			display: block;
		}
	}
	.list-wrap {
		container: order-list / inline-size;
		display: grid;
		min-width: 0;
	}
	.cols,
	.hit {
		display: grid;
		grid-template-columns: 4.5rem 3.5rem minmax(0, 1fr) minmax(0, 8rem);
		align-items: center;
		gap: var(--s-3);
	}
	.cols {
		padding: 0 calc(var(--tap) + var(--s-2)) var(--s-2) calc(var(--s-8) + var(--s-4));
		border-bottom: 1px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.list {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.item {
		min-width: 0;
	}
	.grip {
		flex: none;
		display: grid;
		place-items: center;
		align-self: stretch;
		width: var(--s-8);
		color: var(--ink2);
		cursor: grab;
		touch-action: none;
		user-select: none;
		transition: color var(--dur-1) var(--ease-out);
	}
	.row:hover .grip,
	.grip:active {
		color: var(--ink);
	}
	.list.dragged,
	.list.dragged .grip {
		cursor: grabbing;
	}
	.item.dragging .row {
		opacity: 0.55;
		background: var(--sf2);
	}
	/* The drop line: where the row will land, in the accent, never colour alone (the row also
	   moves when it lands). */
	.row {
		position: relative;
	}
	.item.drop-before .row::before,
	.item.drop-end .row::after {
		content: '';
		position: absolute;
		inset-inline: 0;
		height: 3px; /* raw-ok: a drop line is a line, not text or space */
		border-radius: var(--r-pill);
		background: var(--acc);
		z-index: 1;
	}
	.item.drop-before .row::before {
		top: calc(var(--s-h) * -1);
	}
	.item.drop-end .row::after {
		bottom: calc(var(--s-h) * -1);
	}
	.sec {
		margin: 0;
		padding: var(--s-4) var(--s-2) var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		border-bottom: 1px solid var(--ln);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		border-bottom: 1px solid var(--ln);
		transition: background-color var(--dur-1) var(--ease-out);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row.open {
		background: var(--accbg);
	}
	.hit {
		flex: 1;
		min-width: 0;
		min-height: var(--row-list);
		padding: var(--s-2);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.hit:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: -2px;
	}
	.menu {
		flex: none;
		padding-inline-end: var(--s-1);
	}
	.t-start,
	.t-len {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.t-title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
	}
	.name {
		min-width: 0;
		font-weight: var(--w-regular);
		overflow-wrap: anywhere;
	}
	.row.open .name {
		font-weight: var(--w-semi);
	}
	.name.empty {
		color: var(--ink3);
	}
	.row.bad .name {
		text-decoration: underline wavy var(--ink3);
	}
	.k {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		box-shadow: var(--ring);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		white-space: nowrap;
	}
	.t-who {
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.none,
	.pick {
		margin: 0;
		padding: var(--s-4) var(--s-2);
		color: var(--ink2);
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding-top: var(--s-3);
	}
	.total {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-4);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.total span:first-child {
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	.removed {
		margin-top: var(--s-3);
	}
	.removed summary {
		min-height: var(--tap);
		display: flex;
		align-items: center;
		color: var(--ink2);
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.removed ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.removed li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		border-bottom: 1px solid var(--ln);
	}
	.side {
		display: none;
		position: sticky;
		top: var(--s-4);
		max-height: calc(100dvh - var(--s-8));
		overflow: auto;
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--card);
	}
	.side-in {
		display: grid;
		gap: var(--s-3);
	}
	.side-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.side-head h3 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		overflow-wrap: anywhere;
	}
	/* A narrow list (a phone, or beside the panel on a small screen): start time and length under
	   each other at the left, the item and who leads it beside them. */
	@container order-list (max-width: 559.98px) {
		.cols {
			display: none;
		}
		.hit {
			grid-template-columns: 4rem minmax(0, 1fr);
			grid-template-areas:
				'start title'
				'len who';
			align-items: start;
			row-gap: 0;
		}
		.t-start {
			grid-area: start;
		}
		.t-len {
			grid-area: len;
			font-size: var(--t-xs);
		}
		.t-title {
			grid-area: title;
		}
		.t-who {
			grid-area: who;
			font-size: var(--t-xs);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.row,
		.grip {
			transition: none;
		}
	}
</style>
