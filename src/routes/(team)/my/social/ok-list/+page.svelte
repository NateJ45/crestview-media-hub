<script lang="ts">
	// The youth OK-to-post list (docs/REFERENCE.md "Social desk", youth account; DESIGN.md "Social desk").
	// Youth approvers, coordinators and admins only. A first name and the hub's reference per
	// young person, who recorded it and when; ended, never deleted. No surname, contact details
	// or date of birth anywhere: those stay in the youth leader's own records. The body is
	// `YouthOkList`.
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import YouthOkList from '#lib/components/social/YouthOkList.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>OK to post list · Youth social · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="page-wrap">
	<PageHeader
		title="OK to post list"
		sem="social-youth"
		status={data.live.length === 1 ? '1 young person' : `${data.live.length} young people`}
		lede="Young people whose guardian's permission to appear on the youth account is on file."
		back={{ href: '/my/social?account=youth', label: 'Youth board' }}
	/>

	<SocialTabs current="/my/social?account=youth" />

	<YouthOkList
		live={data.live}
		ended={data.ended}
		canManage={data.canManage}
		reasons={data.reasons}
		nameMax={data.nameMax}
		message={form && 'message' in form ? (form.message ?? null) : null}
		added={form && 'added' in form ? (form.added ?? null) : null}
	/>
</div>
