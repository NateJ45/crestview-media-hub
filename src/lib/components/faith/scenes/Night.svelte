<!-- Night: a Daily Office band scene (OfficeScene.svelte). Original art from the craft-studio
     session, crestview-church/Media/prayer-art/night.svg (2026-12-05): no people, text or symbols.
     Fills read the --scene-* custom properties (app.css "Office scenes"); each hex is a fallback. -->
<svg
	xmlns="http://www.w3.org/2000/svg"
	viewBox="0 0 1200 400"
	preserveAspectRatio="xMidYMid slice"
	class="art"
	aria-hidden="true"
	focusable="false"
>
	<defs>
		<linearGradient id="sc-night-s" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" style="stop-color:var(--scene-sky,#0E1A31)" /><stop
				offset=".78"
				style="stop-color:var(--scene-sky-low,#283A5E)"
			/>
		</linearGradient><filter id="sc-night-g" x="0" y="0" width="100%" height="100%">
			<feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="7" /><feColorMatrix
				values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .55 0"
			/>
		</filter>
	</defs><rect width="1200" height="400" fill="url(#sc-night-s)" /><mask id="sc-night-m">
		<rect width="1200" height="400" fill="#fff" /><circle cx="634" cy="108" r="44" fill="#000" />
	</mask><g class="sun" fill="var(--scene-sun,#EDE6CF)">
		<circle cx="610" cy="120" r="46" mask="url(#sc-night-m)" /><g opacity=".55">
			<circle cx="180" cy="70" r="1.6" /><circle cx="262" cy="132" r="1.6" /><circle
				cx="340"
				cy="54"
				r="1.6"
			/><circle cx="430" cy="104" r="1.6" /><circle cx="470" cy="196" r="1.6" /><circle
				cx="760"
				cy="64"
				r="1.6"
			/><circle cx="820" cy="150" r="1.6" /><circle cx="905" cy="92" r="1.6" /><circle
				cx="990"
				cy="46"
				r="1.6"
			/><circle cx="1060" cy="128" r="1.6" /><circle cx="128" cy="186" r="1.6" /><circle
				cx="1130"
				cy="200"
				r="1.6"
			/>
		</g>
	</g><g fill="var(--scene-cloud,#30436A)" opacity=".6">
		<rect x="520" y="168" width="230" height="8" rx="4" /><rect
			x="280"
			y="232"
			width="180"
			height="7"
			rx="3.5"
		/><rect x="800" y="212" width="200" height="7" rx="3.5" />
	</g><path
		fill="var(--scene-hill-1,#1F2D4A)"
		d="M-50 400L-50 296C-42 298 -17 304 0 306C17 308 33 309 50 307C67 306 83 298 100 297C117 295 133 297 150 298C167 299 183 302 200 303C217 303 233 300 250 301C267 302 283 306 300 308C317 310 333 314 350 312C367 310 383 302 400 299C417 295 433 293 450 291C467 289 483 288 500 286C517 283 533 276 550 274C567 273 583 274 600 277C617 279 633 285 650 286C667 287 683 284 700 283C717 283 733 283 750 283C767 284 783 287 800 285C817 284 833 277 850 275C867 274 883 273 900 275C917 277 933 285 950 288C967 291 983 290 1000 293C1017 295 1033 298 1050 301C1067 305 1083 312 1100 313C1117 314 1133 309 1150 307C1167 305 1183 301 1200 300C1217 299 1242 302 1250 302L1250 400Z"
	/><path
		fill="var(--scene-hill-2,#16213A)"
		d="M-50 400L-50 333C-42 335 -17 340 0 341C17 341 33 337 50 336C67 334 83 333 100 331C117 330 133 329 150 326C167 322 183 314 200 311C217 307 233 309 250 307C267 305 283 299 300 297C317 296 333 296 350 296C367 297 383 301 400 302C417 303 433 300 450 301C467 303 483 310 500 312C517 313 533 311 550 311C567 311 583 311 600 312C617 312 633 314 650 313C667 312 683 306 700 306C717 305 733 310 750 311C767 311 783 310 800 311C817 312 833 314 850 317C867 320 883 327 900 330C917 333 933 332 950 334C967 337 983 345 1000 347C1017 349 1033 348 1050 347C1067 347 1083 346 1100 346C1117 345 1133 347 1150 345C1167 343 1183 336 1200 334C1217 332 1242 334 1250 334L1250 400Z"
	/><path
		fill="var(--scene-ground,#0B1323)"
		d="M-50 400L-50 351C-42 350 -17 351 0 350C17 348 33 345 50 343C67 342 83 341 100 340C117 338 133 336 150 335C167 334 183 334 200 333C217 333 233 334 250 335C267 335 283 335 300 337C317 338 333 342 350 343C367 345 383 345 400 347C417 349 433 354 450 355C467 357 483 356 500 357C517 358 533 362 550 363C567 363 583 360 600 360C617 360 633 363 650 363C667 363 683 358 700 358C717 358 733 362 750 362C767 362 783 358 800 359C817 360 833 365 850 366C867 367 883 365 900 366C917 368 933 373 950 374C967 375 983 374 1000 375C1017 376 1033 379 1050 379C1067 380 1083 377 1100 376C1117 376 1133 376 1150 375C1167 374 1183 371 1200 369C1217 367 1242 364 1250 363L1250 400Z"
	/><rect
		width="1200"
		height="400"
		filter="url(#sc-night-g)"
		opacity=".09"
		style="mix-blend-mode:soft-light"
	/>
</svg>
