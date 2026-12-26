import { Maximize2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../language/LanguageContext';
import { PART2_I18N } from '../../i18n/part2';

interface MediaViewerPaneProps {
  file: File;
  kind: 'audio' | 'video';
  onMeta?: (meta: { duration?: number; dimensions?: string }) => void;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function MediaViewerPane({ file, kind, onMeta }: MediaViewerPaneProps) {
  const { language } = useLanguage();
  const s = PART2_I18N[language].viewer;

  const [objectUrl, setObjectUrl] = useState<string>('');
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [codecError, setCodecError] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setCodecError(false);

    if (kind === 'audio' && waveCanvasRef.current) {
      // Draw real PCM waveform peaks via Web Audio API
      file
        .arrayBuffer()
        .then((buf) => {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new AudioCtx();
          return ctx.decodeAudioData(buf.slice(0)).finally(() => void ctx.close());
        })
        .then((decoded) => {
          const canvas = waveCanvasRef.current;
          if (!canvas) return;
          const w = canvas.width;
          const h = canvas.height;
          const g = canvas.getContext('2d');
          if (!g) return;
          g.clearRect(0, 0, w, h);
          const raw = decoded.getChannelData(0);
          const step = Math.ceil(raw.length / w);
          const mid = h / 2;
          g.fillStyle = '#7965FF';
          for (let i = 0; i < w; i += 3) {
            let max = 0;
            for (let j = 0; j < step; j++) {
              const val = Math.abs(raw[i * step + j] || 0);
              if (val > max) max = val;
            }
            const barH = Math.max(3, max * h * 0.88);
            g.fillRect(i, mid - barH / 2, 2, barH);
          }
        })
        .catch(() => {
          // AudioContext decode fallback ignored gracefully
        });
    }

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file, kind]);

  const el = kind === 'audio' ? audioRef.current : videoRef.current;

  const togglePlay = () => {
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      void el.play().catch(() => setCodecError(true));
    }
  };

  if (kind === 'video') {
    return (
      <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[#05070D] overflow-hidden">
        {codecError ? (
          <div className="py-16 px-6 text-center text-sm text-[var(--status-warning)]">
            {s.codecError}
          </div>
        ) : (
          <div className="relative flex items-center justify-center">
            <video
              ref={videoRef}
              src={objectUrl}
              controls
              playsInline
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                setDuration(v.duration);
                onMeta?.({
                  duration: v.duration,
                  dimensions: v.videoWidth ? `${v.videoWidth} × ${v.videoHeight}` : undefined,
                });
              }}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onError={() => setCodecError(true)}
              className="w-full max-h-[62vh] bg-black"
            />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[var(--bg-card)] border-t border-[var(--border-subtle)] text-xs">
          <span className="font-mono-tabular text-[var(--text-secondary)]">
            {formatSec(currentTime)} / {formatSec(duration)}
          </span>
          <div className="flex items-center gap-2">
            {[0.5, 1, 1.25, 1.5, 2].map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => {
                  setRate(sp);
                  if (videoRef.current) videoRef.current.playbackRate = sp;
                }}
                className={`px-2 py-1 rounded-[7px] font-mono-tabular cursor-pointer ${
                  rate === sp
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
                }`}
              >
                {sp}x
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                if (videoRef.current?.requestFullscreen) {
                  void videoRef.current.requestFullscreen();
                }
              }}
              className="h-7 w-7 inline-flex items-center justify-center rounded-[7px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] cursor-pointer"
              aria-label={s.fullscreen}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 sm:p-8 space-y-6">
      <audio
        ref={audioRef}
        src={objectUrl}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          onMeta?.({ duration: e.currentTarget.duration });
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => setCodecError(true)}
      />

      {codecError ? (
        <div className="text-center text-sm text-[var(--status-warning)] py-8">{s.codecError}</div>
      ) : (
        <>
          <canvas
            ref={waveCanvasRef}
            width={720}
            height={110}
            className="w-full h-28 rounded-[12px] bg-[var(--bg-secondary)]/60 border border-[var(--border-subtle)]"
          />

          <div className="space-y-3">
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={currentTime}
              onChange={(e) => {
                const next = Number(e.target.value);
                setCurrentTime(next);
                if (audioRef.current) audioRef.current.currentTime = next;
              }}
              className="w-full accent-[var(--accent-primary)] cursor-pointer"
            />
            <div className="flex items-center justify-between text-xs font-mono-tabular text-[var(--text-muted)]">
              <span>{formatSec(currentTime)}</span>
              <span>{formatSec(duration)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white cursor-pointer hover:bg-[var(--accent-primary-hover)] transition-colors"
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextMuted = !muted;
                  setMuted(nextMuted);
                  if (audioRef.current) audioRef.current.muted = nextMuted;
                }}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {muted ? <VolumeX className="h-4.5 w-4.5" /> : <Volume2 className="h-4.5 w-4.5" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  setMuted(v === 0);
                  if (audioRef.current) {
                    audioRef.current.volume = v;
                    audioRef.current.muted = v === 0;
                  }
                }}
                className="w-24 accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-1 text-xs">
              {[0.75, 1, 1.25, 1.5, 2].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => {
                    setRate(sp);
                    if (audioRef.current) audioRef.current.playbackRate = sp;
                  }}
                  className={`px-2 py-1 rounded-[7px] font-mono-tabular cursor-pointer ${
                    rate === sp
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
