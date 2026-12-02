// HUD のスタイル。.css を import すると Astro がサイト共通の CSS に混ぜてしまうため、文字列で持って実行時に注入する
export const hudCss = `
html:not(.sk-playing),
html:not(.sk-playing) body {
	touch-action: pan-y;
}
.sk-hud {
	position: absolute;
	inset: 0;
	pointer-events: none;
	font-size: 13px;
	color: #dff3ff;
	text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
}
.sk-panel {
	position: absolute;
	top: 12px;
	padding: 8px 12px;
	border-radius: 10px;
	background: rgba(4, 20, 36, 0.55);
	border: 1px solid rgba(120, 200, 255, 0.18);
	backdrop-filter: blur(4px);
}
.sk-left {
	left: 12px;
	display: grid;
	gap: 4px;
}
.sk-right {
	right: 12px;
	text-align: right;
}
.sk-row {
	display: flex;
	align-items: center;
	gap: 10px;
}
.sk-label {
	font-size: 11px;
	letter-spacing: 0.08em;
	opacity: 0.65;
	min-width: 2.5em;
}
.sk-chests {
	font-weight: 700;
	color: #ffd75e;
	font-variant-numeric: tabular-nums;
}
.sk-depth {
	font-variant-numeric: tabular-nums;
}
.sk-bar,
.sk-sonar-bar {
	display: inline-block;
	width: 110px;
	height: 7px;
	border-radius: 4px;
	background: rgba(255, 255, 255, 0.12);
	overflow: hidden;
}
.sk-bar-fill,
.sk-sonar-bar span {
	display: block;
	height: 100%;
	width: 100%;
	background: linear-gradient(90deg, #39d0ff, #8ff0ff);
	border-radius: inherit;
}
.sk-bar.is-low .sk-bar-fill {
	background: #ff5d6c;
	animation: sk-blink 0.6s steps(2) infinite;
}
.sk-hull .sk-bar-fill {
	background: linear-gradient(90deg, #ffb347, #ffd98a);
}
.sk-hull.is-low .sk-bar-fill {
	background: #ff5d6c;
	animation: sk-blink 0.6s steps(2) infinite;
}
/* 被弾時に画面のふちが赤く光る */
.sk-hurt {
	position: absolute;
	inset: 0;
	opacity: 0;
	box-shadow: inset 0 0 120px 30px rgba(255, 40, 70, 0.75);
}
.sk-hurt.is-on {
	animation: sk-hurt 0.6s ease-out;
}
@keyframes sk-hurt {
	from {
		opacity: 1;
	}
	to {
		opacity: 0;
	}
}
.sk-sonar-bar {
	width: 70px;
	margin-top: 4px;
}
.sk-sonar-bar span {
	background: rgba(143, 240, 255, 0.45);
}
.sk-sonar-bar.is-ready span {
	background: #8ff0ff;
	box-shadow: 0 0 8px #8ff0ff;
}
@keyframes sk-blink {
	50% {
		opacity: 0.3;
	}
}

.sk-compass {
	position: absolute;
	top: 14px;
	left: 50%;
	transform: translateX(-50%);
	text-align: center;
	color: #ffd75e;
}
.sk-arrow {
	font-size: 28px;
	line-height: 1;
	transition: transform 0.1s linear;
	filter: drop-shadow(0 0 6px rgba(255, 215, 94, 0.8));
}
.sk-dist {
	font-size: 12px;
	margin-top: 2px;
}
/* スマホ幅では左右のパネルと重なるので、その下に出す */
@media (max-width: 520px) {
	.sk-compass {
		top: 104px;
	}
}

.sk-toast {
	position: absolute;
	left: 50%;
	bottom: 22%;
	transform: translate(-50%, 10px);
	padding: 8px 16px;
	border-radius: 999px;
	background: rgba(4, 20, 36, 0.7);
	font-weight: 700;
	opacity: 0;
	transition: opacity 0.25s, transform 0.25s;
	white-space: nowrap;
}
.sk-toast.is-shown {
	opacity: 1;
	transform: translate(-50%, 0);
}

.sk-overlay {
	position: absolute;
	inset: 0;
	display: none;
	place-items: center;
	padding: 24px;
	text-align: center;
	background: radial-gradient(ellipse at center, rgba(2, 18, 36, 0.55), rgba(1, 6, 14, 0.9));
	pointer-events: auto;
	cursor: pointer;
}
.sk-overlay.is-shown {
	display: grid;
}
.sk-overlay > div {
	max-width: min(560px, 100%);
}
.sk-overlay h1 {
	margin: 0 0 6px;
	font-size: clamp(22px, 5vw, 36px);
	letter-spacing: 0.08em;
	color: #ffd75e;
}
.sk-overlay p {
	margin: 4px 0;
	line-height: 1.7;
	opacity: 0.85;
}
.sk-overlay .sk-small {
	font-size: 12px;
	opacity: 0.6;
}
.sk-overlay .sk-cta {
	display: inline-block;
	margin-top: 18px;
	padding: 10px 22px;
	border-radius: 999px;
	border: 1px solid rgba(143, 240, 255, 0.6);
	color: #8ff0ff;
	font-weight: 700;
	animation: sk-pulse 1.6s ease-in-out infinite;
}
@keyframes sk-pulse {
	50% {
		box-shadow: 0 0 18px rgba(143, 240, 255, 0.5);
	}
}

/* タッチ操作 */
.sk-touch {
	position: absolute;
	inset: auto 0 0 0;
	height: 45%;
	pointer-events: none;
}
.sk-stick {
	position: absolute;
	left: 22px;
	bottom: 22px;
	width: 120px;
	height: 120px;
	border-radius: 50%;
	background: rgba(143, 240, 255, 0.08);
	border: 1px solid rgba(143, 240, 255, 0.3);
	pointer-events: auto;
	touch-action: none;
	display: grid;
	place-items: center;
}
.sk-knob {
	width: 52px;
	height: 52px;
	border-radius: 50%;
	background: rgba(143, 240, 255, 0.35);
	box-shadow: 0 0 12px rgba(143, 240, 255, 0.4);
}
.sk-buttons {
	position: absolute;
	right: 18px;
	bottom: 18px;
	display: grid;
	gap: 10px;
	justify-items: center;
}
.sk-buttons button {
	pointer-events: auto;
	touch-action: none;
	width: 58px;
	height: 58px;
	border-radius: 50%;
	border: 1px solid rgba(143, 240, 255, 0.35);
	background: rgba(4, 20, 36, 0.55);
	color: #bfeeff;
	font-size: 20px;
}
.sk-buttons .sk-sonar {
	width: 72px;
	height: 72px;
	font-size: 12px;
	font-weight: 700;
	letter-spacing: 0.05em;
	color: #ffd75e;
	border-color: rgba(255, 215, 94, 0.5);
}
.sk-buttons button.is-down {
	background: rgba(143, 240, 255, 0.3);
}

/* ソナーの波紋（画面中央から広がる） */
.sk-pulse {
	position: absolute;
	left: 50%;
	top: 55%;
	width: 40px;
	height: 40px;
	margin: -20px 0 0 -20px;
	border-radius: 50%;
	border: 2px solid rgba(143, 240, 255, 0.8);
	box-shadow: 0 0 24px rgba(143, 240, 255, 0.5), inset 0 0 24px rgba(143, 240, 255, 0.3);
	animation: sk-pulse-out 1.4s ease-out forwards;
}
@keyframes sk-pulse-out {
	to {
		transform: scale(40);
		opacity: 0;
		border-width: 0.5px;
	}
}
`;
