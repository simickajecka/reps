/** Short ticks for scrolling through something by hand, made without a sound file. */
export class Ticker {
	private audio?: AudioContext;

	/** Browsers only allow sound after a tap or click, so call this from one. */
	unlock(): void {
		try {
			this.audio ??= new AudioContext();
			if (this.audio.state !== "running") this.audio.resume().catch(() => {});
		} catch {
			this.audio = undefined;
		}
	}

	tick(): void {
		const ctx = this.audio;
		// While it's locked, ticks would pile up and play all at once later.
		if (!ctx || ctx.state !== "running") return;
		const at = ctx.currentTime;
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = "triangle";
		osc.frequency.setValueAtTime(2400, at);
		osc.frequency.exponentialRampToValueAtTime(900, at + 0.02);
		gain.gain.setValueAtTime(0.18, at);
		gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
		osc.connect(gain).connect(ctx.destination);
		osc.start(at);
		osc.stop(at + 0.035);
	}

	close(): void {
		this.audio?.close().catch(() => {});
		this.audio = undefined;
	}
}
