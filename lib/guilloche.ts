const WIDTH = 400;
const HEIGHT = 240;
const CENTER = { x: 318, y: 120 };
const ROSETTE = { R: 70, a: 22, n: 7, count: 12, steps: 360 };
const WAVES = { count: 7, gap: 9, amplitude: 5, cycles: 1.5, steps: 160 };

const toPath = (points: [number, number][]) =>
	`M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L")}`;

export function guillocheArt(): { rosettes: string[]; waves: string[] } {
	const rosettes = Array.from({ length: ROSETTE.count }, (_, k) => {
		const phase = (2 * Math.PI * k) / ROSETTE.count;
		const points = Array.from({ length: ROSETTE.steps + 1 }, (_, step) => {
			const theta = (2 * Math.PI * step) / ROSETTE.steps;
			const r = ROSETTE.R + ROSETTE.a * Math.cos(ROSETTE.n * theta + phase);
			return [
				CENTER.x + r * Math.cos(theta),
				CENTER.y + r * Math.sin(theta),
			] as [number, number];
		});
		return toPath(points);
	});
	const waves = Array.from({ length: WAVES.count }, (_, k) => {
		const baseY = CENTER.y + (k - (WAVES.count - 1) / 2) * WAVES.gap;
		const points = Array.from({ length: WAVES.steps + 1 }, (_, step) => {
			const x = (CENTER.x * step) / WAVES.steps;
			const y =
				baseY +
				WAVES.amplitude *
					Math.sin((2 * Math.PI * WAVES.cycles * x) / WIDTH + k * 0.25);
			return [x, y] as [number, number];
		});
		return toPath(points);
	});
	return { rosettes, waves };
}

export const GUILLOCHE_VIEWBOX = `0 0 ${WIDTH} ${HEIGHT}`;
