<script lang="ts">
	// The ports of one gear item, edited as a list inside the gear form (docs/BOOTH-MAP-PLAN.md
	// "Phase 3"): a name, in or out, and a signal kind each, moved with Up and Down buttons (no
	// drag), plus two quick fillers ("Add 1 to N" and "Copy ports from"). Nothing is saved here:
	// the form posts the whole list once, and the form's hidden field carries it.
	import { Button, Field, IconButton } from '#lib/components/ui/index.js';
	import {
		LINE_KIND_INFO,
		LINE_KINDS,
		newPartId,
		type GearPort,
		type LineKind
	} from '#lib/gear-map.js';
	import {
		copyPorts,
		numberedPorts,
		PORT_DIR_WORDS,
		PORT_DIRS,
		PORT_LIMITS,
		portSummary,
		type PortDir
	} from '#lib/gear-ports.js';

	let {
		ports = $bindable([]),
		copyFrom = [],
		error = null
	}: {
		ports?: GearPort[];
		/** Other items that have ports, to start from (the template). */
		copyFrom?: { id: string; name: string; ports: GearPort[] }[];
		error?: string | null;
	} = $props();

	let prefix = $state('Ch');
	let count = $state('16');
	let fillDir = $state('in');
	let fillKind = $state('audio');
	let from = $state('');

	const dirOptions = PORT_DIRS.map((d) => ({ value: d, label: PORT_DIR_WORDS[d] }));
	const kindOptions = LINE_KINDS.map((k) => ({ value: k, label: LINE_KIND_INFO[k].word }));
	const room = $derived(PORT_LIMITS.perItem - ports.length);

	function set(i: number, patch: Partial<GearPort>) {
		ports = ports.map((p, j) => (j === i ? { ...p, ...patch } : p));
	}
	function move(i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= ports.length) return;
		const next = [...ports];
		[next[i], next[j]] = [next[j], next[i]];
		ports = next;
	}
	function addOne() {
		if (room < 1) return;
		ports = [...ports, { id: newPartId(), name: '', dir: 'in', kind: 'audio' }];
	}
	function fill() {
		const n = Math.min(room, Math.round(Number(count)) || 0);
		if (n < 1) return;
		// Carry on after the highest number this prefix already has, so a second fill never repeats.
		const p = prefix.trim();
		const used = ports
			.map((x) => (p && x.name.startsWith(`${p} `) ? Number(x.name.slice(p.length + 1)) : 0))
			.filter(Number.isFinite);
		const start = (used.length ? Math.max(...used) : 0) + 1;
		ports = [
			...ports,
			...numberedPorts(prefix, n, fillDir as PortDir, fillKind as LineKind, newPartId, start)
		];
	}
	function copy() {
		const src = copyFrom.find((c) => c.id === from);
		if (!src) return;
		ports = [...ports, ...copyPorts(src.ports, newPartId)].slice(0, PORT_LIMITS.perItem);
		from = '';
	}
</script>

<fieldset class="ports">
	<legend>
		Ports
		{#if ports.length}<span class="count">{portSummary(ports)}</span>{/if}
	</legend>
	<p class="hint">
		The sockets on the back or front of this item. On a booth map the box shows them, and a line can
		plug into one by name. Leave empty for an item you never draw cables to.
	</p>

	<div class="row">
		<Button variant="secondary" size="sm" onclick={addOne} disabled={room < 1}>Add a port</Button>
		{#if ports.length}
			<Button variant="quiet" size="sm" onclick={() => (ports = [])}>Clear all ports</Button>
		{/if}
	</div>

	<div class="fill">
		<p class="sub">Add 1 to N</p>
		<div class="grid">
			<Field
				label="Name before the number"
				id="port-fill-prefix"
				maxlength={PORT_LIMITS.name - 4}
				bind:value={prefix}
			/>
			<Field
				label="How many"
				id="port-fill-count"
				type="number"
				min={1}
				max={PORT_LIMITS.perItem}
				bind:value={count}
			/>
			<Field
				label="Direction"
				id="port-fill-dir"
				type="select"
				options={dirOptions}
				bind:value={fillDir}
			/>
			<Field
				label="Kind"
				id="port-fill-kind"
				type="select"
				options={kindOptions}
				bind:value={fillKind}
			/>
		</div>
		<Button variant="secondary" size="sm" onclick={fill} disabled={room < 1}>
			Add the numbered ports
		</Button>
	</div>

	{#if copyFrom.length}
		<div class="fill">
			<p class="sub">Copy ports from another item</p>
			<Field
				label="Item to copy from"
				id="port-copy"
				type="select"
				options={[
					{ value: '', label: 'Pick an item' },
					...copyFrom.map((c) => ({ value: c.id, label: `${c.name} (${portSummary(c.ports)})` }))
				]}
				bind:value={from}
			/>
			<Button variant="secondary" size="sm" onclick={copy} disabled={!from || room < 1}>
				Add a copy of its ports
			</Button>
		</div>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}

	{#if ports.length}
		<ol>
			{#each ports as p, i (p.id)}
				<li>
					<div class="nm">
						<Field
							label="Port {i + 1} name"
							id="port-name-{p.id}"
							hideLabel
							maxlength={PORT_LIMITS.name}
							placeholder="Name, for example Ch 1"
							value={p.name}
							oninput={(e: Event) => set(i, { name: (e.currentTarget as HTMLInputElement).value })}
						/>
					</div>
					<div class="dr">
						<Field
							label="Port {i + 1} direction"
							id="port-dir-{p.id}"
							hideLabel
							type="select"
							options={dirOptions}
							value={p.dir}
							onchange={(e: Event) =>
								set(i, { dir: (e.currentTarget as HTMLSelectElement).value as PortDir })}
						/>
					</div>
					<div class="kd">
						<Field
							label="Port {i + 1} kind"
							id="port-kind-{p.id}"
							hideLabel
							type="select"
							options={kindOptions}
							value={p.kind}
							onchange={(e: Event) =>
								set(i, { kind: (e.currentTarget as HTMLSelectElement).value as LineKind })}
						/>
					</div>
					<div class="acts" role="group" aria-label="Port {i + 1}{p.name ? ', ' + p.name : ''}">
						<IconButton
							icon="arrow-up"
							label="Move port {i + 1} up"
							onclick={() => move(i, -1)}
							disabled={i === 0}
						/>
						<IconButton
							icon="arrow-down"
							label="Move port {i + 1} down"
							onclick={() => move(i, 1)}
							disabled={i === ports.length - 1}
						/>
						<IconButton
							icon="close"
							label="Remove port {i + 1}"
							onclick={() => (ports = ports.filter((_, j) => j !== i))}
						/>
					</div>
				</li>
			{/each}
		</ol>
	{/if}
</fieldset>

<style>
	.ports {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-weight: var(--w-semi);
	}
	.count {
		margin-left: var(--s-2);
		font-weight: var(--w-regular);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.hint {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	ol {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* One compact row a port: name, direction, kind, then three small buttons. A phone wraps it to
	   two lines (name and buttons, then direction and kind), never to a card. */
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
		grid-template-areas:
			'nm nm acts'
			'dr kd acts';
		align-items: center;
		gap: var(--s-1h) var(--s-2);
		padding: var(--s-1h) var(--s-2);
		border-radius: var(--r-sm);
		background: var(--sf2);
		min-width: 0;
	}
	.nm {
		grid-area: nm;
		min-width: 0;
	}
	.dr {
		grid-area: dr;
		min-width: 0;
	}
	.kd {
		grid-area: kd;
		min-width: 0;
	}
	.acts {
		grid-area: acts;
		display: flex;
		gap: var(--s-h);
	}
	/* The rows answer to the editor's own width, not the window: inside a sheet they keep two
	   lines; only a wide editor puts the whole port on one line. */
	ol {
		container-type: inline-size;
	}
	@container (min-width: 34rem) {
		li {
			grid-template-columns: minmax(8rem, 1fr) 8rem 8rem auto;
			grid-template-areas: 'nm dr kd acts';
		}
	}
	/* A port name's counter shows only near its limit: a full "4 of 30" under every row doubled
	   each row's height. */
	.nm :global(.count:not(.near)) {
		display: none;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.fill {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
		padding-top: var(--s-3);
		border-top: 1px solid var(--bd);
	}
	.fill :global(.field) {
		align-self: stretch;
	}
	.sub {
		margin: 0;
		font-weight: var(--w-semi);
		font-size: var(--t-sm);
	}
	.grid {
		display: grid;
		align-self: stretch;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
		gap: var(--s-2);
	}
	.error {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
</style>
