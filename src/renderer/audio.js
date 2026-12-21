const a = window.audioApi;
let ctx = null;
let streams = [];
let recorder = null;
let queue = Promise.resolve();
let gen = 0; // invalida un inicio en curso si llega stop antes

function cleanup() {
  for (const s of streams) s.getTracks().forEach((t) => t.stop());
  streams = [];
  if (ctx) ctx.close().catch(() => {});
  ctx = null;
  recorder = null;
}

a.onStart(async (opts) => {
  if (recorder) return;
  const my = ++gen;
  try {
    ctx = new AudioContext({ sampleRate: 48000 });
    const dest = ctx.createMediaStreamDestination();
    let sources = 0;

    if (opts.systemAudio) {
      // El handler del proceso principal responde con audio: 'loopback' (todo el audio de Windows).
      const display = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 1, width: 320, height: 180 },
        audio: true,
      });
      streams.push(display);
      if (display.getAudioTracks().length) {
        ctx.createMediaStreamSource(new MediaStream(display.getAudioTracks())).connect(dest);
        sources++;
      }
    }

    if (opts.micDeviceId) {
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: opts.micDeviceId }, echoCancellation: true, noiseSuppression: true },
      });
      streams.push(mic);
      const gain = ctx.createGain();
      gain.gain.value = opts.micVolume || 1;
      ctx.createMediaStreamSource(mic).connect(gain).connect(dest);
      sources++;
    }

    if (my !== gen) return cleanup();
    if (!sources) throw new Error('no hay fuentes de audio disponibles');

    recorder = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 160000 });
    recorder.onstart = () => a.started(Date.now());
    recorder.ondataavailable = (e) => {
      if (!e.data || !e.data.size) return;
      const blob = e.data;
      queue = queue.then(async () => a.chunk(await blob.arrayBuffer()));
    };
    recorder.onstop = () => {
      queue = queue.then(() => {
        cleanup();
        a.stopped();
      });
    };
    recorder.onerror = (e) => a.error(e.error ? e.error.message : 'error de MediaRecorder');
    recorder.start(1000);
  } catch (e) {
    cleanup();
    a.error(e.message || e);
  }
});

a.onStop(() => {
  gen++;
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  else {
    cleanup();
    a.stopped();
  }
});
