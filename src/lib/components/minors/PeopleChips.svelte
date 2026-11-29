<script lang="ts">
	// The People list's two views, for those who may read under-18 records.
	import { Chip, ChipRow } from '../ui/index.js';

	let { on, count }: { on: 'everyone' | 'under-18'; count: number } = $props();
</script>

<ChipRow label="Who to show">
	<Chip label="Everyone" icon="team" href="/admin/people" selected={on === 'everyone'} />
	<Chip
		label="Under 18s"
		icon="user"
		{count}
		href="/admin/people/under-18"
		selected={on === 'under-18'}
	/>
</ChipRow>
