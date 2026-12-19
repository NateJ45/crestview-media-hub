<script lang="ts">
	// The emails page's one "Show" menu: the emails, Send history, Creative emails. Drawn only
	// when the person may open more than one view (a Creative-only leader gets no menu).
	import { goto } from '$app/navigation';
	import { ViewMenu } from '#lib/components/ui/index.js';
	import { EMAIL_VIEW_LABELS, emailsViewHref, type EmailsView } from '#lib/emails-views.js';

	let { view, views }: { view: EmailsView; views: readonly EmailsView[] } = $props();
</script>

{#if views.length > 1}
	<ViewMenu
		options={views.map((v) => ({ value: v, label: EMAIL_VIEW_LABELS[v] }))}
		value={view}
		onpick={(v) => goto(emailsViewHref(v as EmailsView))}
	/>
{/if}
