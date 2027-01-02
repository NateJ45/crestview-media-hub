<script lang="ts">
	// One person's answer for a worship leader, on the band desk and the choir page: who, what they
	// said, what came with it, and the form that writes down an answer somebody gave a leader
	// (docs/REFERENCE.md "Recorded answers"). Goes in a `ui-list`.
	import RecordAnswer from '#lib/components/service/RecordAnswer.svelte';
	import { StatusChip } from '#lib/components/ui/index.js';
	import type { RecordInfo } from '#lib/recorded.js';

	interface Props {
		name: string;
		/** The band place, when the list has more than one. */
		place?: string;
		answer: '' | 'yes' | 'no';
		kind: 'band' | 'choir';
		fields: Record<string, string>;
		info: RecordInfo;
		path?: string;
		/** The action name the answer posts to (default: the service page's `record`). */
		action?: string;
	}
	let { name, place = '', answer, kind, fields, info, path, action }: Props = $props();

	const STATE = {
		'': ['state-not-yet', 'Not answered'],
		yes: ['state-confirmed', ''],
		no: ['state-cant', "Can't"]
	} as const;
	const label = $derived(STATE[answer][1] || (kind === 'choir' ? 'Can sing' : 'Said yes'));
</script>

<li class="answer">
	<span class="who">
		<span>{place ? `${place}: ${name}` : name}</span>
		<StatusChip state={STATE[answer][0]} {label} variant="text" />
	</span>
	{#if info.reason}<p class="meta">Reason: {info.reason}</p>{/if}
	{#if info.suggested}<p class="meta">They suggested {info.suggested}.</p>{/if}
	<RecordAnswer fold name={name.split(/\s+/)[0]} {answer} {kind} {fields} {info} {path} {action} />
</li>

<style>
	.answer {
		display: grid;
		justify-items: start;
		gap: var(--s-1);
		padding: var(--s-3) 0;
		border-bottom: 1px solid var(--ln);
	}
	.who {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		width: 100%;
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
