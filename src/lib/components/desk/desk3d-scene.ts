// The sound desk trainer's 3D view, the three.js side (DESIGN.md "Desk trainer, 3D view").
// Loaded ONLY by dynamic import from Desk3D.svelte when someone presses "Rotate in 3D": never in
// the page's first bundle, never on any other route. Draws on demand (a frame when something
// moves, nothing in between), pauses off screen, caps the pixel ratio at 2 and frees every
// geometry, texture and the renderer on leave. The maths lives in #lib/desk3d.ts.
import {
	AmbientLight,
	Box3,
	Color,
	DirectionalLight,
	HemisphereLight,
	Mesh,
	MeshStandardMaterial,
	NeutralToneMapping,
	Object3D,
	PMREMGenerator,
	PerspectiveCamera,
	Quaternion,
	Raycaster,
	SRGBColorSpace,
	Scene,
	Vector2,
	Vector3,
	WebGLRenderer,
	type Material,
	type Texture
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
	ORBIT_LIMITS,
	clampValue,
	fromOrbit,
	moveMs,
	pick3d,
	presetPose,
	spotBox,
	stepOrbit,
	toOrbit,
	tweenPose,
	type Desk3dControl,
	type Desk3dSet,
	type OrbitStep,
	type Vec3
} from '#lib/desk3d.js';
import type { Box } from '#lib/desk.js';

export interface SceneOptions {
	canvas: HTMLCanvasElement;
	set: Desk3dSet;
	/** The glTF binary, already unpacked. */
	glb: ArrayBuffer;
	dark: boolean;
	reduced: () => boolean;
	/** Control id (node name) -> trainer key, for every control the trainer has words for. */
	owner: ReadonlyMap<string, string>;
	/** After every drawn frame (the ring follows the control). */
	onframe: () => void;
	/** When the person turns or zooms by hand (presets no longer match). */
	onorbit?: () => void;
}

export interface DeskScene {
	setDark(dark: boolean): void;
	/** Light these ids (the current control) and drop the light from the last ones. */
	highlight(ids: readonly string[]): void;
	/** Move to a preset view, smoothly unless reduced motion. */
	showPreset(view: string, instant?: boolean): void;
	/** True when every id's centre is on screen and in front of the desk. */
	inView(ids: readonly string[]): boolean;
	step(step: OrbitStep): void;
	/** The trainer key a tap at (clientX, clientY) means, or null. */
	pick(clientX: number, clientY: number): string | null;
	/** The node the pointer is on, when it is one of `ids` (to start a drag), else null. */
	hitNode(clientX: number, clientY: number, ids: readonly string[]): string | null;
	/** The union of the ids' boxes on screen, in fractions of the canvas; null when off screen. */
	project(ids: readonly string[]): Box | null;
	/** The pixel length on screen of a fader's travel (for drags). */
	travelPx(node: string): number;
	/** Turn a knob (degrees) or slide a fader (metres from rest). A visual aid only. */
	setValue(node: string, value: number): void;
	/** Words for the text alternative: what the camera faces now. */
	facing(): string;
	setPaused(paused: boolean): void;
	setInteractive(on: boolean): void;
	resize(): void;
	dispose(): void;
}

const v3 = (a: Vec3) => new Vector3(a[0], a[1], a[2]);
const arr = (v: Vector3): Vec3 => [v.x, v.y, v.z];

/** The lighting sets: close to the dark studio renders, and to the light-backdrop renders. */
const LOOK = {
	dark: {
		bg: 0x24272c,
		hemiSky: 0xbfc8d6,
		hemiGround: 0x101215,
		hemi: 0.18,
		key: 1.1,
		rim: 0.7,
		env: 0.14,
		exposure: 0.72
	},
	light: {
		bg: 0xe8eaee,
		hemiSky: 0xffffff,
		hemiGround: 0x8a9099,
		hemi: 0.3,
		key: 1.4,
		rim: 0.5,
		env: 0.25,
		exposure: 0.85
	}
} as const;

export async function createDeskScene(o: SceneOptions): Promise<DeskScene> {
	const { canvas, set } = o;
	const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
	renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
	renderer.outputColorSpace = SRGBColorSpace;
	renderer.toneMapping = NeutralToneMapping;

	const scene = new Scene();
	const pmrem = new PMREMGenerator(renderer);
	const room = new RoomEnvironment();
	const envMap = pmrem.fromScene(room, 0.04).texture;
	room.dispose?.();
	scene.environment = envMap;

	const hemi = new HemisphereLight();
	const ambient = new AmbientLight(0xffffff, 0.04);
	const key = new DirectionalLight(0xffffff);
	key.position.set(-0.6, 1.4, 1.0);
	const rim = new DirectionalLight(0xdfe8ff);
	rim.position.set(0.8, 0.6, -1.2);
	scene.add(hemi, ambient, key, rim);

	const gltf = await new GLTFLoader().parseAsync(o.glb, '');
	const model = gltf.scene;
	scene.add(model);

	// Controls by node name, their rest pose, and the meshes under each (for the light).
	const nodes = new Map<string, Object3D>();
	model.traverse((n) => {
		if (n.name && set.controls[n.name]) nodes.set(n.name, n);
	});
	const rest = new Map<string, { pos: Vector3; quat: Quaternion }>();
	for (const [name, n] of nodes)
		rest.set(name, { pos: n.position.clone(), quat: n.quaternion.clone() });
	const ownerOf = (obj: Object3D | null): string | null => {
		for (let n: Object3D | null = obj; n; n = n.parent) {
			const k = o.owner.get(n.name);
			if (k) return k;
		}
		return null;
	};
	const nodeOf = (obj: Object3D | null): string | null => {
		for (let n: Object3D | null = obj; n; n = n.parent) if (nodes.has(n.name)) return n.name;
		return null;
	};

	const camera = new PerspectiveCamera(40, 1.5, 0.02, 20);
	const controls = new OrbitControls(camera, canvas);
	controls.enableDamping = true;
	controls.dampingFactor = 0.12;
	controls.minPolarAngle = ORBIT_LIMITS.minPolar;
	controls.maxPolarAngle = ORBIT_LIMITS.maxPolar;
	controls.minDistance = ORBIT_LIMITS.minDistance;
	controls.maxDistance = ORBIT_LIMITS.maxDistance;
	controls.screenSpacePanning = true;
	controls.zoomToCursor = true;
	// Keep the point it turns round on the desk, so panning never loses it.
	const bounds = new Box3(new Vector3(-0.5, 0, -0.4), new Vector3(0.5, 0.25, 0.4));

	function applyLook(dark: boolean) {
		const l = dark ? LOOK.dark : LOOK.light;
		scene.background = new Color(l.bg);
		hemi.color.setHex(l.hemiSky);
		hemi.groundColor.setHex(l.hemiGround);
		hemi.intensity = l.hemi;
		key.intensity = l.key;
		rim.intensity = l.rim;
		scene.environmentIntensity = l.env;
		renderer.toneMappingExposure = l.exposure;
	}
	applyLook(o.dark);

	// ---- drawing on demand ----
	let raf = 0;
	let paused = false;
	let tween: {
		from: { position: Vec3; target: Vec3 };
		to: { position: Vec3; target: Vec3 };
		fovFrom: number;
		fovTo: number;
		start: number;
		ms: number;
	} | null = null;
	function frame(now: number) {
		raf = 0;
		let moving = false;
		if (tween) {
			const t = tween.ms ? Math.min(1, (now - tween.start) / tween.ms) : 1;
			const p = tweenPose(tween.from, tween.to, t);
			camera.position.copy(v3(p.position));
			controls.target.copy(v3(p.target));
			camera.fov = tween.fovFrom + (tween.fovTo - tween.fovFrom) * t;
			camera.updateProjectionMatrix();
			if (t >= 1) {
				tween = null;
				controls.enabled = interactive;
			} else moving = true;
		}
		if (!tween) moving = controls.update() || moving;
		camera.lookAt(controls.target);
		renderer.render(scene, camera);
		o.onframe();
		if (moving) request();
	}
	function request() {
		if (!raf && !paused) raf = requestAnimationFrame(frame);
	}
	let byHand = false;
	controls.addEventListener('start', () => (byHand = true));
	controls.addEventListener('end', () => (byHand = false));
	controls.addEventListener('change', () => {
		controls.target.clamp(bounds.min, bounds.max);
		if (byHand) o.onorbit?.();
		request();
	});

	function moveTo(to: { position: Vec3; target: Vec3; fov?: number }, ms: number) {
		const from = { position: arr(camera.position), target: arr(controls.target) };
		tween = {
			from,
			to,
			fovFrom: camera.fov,
			fovTo: to.fov ?? camera.fov,
			start: performance.now(),
			ms
		};
		controls.enabled = false;
		request();
	}

	function showPreset(view: string, instant = false) {
		const cam = set.cameras[view];
		if (!cam) return;
		const pose = presetPose(cam);
		const from = { position: arr(camera.position), target: arr(controls.target) };
		moveTo(pose, instant ? 0 : moveMs(from, pose, o.reduced()));
	}

	// ---- the light on the current control: an emissive lift (the ring is drawn by the page) ----
	const lit = new Map<Mesh, Material | Material[]>();
	function highlight(ids: readonly string[]) {
		for (const [mesh, mat] of lit) {
			const own = mesh.material;
			for (const m of Array.isArray(own) ? own : [own]) m.dispose();
			mesh.material = mat;
		}
		lit.clear();
		for (const id of ids) {
			nodes.get(id)?.traverse((n) => {
				if (!(n instanceof Mesh) || lit.has(n)) return;
				lit.set(n, n.material);
				const lift = (m: Material) => {
					const c = m.clone();
					if (c instanceof MeshStandardMaterial) {
						c.emissive = new Color(0x6f9bff);
						c.emissiveIntensity = 0.55;
					}
					return c;
				};
				n.material = Array.isArray(n.material) ? n.material.map(lift) : lift(n.material);
			});
		}
		request();
	}

	// ---- screen maths ----
	const size = new Vector2();
	const ndc = (v: Vector3) => v.clone().project(camera);
	function project(ids: readonly string[]): Box | null {
		const box = new Box3();
		for (const id of ids) {
			const n = nodes.get(id);
			if (n) box.expandByObject(n);
		}
		if (box.isEmpty()) return null;
		let x0 = Infinity;
		let y0 = Infinity;
		let x1 = -Infinity;
		let y1 = -Infinity;
		for (const x of [box.min.x, box.max.x])
			for (const y of [box.min.y, box.max.y])
				for (const z of [box.min.z, box.max.z]) {
					const p = ndc(new Vector3(x, y, z));
					if (p.z > 1) return null;
					x0 = Math.min(x0, (p.x + 1) / 2);
					x1 = Math.max(x1, (p.x + 1) / 2);
					y0 = Math.min(y0, (1 - p.y) / 2);
					y1 = Math.max(y1, (1 - p.y) / 2);
				}
		if (x1 < 0 || y1 < 0 || x0 > 1 || y0 > 1) return null;
		return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
	}
	const ray = new Raycaster();
	/** Is something else in front of this control's centre, as the camera sees it? */
	function hidden(c: Desk3dControl): boolean {
		const centre = v3(c.center);
		const dir = centre.clone().sub(camera.position);
		const dist = dir.length();
		ray.set(camera.position, dir.normalize());
		ray.far = dist + c.radius;
		const first = ray.intersectObject(model, true)[0];
		if (!first) return false;
		return nodeOf(first.object) !== c.node && first.distance < dist - c.radius * 1.5;
	}
	function inView(ids: readonly string[]): boolean {
		return ids.every((id) => {
			const c = set.controls[id];
			if (!c) return false;
			const p = ndc(v3(c.center));
			return Math.abs(p.x) < 0.92 && Math.abs(p.y) < 0.92 && p.z < 1 && !hidden(c);
		});
	}
	function toNdc(clientX: number, clientY: number) {
		const r = canvas.getBoundingClientRect();
		return {
			r,
			px: (clientX - r.left) / r.width,
			py: (clientY - r.top) / r.height,
			v: new Vector2(
				((clientX - r.left) / r.width) * 2 - 1,
				-((clientY - r.top) / r.height) * 2 + 1
			)
		};
	}
	function pick(clientX: number, clientY: number): string | null {
		const { r, px, py, v } = toNdc(clientX, clientY);
		ray.setFromCamera(v, camera);
		ray.far = Infinity;
		const first = ray.intersectObject(model, true)[0];
		const direct = first ? ownerOf(first.object) : null;
		// Near misses: every trainer control drawn within reach of the tap, not behind the desk.
		const reach = 44;
		const spots: { key: string; box: Box }[] = [];
		for (const [id, key] of o.owner) {
			const c = set.controls[id];
			if (!c) continue;
			const p = ndc(v3(c.center));
			if (p.z > 1) continue;
			const sx = (p.x + 1) / 2;
			const sy = (1 - p.y) / 2;
			if (Math.abs(sx - px) * r.width > reach || Math.abs(sy - py) * r.height > reach) continue;
			const edge = ndc(v3(c.center).add(camera.up.clone().multiplyScalar(c.radius)));
			const rad = Math.max(Math.abs(edge.x - p.x), Math.abs(edge.y - p.y)) / 2;
			if (hidden(c)) continue;
			spots.push({ key, box: spotBox(sx, sy, rad * (r.height / r.width), rad) });
		}
		return pick3d(direct, px, py, spots, 44 / r.width, 44 / r.height);
	}
	function hitNode(clientX: number, clientY: number, ids: readonly string[]): string | null {
		const { v } = toNdc(clientX, clientY);
		ray.setFromCamera(v, camera);
		ray.far = Infinity;
		const first = ray.intersectObject(model, true)[0];
		const name = first ? nodeOf(first.object) : null;
		return name && ids.includes(name) ? name : null;
	}
	function travelPx(node: string): number {
		const c = set.controls[node];
		const n = nodes.get(node);
		if (!c?.axis || !c.range || !n?.parent) return 120;
		const r = canvas.getBoundingClientRect();
		const dir = v3(c.axis).applyQuaternion(rest.get(node)!.quat);
		const a = n.parent.localToWorld(rest.get(node)!.pos.clone().addScaledVector(dir, c.range[0]));
		const b = n.parent.localToWorld(rest.get(node)!.pos.clone().addScaledVector(dir, c.range[1]));
		const pa = ndc(a);
		const pb = ndc(b);
		return Math.hypot(((pa.x - pb.x) / 2) * r.width, ((pa.y - pb.y) / 2) * r.height);
	}
	function setValue(node: string, value: number) {
		const c = set.controls[node];
		const n = nodes.get(node);
		const r = rest.get(node);
		if (!c?.axis || !n || !r) return;
		const v = clampValue(c, value);
		const axis = v3(c.axis).normalize();
		if (c.kind === 'fader') {
			n.position.copy(r.pos).addScaledVector(axis.applyQuaternion(r.quat), v);
		} else {
			// Clockwise seen from above is a negative turn about the knob's up axis.
			n.quaternion
				.copy(r.quat)
				.multiply(new Quaternion().setFromAxisAngle(axis, (-v * Math.PI) / 180));
		}
		request();
	}

	function facing(): string {
		const t = arr(controls.target);
		const orbit = toOrbit(arr(camera.position), t);
		const deg = (orbit.azimuth * 180) / Math.PI;
		const tilt = (orbit.polar * 180) / Math.PI;
		const side =
			Math.abs(deg) < 30
				? 'the front, where the operator sits'
				: Math.abs(deg) > 150
					? 'the back'
					: deg < 0
						? 'the left-hand end'
						: 'the right-hand end';
		const height =
			tilt < 25 ? 'from high above' : tilt > 75 ? 'from desk height' : 'from above at an angle';
		return `Looking at the desk from ${side}, ${height}.`;
	}

	let interactive = true;
	function setInteractive(on: boolean) {
		interactive = on;
		if (!tween) controls.enabled = on;
	}

	function resize() {
		const r = canvas.parentElement?.getBoundingClientRect();
		if (!r || r.width < 2 || r.height < 2) return;
		renderer.getSize(size);
		if (Math.round(size.x) === Math.round(r.width) && Math.round(size.y) === Math.round(r.height))
			return;
		renderer.setSize(r.width, r.height, false);
		camera.aspect = r.width / r.height;
		camera.updateProjectionMatrix();
		request();
	}

	resize();
	showPreset('operator-seat', true);

	return {
		setDark(dark) {
			applyLook(dark);
			request();
		},
		highlight,
		showPreset,
		inView,
		step(s) {
			const t = arr(controls.target);
			const next = stepOrbit(toOrbit(arr(camera.position), t), s);
			const to = { position: fromOrbit(next, t), target: t };
			moveTo(to, o.reduced() ? 0 : 220);
		},
		pick,
		hitNode,
		project,
		travelPx,
		setValue,
		facing,
		setPaused(p) {
			paused = p;
			if (p && raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			}
			if (!p) request();
		},
		setInteractive,
		resize,
		dispose() {
			if (raf) cancelAnimationFrame(raf);
			raf = 0;
			paused = true;
			controls.dispose();
			highlight([]);
			const textures = new Set<Texture>();
			scene.traverse((n) => {
				if (!(n instanceof Mesh)) return;
				n.geometry.dispose();
				for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
					for (const v of Object.values(m))
						if (v && (v as Texture).isTexture) textures.add(v as Texture);
					m.dispose();
				}
			});
			for (const t of textures) t.dispose();
			envMap.dispose();
			pmrem.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
