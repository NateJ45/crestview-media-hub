<script lang="ts">
	// Chat settings (build A1): the screen is `SettingsScreen`; its words are in DESIGN.md
	// "Chat settings, the message bar and the picker".
	import SettingsScreen from '#lib/components/chat/settings/SettingsScreen.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<SettingsScreen {data} form={form as { form?: string; problem?: string; done?: string } | null} />
