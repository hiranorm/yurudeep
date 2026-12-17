// 当たり判定。ゲーム本体と、コースが抜けられるかを確かめるスクリプトの両方から使う。

import { AIR_HIT_FROM, AIR_HIT_TO, PLAYER_HIT_HALF } from "./config";
import type { Obstacle } from "./course";
import type { Player } from "./state";

/** トゲの判定を両端でこれだけ縮める（m）。ぎりぎりを許す */
const SURFACE_MARGIN = 0.12;

type HitPlayer = Pick<Player, "lane" | "side" | "flipping" | "flipT">;

/** ミスの原因。pressure は環境ゲージが満タンになったとき */
export type DeathCause = "pit" | "spike" | "wall" | "air" | "pressure";

/** 当たった障害物の種類を返す。当たっていなければ null */
export function isHit(
	p: HitPlayer,
	dist: number,
	obstacles: readonly Obstacle[],
): DeathCause | null {
	const x0 = dist - PLAYER_HIT_HALF;
	const x1 = dist + PLAYER_HIT_HALF;
	for (const o of obstacles) {
		if (o.lane !== p.lane) continue;
		if (o.kind === "pit") {
			// 穴は「体の真ん中が縁を越えたら落ちる」。足の先が少しかかっただけでは落ちない
			if (dist < o.x || dist > o.x + o.len) continue;
			if (!p.flipping && p.side === o.side) return "pit";
			continue;
		}
		let a = o.x;
		let b = o.x + o.len;
		if (o.kind === "spike") {
			a += SURFACE_MARGIN;
			b -= SURFACE_MARGIN;
		}
		if (b <= x0 || a >= x1) continue;
		switch (o.kind) {
			case "wall":
				return "wall";
			case "spike":
				if (!p.flipping && p.side === o.side) return "spike";
				break;
			case "air":
				if (p.flipping && p.flipT >= AIR_HIT_FROM && p.flipT <= AIR_HIT_TO) {
					return "air";
				}
				break;
		}
	}
	return null;
}
