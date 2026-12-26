import { spawn } from 'node:child_process';
import fs from 'node:fs';

export interface MediaProbeInfo {
  durationSec?: number;
  width?: number;
  height?: number;
  hasAudio?: boolean;
  codec?: string;
}

export interface MediaConvertOptions {
  targetFormat: string;
  quality?: 'low' | 'medium' | 'high' | 'custom';
  bitrateKbps?: number;
  sampleRate?: number;
  resolution?: string; // e.g. '1280x720' or 'original'
  fps?: number;
  includeAudio?: boolean;
}

export const SUPPORTED_SERVER_PAIRS: Record<string, string[]> = {
  mp3: ['wav', 'ogg', 'flac'],
  wav: ['mp3', 'flac', 'ogg'],
  flac: ['mp3', 'wav', 'ogg'],
  ogg: ['mp3', 'wav', 'flac'],
  mov: ['mp4', 'webm'],
  avi: ['mp4', 'webm'],
  webm: ['mp4'],
  mp4: ['webm', 'mp3', 'wav'],
};

const AUDIO_FORMATS = new Set(['mp3', 'wav', 'flac', 'ogg']);
const VIDEO_FORMATS = new Set(['mp4', 'webm', 'mov', 'avi']);

export function isFfmpegAvailable(): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn('ffmpeg', ['-version'], { shell: false });
    proc.on('error', () => resolve(false));
    proc.on('close', (code) => resolve(code === 0));
  });
}

export function probeMedia(filePath: string): Promise<MediaProbeInfo> {
  return new Promise((resolve) => {
    const proc = spawn(
      'ffprobe',
      [
        '-v',
        'error',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        filePath,
      ],
      { shell: false }
    );
    let stdout = '';
    const timeout = setTimeout(() => {
      proc.kill('SIGKILL');
      resolve({});
    }, 15_000);

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.on('error', () => {
      clearTimeout(timeout);
      resolve({});
    });
    proc.on('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0) return resolve({});
      try {
        const parsed = JSON.parse(stdout) as {
          format?: { duration?: string };
          streams?: Array<{
            codec_type?: string;
            codec_name?: string;
            width?: number;
            height?: number;
          }>;
        };
        const video = parsed.streams?.find((s) => s.codec_type === 'video');
        const audio = parsed.streams?.find((s) => s.codec_type === 'audio');
        const dur = parsed.format?.duration ? Number.parseFloat(parsed.format.duration) : undefined;
        resolve({
          durationSec: dur && Number.isFinite(dur) ? dur : undefined,
          width: video?.width,
          height: video?.height,
          hasAudio: Boolean(audio),
          codec: video?.codec_name || audio?.codec_name,
        });
      } catch {
        resolve({});
      }
    });
  });
}

function parseTimeToSec(timeStr: string): number {
  const parts = timeStr.split(':');
  if (parts.length !== 3) return 0;
  const h = Number.parseFloat(parts[0]) || 0;
  const m = Number.parseFloat(parts[1]) || 0;
  const s = Number.parseFloat(parts[2]) || 0;
  return h * 3600 + m * 60 + s;
}

export function runMediaConversion(params: {
  inputPath: string;
  outputPath: string;
  sourceExt: string;
  options: MediaConvertOptions;
  durationSec?: number;
  onProgress: (percent: number) => void;
}): Promise<void> {
  const { inputPath, outputPath, options, durationSec, onProgress } = params;
  const target = options.targetFormat.toLowerCase();

  const args: string[] = ['-y', '-hide_banner', '-i', inputPath];

  if (AUDIO_FORMATS.has(target)) {
    args.push('-vn'); // strip video when targeting audio
    const sampleRate = options.sampleRate && [22050, 44100, 48000].includes(options.sampleRate)
      ? options.sampleRate
      : undefined;
    if (sampleRate) {
      args.push('-ar', String(sampleRate));
    }

    const qualityBitrate =
      options.quality === 'low'
        ? 96
        : options.quality === 'medium'
          ? 160
          : options.quality === 'high'
            ? 320
            : Math.max(64, Math.min(320, options.bitrateKbps || 192));

    if (target === 'mp3') {
      args.push('-c:a', 'libmp3lame', '-b:a', `${qualityBitrate}k`);
    } else if (target === 'wav') {
      args.push('-c:a', 'pcm_s16le');
    } else if (target === 'flac') {
      args.push('-c:a', 'flac');
    } else if (target === 'ogg') {
      args.push('-c:a', 'libvorbis', '-b:a', `${qualityBitrate}k`);
    }
  } else if (VIDEO_FORMATS.has(target)) {
    if (options.includeAudio === false) {
      args.push('-an');
    }
    const allowedRes = new Map<string, string>([
      ['1920x1080', 'scale=-2:1080'],
      ['1280x720', 'scale=-2:720'],
      ['854x480', 'scale=-2:480'],
      ['640x360', 'scale=-2:360'],
    ]);
    const vf = options.resolution ? allowedRes.get(options.resolution) : undefined;
    if (vf) {
      args.push('-vf', vf);
    }
    if (options.fps && [24, 30, 60].includes(options.fps)) {
      args.push('-r', String(options.fps));
    }
    const crf =
      options.quality === 'low'
        ? 30
        : options.quality === 'high'
          ? 19
          : 23;

    if (target === 'mp4') {
      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-movflags', '+faststart');
      if (options.includeAudio !== false) {
        args.push('-c:a', 'aac', '-b:a', '128k');
      }
    } else if (target === 'webm') {
      args.push('-c:v', 'libvpx', '-crf', String(Math.min(35, crf + 4)), '-b:v', '1M', '-deadline', 'realtime', '-cpu-used', '4');
      if (options.includeAudio !== false) {
        args.push('-c:a', 'libvorbis', '-b:a', '128k');
      }
    }
  } else {
    return Promise.reject(new Error(`Unsupported target format: ${target}`));
  }

  args.push(outputPath);

  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { shell: false });
    let stderrTail = '';

    const timeout = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error('Media conversion timed out (120s limit)'));
    }, 120_000);

    proc.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderrTail = (stderrTail + text).slice(-1500);
      if (durationSec && durationSec > 0) {
        const match = /time=(\d{2}:\d{2}:\d{2}\.\d+)/.exec(text);
        if (match) {
          const currentSec = parseTimeToSec(match[1]);
          const pct = Math.max(2, Math.min(98, Math.round((currentSec / durationSec) * 100)));
          onProgress(pct);
        }
      }
    });

    proc.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });

    proc.on('close', (code) => {
      clearTimeout(timeout);
      if (code === 0 && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`FFmpeg conversion failed (code ${code}): ${stderrTail.trim().split('\n').pop() || 'unknown error'}`));
      }
    });
  });
}
