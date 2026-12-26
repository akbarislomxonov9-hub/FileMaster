export interface ServerCapabilities {
  available: boolean;
  ffmpeg: boolean;
  maxUploadBytes: number;
  autoDeleteMinutes: number;
}

export interface ServerJobStatus {
  id: string;
  fileId: string;
  originalName: string;
  sourceFormat: string;
  targetFormat: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  originalSize: number;
  outputSize?: number;
  outputFileName?: string;
  error?: string;
}

export interface MediaConversionSettings {
  quality: 'low' | 'medium' | 'high' | 'custom';
  bitrateKbps?: number;
  sampleRate?: number;
  resolution?: string;
  fps?: number;
  includeAudio?: boolean;
}

const getApiRoot = (): string => {
  const custom = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  return custom ? custom.replace(/\/$/, '') : '';
};

export async function checkServerCapabilities(): Promise<ServerCapabilities> {
  try {
    const res = await fetch(`${getApiRoot()}/api/v1/health`);
    if (!res.ok) {
      return { available: false, ffmpeg: false, maxUploadBytes: 0, autoDeleteMinutes: 0 };
    }
    const data = (await res.json()) as {
      ffmpeg?: boolean;
      maxUploadBytes?: number;
      autoDeleteMinutes?: number;
    };
    return {
      available: true,
      ffmpeg: Boolean(data.ffmpeg),
      maxUploadBytes: data.maxUploadBytes || 100 * 1024 * 1024,
      autoDeleteMinutes: data.autoDeleteMinutes || 15,
    };
  } catch {
    return { available: false, ffmpeg: false, maxUploadBytes: 0, autoDeleteMinutes: 0 };
  }
}

export function uploadFileToServer(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ id: string; size: number; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${getApiRoot()}/api/v1/files/upload`);
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as { id: string; size: number; mimeType: string });
        } catch {
          reject(new Error('Invalid server response during upload.'));
        }
      } else {
        try {
          const err = JSON.parse(xhr.responseText) as { error?: string };
          reject(new Error(err.error || `Upload failed (${xhr.status})`));
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.send(file);
  });
}

export async function runServerMediaConversion(params: {
  file: File;
  targetFormat: string;
  settings: MediaConversionSettings;
  onUploadProgress: (pct: number) => void;
  onConvertProgress: (pct: number) => void;
}): Promise<{ blob: Blob; fileName: string; outputSize: number }> {
  const uploaded = await uploadFileToServer(params.file, params.onUploadProgress);

  const createRes = await fetch(`${getApiRoot()}/api/v1/conversions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileId: uploaded.id,
      targetFormat: params.targetFormat,
      ...params.settings,
    }),
  });

  if (!createRes.ok) {
    const body = (await createRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'Could not start server media conversion.');
  }

  const job = (await createRes.json()) as ServerJobStatus;
  params.onConvertProgress(job.progress || 5);

  // Poll real FFmpeg job status
  while (true) {
    await new Promise((r) => setTimeout(r, 450));
    const pollRes = await fetch(`${getApiRoot()}/api/v1/conversions/${job.id}`);
    if (!pollRes.ok) {
      throw new Error('Lost connection to conversion job status.');
    }
    const status = (await pollRes.json()) as ServerJobStatus;
    params.onConvertProgress(status.progress);

    if (status.status === 'failed') {
      throw new Error(status.error || 'Media conversion failed.');
    }
    if (status.status === 'completed') {
      const dlRes = await fetch(`${getApiRoot()}/api/v1/conversions/${job.id}/download`);
      if (!dlRes.ok) throw new Error('Failed to fetch converted output file.');
      const blob = await dlRes.blob();
      return {
        blob,
        fileName: status.outputFileName || `converted.${params.targetFormat}`,
        outputSize: blob.size,
      };
    }
  }
}
