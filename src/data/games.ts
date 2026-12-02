// Gamesページ（/games/）に並ぶブラウザゲームの一覧。
// ゲームを追加するときは、ここに1件足して src/games/{slug}/index.ts を作るだけでよい。
// 本体は /games/{slug}/play/ という素のページで動き、詳細ページ /games/{slug}/ に iframe で埋め込まれる。

export type GameControl = {
	/** 操作キーやジェスチャー（例: "W / ↑"） */
	input: string;
	/** その操作でできること */
	action: string;
};

export type Game = {
	/** URL と src/games/{slug}/ のディレクトリ名に使う */
	slug: string;
	title: string;
	tagline: string;
	description: string;
	/** 一覧カードのサムネイル（public/ 以下のパス） */
	thumbnail: string;
	/** 公開日（YYYY-MM-DD）。一覧は新しい順に並ぶ */
	published: string;
	/** 使った技術（three.js など）。カードにバッジで出す */
	tech: string[];
	controls: { pc: GameControl[]; touch: GameControl[] };
	/** 埋め込み iframe の縦横比（CSS の aspect-ratio 形式）。省略時は 16 / 10 */
	aspectRatio?: string;
};

export const games: Game[] = [
	{
		slug: "shinkai",
		title: "しんかい たからさがし",
		tagline: "暗い海の底で、ソナーだけを頼りに。",
		description:
			"小さな潜水艦で深海に潜り、海底に沈んだ宝箱を探す。ライトの届く範囲はわずか。ソナーを打って方角を探り、酸素が尽きる前に5つ全部を見つけ出そう。",
		thumbnail: "/blogimg/games/shinkai.webp",
		published: "2026-12-02",
		tech: ["three.js"],
		controls: {
			pc: [
				{ input: "W / ↑", action: "前進" },
				{ input: "S / ↓", action: "後退" },
				{ input: "A D / ← →", action: "旋回" },
				{ input: "E / Shift", action: "上昇" },
				{ input: "Q / Z", action: "下降" },
				{ input: "Space", action: "ソナー" },
			],
			touch: [
				{ input: "左のスティック", action: "前進・旋回" },
				{ input: "右の ▲ ▼", action: "上昇・下降" },
				{ input: "SONAR ボタン", action: "ソナー" },
			],
		},
	},
];

export const sortedGames = [...games].sort((a, b) =>
	b.published.localeCompare(a.published),
);

export const gamePlayUrl = (game: Game) => `/games/${game.slug}/play/`;
export const gamePageUrl = (game: Game) => `/games/${game.slug}/`;
