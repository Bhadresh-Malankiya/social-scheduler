// Sound and picture changes, made with ffmpeg on the machine that posts.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);

let ready;
async function ffmpeg(args) {
  ready ??= (async () => {
    try { await run('ffmpeg', ['-version']); }
    catch {
      if (!process.env.GITHUB_ACTIONS) throw new Error('This needs ffmpeg. Install it (Mac: brew install ffmpeg).');
      await run('sudo', ['apt-get', 'update', '-qq']); await run('sudo', ['apt-get', 'install', '-y', '-qq', 'ffmpeg'], { maxBuffer: 1e8 });
    }
  })();
  await ready;
  try { return await run('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-loglevel', 'error', ...args], { maxBuffer: 1e8 }); }
  catch (e) { throw new Error('The media file could not be changed: ' + String(e.stderr || e.message).trim().split('\n').pop().slice(0, 200)); }
}
async function probe(file) {
  const r = await run('ffmpeg', ['-hide_banner', '-nostdin', '-i', file]).catch(e => e), s = String(r.stderr);
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(s);
  return { seconds: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0, audio: /Stream #.*Audio:/.test(s) };
}

export async function withSound(video, sound, song, out) {
  const end = ['-map_metadata', '0', '-movflags', '+faststart', out];
  if (sound.mode === 'mute') { await ffmpeg(['-i', video, '-map', '0:v:0', '-c:v', 'copy', '-an', ...end]); return out; }
  await ffmpeg(['-version']); // makes sure ffmpeg is there before the first look at the file
  const info = await probe(video);
  if (!info.seconds) throw new Error('The video length could not be read.');
  const len = info.seconds.toFixed(3), fade = sound.fade !== false && info.seconds > 3 ? `,afade=t=out:st=${(info.seconds - 1.5).toFixed(3)}:d=1.5` : '';
  // Start inside the song, repeat it if it is shorter than the video, stop exactly with the video.
  const tune = `[1:a:0]aresample=48000,atrim=start=${sound.start || 0},asetpts=PTS-STARTPTS,aloop=loop=-1:size=2147483647,atrim=duration=${len},volume=${(sound.volume ?? 100) / 100}${fade}`;
  const filter = sound.mode === 'mix' && info.audio
    ? `${tune}[s];[0:a:0]aresample=48000,volume=${(sound.originalVolume ?? 100) / 100},apad=whole_dur=${len}[o];[o][s]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]`
    : `${tune}[a]`;
  await ffmpeg(['-i', video, '-i', song, '-filter_complex', filter, '-map', '0:v:0', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', '-t', len, ...end]);
  return out;
}

const isJpeg = f => { const b = Buffer.alloc(3), d = fs.openSync(f, 'r'); fs.readSync(d, b, 0, 3, 0); fs.closeSync(d); return b[0] === 0xff && b[1] === 0xd8; };
// Instagram takes only JPEG pictures of up to 8 MB.
export async function jpeg(file) {
  if (isJpeg(file) && fs.statSync(file).size < 8e6) return file;
  const out = path.join(path.dirname(file), path.parse(file).name + '-ready.jpg');
  await ffmpeg(['-i', file, '-frames:v', '1', '-vf', "scale='min(1440,iw)':-2", '-pix_fmt', 'yuvj420p', '-q:v', '3', out]);
  return out;
}
