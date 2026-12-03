import * as THREE from "three";

/** 黄色い小型潜水艇。機首は +Z 向き */
export function buildSubmarine() {
	const group = new THREE.Group();
	const hullMat = new THREE.MeshStandardMaterial({
		color: "#f2b632",
		roughness: 0.45,
		metalness: 0.2,
	});
	const darkMat = new THREE.MeshStandardMaterial({
		color: "#2b2f36",
		roughness: 0.6,
		metalness: 0.5,
	});
	const glassMat = new THREE.MeshStandardMaterial({
		color: "#9fe8ff",
		emissive: "#3cc8ff",
		emissiveIntensity: 0.8,
		roughness: 0.1,
		metalness: 0.1,
	});

	const hull = new THREE.Mesh(
		new THREE.CapsuleGeometry(0.9, 2.6, 8, 16),
		hullMat,
	);
	hull.rotation.x = Math.PI / 2;
	group.add(hull);

	const tower = new THREE.Mesh(
		new THREE.CylinderGeometry(0.42, 0.55, 0.8, 16),
		hullMat,
	);
	tower.position.set(0, 0.95, 0.1);
	tower.scale.z = 1.6;
	group.add(tower);

	const periscope = new THREE.Mesh(
		new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8),
		darkMat,
	);
	periscope.position.set(0, 1.55, -0.1);
	group.add(periscope);

	const dome = new THREE.Mesh(
		new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
		glassMat,
	);
	dome.rotation.x = Math.PI / 2;
	dome.position.z = 2.05;
	group.add(dome);

	for (const side of [-1, 1]) {
		const port = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), glassMat);
		port.position.set(side * 0.9, 0.15, 0.6);
		port.rotation.y = (side * Math.PI) / 2;
		group.add(port);
		const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.5), hullMat);
		fin.position.set(side * 1.1, 0, -1.4);
		group.add(fin);
	}
	const rudder = new THREE.Mesh(
		new THREE.BoxGeometry(0.08, 0.9, 0.55),
		hullMat,
	);
	rudder.position.set(0, 0.55, -1.75);
	group.add(rudder);

	const propeller = new THREE.Group();
	propeller.position.z = -2.35;
	const hub = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 10), darkMat);
	hub.rotation.x = -Math.PI / 2;
	propeller.add(hub);
	for (let i = 0; i < 3; i++) {
		const blade = new THREE.Mesh(
			new THREE.BoxGeometry(0.16, 0.7, 0.04),
			darkMat,
		);
		blade.position.y = 0.35;
		const holder = new THREE.Group();
		holder.rotation.z = (i * Math.PI * 2) / 3;
		blade.rotation.y = 0.5;
		holder.add(blade);
		propeller.add(holder);
	}
	group.add(propeller);

	// ヘッドライト。target を前方に置いた子オブジェクトにして、艇と一緒に向きを変える
	const tilt = 0.28; // 光をやや下向きにして海底を照らす
	const headlight = new THREE.SpotLight(
		"#e8f4ff",
		650,
		70,
		Math.PI / 6.5,
		0.5,
		1.3,
	);
	headlight.position.set(0, 0.1, 2.2);
	headlight.target.position.set(0, 0.1 - Math.tan(tilt) * 12, 14.2);
	group.add(headlight, headlight.target);

	// ライトの光筋（ボリュームライトもどき）。根元ほど明るく、先と輪郭に向かって消える
	const beamLen = 22;
	const beamGeo = new THREE.ConeGeometry(
		Math.tan(Math.PI / 7) * beamLen,
		beamLen,
		32,
		1,
		true,
	);
	beamGeo.translate(0, -beamLen / 2, 0);
	beamGeo.rotateX(-Math.PI / 2 + tilt);
	const beam = new THREE.Mesh(
		beamGeo,
		new THREE.ShaderMaterial({
			uniforms: {
				uColor: { value: new THREE.Color("#bfe6ff") },
				uOpacity: { value: 0.16 },
			},
			vertexShader: `
				varying vec2 vUv;
				varying vec3 vNormal;
				varying vec3 vView;
				void main() {
					vUv = uv;
					vNormal = normalize(normalMatrix * normal);
					vec4 mv = modelViewMatrix * vec4(position, 1.0);
					vView = normalize(-mv.xyz);
					gl_Position = projectionMatrix * mv;
				}`,
			fragmentShader: `
				uniform vec3 uColor;
				uniform float uOpacity;
				varying vec2 vUv;
				varying vec3 vNormal;
				varying vec3 vView;
				void main() {
					float along = pow(vUv.y, 2.2);
					float facing = pow(abs(dot(normalize(vNormal), normalize(vView))), 1.5);
					gl_FragColor = vec4(uColor, uOpacity * along * facing);
				}`,
			transparent: true,
			blending: THREE.AdditiveBlending,
			depthWrite: false,
			side: THREE.DoubleSide,
		}),
	);
	beam.position.copy(headlight.position);
	group.add(beam);

	// 艇の周りをうっすら照らす補助光（真っ暗で自分の位置を見失わないように）
	const aura = new THREE.PointLight("#7fb6ff", 25, 14, 1.5);
	aura.position.set(0, 2.5, 0);
	group.add(aura);

	return { group, propeller };
}
