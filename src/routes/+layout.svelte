<script lang="ts">
	import '../app.css';
	import { onNavigate } from '$app/navigation';
	import NavProgress from '#lib/components/NavProgress.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import UpdateNotice from '#lib/components/pwa/UpdateNotice.svelte';
	import { isPublicPath, navKind, prefersReducedMotion } from '#lib/motion.js';
	import { syncTextSizeFromCookie } from '#lib/text-size.js';
	import { syncThemeFromCookie } from '#lib/theme.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// A page served from the offline cache may carry an old data-theme; the cookie is the truth.
	$effect(() => {
		syncThemeFromCookie();
		syncTextSizeFromCookie();
	});

	// Page changes: a View Transition (DESIGN.md "Motion"). The sidebar, phone header and tab
	// bar are named in their components so they hold still while the page slides and fades.
	// A view tab on the same page cross-fades; other same-page changes (filters, form
	// re-renders) and reduced motion get no transition.
	onNavigate((navigation) => {
		if (!document.startViewTransition || prefersReducedMotion()) return;
		const target = 'event' in navigation ? (navigation.event?.target as Element | null) : null;
		const kind = navKind(
			navigation.from?.url.pathname,
			navigation.to?.url.pathname,
			navigation.type,
			'delta' in navigation ? (navigation.delta as number) : undefined,
			!!target?.closest?.('[data-vt-tab]')
		);
		if (!kind) return;
		const root = document.documentElement;
		root.dataset.nav = kind;
		// Both ends public: the framed page transition (app.css). Signed-in changes keep theirs.
		const framed =
			kind !== 'tab' &&
			isPublicPath(navigation.from?.url.pathname) &&
			isPublicPath(navigation.to?.url.pathname);
		if (framed) root.dataset.vt = 'public';
		else delete root.dataset.vt;
		return new Promise((resolve) => {
			const vt = document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
			void vt.finished.finally(() => delete root.dataset.vt);
		});
	});
</script>

<!-- favicon.png is the icon from crestviewchurch.com (50x50); the home-screen icons and the
     manifest are in static/ (rendered by scripts/render-brand-assets.mjs). -->
<svelte:head>
	<link rel="icon" type="image/png" href="/favicon.png" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
</svelte:head>

{@render children()}

<!-- Feedback for every area (DESIGN.md "Feedback"): the loading bar and the toast stack. -->
<NavProgress />
<Toast />
<UpdateNotice />
