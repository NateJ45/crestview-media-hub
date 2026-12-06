// The panel trainers' 3D view, the three.js side (DESIGN.md "Panel trainers"). Loaded ONLY by
// dynamic import from Panel3D.svelte when someone presses "Rotate in 3D": never in a page's first
// bundle, never on any other route. Builds the meshes from `#lib/panels/panel3d.ts` (the same
// data as the flat drawing), reads its colours from the page's tokens at runtime, draws only when
// something moves, caps the pixel ratio at 2 and frees every geometry, material and the renderer
// on leave.
import {
	AmbientLight,
	BoxGeometry,
	BufferGeometry,
	Color,
	CylinderGeometry,
	DirectionalLight,
	Group,
	HemisphereLight,
	Mesh,
	MeshStandardMaterial,
	PerspectiveCamera,
	Raycaster,
	SRGBColorSpace,
	Scene,
	Vector2,
	WebGLRenderer
} from 'three';
import {
	FOV_DEG,
	cameraPosition,
	lerpOrbit,
	moveMs,
	type Orbit,
	type Part,
	type PartTone
} from '#lib/panels/panel3d.js';

export interface PanelSceneOptions {
	canvas: HTMLCanvasElement;
	parts: readonly Part[];
	orbit: Orbit;
	reduced: () => boolean;
}

export interface PanelScene {
	/** Move to an orbit: a short turn, or at once under reduced motion or when `instant`. */
	setOrbit(o: Orbit, instant?: boolean): void;
	/** Light a control's parts (null clears). */
	highlight(controlId: string | null): void;
	/** The control under a pointer position, or null. */
	pick(clientX: number, clientY: number): string | null;
	/** Re-read the page's colours (the theme changed). */
	recolour(): void;
	resize(): void;
	/** The canvas's aspect ratio now. */
	aspect(): number;
	dispose(): void;
}

/** A page token as a colour, however the page writes it (a hex, rgb() or color(srgb ...)). */
function tokenColor(name: string, fallback: string): Color {
	const out = new Color(fallback);
	if (typeof document === 'undefined') return out;
	const probe = document.createElement('span');
	probe.style.color = `var(${name})`;
	probe.style.display = 'none';
	document.body.appendChild(probe);
	const css = getComputedStyle(probe).color;
	probe.remove();
	const nums = css.match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
	if (nums.length >= 3) {
		const srgb = css.startsWith('color(');
		const [r, g, b] = srgb ? nums : [nums[0] / 255, nums[1] / 255, nums[2] / 255];
		out.setRGB(r, g, b, SRGBColorSpace);
	}
	return out;
}

/** The six tones, from the face and its ink (the console look), and the accent for the light. */
function readTones(): { tones: Record<PartTone, Color>; accent: Color } {
	const face = tokenColor('--face', '#16294f');
	const ink = tokenColor('--faceink', '#f3f4f7');
	const mix = (a: Color, b: Color, t: number) => a.clone().lerp(b, t);
	return {
		tones: {
			body: face,
			line: mix(face, ink, 0.3),
			cap: mix(face, ink, 0.72),
			dark: mix(face, new Color(0x000000), 0.45),
			screen: mix(face, new Color(0x000000), 0.7)
		},
		accent: tokenColor('--faceink', '#ffffff')
	};
}

export async function createPanelScene(o: PanelSceneOptions): Promise<PanelScene> {
	const { canvas } = o;
	const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
	renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
	renderer.outputColorSpace = SRGBColorSpace;

	const scene = new Scene();
	const camera = new PerspectiveCamera(FOV_DEG, 1.6, 0.05, 20);
	scene.add(new HemisphereLight(0xffffff, 0x444455, 1.2), new AmbientLight(0xffffff, 0.5));
	const sun = new DirectionalLight(0xffffff, 1.6);
	sun.position.set(0.6, 2, 1.2);
	scene.add(sun);

	let colours = readTones();
	const geometries: BufferGeometry[] = [];
	const materials = new Map<PartTone, MeshStandardMaterial>();
	const material = (tone: PartTone) => {
		let m = materials.get(tone);
		if (!m) {
			m = new MeshStandardMaterial({
				color: colours.tones[tone],
				roughness: tone === 'screen' ? 0.25 : 0.6,
				metalness: 0.05
			});
			materials.set(tone, m);
		}
		return m;
	};

	// A mesh per part. A control's own material is separate so lighting one never lights another.
	const group = new Group();
	const meshes: Mesh[] = [];
	const own = new Map<string, MeshStandardMaterial>();
	for (const p of o.parts) {
		const geo =
			p.geometry === 'box'
				? new BoxGeometry(p.size[0], p.size[1], p.size[2])
				: new CylinderGeometry(p.size[0], p.size[0], p.size[1], 28);
		geometries.push(geo);
		let mat = material(p.tone);
		if (p.control) {
			mat = material(p.tone).clone();
			own.set(p.id, mat);
		}
		const mesh = new Mesh(geo, mat);
		mesh.position.set(p.position[0], p.position[1], p.position[2]);
		mesh.userData = { part: p.id, control: p.control };
		group.add(mesh);
		meshes.push(mesh);
	}
	scene.add(group);

	const target = { x: 0, y: 0, z: 0 };
	let orbit = o.orbit;
	let lit: string | null = null;
	let frame = 0;
	let tween = 0;
	let gone = false;

	const place = () => {
		const [x, y, z] = cameraPosition(orbit);
		camera.position.set(target.x + x, target.y + y, target.z + z);
		camera.lookAt(target.x, target.y, target.z);
	};
	const draw = () => {
		frame = 0;
		if (gone) return;
		place();
		renderer.render(scene, camera);
	};
	const want = () => {
		if (!frame && !gone) frame = requestAnimationFrame(draw);
	};

	const paint = () => {
		colours = readTones();
		for (const [tone, m] of materials) m.color.copy(colours.tones[tone]);
		for (const p of o.parts) if (p.control) own.get(p.id)?.color.copy(colours.tones[p.tone]);
		highlight(lit);
	};

	function highlight(id: string | null) {
		lit = id;
		for (const p of o.parts) {
			const m = own.get(p.id);
			if (!m) continue;
			const on = !!id && p.control === id;
			m.emissive.copy(on ? colours.accent : new Color(0x000000));
			m.emissiveIntensity = on ? 0.55 : 0;
		}
		want();
	}

	function resize() {
		const w = canvas.clientWidth || 640;
		const h = canvas.clientHeight || 400;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		want();
	}

	const ray = new Raycaster();
	const ndc = new Vector2();

	paint();
	resize();
	want();

	return {
		setOrbit(next, instant = false) {
			cancelAnimationFrame(tween);
			const ms = instant ? 0 : moveMs(o.reduced());
			if (ms === 0) {
				orbit = next;
				want();
				return;
			}
			const from = orbit;
			const t0 = performance.now();
			const step = (now: number) => {
				if (gone) return;
				const t = Math.min(1, (now - t0) / ms);
				orbit = lerpOrbit(from, next, 1 - (1 - t) * (1 - t));
				draw();
				if (t < 1) tween = requestAnimationFrame(step);
			};
			tween = requestAnimationFrame(step);
		},
		highlight,
		pick(clientX, clientY) {
			const r = canvas.getBoundingClientRect();
			ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
			place();
			camera.updateMatrixWorld();
			ray.setFromCamera(ndc, camera);
			const hit = ray.intersectObjects(meshes, false)[0];
			const c = hit?.object.userData?.control;
			return typeof c === 'string' ? c : null;
		},
		recolour: paint,
		resize,
		aspect: () => camera.aspect,
		dispose() {
			gone = true;
			cancelAnimationFrame(frame);
			cancelAnimationFrame(tween);
			for (const g of geometries) g.dispose();
			for (const m of materials.values()) m.dispose();
			for (const m of own.values()) m.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
