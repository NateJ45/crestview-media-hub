<script lang="ts">
	// Assigned learning, leaders' side (docs/REFERENCE.md "Assigned learning", DESIGN.md "Assigned
	// learning"). Two cards in the 12-column grid: "Give something" and "Who has what". The
	// pieces are in src/lib/components/learning. Nothing here is red; ending takes a row off a
	// list and deletes nothing.
	import AdminHeader from '../../AdminHeader.svelte';
	import AssignBoard from '#lib/components/learning/AssignBoard.svelte';
	import AssignGive from '#lib/components/learning/AssignGive.svelte';
	import { Card } from '#lib/components/ui/index.js';
	import type { ActionData, PageProps } from './$types';

	let { data, form }: PageProps & { form?: ActionData } = $props();
</script>

<AdminHeader
	title="Assigned learning"
	lede="Give a course, guide, path or link to people. Nothing on the Training tab changes."
/>

<div class="dash">
	<div class="s-5">
		<Card title="Give something">
			<AssignGive
				things={data.things}
				people={data.board.map((p) => p.person)}
				today={data.today}
				message={form?.message}
			/>
		</Card>
	</div>
	<div class="s-7">
		<Card title="Who has what" pad="flush">
			<AssignBoard board={data.board} />
		</Card>
	</div>
</div>
