<script lang="ts">
	// After a search result is followed: scroll to the exact unit (a heading, a step, a row)
	// and light it up for a moment. The unit is the address's #id, or ?step= on a help card.
	import { afterNavigate } from '$app/navigation';
	import { landing } from './landing.js';

	function find(url: URL): HTMLElement | null {
		const step = url.searchParams.get('step');
		if (step && /^\d+$/.test(step))
			return document.querySelector<HTMLElement>(`[data-find="step-${step}"]`);
		const id = decodeURIComponent(url.hash.slice(1));
		return id ? document.getElementById(id) : null;
	}

	afterNavigate(({ to }) => {
		if (!to || !landing.take()) return;
		let tries = 0;
		const look = () => {
			const el = find(to.url);
			if (!el) {
				if (++tries < 20) setTimeout(look, 100);
				return;
			}
			el.scrollIntoView({ block: 'center' });
			el.classList.add('cv-landed');
			setTimeout(() => el.classList.remove('cv-landed'), 2400);
		};
		setTimeout(look, 60);
	});
</script>
