<script lang="ts">
	// A line's "Leaves from" or "Plugs into": the device's own ports in a select (the ones going
	// the right way, the line's own kind first), with typing a name as the fallback, so a map
	// drawn before ports existed, or a device with none listed, keeps working.
	import { Button, Field } from '#lib/components/ui/index.js';
	import {
		LINE_KIND_INFO,
		MAP_LIMITS,
		portKey,
		type GearPort,
		type LineKind
	} from '#lib/gear-map.js';

	let {
		label,
		id,
		value,
		end,
		kind,
		ports = [],
		placeholder = '',
		onchange
	}: {
		label: string;
		id: string;
		value: string;
		/** Which end of the line this is: a from end wants outputs, a to end wants inputs. */
		end: 'from' | 'to';
		/** The line's kind: ports of the same kind are offered first. */
		kind: LineKind;
		/** The device's ports. Empty means a plain text field. */
		ports?: GearPort[];
		placeholder?: string;
		onchange: (value: string) => void;
	} = $props();

	let typing = $state(false);

	const offered = $derived.by(() => {
		const right = ports.filter((p) => (end === 'from' ? p.dir !== 'in' : p.dir !== 'out'));
		const pool = right.length ? right : ports;
		return [...pool].sort((a, b) => Number(b.kind === kind) - Number(a.kind === kind));
	});
	const known = $derived(ports.some((p) => portKey(p.name) === portKey(value)));
	const options = $derived([
		{ value: '', label: 'Not named' },
		...offered.map((p) => ({
			value: p.name,
			label: `${p.name} (${LINE_KIND_INFO[p.kind].word}${p.dir === 'both' ? ', in and out' : ''})`
		})),
		...(value && !known ? [{ value, label: `${value} (not on this device)` }] : [])
	]);
</script>

{#if ports.length && !typing}
	<div class="pick">
		<Field
			{label}
			{id}
			type="select"
			{options}
			{value}
			onchange={(e: Event) => onchange((e.currentTarget as HTMLSelectElement).value)}
		/>
		<Button variant="quiet" size="sm" onclick={() => (typing = true)}>Type a different name</Button>
	</div>
{:else}
	<div class="pick">
		<Field
			{label}
			{id}
			maxlength={MAP_LIMITS.port}
			{placeholder}
			{value}
			onchange={(e: Event) => onchange((e.currentTarget as HTMLInputElement).value)}
		/>
		{#if ports.length}
			<Button variant="quiet" size="sm" onclick={() => (typing = false)}>
				Pick from the device's ports
			</Button>
		{/if}
	</div>
{/if}

<style>
	.pick {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
		min-width: 0;
	}
	.pick :global(.field) {
		align-self: stretch;
	}
</style>
