<script lang="ts">
	// The "Add a new picture" sheet of the team news cover field. It is drawn by the editor page
	// AFTER its <form> closes, never inside it: MediaUpload is a <form> of its own, and a form inside
	// a form breaks the page as it loads (news-cover-form.spec.ts checks).
	import { invalidateAll } from '$app/navigation';
	import { Sheet } from '#lib/components/ui/index.js';
	import MediaUpload from './MediaUpload.svelte';

	let { open = $bindable(false), cover = $bindable('') }: { open: boolean; cover: string } =
		$props();
</script>

<Sheet bind:open title="Add a new picture">
	<MediaUpload
		pictureOnly
		stayHere
		onDone={async (id) => {
			open = false;
			await invalidateAll();
			if (id) cover = `media:${id}`;
		}}
	/>
</Sheet>
