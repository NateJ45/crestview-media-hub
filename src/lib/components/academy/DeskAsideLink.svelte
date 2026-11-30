<script lang="ts">
	// One "Open the desk trainer" link in the aside of a Sound guide or lesson that talks about
	// the desk (DESIGN.md "Ways into the sound desk"). Page chrome only: the guide text is never
	// rewritten. The page decides who sees it (the trainer's own capability).
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import { DESK_HREF } from '#lib/desk-entry.js';
	import { deskTrainerChecked } from '#lib/content/desk-controls.js';
</script>

<Card title="Practise on the desk" sem="job-sound" pad="md">
	<div class="pa-acts">
		<Button variant="secondary" full iconEnd="arrow-right" href={DESK_HREF}>
			Open the desk trainer
		</Button>
		{#if !deskTrainerChecked}<Badge tone="info">Being checked against the booth</Badge>{/if}
	</div>
</Card>
