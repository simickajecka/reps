// Digits and Roman numerals in the handwriting of a car mechanic: quick, slanted strokes
// of a wide marker, the way they write on tires. Drawn here, so they look the same on
// every device.

const SVG_NS = "http://www.w3.org/2000/svg";

type Point = [number, number];
type Curve = [Point, Point, Point, Point];

/**
 * How the hand moves for each character, on a field 100 high. A new stroke starts where
 * the marker turns sharply or is lifted.
 */
const CHARACTERS: Record<string, { width: number; strokes: Point[][] }> = {
	"0": {
		width: 62,
		strokes: [[[40, 5], [21, 13], [6, 40], [4, 72], [16, 96], [35, 92], [51, 66], [56, 34], [47, 9], [32, 2], [22, 13]]],
	},
	"1": {
		width: 40,
		strokes: [
			[[4, 30], [17, 17], [30, 0]],
			[[30, 0], [25, 50], [19, 101]],
		],
	},
	"2": {
		width: 60,
		strokes: [
			[[5, 25], [14, 8], [33, 1], [47, 11], [47, 30], [34, 54], [17, 77], [1, 96]],
			[[1, 96], [16, 88], [31, 91], [47, 97], [68, 87]],
		],
	},
	"3": {
		width: 57,
		strokes: [
			[[5, 9], [24, 4], [49, 3]],
			[[49, 3], [35, 20], [20, 39]],
			[[20, 39], [39, 40], [48, 59], [40, 85], [21, 99], [0, 91]],
		],
	},
	"4": {
		width: 60,
		strokes: [
			[[27, 1], [15, 32], [1, 63]],
			[[1, 63], [28, 61], [60, 54]],
			[[45, 27], [39, 64], [32, 104]],
		],
	},
	"5": {
		width: 57,
		strokes: [
			[[53, 1], [34, 5], [15, 6]],
			[[15, 6], [11, 25], [7, 44]],
			[[7, 44], [27, 35], [44, 47], [43, 74], [27, 96], [0, 93]],
		],
	},
	"6": {
		width: 54,
		strokes: [[[47, 0], [27, 18], [10, 48], [4, 77], [15, 98], [34, 95], [46, 76], [40, 58], [24, 58], [7, 76]]],
	},
	"7": {
		width: 57,
		strokes: [
			[[2, 10], [20, 5], [37, 7], [59, 1]],
			[[59, 1], [43, 31], [29, 64], [20, 104]],
			[[13, 53], [31, 48], [54, 47]],
		],
	},
	"8": {
		width: 57,
		strokes: [[[49, 15], [36, 1], [18, 6], [13, 23], [26, 42], [42, 60], [43, 84], [26, 99], [8, 91], [7, 72], [23, 52], [41, 33], [53, 9]]],
	},
	"9": {
		width: 55,
		strokes: [
			[[46, 17], [32, 2], [14, 10], [5, 31], [12, 49], [29, 45], [42, 25], [49, 7]],
			[[49, 7], [44, 40], [36, 73], [25, 106]],
		],
	},
	I: {
		width: 35,
		strokes: [[[18, 0], [16, 48], [14, 101]]],
	},
	V: {
		width: 66,
		strokes: [
			[[0, 3], [13, 48], [27, 98]],
			[[27, 98], [42, 50], [61, -2]],
		],
	},
	X: {
		width: 64,
		strokes: [
			[[5, 2], [28, 47], [54, 100]],
			[[56, -1], [29, 48], [0, 102]],
		],
	},
};

/** The marker's worn tip: thin lines side by side, spread over a slightly flat, tilted circle. */
const TIP = { long: 5.6, short: 3.6, tilt: -0.6 };
const LINES = 16;
const LINE_WIDTH = 2.7;

/** How far digits and numerals lean, and how unsteady the hand is. More, and VIII looks like a tally. */
const SLANT = 0.24;
const NUMERAL_SLANT = 0.1;
const UNSTEADY = 1.7;
/** Room around them for the tip, the slant and swings above and below. */
const MARGIN = 14;

export interface Writing {
	path: string;
	width: number;
	height: number;
}

/** Writes digits or a Roman numeral. The same text always comes out the same, but no two 2s in a row do. */
export function write(text: string): Writing {
	const random = randomFrom(Number(text) || seedOf(text));
	const slant = Number(text) ? SLANT : NUMERAL_SLANT;
	const about = (size: number) => (random() * 2 - 1) * size;
	const lines: string[] = [];
	let x = MARGIN;
	for (const character of text) {
		const { width, strokes } = CHARACTERS[character];
		const size = 1 + about(0.05);
		const turn = about(0.045);
		const drop = about(3.5);
		const place = ([px, py]: Point): Point => {
			const [sx, sy] = [px * size, (py - 50) * size];
			const [tx, ty] = [sx - sy * turn, sy + sx * turn + 50 + drop];
			return [x + tx + (100 - ty) * slant, MARGIN + ty];
		};
		for (const stroke of strokes) {
			// Ends stay where they are, so that strokes that touch still do.
			const hand = stroke.map(([px, py], i): Point =>
				i === 0 || i === stroke.length - 1 ? [px, py] : [px + about(UNSTEADY), py + about(UNSTEADY)],
			);
			const curves = smooth(hand.map(place));
			for (let line = 0; line < LINES; line++) {
				// The tip lands and lifts unevenly, which leaves dry, ragged ends.
				lines.push(draw(shorten(curves, random() ** 2 * 0.3, random() ** 2 * 0.75), onTip(line, about(0.5))));
			}
		}
		x += width * size + about(2);
	}
	return { path: lines.join(""), width: Math.ceil(x + 100 * slant + MARGIN), height: 100 + 2 * MARGIN };
}

/** The writing as a picture in the color of the text around it. */
export function handwriting(text: string): SVGElement {
	const { path, width, height } = write(text);
	const svg = activeDocument.createElementNS(SVG_NS, "svg");
	svg.setAttribute("class", "reps-handwriting");
	svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
	svg.setAttribute("aria-hidden", "true");
	const lines = activeDocument.createElementNS(SVG_NS, "path");
	lines.setAttribute("d", path);
	lines.setAttribute("stroke-width", String(LINE_WIDTH));
	svg.appendChild(lines);
	return svg;
}

function seedOf(text: string): number {
	return Array.from(text).reduce((seed, character) => seed * 31 + character.charCodeAt(0), 7);
}

/** Where a line runs on the tip: most of them around its edge, the rest inside. */
function onTip(line: number, astray: number): Point {
	const edge = Math.ceil(LINES * 0.65);
	const far = line < edge ? 1 : 0.45;
	const angle = (line / (line < edge ? edge : LINES - edge)) * 2 * Math.PI;
	const [x, y] = [Math.cos(angle) * TIP.long * far + astray, Math.sin(angle) * TIP.short * far];
	const [cos, sin] = [Math.cos(TIP.tilt), Math.sin(TIP.tilt)];
	return [x * cos - y * sin, x * sin + y * cos];
}

/** A curve through all the points. */
function smooth(points: Point[]): Curve[] {
	return points.slice(1).map((to, i) => {
		const from = points[i];
		const before = points[i - 1] ?? from;
		const after = points[i + 2] ?? to;
		return [
			from,
			[from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6],
			[to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6],
			to,
		];
	});
}

/** Takes these parts off the first and the last curve. */
function shorten(curves: Curve[], start: number, end: number): Curve[] {
	const cut = [...curves];
	cut[0] = split(cut[0], start)[1];
	cut[cut.length - 1] = split(cut[cut.length - 1], 1 - end)[0];
	return cut;
}

function split([a, b, c, d]: Curve, t: number): [Curve, Curve] {
	const mix = (p: Point, q: Point): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
	const [ab, bc, cd] = [mix(a, b), mix(b, c), mix(c, d)];
	const [abc, bcd] = [mix(ab, bc), mix(bc, cd)];
	const middle = mix(abc, bcd);
	return [
		[a, ab, abc, middle],
		[middle, bcd, cd, d],
	];
}

function draw(curves: Curve[], [dx, dy]: Point): string {
	const at = ([x, y]: Point) => `${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}`;
	return `M${at(curves[0][0])}${curves.map(([, b, c, d]) => `C${at(b)} ${at(c)} ${at(d)}`).join("")}`;
}

/** Random numbers from 0 to 1 that are the same every time for the same seed. */
function randomFrom(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
