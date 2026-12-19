<script lang="ts">
	// One course's editor. The editor itself is CourseEditor (lessons, quiz, publish, archive).
	import CourseEditor from '#lib/components/courses/CourseEditor.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader
	title={data.doc.title}
	back={{ href: '/admin/wiki?kind=courses', label: 'All courses' }}
/>

<CourseEditor {data} {form} />
