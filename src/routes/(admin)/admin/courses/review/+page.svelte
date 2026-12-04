<script lang="ts">
	// Questions to check: the page is the shared CourseReview (styles live with the component).
	import CourseReview from '#lib/components/courses/CourseReview.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader back={{ href: '/admin/courses', label: 'Courses' }} />
<CourseReview {data} {form} />
