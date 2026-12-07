const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
const melody = [392, null, 494, null, 587, 494, 392, null, 330, null, 392, null, 494, 392, 330, null];
const bass = [98, 147, 165, 147];

export function createBackgroundMusic() {
  let context = null;
  let output = null;
  let interval = null;
  let step = 0;
  let enabled = true;
  let playing = false;

  function initialize() {
    if (!AudioContextConstructor) return false;
    if (context) return true;

    context = new AudioContextConstructor();
    output = context.createGain();
    output.gain.value = 0.3;
    output.connect(context.destination);
    return true;
  }

  function playNote(frequency, duration, volume) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const now = context.currentTime;

    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(frequency, now);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(volume, now + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(envelope);
    envelope.connect(output);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function playStep() {
    if (!playing || !enabled || context.state !== "running") {
      stopLoop();
      return;
    }

    const frequency = melody[step];
    if (frequency) playNote(frequency, 0.28, 0.2);
    if (step % 4 === 0) playNote(bass[Math.floor(step / 4)], 0.45, 0.12);
    step = (step + 1) % melody.length;
  }

  function startLoop() {
    if (interval !== null || !playing || !enabled || !context || context.state !== "running") return;
    playStep();
    interval = window.setInterval(playStep, 340);
  }

  function stopLoop() {
    if (interval !== null) window.clearInterval(interval);
    interval = null;
  }

  return {
    available: Boolean(AudioContextConstructor),
    get enabled() {
      return enabled;
    },
    async unlock() {
      if (!initialize()) return;
      if (context.state !== "running") await context.resume();
      startLoop();
    },
    start() {
      playing = true;
      startLoop();
    },
    stop() {
      playing = false;
      stopLoop();
    },
    setEnabled(value) {
      enabled = Boolean(value);
      if (enabled) startLoop();
      else stopLoop();
    }
  };
}
