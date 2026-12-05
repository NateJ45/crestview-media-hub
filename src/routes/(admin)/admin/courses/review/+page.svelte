<script lang="ts">
	// Questions to check: the page is the shared CourseReview (styles live with the component).
	import CourseReview from '#lib/components/courses/CourseReview.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader
	back={{ href: '/admin/courses', label: 'Courses' }}
	status={data.total
		? `${data.total} ${data.total === 1 ? 'question' : 'questions'} waiting in ${data.courses.length} ${data.courses.length === 1 ? 'course' : 'courses'}.`
		: undefined}
/>
<CourseReview {data} {form} />
