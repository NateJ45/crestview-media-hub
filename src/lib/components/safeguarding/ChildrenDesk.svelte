<script lang="ts">
	// The Linked children part of Safeguarding (it was the page /admin/people/children). Props: `desk`, its
	// data (`childrenDesk`, guardians.manage; the page draws this only when it holds it), the form answer
	// and the page's header. The screen itself is `LinkedChildren`; here its actions have the names the
	// Safeguarding page gives them (`childOk`...), because the Dates part has plain verbs of its own.
	import LinkedChildren from '#lib/components/admin/LinkedChildren.svelte';
	import type { ChildrenData } from '#lib/server/safeguarding-route.js';
	import type { DeskHead } from '../people/desk-head.js';

	type Props = {
		desk: ChildrenData;
		form?: { id?: number; message?: string } | null;
		head: DeskHead;
	};
	let { desk, form, head }: Props = $props();
</script>

{@render head({ status: `${desk.asks.length} waiting, ${desk.linked.length} linked` })}

<LinkedChildren
	data={desk}
	{form}
	act={{
		ok: 'childOk',
		decline: 'childDecline',
		keep: 'childKeep',
		end: 'childEnd',
		signOut: 'childSignOut'
	}}
/>
