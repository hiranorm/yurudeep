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
	/** 試作中。true の間は pnpm dev でだけページが生成され、本番ビルドには載らない */
	draft?: boolean;
};

const allGames: Game[] = [
	{
		slug: "dimension-runner",
		title: "でぃめんしょん ランナー",
		tagline: "6つの足場を行き来して、どこまでも走る。",
		description:
			"3つのレーンと、床と天井。跳んで、重力を反転させ、奥行きを切り替えて、障害物をよけながら走り続ける8bitのエンドレスアクション。（試作中）",
		thumbnail: "/blogimg/games/dimension-runner.webp",
		published: "2026-12-17",
		tech: ["KAPLAY", "ZzFX"],
		aspectRatio: "16 / 9",
		draft: true,
		controls: {
			pc: [
				{ input: "Space", action: "ジャンプ（空中でもう1回跳べる）" },
				{ input: "D / F", action: "重力反転（空中でも1回できる）" },
				{ input: "W S / ↑ ↓", action: "レーン移動" },
				{ input: "1", action: "（試作）操作方式 A/B の切り替え" },
				{ input: "2", action: "（試作）しんかいの水圧ゲージ ON/OFF" },
				{ input: "3", action: "（試作）無敵 ON/OFF" },
				{ input: "M / 右下のボタン", action: "音のオン・オフ（最初はオフ）" },
			],
			touch: [
				{
					input: "画面の左半分をタップ",
					action: "ジャンプ（空中でもう1回跳べる）",
				},
				{
					input: "画面の右半分をタップ",
					action: "重力反転（空中でも1回できる）",
				},
				{ input: "上下スワイプ", action: "レーン移動" },
				{
					input: "右下の SOUND ボタン",
					action: "音のオン・オフ（最初はオフ）",
				},
			],
		},
	},
	{
		slug: "shinkai",
		title: "しんかい たからさがし",
		tagline: "暗い海の底で、ソナーだけを頼りに。",
		description:
			"小さな潜水艦で深海に潜り、沈んだ宝箱を探す。ライトの届く範囲はわずか。ソナーで方角と深さを探り、岩の塔のてっぺんや海溝の底まで、酸素が尽きる前に5つ全部を見つけ出そう。光るクラゲに刺されたり岩にぶつかったりすると船体が傷つき、壊れたらおしまい。",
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

// 試作中（draft）のゲームは開発サーバーでだけ出す。本番ビルドではページごと生成しない
export const games: Game[] = allGames.filter(
	(game) => !game.draft || import.meta.env.DEV,
);

export const sortedGames = [...games].sort((a, b) =>
	b.published.localeCompare(a.published),
);

export const gamePlayUrl = (game: Game) => `/games/${game.slug}/play/`;
export const gamePageUrl = (game: Game) => `/games/${game.slug}/`;
