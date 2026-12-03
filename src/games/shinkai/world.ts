import * as THREE from "three";

// 毎回同じ海底になるよう、乱数はシード固定にする
export function mulberry32(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export const WORLD_RADIUS = 170;
const TERRAIN_SIZE = 460;
export const CEILING_Y = 42;

/** 海底の高さ。すり鉢状の盆地に、うねりと岩場を重ねる */
export function terrainHeight(x: number, z: number) {
	const r = Math.hypot(x, z);
	let h =
		5.5 * Math.sin(x * 0.028) * Math.cos(z * 0.024) +
		3.2 * Math.sin(x * 0.067 + z * 0.049) +
		1.4 * Math.sin(x * 0.16 - z * 0.13) +
		0.6 * Math.sin(x * 0.41 + z * 0.37);
	// 外周は崖のようにせり上がり、自然な壁になる
	h += Math.max(0, r - WORLD_RADIUS + 25) ** 1.6 * 0.12;
	// 北東に深い溝（海溝もどき）。底に宝箱を1つ沈める
	const trench = Math.exp(-(trenchOffset(x, z) ** 2) / 420);
	h -= trench * 20 * (0.65 + 0.35 * Math.sin(z * 0.03));
	return h;
}

/** 海溝の中心線（x + z = 100）からの距離 */
export function trenchOffset(x: number, z: number) {
	return (x - 60) * 0.7 + (z - 40) * 0.7;
}

/** 円盤の外周付近まで含めて、行けない場所に置かないためのチェック */
export function isInside(x: number, z: number, margin = 0) {
	return Math.hypot(x, z) < WORLD_RADIUS - margin;
}

function radialTexture(inner: string, outer: string) {
	const size = 128;
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = size;
	const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
	const grad = ctx.createRadialGradient(
		size / 2,
		size / 2,
		0,
		size / 2,
		size / 2,
		size / 2,
	);
	grad.addColorStop(0, inner);
	grad.addColorStop(1, outer);
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, size, size);
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

export const glowTexture = () =>
	radialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)");

function buildTerrain() {
	const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 180, 180);
	geo.rotateX(-Math.PI / 2);
	const pos = geo.attributes.position as THREE.BufferAttribute;
	const colors = new Float32Array(pos.count * 3);
	const sand = new THREE.Color("#8a7d62");
	const silt = new THREE.Color("#4d5a5c");
	const rock = new THREE.Color("#2f3436");
	const c = new THREE.Color();
	for (let i = 0; i < pos.count; i++) {
		const x = pos.getX(i);
		const z = pos.getZ(i);
		const h = terrainHeight(x, z);
		pos.setY(i, h);
		// 傾斜がきついところは岩、低いところは泥、平らな高所は砂
		const dx = terrainHeight(x + 1, z) - h;
		const dz = terrainHeight(x, z + 1) - h;
		const slope = Math.min(1, Math.hypot(dx, dz) * 1.4);
		c.copy(sand).lerp(silt, THREE.MathUtils.clamp(-h * 0.08 + 0.3, 0, 1));
		c.lerp(rock, slope);
		colors[i * 3] = c.r;
		colors[i * 3 + 1] = c.g;
		colors[i * 3 + 2] = c.b;
	}
	geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
	geo.computeVertexNormals();
	const mat = new THREE.MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.95,
		metalness: 0,
		flatShading: true,
	});
	const mesh = new THREE.Mesh(geo, mat);
	mesh.receiveShadow = false;
	return mesh;
}

function buildRocks(rand: () => number) {
	const base = new THREE.IcosahedronGeometry(1, 1);
	const p = base.attributes.position as THREE.BufferAttribute;
	for (let i = 0; i < p.count; i++) {
		const v = new THREE.Vector3().fromBufferAttribute(p, i);
		v.multiplyScalar(
			0.75 + 0.5 * Math.abs(Math.sin(v.x * 3.1 + v.y * 5.7 + v.z * 2.3)),
		);
		p.setXYZ(i, v.x, v.y, v.z);
	}
	base.computeVertexNormals();
	const count = 140;
	const mesh = new THREE.InstancedMesh(
		base,
		new THREE.MeshStandardMaterial({
			color: "#3d4447",
			roughness: 1,
			flatShading: true,
		}),
		count,
	);
	const m = new THREE.Matrix4();
	const q = new THREE.Quaternion();
	const s = new THREE.Vector3();
	const t = new THREE.Vector3();
	for (let i = 0; i < count; i++) {
		const x = (rand() - 0.5) * 2 * WORLD_RADIUS;
		const z = (rand() - 0.5) * 2 * WORLD_RADIUS;
		const size = 1 + rand() ** 3 * 6;
		t.set(x, terrainHeight(x, z) + size * 0.2, z);
		q.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3));
		s.set(size, size * (0.5 + rand() * 0.6), size * (0.8 + rand() * 0.4));
		m.compose(t, q, s);
		mesh.setMatrixAt(i, m);
	}
	return mesh;
}

/** 海藻。頂点シェーダーで先端ほど大きくゆらす */
function buildKelp(rand: () => number, time: { value: number }) {
	const height = 7;
	const geo = new THREE.CylinderGeometry(0.08, 0.28, height, 5, 8);
	geo.translate(0, height / 2, 0);
	const mat = new THREE.MeshStandardMaterial({
		color: "#3d8a4c",
		roughness: 0.8,
	});
	mat.onBeforeCompile = (shader) => {
		shader.uniforms.uTime = time;
		shader.vertexShader = shader.vertexShader
			.replace("#include <common>", "#include <common>\nuniform float uTime;")
			.replace(
				"#include <begin_vertex>",
				`#include <begin_vertex>
				float k = pow(position.y / ${height.toFixed(1)}, 1.6);
				float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
				transformed.x += sin(uTime * 1.1 + ph) * k * 1.1;
				transformed.z += cos(uTime * 0.8 + ph * 1.3) * k * 0.7;`,
			);
	};
	const count = 260;
	const mesh = new THREE.InstancedMesh(geo, mat, count);
	const m = new THREE.Matrix4();
	const q = new THREE.Quaternion();
	const s = new THREE.Vector3();
	const t = new THREE.Vector3();
	let placed = 0;
	// 群生させたいので、いくつかの株の周りに集める
	while (placed < count) {
		const cx = (rand() - 0.5) * 2 * WORLD_RADIUS * 0.9;
		const cz = (rand() - 0.5) * 2 * WORLD_RADIUS * 0.9;
		const n = 6 + Math.floor(rand() * 10);
		for (let j = 0; j < n && placed < count; j++) {
			const x = cx + (rand() - 0.5) * 10;
			const z = cz + (rand() - 0.5) * 10;
			if (!isInside(x, z, 10) || Math.hypot(x, z) < 18) continue; // スタート地点は視界を空けておく
			t.set(x, terrainHeight(x, z) - 0.2, z);
			q.setFromEuler(
				new THREE.Euler((rand() - 0.5) * 0.3, rand() * 6, (rand() - 0.5) * 0.3),
			);
			const sc = 0.6 + rand() * 0.6;
			s.set(sc, sc * (0.7 + rand() * 0.8), sc);
			m.compose(t, q, s);
			mesh.setMatrixAt(placed++, m);
		}
	}
	return mesh;
}

/** 海底にぽつぽつ光る発光生物 */
function buildGlowers(rand: () => number) {
	const count = 220;
	const geo = new THREE.SphereGeometry(0.18, 8, 6);
	const mat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
	const mesh = new THREE.InstancedMesh(geo, mat, count);
	const palette = ["#5ff2ff", "#7dffb2", "#ff7de0", "#a98bff"].map(
		(c) => new THREE.Color(c),
	);
	const m = new THREE.Matrix4();
	for (let i = 0; i < count; i++) {
		const x = (rand() - 0.5) * 2 * WORLD_RADIUS;
		const z = (rand() - 0.5) * 2 * WORLD_RADIUS;
		const y = terrainHeight(x, z) + 0.2 + rand() * 1.5;
		const sc = 0.6 + rand() * 1.4;
		m.makeScale(sc, sc, sc).setPosition(x, y, z);
		mesh.setMatrixAt(i, m);
		mesh.setColorAt(i, palette[Math.floor(rand() * palette.length)]);
	}
	return mesh;
}

/** マリンスノー。潜水艦のまわりの箱の中だけに降らせ、はみ出したら反対側に回す */
export class MarineSnow {
	readonly points: THREE.Points;
	private readonly box = 60;
	private readonly positions: Float32Array;

	constructor(rand: () => number, sprite: THREE.Texture) {
		const count = 1800;
		this.positions = new Float32Array(count * 3);
		for (let i = 0; i < count * 3; i++)
			this.positions[i] = (rand() - 0.5) * this.box;
		const geo = new THREE.BufferGeometry();
		geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
		const mat = new THREE.PointsMaterial({
			map: sprite,
			color: "#c9dcff",
			size: 0.22,
			transparent: true,
			opacity: 0.55,
			depthWrite: false,
		});
		this.points = new THREE.Points(geo, mat);
		this.points.frustumCulled = false;
	}

	update(dt: number, center: THREE.Vector3) {
		const p = this.positions;
		const half = this.box / 2;
		for (let i = 0; i < p.length; i += 3) {
			p[i + 1] -= dt * 0.6;
			for (let k = 0; k < 3; k++) {
				const c = k === 0 ? center.x : k === 1 ? center.y : center.z;
				let v = p[i + k];
				if (v < c - half) v += this.box;
				else if (v > c + half) v -= this.box;
				p[i + k] = v;
			}
		}
		(
			this.points.geometry.attributes.position as THREE.BufferAttribute
		).needsUpdate = true;
	}
}

export type Chest = {
	group: THREE.Group;
	lid: THREE.Group;
	glow: THREE.Sprite;
	found: boolean;
	openT: number;
	/** ソナーで探知した直後に光らせる残り時間 */
	pingT: number;
};

function buildChest(glowTex: THREE.Texture): Chest {
	const group = new THREE.Group();
	const wood = new THREE.MeshStandardMaterial({
		color: "#6b3f1f",
		roughness: 0.8,
	});
	const gold = new THREE.MeshStandardMaterial({
		color: "#f2c14e",
		metalness: 0.9,
		roughness: 0.3,
		emissive: "#8a5a00",
	});
	const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 1.6), wood);
	body.position.y = 0.65;
	group.add(body);
	for (const x of [-0.8, 0.8]) {
		const band = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.34, 1.64), gold);
		band.position.set(x, 0.65, 0);
		group.add(band);
	}
	// ふたは奥の辺を軸に開く
	const lid = new THREE.Group();
	lid.position.set(0, 1.3, -0.8);
	const lidMesh = new THREE.Mesh(
		new THREE.CylinderGeometry(0.8, 0.8, 2.4, 12, 1, false, 0, Math.PI),
		wood,
	);
	lidMesh.rotation.z = Math.PI / 2;
	lidMesh.rotation.y = Math.PI / 2;
	lidMesh.position.z = 0.8;
	lidMesh.scale.set(1, 1, 0.6);
	lid.add(lidMesh);
	const lock = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 0.12), gold);
	lock.position.set(0, -0.05, 1.62);
	lid.add(lock);
	group.add(lid);
	// 中の金貨（ふたが開くと見える）
	const coins = new THREE.Mesh(
		new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
		new THREE.MeshStandardMaterial({
			color: "#ffd75e",
			emissive: "#a06b00",
			metalness: 0.7,
			roughness: 0.35,
		}),
	);
	coins.scale.set(1.05, 0.35, 0.68);
	coins.position.y = 1.25;
	group.add(coins);

	const glow = new THREE.Sprite(
		new THREE.SpriteMaterial({
			map: glowTex,
			color: "#ffcf5a",
			transparent: true,
			opacity: 0.35,
			blending: THREE.AdditiveBlending,
			depthWrite: false,
		}),
	);
	glow.scale.setScalar(9);
	glow.position.y = 1.2;
	group.add(glow);
	return { group, lid, glow, found: false, openT: 0, pingT: 0 };
}

export type ChestSpot = {
	x: number;
	z: number;
	y: number;
	kind: "pillar" | "trench" | "floor";
};

/**
 * 宝箱の置き場所を決める。上下に動かないと取れないよう、
 * 岩の塔のてっぺんに2つ、海溝の底に1つ、残りを海底に置く
 */
export function chooseChestSpots(
	rand: () => number,
	count: number,
	pillars: { x: number; z: number; r: number; top: number }[],
) {
	const spots: ChestSpot[] = [];
	const farFromSpots = (x: number, z: number, d: number) =>
		Math.hypot(x, z) > 45 &&
		spots.every((s) => Math.hypot(s.x - x, s.z - z) >= d);

	for (const p of [...pillars].sort((a, b) => b.top - a.top)) {
		if (spots.length >= 2) break;
		if (farFromSpots(p.x, p.z, 60))
			spots.push({ x: p.x, z: p.z, y: p.top, kind: "pillar" });
	}

	let deepest: ChestSpot | null = null;
	for (let i = 0; i < 80; i++) {
		const z = -60 + rand() * 160;
		const x = 100 - z;
		if (Math.hypot(x, z) > WORLD_RADIUS - 35 || !farFromSpots(x, z, 50))
			continue;
		const y = terrainHeight(x, z);
		if (!deepest || y < deepest.y) deepest = { x, z, y, kind: "trench" };
	}
	if (deepest) spots.push(deepest);

	let guard = 0;
	while (spots.length < count && guard++ < 5000) {
		const angle = rand() * Math.PI * 2;
		const dist = 40 + rand() * (WORLD_RADIUS - 70);
		const x = Math.cos(angle) * dist;
		const z = Math.sin(angle) * dist;
		if (!farFromSpots(x, z, 50)) continue;
		if (pillars.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 8)) continue;
		spots.push({ x, z, y: terrainHeight(x, z), kind: "floor" });
	}
	return spots;
}

export function placeChests(
	rand: () => number,
	spots: ChestSpot[],
	glowTex: THREE.Texture,
) {
	return spots.map((spot) => {
		const chest = buildChest(glowTex);
		const onPillar = spot.kind === "pillar";
		chest.group.position.set(spot.x, spot.y - (onPillar ? 0.05 : 0.25), spot.z);
		const tilt = onPillar ? 0 : 0.25;
		chest.group.rotation.set(
			(rand() - 0.5) * tilt,
			rand() * Math.PI * 2,
			(rand() - 0.5) * tilt,
		);
		return chest;
	});
}

export function buildWorld(
	scene: THREE.Scene,
	seed: number,
	time: { value: number },
	sprite: THREE.Texture,
) {
	const rand = mulberry32(seed);
	scene.add(buildTerrain());
	scene.add(buildRocks(rand));
	scene.add(buildKelp(rand, time));
	scene.add(buildGlowers(rand));
	const snow = new MarineSnow(rand, sprite);
	scene.add(snow.points);
	return { rand, snow };
}
