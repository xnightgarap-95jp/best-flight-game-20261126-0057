// Engine sound, synthesised live with WebAudio: a low sawtooth hum whose pitch
// follows the throttle, plus filtered wind noise that grows with speed. No audio
// files are shipped, so the game stays fully offline. Starts on first input.
export function createEngineSound() {
  return { context: null, oscillator: null, noise: null, gain: null, muted: false, started: false };
}

export function startEngineSound(sound) {
  if (sound.started) return;
  try {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = 52;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = context.createGain();
    gain.gain.value = 0;
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    const noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const noiseFilter = context.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 900;
    const noiseGain = context.createGain();
    noiseGain.gain.value = 0;
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(context.destination);
    noise.start();
    sound.context = context;
    sound.oscillator = oscillator;
    sound.noise = noise;
    sound.gain = gain;
    sound.noiseGain = noiseGain;
    sound.started = true;
  } catch {
    sound.started = false;
  }
}

/** Keep the hum in step with the aircraft: call once a frame. */
export function updateEngineSound(sound, state) {
  if (!sound.started || !sound.context) return;
  const audible = !sound.muted && state.speed > 1;
  const target = audible ? 0.028 + state.throttle * 0.05 : 0;
  sound.gain.gain.setTargetAtTime(target, sound.context.currentTime, 0.1);
  sound.oscillator.frequency.setTargetAtTime(46 + state.throttle * 60 + state.speed * 0.35, sound.context.currentTime, 0.1);
  sound.noiseGain.gain.setTargetAtTime(audible ? Math.min(0.05, state.speed * 0.0006) : 0, sound.context.currentTime, 0.15);
}

export function toggleEngineSound(sound) {
  sound.muted = !sound.muted;
  return sound.muted;
}
