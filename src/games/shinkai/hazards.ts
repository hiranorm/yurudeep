import * as THREE from "three";
import { CEILING_Y, terrainHeight, WORLD_RADIUS } from "./world";

// ---------------------------------------------------------------------------
// 岩の塔：海底から突き出た柱。上に宝箱を置き、上下の移動を求める。ぶつかると船体が傷つく
// ---------------------------------------------------------------------------

export type Pillar = { x: number; z: number; r: number; top: number };

export function buildPillars(
	rand: () => number,
	avoid: (x: number, z: number) => boolean,
) {
	const pillars: Pillar[] = [];
	const group = new THREE.Group();
	const mat = new THREE.MeshStandardMaterial({
		color: "#4a5254",
		roughness: 1,
		flatShading: true,
	});
	let guard = 0;
	while (pillars.length < 16 && guard++ < 4000) {
		const angle = rand() * Math.PI * 2;
		const dist = 30 + rand() * (WORLD_RADIUS - 60);
		const x = Math.cos(angle) * dist;
		const z = Math.sin(angle) * dist;
		if (avoid(x, z)) continue;
		if (pillars.some((p) => Math.hypot(p.x - x, p.z - z) < 24)) continue;
		const r = 3 + rand() * 3;
		const ground = terrainHeight(x, z);
		const height = 14 + rand() * 16;
		const top = Math.min(ground + height, CEILING_Y - 8);
		const h = top - (ground - 3);

		const geo = new THREE.CylinderGeometry(r * 0.8, r * 1.2, h, 9, 6);
		geo.translate(0, h / 2, 0);
		// 側面だけをでこぼこにする（天面は宝箱を置くので平らに保つ）
		const p = geo.attributes.position as THREE.BufferAttribute;
		for (let i = 0; i < p.count; i++) {
			const vy = p.getY(i);
			if (vy > h - 0.01) continue;
			const vx = p.getX(i);
			const vz = p.getZ(i);
			const k =
				1 +
				0.22 * Math.sin(vy * 0.9 + vx * 1.7) * Math.cos(vz * 1.3 + vy * 0.4);
			p.setXYZ(i, vx * k, vy, vz * k);
		}
		geo.computeVertexNormals();
		const mesh = new THREE.Mesh(geo, mat);
		mesh.position.set(x, ground - 3, z);
		mesh.rotation.y = rand() * Math.PI;
		group.add(mesh);
		pillars.push({ x, z, r, top });
	}
	return { group, pillars };
}

// ---------------------------------------------------------------------------
// クラゲ：光りながら上下にただよう。触れると刺されて船体が傷つく
// ---------------------------------------------------------------------------

export type Jelly = {
	group: THREE.Group;
	bell: THREE.Mesh;
	home: THREE.Vector3;
	amp: number;
	speed: number;
	phase: number;
	pos: THREE.Vector3;
};

export function buildJellies(
	rand: () => number,
	glowTex: THREE.Texture,
	anchors: THREE.Vector3[],
	start: THREE.Vector3,
) {
	const group = new THREE.Group();
	const bellGeo = new THREE.SphereGeometry(
		1.3,
		18,
		10,
		0,
		Math.PI * 2,
		0,
		Math.PI / 2,
	);
	const palette = ["#ff6ad5", "#b07bff", "#6ad7ff"];
	const mats = palette.map(
		(c) =>
			new THREE.MeshStandardMaterial({
				color: c,
				emissive: c,
				emissiveIntensity: 0.9,
				transparent: true,
				opacity: 0.6,
				side: THREE.DoubleSide,
				depthWrite: false,
			}),
	);
	// 触手：傘のふちから垂れる線
	const tentaclePts: number[] = [];
	for (let i = 0; i < 10; i++) {
		const a = (i / 10) * Math.PI * 2;
		const x = Math.cos(a) * 1.0;
		const z = Math.sin(a) * 1.0;
		let px = x;
		let py = 0;
		let pz = z;
		for (let s = 1; s <= 6; s++) {
			const nx = x * (1 - s * 0.08) + Math.sin(s * 1.3 + i) * 0.15;
			const ny = -s * 0.65;
			const nz = z * (1 - s * 0.08) + Math.cos(s * 1.1 + i) * 0.15;
			tentaclePts.push(px, py, pz, nx, ny, nz);
			px = nx;
			py = ny;
			pz = nz;
		}
	}
	const tentacleGeo = new THREE.BufferGeometry();
	tentacleGeo.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(tentaclePts, 3),
	);

	const jellies: Jelly[] = [];
	const add = (home: THREE.Vector3) => {
		const ci = Math.floor(rand() * palette.length);
		const g = new THREE.Group();
		const bell = new THREE.Mesh(bellGeo, mats[ci]);
		g.add(bell);
		const tentacles = new THREE.LineSegments(
			tentacleGeo,
			new THREE.LineBasicMaterial({
				color: palette[ci],
				transparent: true,
				opacity: 0.55,
			}),
		);
		g.add(tentacles);
		const glow = new THREE.Sprite(
			new THREE.SpriteMaterial({
				map: glowTex,
				color: palette[ci],
				transparent: true,
				opacity: 0.5,
				blending: THREE.AdditiveBlending,
				depthWrite: false,
			}),
		);
		glow.scale.setScalar(6);
		glow.position.y = -0.4;
		g.add(glow);
		group.add(g);
		jellies.push({
			group: g,
			bell,
			home,
			amp: 3 + rand() * 6,
			speed: 0.25 + rand() * 0.35,
			phase: rand() * Math.PI * 2,
			pos: home.clone(),
		});
	};

	// 宝箱のまわりに番をさせる
	for (const a of anchors) {
		for (let k = 0; k < 3; k++) {
			const ang = rand() * Math.PI * 2;
			const d = 5 + rand() * 7;
			const x = a.x + Math.cos(ang) * d;
			const z = a.z + Math.sin(ang) * d;
			const y = Math.max(terrainHeight(x, z) + 5, a.y + 3 + rand() * 8);
			add(new THREE.Vector3(x, Math.min(y, CEILING_Y - 3), z));
		}
	}
	// 中層をただよう群れ
	let guard = 0;
	while (jellies.length < anchors.length * 3 + 22 && guard++ < 2000) {
		const x = (rand() - 0.5) * 2 * (WORLD_RADIUS - 20);
		const z = (rand() - 0.5) * 2 * (WORLD_RADIUS - 20);
		if (Math.hypot(x, z) > WORLD_RADIUS - 20) continue;
		if (Math.hypot(x - start.x, z - start.z) < 22) continue;
		const ground = terrainHeight(x, z);
		const y = Math.min(ground + 6 + rand() * 24, CEILING_Y - 3);
		add(new THREE.Vector3(x, y, z));
	}
	return { group, jellies };
}

/** クラゲを動かす。t は経過秒 */
export function updateJellies(jellies: Jelly[], t: number) {
	for (const j of jellies) {
		const s = t * j.speed + j.phase;
		j.pos.set(
			j.home.x + Math.sin(s * 0.7) * 2,
			j.home.y + Math.sin(s) * j.amp,
			j.home.z + Math.cos(s * 0.6) * 2,
		);
		const floor = terrainHeight(j.pos.x, j.pos.z) + 3;
		if (j.pos.y < floor) j.pos.y = floor;
		j.group.position.copy(j.pos);
		// 傘をふくらませたり縮めたりして泳ぐ
		const pulse = 1 + Math.sin(t * 2.4 + j.phase) * 0.12;
		j.bell.scale.set(pulse, 1 / pulse, pulse);
	}
}

/** 艇（中心 p）がクラゲに触れていれば、そのクラゲを返す。触手は傘の下 4m ほど */
export function hitJelly(jellies: Jelly[], p: THREE.Vector3) {
	for (const j of jellies) {
		const d = Math.hypot(p.x - j.pos.x, p.z - j.pos.z);
		const dy = p.y - j.pos.y;
		if (d < 2.6 && dy > -4.8 && dy < 2) return j;
	}
	return null;
}
