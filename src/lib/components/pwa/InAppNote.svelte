<!-- On the code screen, only in the installed app: the email's link would open the browser,
     which has its own sign-in, so the code is the way in. -->
<p class="in-app">
	Using the app on your home screen? Type the code here: the link in the email opens your browser
	instead.
</p>

<style>
	.in-app {
		display: none;
		margin: 0;
		color: var(--ink2);
	}
	@media (display-mode: standalone) {
		.in-app {
			display: block;
		}
	}
</style>
