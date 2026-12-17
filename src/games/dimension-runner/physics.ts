// 当たり判定。ゲーム本体と、コースが抜けられるかを確かめるスクリプトの両方から使う。

import { AIR_HIT_FROM, AIR_HIT_TO, PLAYER_HIT_HALF } from "./config";
import type { Obstacle } from "./course";
import type { Player } from "./state";

/** トゲ・穴の判定を両端でこれだけ縮める（m）。ぎりぎりを許す */
const SURFACE_MARGIN = 0.12;

type HitPlayer = Pick<Player, "lane" | "side" | "flipping" | "flipT">;

export function isHit(
	p: HitPlayer,
	dist: number,
	obstacles: readonly Obstacle[],
) {
	const x0 = dist - PLAYER_HIT_HALF;
	const x1 = dist + PLAYER_HIT_HALF;
	for (const o of obstacles) {
		if (o.lane !== p.lane) continue;
		let a = o.x;
		let b = o.x + o.len;
		if (o.kind === "spike" || o.kind === "pit") {
			a += SURFACE_MARGIN;
			b -= SURFACE_MARGIN;
		}
		if (b <= x0 || a >= x1) continue;
		switch (o.kind) {
			case "wall":
				return true;
			case "spike":
			case "pit":
				if (!p.flipping && p.side === o.side) return true;
				break;
			case "air":
				if (p.flipping && p.flipT >= AIR_HIT_FROM && p.flipT <= AIR_HIT_TO)
					return true;
				break;
		}
	}
	return false;
}
