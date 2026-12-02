// ゲーム本体が守る約束。src/games/{slug}/index.ts は mount を export する。
// play ページ（GameShell）が mount を呼び、戻り値の dispose で後片付けする。
// iframe ごと破棄されるので dispose は必須ではないが、書いておくと単体テストや再起動に使える。

export type GameContext = {
	/** ゲームが描画してよい要素。サイズはビューポート全体 */
	root: HTMLElement;
	/** タッチ操作が主の端末か（バーチャルスティックの表示判定などに使う） */
	isTouch: boolean;
};

export type Dispose = () => void;

export type GameModule = {
	mount: (ctx: GameContext) => Dispose | Promise<Dispose>;
};
