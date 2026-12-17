// コース: 手で作った「パターン片」をランダムにつないで、走る先へ先へと継ぎ足していく。
//
// パターン片は6行のASCIIで、行の並びは画面の見た目と同じ（上から）:
//   0 天井・手前 / 1 天井・中 / 2 天井・奥 / 3 床・奥 / 4 床・中 / 5 床・手前
// 1文字 = 1m。記号:
//   .  なにもない
//   ^  トゲ（その面に立っていると当たる）
//   _  穴（トゲと同じ判定。見た目だけ違う）
//   #  壁（そのレーン全体をふさぐ。床・天井どちらの行に書いてもよい）
//   =  空中ブロック（部屋の真ん中の高さに浮いている。どちらの行に書いてもよい）
//
// 【置き方の約束】別のレーンの壁（や空中ブロック）を同じ列に重ねない。最低1マスずらす。
// 横には遠近をつけていないので、同じ列だと手前の壁に奥の壁がすっぽり隠れ、見えない壁で死ぬことになる。
// verify-chunks.ts がこの約束も確かめる。

import { type Lane, type Side, ZONE_LENGTH } from "./config";

export type ObstacleKind = "spike" | "pit" | "wall" | "air";

export type Obstacle = {
	kind: ObstacleKind;
	lane: Lane;
	/** spike / pit のときだけ意味がある */
	side: Side;
	/** 始まりの位置（m） */
	x: number;
	/** 長さ（m） */
	len: number;
};

type Chunk = {
	name: string;
	/** 1 = 導入, 2 = 普通, 3 = 難しい */
	tier: number;
	rows: string[];
	/** しんかい用（天井が本来の道）。床と天井の入れ替えをしない */
	deep?: boolean;
};

const ROW_TO_SLOT: { lane: Lane; side: Side }[] = [
	{ lane: 2, side: "ceil" },
	{ lane: 1, side: "ceil" },
	{ lane: 0, side: "ceil" },
	{ lane: 0, side: "floor" },
	{ lane: 1, side: "floor" },
	{ lane: 2, side: "floor" },
];

const CHUNKS: Chunk[] = [
	// --- tier 1: 1つの操作で抜けられる ---
	{
		name: "spikes",
		tier: 1,
		rows: ["", "", "", "", "", "...^^^^..."],
	},
	{
		name: "pit",
		tier: 1,
		rows: ["", "", "", "", "...______...", "...______..."],
	},
	{
		name: "wall",
		tier: 1,
		rows: ["...##....", "", "", "", "", ""],
	},
	{
		name: "lane-block",
		tier: 1,
		rows: ["...^^^^^...", "", "", "", "", "...^^^^^..."],
	},
	// --- tier 2: 2つの操作を続ける ---
	{
		name: "two-walls",
		tier: 2,
		// 手前と中が壁 → 奥へ。次は奥と中が壁 → 手前へ
		rows: [
			"...#................",
			".....#........#.....",
			"................#...",
			"",
			"",
			"",
		],
	},
	{
		name: "flip-rhythm",
		tier: 2,
		// 床 → 天井 → 床 の順にトゲが来る。全レーン共通なので反転で抜ける
		rows: [
			".............^^^^^^.........",
			".............^^^^^^.........",
			".............^^^^^^.........",
			"..^^^^^^..............^^^^^^",
			"..^^^^^^..............^^^^^^",
			"..^^^^^^..............^^^^^^",
		],
	},
	{
		name: "air-trap",
		tier: 2,
		// 手前しか通れないが床はトゲ。空中ブロックがあるので、早めに反転しておく
		rows: [
			"....==..........",
			"........#.......",
			"..........#.....",
			"",
			"",
			"........^^^^^^",
		],
	},
	{
		name: "ceil-floor-split",
		tier: 2,
		// 天井は全部トゲ、手前の床もトゲ → 中か奥の床へ
		rows: [
			"...^^^^^^...",
			"...^^^^^^...",
			"...^^^^^^...",
			"",
			"",
			"...^^^^^^...",
		],
	},
	{
		name: "all-spikes",
		tier: 2,
		// 6つの面が全部トゲ。ジャンプ（または反転の途中）で飛び越える
		rows: [
			"....^^....",
			"....^^....",
			"....^^....",
			"....^^....",
			"....^^....",
			"....^^....",
		],
	},
	// --- tier 3: レーンと反転を組み合わせる ---
	{
		name: "all-spikes-long",
		tier: 3,
		// 6つの面が全部トゲで少し長い。遅いうちは二段ジャンプが要る
		rows: [
			"....^^^....",
			"....^^^....",
			"....^^^....",
			"....^^^....",
			"....^^^....",
			"....^^^....",
		],
	},
	{
		name: "wall-then-spikes",
		tier: 3,
		// 手前と中が壁 → 奥へ。奥の床はトゲ → 奥の天井へ
		rows: ["....#.........", "......#.......", "", "...^^^^^^.....", "", ""],
	},
	{
		name: "slalom",
		tier: 3,
		// 天井は全部トゲ。床を走りながら、壁のないレーンへ渡っていく
		rows: [
			"^^^^#^^^^^^^^^^^^^^^^#^",
			"^^^^^^^^^^#^^^^^^^^^^^^",
			"^^^^^^^^^^^^^^^^#^^^^^^",
			"",
			"",
			"",
		],
	},
	{
		name: "air-corridor",
		tier: 3,
		// 床のトゲと天井のトゲが交互。空中ブロックのあるレーンでは、反転するタイミングをずらす
		rows: [
			"..........^^^^^^..........",
			"......==..^^^^^^..........",
			"..........^^^^^^..........",
			"..^^^^^^............^^^^^^",
			"..^^^^^^............^^^^^^",
			"..^^^^^^......==....^^^^^^",
		],
	},

	// --- しんかい用: 天井を走るのが基本。床には一瞬だけ降りる ---
	{
		name: "deep-dip",
		tier: 1,
		deep: true,
		rows: ["....^^^^^^....", "....^^^^^^....", "....^^^^^^....", "", "", ""],
	},
	{
		name: "deep-lane",
		tier: 1,
		deep: true,
		// 天井の手前と中がトゲ → 天井のまま奥へ
		rows: [
			"...^^^^^^^^.....",
			"...^^^^^^^^.....",
			"",
			"...______.......",
			"",
			"",
		],
	},
	{
		name: "deep-cross",
		tier: 2,
		deep: true,
		// 天井を走ったまま、奥 → 手前とレーンを渡る
		rows: [
			"..^^^^^^..........",
			"..^^^^^^....^^^^^^",
			"............^^^^^^",
			"",
			"",
			"",
		],
	},
	{
		name: "deep-long-dip",
		tier: 2,
		deep: true,
		// 天井はしばらくトゲ。床にもトゲがあるので床でもレーンを渡り、ゲージが尽きる前に戻る
		rows: [
			"...^^^^^^^^^^^^.....",
			"...^^^^^^^^^^^^.....",
			"...^^^^^^^^^^^^.....",
			"..........^^........",
			"....^^..............",
			"..........^^........",
		],
	},
];

/** シード付きの乱数（mulberry32）。日替わりコースを後から足せるように */
export function createRng(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

type Rng = ReturnType<typeof createRng>;

function parseChunk(chunk: Chunk) {
	const width = Math.max(...chunk.rows.map((r) => r.length));
	const result: { at: number; obstacle: Omit<Obstacle, "x"> }[] = [];
	chunk.rows.forEach((row, rowIndex) => {
		const slot = ROW_TO_SLOT[rowIndex];
		let i = 0;
		while (i < row.length) {
			const ch = row[i];
			if (ch === ".") {
				i++;
				continue;
			}
			let j = i;
			while (j < row.length && row[j] === ch) j++;
			const kind: ObstacleKind | null =
				ch === "^"
					? "spike"
					: ch === "_"
						? "pit"
						: ch === "#"
							? "wall"
							: ch === "="
								? "air"
								: null;
			if (kind) {
				result.push({
					at: i,
					obstacle: { kind, lane: slot.lane, side: slot.side, len: j - i },
				});
			}
			i = j;
		}
	});
	return { width, items: result };
}

/** パターン片を読み取ったもの（抜けられるかを確かめるスクリプトからも使う） */
export const PARSED = CHUNKS.map((chunk) => ({ chunk, ...parseChunk(chunk) }));

export type CourseOptions = {
	/** 今の距離（m）。出てくるパターン片の難しさを決める */
	distance: number;
	speed: number;
	/** しんかいモード（環境ゲージ ON）のとき true */
	deep: boolean;
};

export function createCourse(rng: Rng) {
	const obstacles: Obstacle[] = [];
	/** ここまでコースができている（m）。最初の 25m は何もない助走 */
	let end = 25;
	let lastName = "";

	function appendChunk(opts: CourseOptions) {
		// 最初の 250m は1手で抜けられるものだけ。1000m（ゾーン3）までは2手まで
		const maxTier = opts.distance < 250 ? 1 : opts.distance < 1000 ? 2 : 3;
		const pool = PARSED.filter(
			(p) =>
				!!p.chunk.deep === opts.deep &&
				p.chunk.tier <= maxTier &&
				p.chunk.name !== lastName,
		);
		const picked = pool[Math.floor(rng() * pool.length)];
		lastName = picked.chunk.name;

		// レーンの入れ替えと、床・天井の入れ替えで、同じパターン片でも見た目を変える
		const perm = shuffle([0, 1, 2] as Lane[], rng);
		const swapSides = !picked.chunk.deep && rng() < 0.5;
		for (const { at, obstacle } of picked.items) {
			obstacles.push({
				...obstacle,
				lane: perm[obstacle.lane],
				side: swapSides
					? obstacle.side === "floor"
						? "ceil"
						: "floor"
					: obstacle.side,
				x: end + at,
			});
		}
		// パターン片どうしの間。速いほど広くとり、最初のゾーンはさらに広めにして慣れる時間をつくる
		const gap =
			Math.max(6, Math.round(opts.speed * 0.7)) +
			(opts.distance < ZONE_LENGTH ? 4 : 0);
		end += picked.width + gap;
	}

	return {
		obstacles,
		/** upTo（m）まで、コースを継ぎ足す */
		ensure(upTo: number, opts: CourseOptions) {
			while (end < upTo) appendChunk(opts);
		},
		/** before（m）より後ろに過ぎた障害物を捨てる */
		prune(before: number) {
			let w = 0;
			for (const o of obstacles) if (o.x + o.len >= before) obstacles[w++] = o;
			obstacles.length = w;
		},
	};
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
	for (let i = arr.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[arr[i], arr[j]] = [arr[j], arr[i]];
	}
	return arr;
}
