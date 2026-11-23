<script lang="ts">
	// One course's editor. The editor itself is CourseEditor (lessons, quiz, publish, archive).
	import { Badge } from '#lib/components/ui/index.js';
	import CourseEditor from '#lib/components/courses/CourseEditor.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const badge = $derived(
		data.doc.archived
			? { tone: 'neutral' as const, words: 'Archived' }
			: data.doc.status === 'published'
				? data.doc.hasChanges
					? { tone: 'warn' as const, words: 'Published, changes not live yet' }
					: { tone: 'ok' as const, words: 'Published' }
				: { tone: 'neutral' as const, words: 'Draft, not live yet' }
	);
</script>

<AdminHeader title={data.doc.title} back={{ href: '/admin/courses', label: 'All courses' }}>
	{#snippet meta()}
		<Badge tone={badge.tone}>{badge.words}</Badge>
		<span class="adm-muted">Last edited by {data.doc.updatedBy}, {fmtAgo(data.doc.updatedAt)}</span>
	{/snippet}
</AdminHeader>

<CourseEditor {data} {form} />
