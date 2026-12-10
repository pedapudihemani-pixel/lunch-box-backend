// Loud, clear alert chime generated with the Web Audio API (no external audio files).

type AudioCtor = typeof AudioContext;

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (context) return context;
  const Ctor: AudioCtor | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
  if (!Ctor) return null;
  context = new Ctor();
  return context;
}

/**
 * Browsers block audio until the first user gesture.
 * Call once at startup so the AudioContext resumes on the first click or key press.
 */
export function installAudioUnlock(): () => void {
  const unlock = () => {
    const ctx = getContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (ctx.state === 'running') remove();
      });
    } else if (ctx.state === 'running') {
      remove();
    }
  };
  const remove = () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    window.removeEventListener('click', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  window.addEventListener('click', unlock);
  return remove;
}

function tone(ctx: AudioContext, frequency: number, start: number, duration: number, peak: number) {
  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();
  const overtoneGain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(frequency, start);
  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(frequency * 2, start);
  overtoneGain.gain.value = 0.25;

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  overtone.connect(overtoneGain);
  overtoneGain.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  overtone.start(start);
  osc.stop(start + duration + 0.04);
  overtone.stop(start + duration + 0.04);
}

function scheduleDoubleRing(ctx: AudioContext) {
  const base = ctx.currentTime + 0.02;
  // First bright ascending ring
  tone(ctx, 783.99, base, 0.24, 0.52); // G5
  tone(ctx, 1046.5, base + 0.14, 0.28, 0.56); // C6
  tone(ctx, 1318.5, base + 0.28, 0.42, 0.6); // E6
  // Second ring 0.6s later so admin cannot miss it
  const second = base + 0.62;
  tone(ctx, 783.99, second, 0.24, 0.52);
  tone(ctx, 1046.5, second + 0.14, 0.28, 0.56);
  tone(ctx, 1318.5, second + 0.28, 0.55, 0.62);
}

/** Loud double-ring alert chime for incoming lunch box orders. */
export function playOrderChime(): void {
  const ctx = getContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().then(() => scheduleDoubleRing(ctx)).catch(() => {});
  } else {
    scheduleDoubleRing(ctx);
  }
}
