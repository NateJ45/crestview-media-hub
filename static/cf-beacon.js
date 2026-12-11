// Cloudflare Web Analytics, started only once the page is shown (src/lib/server/web-analytics.ts).
// A public page the browser prerendered on hover (src/lib/speculation.ts) and that nobody opens
// is never counted; one that is opened is counted when it is. The settings ride on this tag.
(function () {
	var me = document.currentScript;
	var config = me && me.getAttribute('data-cf-beacon');
	if (!config) return;
	function start() {
		var s = document.createElement('script');
		s.defer = true;
		s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
		s.setAttribute('data-cf-beacon', config);
		document.head.appendChild(s);
	}
	if (document.prerendering) addEventListener('prerenderingchange', start, { once: true });
	else start();
})();
