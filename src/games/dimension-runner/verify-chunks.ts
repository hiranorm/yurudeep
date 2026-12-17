// パターン片が「どの立ち位置から入っても抜けられるか」を総当たりで確かめる開発用スクリプト。
// 実行: cd yurudeep && npx -y tsx src/games/dimension-runner/verify-chunks.ts
//
// 1/60 秒刻みで、何もしない・反転・ジャンプ・レーン移動の全部の選び方を幅優先で試す。
// 人間の指の速さを考えて、操作を選べるのは 1/20 秒に1回にしている。

import {
	GAUGE_DRAIN_TIME,
	GAUGE_FILL_TIME,
	type Lane,
	type Side,
	SPEED_MAX,
	SPEED_START,
} from "./config";
import { type Obstacle, PARSED } from "./course";
import {
	type Body,
	canFlip,
	canJump,
	createBody,
	flip,
	hitObstacle,
	inDeepDanger,
	jump,
	stepBody,
	TOP,
} from "./physics";

const DT = 1 / 60;
/** 操作を選べるのは、このフレーム数に1回だけ（1/20秒）。人間の指の速さに合わせつつ、探索の幅を抑える */
const DECIDE_EVERY = 3;

type S = { b: Body; gauge: number };

// 似た状態はまとめて1つとして扱う（高さ 0.5m・速さ 3m/s 刻み）。厳密ではないが、抜けられるかの判定には十分
function key({ b, gauge }: S) {
	return [
		b.lane,
		b.gravity,
		Math.round(b.y * 2),
		Math.round(b.vy / 3),
		b.grounded ? 1 : 0,
		b.jumpsLeft,
		b.airFlipsLeft,
		Math.round(gauge * 10),
	].join(",");
}

function clone(s: S): S {
	return { ...s, b: { ...s.b } };
}

function solvable(
	obstacles: Obstacle[],
	end: number,
	speed: number,
	start: S,
	deep: boolean,
) {
	let frontier: S[] = [start];
	let dist = 0;
	let frame = 0;
	while (frontier.length > 0) {
		if (dist > end) return true;
		const next = new Map<string, S>();
		dist += speed * DT;
		const decide = frame++ % DECIDE_EVERY === 0;
		for (const s of frontier) {
			// このフレームの入力（何もしない・反転・ジャンプ・レーン移動）
			const choices: S[] = [clone(s)];
			if (decide) {
				if (canFlip(s.b)) {
					const c = clone(s);
					flip(c.b);
					choices.push(c);
				}
				if (canJump(s.b)) {
					const c = clone(s);
					jump(c.b);
					choices.push(c);
				}
				for (const d of [-1, 1]) {
					const lane = s.b.lane + d;
					if (lane < 0 || lane > 2) continue;
					const c = clone(s);
					c.b.lane = lane as Lane;
					choices.push(c);
				}
			}
			for (const n of choices) {
				// 1フレーム進める（index.ts の update と同じ順番）
				stepBody(n.b, DT);
				if (deep) {
					const danger = inDeepDanger(n.b);
					n.gauge = Math.min(
						1,
						Math.max(
							0,
							n.gauge +
								(danger ? DT / GAUGE_FILL_TIME : -DT / GAUGE_DRAIN_TIME),
						),
					);
					if (n.gauge >= 1) continue;
				}
				if (!hitObstacle(n.b, dist, obstacles)) next.set(key(n), n);
			}
		}
		frontier = [...next.values()];
	}
	return false;
}

function startState(lane: Lane, side: Side, gauge: number): S {
	const b = createBody();
	b.lane = lane;
	b.gravity = side;
	b.y = side === "floor" ? 0 : TOP;
	return { b, gauge };
}

// 判定そのものが甘くないかの確認: 3レーン全部が壁なら抜けられないはず
const allWalls: Obstacle[] = ([0, 1, 2] as Lane[]).map((lane) => ({
	kind: "wall",
	lane,
	side: "floor",
	x: 8,
	len: 1,
}));
if (solvable(allWalls, 10, SPEED_START, startState(2, "floor", 0), false)) {
	throw new Error("全レーンが壁でも抜けられてしまう。ソルバーがおかしい");
}

// 見えない障害物がないかの確認: 別のレーンの壁に、横の範囲がすっぽり収まる障害物は、
// レーンの入れ替え次第で手前の壁に完全に隠れてしまう（空中ブロック同士も同じ）
function hiddenPairs(items: (typeof PARSED)[number]["items"]) {
	const found: string[] = [];
	for (const { at: aAt, obstacle: a } of items) {
		if (a.kind !== "wall" && a.kind !== "air") continue;
		for (const { at: bAt, obstacle: b } of items) {
			if (a === b || a.lane === b.lane) continue;
			if (b.kind === "pit") continue;
			if (a.kind === "air" && b.kind !== "air") continue;
			const covered = bAt >= aAt - 1 && bAt + b.len <= aAt + a.len + 1;
			if (covered) found.push(`${b.kind}@${bAt} が ${a.kind}@${aAt} に隠れる`);
		}
	}
	return found;
}

const speeds = [SPEED_START, 12, SPEED_MAX];
let failures = 0;
// 確認そのものが効いているかの確認: 同じ列の2レーンの壁は「隠れる」と判定されるはず
if (
	hiddenPairs([
		{ at: 3, obstacle: { kind: "wall", lane: 2, side: "floor", len: 1 } },
		{ at: 3, obstacle: { kind: "wall", lane: 0, side: "floor", len: 1 } },
	]).length === 0
) {
	throw new Error("同じ列の壁を見逃している。hiddenPairs がおかしい");
}
for (const parsed of PARSED) {
	const hidden = hiddenPairs(parsed.items);
	if (hidden.length > 0) {
		failures++;
		console.log(`${parsed.chunk.name}: 見えない障害物 ${hidden.join(", ")}`);
	}
}
for (const parsed of PARSED) {
	const deep = !!parsed.chunk.deep;
	const results: string[] = [];
	for (const speed of speeds) {
		const runway = Math.max(6, Math.round(speed * 0.7));
		const obstacles: Obstacle[] = parsed.items.map(({ at, obstacle }) => ({
			...obstacle,
			x: runway + at,
		}));
		const end = runway + parsed.width;
		let ok = 0;
		const bad: string[] = [];
		for (const lane of [0, 1, 2] as Lane[]) {
			for (const side of ["floor", "ceil"] as Side[]) {
				const start = startState(lane, side, deep ? 0.3 : 0);
				if (solvable(obstacles, end, speed, start, deep)) ok++;
				else bad.push(`${lane}${side[0]}`);
			}
		}
		if (ok < 6) failures++;
		results.push(
			`${speed}m/s ${ok}/6${bad.length ? ` (NG: ${bad.join(",")})` : ""}`,
		);
	}
	console.log(
		`${parsed.chunk.name.padEnd(18)} tier${parsed.chunk.tier}${deep ? " deep" : "     "}  ${results.join("  ")}`,
	);
}
console.log(
	failures === 0
		? "\nすべて抜けられる"
		: `\n抜けられない組み合わせ: ${failures}`,
);
process.exitCode = failures === 0 ? 0 : 1;
