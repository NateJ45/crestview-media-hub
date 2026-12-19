<script lang="ts">
	// The worship files, read only: what is left of /admin/worship for the one kind of reader who
	// can open neither a service page nor Church overview (an editor). Everyone else is forwarded
	// (+page.server.ts). The page is `WorshipFilesList`.
	import WorshipFilesList from '#lib/components/admin/WorshipFilesList.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<AdminHeader
	status={data.files.length
		? `${data.files.length} ${data.files.length === 1 ? 'file' : 'files'} from the last five weeks.`
		: 'Nothing has come in yet.'}
/>
<WorshipFilesList files={data.files} />
