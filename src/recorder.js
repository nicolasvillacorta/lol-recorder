// Graba la pantalla con ffmpeg (video). El audio se graba aparte (ver audio.html)
// y se mezcla al finalizar con muxAudio().
const { spawn, execFile } = require('child_process');
const EventEmitter = require('events');
const fs = require('fs');
const { ffmpegBin } = require('./ffmpeg');

const QUALITY = { alta: 20, media: 24, baja: 28 };
const ENCODERS = ['h264_nvenc', 'h264_amf', 'h264_qsv', 'libx264'];

function run(bin, args, timeout = 15000) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout, windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) =>
      resolve({ ok: !err, error: err, stdout: String(stdout || ''), stderr: String(stderr || '') })
    );
  });
}

async function detectEncoder(bin) {
  for (const enc of ENCODERS) {
    const r = await run(bin, [
      '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=black:s=640x360:d=0.5',
      '-pix_fmt', 'yuv420p', '-c:v', enc, '-f', 'null', '-',
    ]);
    if (r.ok) return enc;
    if (r.error && r.error.code === 'ENOENT') return null; // no hay ffmpeg
  }
  return null;
}

function encoderArgs(enc, q, fps) {
  const gop = ['-g', String(fps * 2)]; // keyframe cada 2 s: saltos rápidos en el reproductor
  switch (enc) {
    case 'h264_nvenc':
      return ['-c:v', enc, '-preset', 'p4', '-rc', 'vbr', '-cq', String(q), '-b:v', '0', ...gop];
    case 'h264_amf':
      return ['-c:v', enc, '-quality', 'balanced', '-rc', 'cqp', '-qp_i', String(q), '-qp_p', String(q), ...gop];
    case 'h264_qsv':
      return ['-c:v', enc, '-preset', 'faster', '-global_quality', String(q), ...gop];
    default:
      return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(q), ...gop];
  }
}

class Recorder extends EventEmitter {
  constructor() {
    super();
    this.proc = null;
    this.encoder = null;
    this.encoderFor = null;
    this.method = null;
    this.videoStartWall = 0; // hora (ms) que corresponde al segundo 0 del video
  }

  get recording() {
    return !!this.proc;
  }

  resetEncoder() {
    this.encoder = null;
    this.encoderFor = null;
  }

  buildArgs(s, method, out) {
    const fps = Number(s.fps) || 30;
    const q = QUALITY[s.quality] ?? 24;
    const post = [];
    if (Number(s.height) > 0) post.push(`scale=w=-2:h='min(${Number(s.height)},ih)'`);
    post.push('format=yuv420p');

    const args = ['-hide_banner', '-loglevel', 'warning', '-y', '-progress', 'pipe:1', '-stats_period', '0.5'];
    if (method === 'ddagrab') {
      const src = `ddagrab=output_idx=${Number(s.monitor) || 0}:framerate=${fps}`;
      args.push('-filter_complex', [src, 'hwdownload', 'format=bgra', ...post].join(',') + '[v]');
    } else {
      args.push('-f', 'gdigrab', '-framerate', String(fps), '-i', 'desktop');
      args.push('-filter_complex', '[0:v]' + post.join(',') + '[v]');
    }
    args.push('-map', '[v]', ...encoderArgs(this.encoder, q, fps));
    // MP4 fragmentado: si la app o la PC se cierran de golpe, el archivo sigue siendo reproducible.
    args.push('-movflags', '+frag_keyframe+empty_moov+default_base_moof', '-f', 'mp4', out);
    return args;
  }

  async start(out, s) {
    if (this.proc) throw new Error('Ya hay una grabación en curso');
    const bin = ffmpegBin(s);
    if (!this.encoder || this.encoderFor !== bin) {
      this.encoder = s.encoder && s.encoder !== 'auto' ? s.encoder : await detectEncoder(bin);
      this.encoderFor = bin;
    }
    if (!this.encoder) {
      this.encoderFor = null;
      throw new Error('No se encontró ffmpeg. Instalalo (winget install Gyan.FFmpeg) o indicá la ruta en Ajustes.');
    }
    const methods = s.captureMethod === 'gdigrab' ? ['gdigrab'] : ['ddagrab', 'gdigrab'];
    let lastErr;
    for (const m of methods) {
      try {
        await this._spawn(bin, this.buildArgs(s, m, out));
        this.method = m;
        return;
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr;
  }

  _spawn(bin, args) {
    return new Promise((resolve, reject) => {
      const spawnedAt = Date.now();
      this.videoStartWall = spawnedAt;
      const p = spawn(bin, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      let log = '';
      let settled = false;
      let synced = false;
      p.stderr.on('data', (d) => (log = (log + d).slice(-4000)));
      // Con -progress, ffmpeg informa cuánto video lleva codificado; de ahí sacamos
      // a qué hora real corresponde el segundo 0 (para alinear audio y eventos).
      p.stdout.on('data', (d) => {
        if (synced) return;
        const m = String(d).match(/out_time_us=(\d+)/);
        if (m && Number(m[1]) > 0) {
          synced = true;
          this.videoStartWall = Date.now() - Number(m[1]) / 1000;
        }
      });
      const timer = setTimeout(() => {
        settled = true;
        this.proc = p;
        resolve();
      }, 2500);
      p.on('error', (e) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(e.code === 'ENOENT' ? new Error('No se encontró ffmpeg') : e);
        }
      });
      p.on('exit', (code) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          const tail = log.trim().split(/\r?\n/).slice(-3).join(' | ');
          reject(new Error(`ffmpeg terminó (código ${code}): ${tail}`));
        } else if (this.proc === p) {
          this.proc = null;
          this.emit('unexpectedExit', code, log);
        }
      });
    });
  }

  stop() {
    const p = this.proc;
    if (!p) return Promise.resolve();
    this.proc = null;
    return new Promise((resolve) => {
      const killTimer = setTimeout(() => p.kill(), 15000);
      p.once('exit', () => {
        clearTimeout(killTimer);
        resolve();
      });
      try {
        p.stdin.write('q'); // cierre limpio
      } catch {
        p.kill();
      }
    });
  }
}

// Une video + audio (si hay) en el MP4 final, con índice al principio para saltar rápido.
// audioOffsetSec: segundos entre el inicio del video y el del audio (positivo = el audio empezó después).
async function finalizeVideo(bin, videoPart, audioFile, audioOffsetSec, out) {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', videoPart];
  const hasAudio = audioFile && fs.existsSync(audioFile) && fs.statSync(audioFile).size > 1024;
  if (hasAudio) {
    const off = Number(audioOffsetSec) || 0;
    if (off >= 0) args.push('-itsoffset', off.toFixed(3), '-i', audioFile);
    else args.push('-ss', (-off).toFixed(3), '-i', audioFile);
    args.push('-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k');
  } else {
    args.push('-c', 'copy');
  }
  args.push('-movflags', '+faststart', out);
  let r = await run(bin, args, 15 * 60 * 1000);
  if (!r.ok && hasAudio) {
    // Si falla con audio, al menos conservar el video.
    r = await run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', videoPart, '-c', 'copy', '-movflags', '+faststart', out], 15 * 60 * 1000);
  }
  if (r.ok) {
    fs.rmSync(videoPart, { force: true });
  } else {
    fs.renameSync(videoPart, out);
  }
  if (audioFile) fs.rmSync(audioFile, { force: true });
  return r.ok;
}

module.exports = { Recorder, finalizeVideo, detectEncoder };
