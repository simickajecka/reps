// Turns the sideways scrolling of a trackpad into steps: one swipe, one step.

/** A pause this long ends a swipe. */
const GAP_MS = 120;
const STEP_PX = 50;

export class SwipeSteps {
	private last = -Infinity;
	private distance = 0;
	/** Direction of the step this swipe already made, or 0. */
	private stepped = 0;
	private speed = 0;
	private peak = 0;
	/** The lowest speed since the swipe started to slow down. */
	private low: number | null = null;

	/** Takes one wheel event and returns 1 or -1 when it completes a step, otherwise 0. */
	feed(dx: number, dy: number, time: number): -1 | 0 | 1 {
		if (time - this.last > GAP_MS) this.reset();
		this.last = time;
		if (this.stepped && !this.startsAgain(dx)) return 0;

		// Scrolling the hours up and down drifts sideways a little; that's not a swipe.
		if (Math.abs(dx) <= Math.abs(dy)) {
			this.distance = 0;
			return 0;
		}
		this.distance += dx;
		if (Math.abs(this.distance) < STEP_PX) return 0;
		const step = this.distance > 0 ? 1 : -1;
		this.reset();
		this.stepped = step;
		this.speed = this.peak = Math.abs(dx);
		return step;
	}

	/**
	 * A trackpad keeps scrolling for a while after the fingers lift, slower and
	 * slower. Turning back or clearly speeding up again means a new swipe.
	 */
	private startsAgain(dx: number): boolean {
		const turned = Math.sign(dx) === -this.stepped && Math.abs(dx) > 4;
		this.speed = (this.speed * 2 + Math.abs(dx)) / 3;
		this.peak = Math.max(this.peak, this.speed);
		if (this.low !== null) this.low = Math.min(this.low, this.speed);
		else if (this.speed < this.peak / 2) this.low = this.speed;
		const faster = this.low !== null && this.speed > 15 && this.speed > this.low * 3;
		if (turned || faster) this.reset();
		return turned || faster;
	}

	private reset(): void {
		this.distance = 0;
		this.stepped = 0;
		this.speed = 0;
		this.peak = 0;
		this.low = null;
	}
}
