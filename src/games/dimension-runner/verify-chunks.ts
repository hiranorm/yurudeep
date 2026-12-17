// パターン片が「どの立ち位置から入っても抜けられるか」を総当たりで確かめる開発用スクリプト。
// 実行: cd yurudeep && npx -y tsx src/games/dimension-runner/verify-chunks.ts
//
// 1/60 秒刻みで、何もしない・反転・レーン移動の全部の選び方を幅優先で試す。
// 人間の指の速さを考えて、レーン移動は 4 フレームに1回までにしている。

import {
	FLIP_TIME,
	GAUGE_DRAIN_TIME,
	GAUGE_FILL_TIME,
	type Lane,
	type Side,
	SPEED_MAX,
	SPEED_START,
} from "./config";
import { type Obstacle, PARSED } from "./course";
import { isHit } from "./physics";

const DT = 1 / 60;
const LANE_COOLDOWN = 4;
const FLIP_FRAMES = Math.round(FLIP_TIME / DT);

/** flip: 反転していなければ -1、反転中は経過フレーム数 */
type S = {
	lane: Lane;
	side: Side;
	flip: number;
	laneCd: number;
	gauge: number;
};

function key(s: S) {
	return `${s.lane}${s.side}${s.flip}|${s.laneCd}|${Math.round(s.gauge * 20)}`;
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
	while (frontier.length > 0) {
		if (dist > end) return true;
		const next = new Map<string, S>();
		dist += speed * DT;
		for (const s of frontier) {
			// このフレームの入力（何もしない・反転・レーン移動）
			const choices: S[] = [{ ...s }];
			if (s.flip < 0) choices.push({ ...s, flip: 0 });
			if (s.laneCd === 0) {
				if (s.lane > 0)
					choices.push({
						...s,
						lane: (s.lane - 1) as Lane,
						laneCd: LANE_COOLDOWN,
					});
				if (s.lane < 2)
					choices.push({
						...s,
						lane: (s.lane + 1) as Lane,
						laneCd: LANE_COOLDOWN,
					});
			}
			for (const n of choices) {
				// 1フレーム進める（index.ts の update と同じ順番）
				n.laneCd = Math.max(0, n.laneCd - 1);
				if (n.flip >= 0) {
					n.flip++;
					if (n.flip >= FLIP_FRAMES) {
						n.flip = -1;
						n.side = n.side === "floor" ? "ceil" : "floor";
					}
				}
				const flipping = n.flip >= 0;
				if (deep) {
					const danger = !flipping && n.side === "floor";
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
				const hit = isHit(
					{
						lane: n.lane,
						side: n.side,
						flipping,
						flipT: flipping ? n.flip / FLIP_FRAMES : 0,
					},
					dist,
					obstacles,
				);
				if (!hit) next.set(key(n), n);
			}
		}
		frontier = [...next.values()];
	}
	return false;
}

// 判定そのものが甘くないかの確認: 3レーン全部が壁なら抜けられないはず
const allWalls: Obstacle[] = ([0, 1, 2] as Lane[]).map((lane) => ({
	kind: "wall",
	lane,
	side: "floor",
	x: 8,
	len: 1,
}));
if (
	solvable(
		allWalls,
		10,
		SPEED_START,
		{ lane: 2, side: "floor", flip: -1, laneCd: 0, gauge: 0 },
		false,
	)
) {
	throw new Error("全レーンが壁でも抜けられてしまう。ソルバーがおかしい");
}

const speeds = [SPEED_START, 12, SPEED_MAX];
let failures = 0;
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
				const start: S = {
					lane,
					side,
					flip: -1,
					laneCd: 0,
					gauge: deep ? 0.3 : 0,
				};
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
