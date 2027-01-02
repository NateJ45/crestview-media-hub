// Browser check of the hub's context menu (DESIGN.md "Context menus"). Against a running LOCAL
// server in fixture mode, signed in as the seeded volunteer:
//
//   node scripts/context-menu-check.mjs --url http://127.0.0.1:4391 --volunteer <cookie>
// With `--coord <cookie>` (the seeded leader) it also checks a Roster row and a place in the menu.
//
// (the cookie is what `npm run dev:session` prints; run `npm run dev:seed` first so chat has a
// room and messages). It proves, in Chromium:
//   - right-click on a chat row opens OUR menu at the pointer, inside the window, with
//     "Open in new tab" and "Copy link", and the browser's menu is held back;
//   - arrows, Home, End, type-ahead and Esc work, and Esc puts focus back on the row;
//   - Shift+F10 and the menu key open it at the focused row;
//   - Shift with right-click, and a right-click on selected text, leave the browser's menu alone;
//   - a right-click on a message opens the message's menu;
//   - on a 390px touch screen a long press opens the same list as a sheet;
//   - leaving the service page after its side panel was used lands on the next page (it crashed
//     once: the panel's live words read a page that had gone).
// Playwright is not a dependency of the app: it is taken from the project if installed, else
// from the global install (as scripts/ui-a11y.mjs does).
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

function playwright() {
	try {
		return createRequire(import.meta.url)('playwright');
	} catch {
		const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
		return createRequire(join(root, 'x.js'))('playwright');
	}
}

const arg = (name) => {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? process.argv[i + 1] : undefined;
};
const base = (arg('url') ?? '').replace(/\/$/, '');
const cookie = arg('volunteer');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base) || !cookie) {
	console.error(
		'usage: node scripts/context-menu-check.mjs --url http://127.0.0.1:PORT --volunteer C'
	);
	process.exit(64);
}

const failures = [];
const ok = (cond, what) => {
	console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
	if (!cond) failures.push(what);
};

const MENU = '[data-ctx-menu]:popover-open';
const ROW = 'a[data-ctx][href^="/my/chat/r/"]';

/** Records, for the next contextmenu event, whether the page held the browser's menu back. */
const watch = (page) =>
	page.evaluate(() => {
		window.__ctxHeld = null;
		window.addEventListener(
			'contextmenu',
			(e) => setTimeout(() => (window.__ctxHeld = e.defaultPrevented)),
			{ capture: true, once: true }
		);
	});
const held = async (page) => {
	await page.waitForFunction(() => window.__ctxHeld !== null, null, { timeout: 3000 });
	return page.evaluate(() => window.__ctxHeld);
};
const focusedLabel = (page) =>
	page.evaluate(() => document.activeElement?.getAttribute('data-label') ?? null);

const browser = await playwright().chromium.launch();
try {
	// ---------- desktop, a mouse and a keyboard ----------
	const desk = await browser.newContext({
		viewport: { width: 1440, height: 900 },
		reducedMotion: 'reduce'
	});
	await desk.addCookies([
		{ name: 'better-auth.session_token', value: decodeURIComponent(cookie), url: base }
	]);
	const page = await desk.newPage();
	await page.goto(`${base}/my/chat`, { waitUntil: 'networkidle' });
	await page.waitForSelector(ROW, { timeout: 15000 });
	const row = page.locator(ROW).first();
	const href = await row.getAttribute('href');
	// Let the scroll that brings the row into view settle: a moving row closes the menu.
	await row.scrollIntoViewIfNeeded();
	await page.waitForTimeout(300);

	await watch(page);
	await row.click({ button: 'right' });
	await page.waitForSelector(MENU, { timeout: 3000 }).catch(() => {});
	ok(await page.locator(MENU).isVisible(), 'right-click on a chat row opens our menu');
	ok((await held(page)) === true, 'the browser menu is held back there');
	const labels = await page.locator(`${MENU} [role^="menuitem"]`).allTextContents();
	const has = (w) => labels.some((l) => l.trim().startsWith(w));
	ok(has('Open in new tab') && has('Copy link'), 'a link row offers Open in new tab and Copy link');
	ok(has('Pin to top') || has('Unpin'), 'a chat row offers its place in the rail (Pin to top)');
	ok(
		(await page.locator(MENU).getAttribute('role')) === 'menu' &&
			!!(await page.locator(MENU).getAttribute('aria-label')),
		'it is a named role="menu"'
	);
	const box = await page.locator(MENU).boundingBox();
	ok(
		!!box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 1440 && box.y + box.height <= 900,
		'the menu sits inside the window'
	);

	await page.keyboard.press('ArrowDown');
	const first = await focusedLabel(page);
	ok(first === 'Open', 'ArrowDown goes to the first item');
	await page.keyboard.press('End');
	const last = await focusedLabel(page);
	await page.keyboard.press('ArrowDown');
	ok((await focusedLabel(page)) === first && last !== first, 'End jumps, and ArrowDown wraps');
	await page.keyboard.press('c');
	ok((await focusedLabel(page)) === 'Copy link', 'typing a letter goes to the item it starts');
	await page.keyboard.press('Home');
	ok((await focusedLabel(page)) === first, 'Home goes back to the first item');
	await page.keyboard.press('Escape');
	await page.waitForSelector(MENU, { state: 'detached', timeout: 2000 }).catch(() => {});
	ok(!(await page.locator(MENU).count()), 'Esc closes it');

	for (const key of ['Shift+F10', 'ContextMenu']) {
		await row.focus();
		await page.keyboard.press(key);
		await page.waitForSelector(MENU, { timeout: 3000 }).catch(() => {});
		ok(
			(await page.locator(MENU).isVisible()) && (await focusedLabel(page)) === 'Open',
			`${key} opens it at the focused row, on the first item`
		);
		await page.keyboard.press('Escape');
		await page.waitForFunction((m) => !document.querySelector(m), MENU);
		ok(
			await page.evaluate((h) => document.activeElement?.getAttribute('href') === h, href),
			`Esc after ${key} puts focus back on the row`
		);
	}

	// (A key that opened ours also swallows the browser's own event for a moment: let it pass.)
	await page.waitForTimeout(400);
	await watch(page);
	await row.click({ button: 'right', modifiers: ['Shift'] });
	ok((await held(page)) === false, 'Shift with right-click leaves the browser menu alone');
	ok(!(await page.locator(MENU).count()), 'and ours stays shut');
	await page.keyboard.press('Escape');

	// A room with messages (the seed's AV room, by name: the first row is the empty All teams room
	// since PR 827): a message menu, and selected text.
	// (A room keeps a connection open, so it never goes network-idle: wait for its words.)
	await page.goto(`${base}/my/chat/r/${encodeURIComponent('team:av')}`, { waitUntil: 'load' });
	await page.waitForSelector('.bubble .body', { timeout: 15000 }).catch(() => {});
	await page.waitForTimeout(500);
	const words = page
		.locator('.bubble .body')
		.filter({ hasText: /\w{4,}/ })
		.first();
	if (await words.count()) {
		await watch(page);
		await words.click({ button: 'right' });
		await page.waitForSelector(MENU, { timeout: 3000 }).catch(() => {});
		ok(await page.locator(MENU).isVisible(), 'right-click on a message opens the message menu');
		ok((await held(page)) === true, 'the browser menu is held back on a message');
		const mine = await page.locator(`${MENU} [role^="menuitem"]`).allTextContents();
		ok(
			mine.some((l) => l.trim().startsWith('Copy text')),
			'the message menu offers Copy text'
		);
		ok(
			mine.some((l) => l.trim().startsWith('Copy link to message')),
			'the message menu offers Copy link to message'
		);
		await page.keyboard.press('Escape');
		await page.waitForFunction((m) => !document.querySelector(m), MENU);

		await words.evaluate((el) => {
			const r = document.createRange();
			r.selectNodeContents(el);
			const s = window.getSelection();
			s.removeAllRanges();
			s.addRange(r);
		});
		await watch(page);
		await words.click({ button: 'right' });
		ok((await held(page)) === false, 'right-click on selected text leaves the browser menu alone');
		ok(!(await page.locator(MENU).count()), 'and ours stays shut on selected text');
	} else {
		ok(false, 'the room has a message to try (run npm run dev:seed)');
	}
	await desk.close();

	// ---------- a 390px touch screen: the same list, as a sheet ----------
	const phone = await browser.newContext({
		viewport: { width: 390, height: 844 },
		hasTouch: true,
		isMobile: true,
		reducedMotion: 'reduce'
	});
	await phone.addCookies([
		{ name: 'better-auth.session_token', value: decodeURIComponent(cookie), url: base }
	]);
	const small = await phone.newPage();
	await small.goto(`${base}/my/chat`, { waitUntil: 'networkidle' });
	const touchRow = small.locator(`${ROW}:visible`).first();
	await touchRow.scrollIntoViewIfNeeded();
	const b = await touchRow.boundingBox();
	const at = { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
	const cdp = await phone.newCDPSession(small);
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
	// A real phone cancels the pointer part way through (it is thinking about a drag or a
	// scroll) while the finger stays down: the press must still count.
	await small.waitForTimeout(200);
	await touchRow.evaluate((el) =>
		el.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerType: 'touch' }))
	);
	await small.waitForTimeout(550);
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	const sheet = small.locator('dialog[open] [role="menu"]');
	await sheet.waitFor({ timeout: 3000 }).catch(() => {});
	ok(await sheet.isVisible(), 'a long press at 390px opens the list as a sheet');
	// A phone's own link drag would take the press away before our time is up.
	ok(
		(await touchRow.evaluate((el) => el.draggable)) === false,
		'the pressed row is not draggable under a finger'
	);
	const sheetLabels = await sheet.locator('[role^="menuitem"]').allTextContents();
	ok(
		sheetLabels.some((l) => l.trim().startsWith('Copy link')),
		'the sheet holds the same actions'
	);
	ok(new URL(small.url()).pathname === '/my/chat', 'the long press did not follow the link');

	// A plain hub link with no menu of its own (the Messages list, a tab, a nav item): Android
	// sends `contextmenu` on a long press, and ours must answer it, not Chrome's "Download link".
	await small.keyboard.press('Escape');
	await sheet.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
	const plain = small.locator('a[href^="/my"]:not([data-ctx]):visible').first();
	if (await plain.count()) {
		await plain.scrollIntoViewIfNeeded();
		const held = await plain.evaluate((el) => {
			const r = el.getBoundingClientRect();
			const ev = new MouseEvent('contextmenu', {
				bubbles: true,
				cancelable: true,
				clientX: r.x + r.width / 2,
				clientY: r.y + r.height / 2
			});
			el.dispatchEvent(ev);
			return ev.defaultPrevented;
		});
		ok(held, "a long press on a plain hub link holds back the phone's menu");
		await sheet.waitFor({ timeout: 3000 }).catch(() => {});
		const plainLabels = (await sheet.isVisible())
			? await sheet.locator('[role^="menuitem"]').allTextContents()
			: [];
		ok(
			plainLabels.some((l) => l.trim().startsWith('Copy link')),
			'and opens the link sheet'
		);
		await small.keyboard.press('Escape');
		await sheet.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
	} else {
		console.log('skip the plain link press: no unwired hub link on the page');
	}

	// The Messages list: a conversation there has the same menu as its row in the rail.
	await small.goto(`${base}/my/chat/dm`, { waitUntil: 'load' });
	const dmRow = small.locator('.dmh a.row[data-ctx]:visible').first();
	await dmRow.waitFor({ timeout: 4000 }).catch(() => {});
	if (await dmRow.count()) {
		await dmRow.evaluate((el) => {
			const r = el.getBoundingClientRect();
			el.dispatchEvent(
				new MouseEvent('contextmenu', {
					bubbles: true,
					cancelable: true,
					clientX: r.x + r.width / 2,
					clientY: r.y + r.height / 2
				})
			);
		});
		await sheet.waitFor({ timeout: 3000 }).catch(() => {});
		const dmLabels = (await sheet.isVisible())
			? await sheet.locator('[role^="menuitem"]').allTextContents()
			: [];
		ok(
			dmLabels.some((l) => /^(Pin to top|Unpin)/.test(l.trim())),
			'a conversation in the Messages list offers its place (Pin to top)'
		);
		ok(
			dmLabels.some((l) => l.trim().startsWith('Hide conversation')),
			'and Hide conversation'
		);
		await small.keyboard.press('Escape');
		await sheet.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
	} else {
		console.log('skip the Messages list: no direct message in the seeded data');
	}

	// A person's avatar in a room: a face is a picture, but it stands for the person, so a long
	// press on it opens their menu, not the browser's "Save image". The fixture has no faces, so
	// one is drawn over the avatar the way `ui/Avatar` marks its own.
	await small.goto(`${base}/my/chat/r/${encodeURIComponent('team:av')}`, { waitUntil: 'load' });
	const gutter = small.locator('.gutter[data-ctx]:visible').first();
	await gutter.waitFor({ timeout: 15000 }).catch(() => {});
	if (await gutter.count()) {
		await small.waitForTimeout(500);
		await gutter.scrollIntoViewIfNeeded();
		await gutter.evaluate((el) => {
			const img = document.createElement('img');
			img.setAttribute('data-ctx-face', '');
			img.alt = '';
			img.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
			img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
			el.style.position = 'relative';
			el.append(img);
		});
		const g = await gutter.boundingBox();
		const on = { x: Math.round(g.x + g.width / 2), y: Math.round(g.y + g.height / 2) };
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [on] });
		await small.waitForTimeout(750);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		const person = small.locator('dialog[open] [role="menu"]');
		await person.waitFor({ timeout: 3000 }).catch(() => {});
		const personLabels = (await person.isVisible())
			? await person.locator('[role^="menuitem"]').allTextContents()
			: [];
		ok(
			personLabels.some((l) => l.trim().startsWith('View profile')),
			"a long press on a person's face opens their menu"
		);
	} else {
		console.log('skip the avatar press: no message in the seeded room');
	}
	await phone.close();

	// ---------- the leaders' side: a table row with its own link, and a nav item ----------
	const coord = arg('coord');
	if (coord) {
		const lead = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			reducedMotion: 'reduce'
		});
		await lead.addCookies([
			{ name: 'better-auth.session_token', value: decodeURIComponent(coord), url: base }
		]);
		const page = await lead.newPage();
		await page.goto(`${base}/my/team/people?team=av&view=roster`, { waitUntil: 'load' });
		const tr = page.locator('tbody tr[data-ctx]').first();
		await tr.waitFor({ timeout: 10000 });
		await tr.scrollIntoViewIfNeeded();
		await page.waitForTimeout(400);
		const labels = async () =>
			(await page.locator(`${MENU} [role^="menuitem"]`).allTextContents()).map((l) => l.trim());

		// On the row's own name link: ours, with the link kept as "Open in new tab" and "Copy link".
		await tr.locator('a.rowlink').first().click({ button: 'right' });
		await page
			.locator(MENU)
			.waitFor({ timeout: 3000 })
			.catch(() => {});
		const onRow = await labels();
		ok(
			onRow.includes('Full profile'),
			'a person in the table opens the menu with their full profile'
		);
		ok(
			onRow.includes('Open in new tab') && onRow.some((l) => l.startsWith('Copy link')),
			'a linked table row keeps "Open in new tab" and "Copy link"'
		);
		await page.keyboard.press('Escape');

		const nav = page.locator('nav a.link[data-ctx]').first();
		await nav.click({ button: 'right' });
		await page
			.locator(MENU)
			.waitFor({ timeout: 3000 })
			.catch(() => {});
		ok((await labels()).includes('Open in new tab'), 'a place in the menu opens the menu');
		await page.keyboard.press('Escape');

		// The hub-wide link rule: a tab is ours, the checklist keeps the browser's.
		await page.goto(`${base}/my/team/people?team=av&view=roster`, { waitUntil: 'load' });
		const tab = page
			.locator('[role="tablist"] a, nav.tabs a, .tabs a')
			.locator('visible=true')
			.first();
		await tab.waitFor({ timeout: 10000 });
		await page.waitForTimeout(800); // the page is drawn before it is hydrated
		await tab.click({ button: 'right' });
		await page
			.locator(MENU)
			.waitFor({ timeout: 3000 })
			.catch(() => {});
		ok(
			(await labels()).some((l) => l.startsWith('Copy link')),
			'any link to a hub page opens the link menu'
		);
		await page.keyboard.press('Escape');

		// Public pages: an editor gets "Edit these words" on the page, never on a link.
		await page.goto(`${base}/`, { waitUntil: 'load' });
		const heading = page.locator('main h2').locator('visible=true').first();
		await heading.waitFor({ timeout: 10000 });
		await heading.scrollIntoViewIfNeeded();
		await page.waitForTimeout(600);
		await heading.click({ button: 'right', force: true });
		await page
			.locator(MENU)
			.waitFor({ timeout: 3000 })
			.catch(() => {});
		ok(
			(await labels()).includes('Edit these words'),
			'an editor gets "Edit these words" on a public page'
		);
		await page.keyboard.press('Escape');

		// The service page's side panel: opened from the menu or an order row, then the page is left.
		for (const [what, open] of [
			[
				'a panel from Actions',
				async () => {
					await page.getByRole('button', { name: 'Actions', exact: true }).click();
					await page.getByRole('menuitem', { name: 'Edit the title' }).click();
				}
			],
			[
				'an order item',
				() =>
					page
						.getByRole('button', { name: /^(Music|Spoken): / })
						.first()
						.click()
			]
		]) {
			await page.goto(`${base}/my/schedule/2027-01-03`, { waitUntil: 'load' });
			await page.waitForTimeout(800);
			await open();
			await page.locator('aside[aria-labelledby="sp-h"]').waitFor({ timeout: 5000 });
			await page.getByRole('link', { name: 'Services', exact: true }).first().click();
			await page.waitForURL((u) => u.pathname === '/my/schedule', { timeout: 10000 });
			const title = page.locator('main h1, #main h1').first();
			await title.waitFor({ timeout: 5000 });
			ok((await title.innerText()).trim() === 'Services', `leaving the service page after ${what}`);
		}
		await lead.close();

		const out = await browser.newContext({ viewport: { width: 1440, height: 900 } });
		const visitor = await out.newPage();
		await visitor.goto(`${base}/`, { waitUntil: 'load' });
		const h = visitor.locator('main h2').locator('visible=true').first();
		await h.waitFor({ timeout: 10000 });
		await h.scrollIntoViewIfNeeded();
		await visitor.waitForTimeout(600);
		await watch(visitor);
		await h.click({ button: 'right', force: true });
		ok((await held(visitor)) === false, 'a visitor keeps the browser menu on a public page');
		await out.close();
	}
} finally {
	await browser.close();
}

if (failures.length) {
	console.error(`\ncontext-menu-check: ${failures.length} failed`);
	process.exit(1);
}
console.log('\ncontext-menu-check: all passed');
