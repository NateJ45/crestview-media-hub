<script lang="ts">
	// In the signed-in frame, once per visit: if the hub was opened from the home screen, say so
	// (a count for the coordinators, never who). Draws nothing.
	import { onMount } from 'svelte';
	import { device } from '#lib/install.svelte.js';

	onMount(() => {
		device.start();
		if (!device.standalone) return;
		try {
			if (sessionStorage.getItem('cv-installed-told')) return;
			sessionStorage.setItem('cv-installed-told', '1');
		} catch {
			// Private mode: telling twice does no harm.
		}
		void fetch('/push/installed', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ platform: device.platform }),
			redirect: 'manual'
		}).catch(() => {});
	});
</script>
