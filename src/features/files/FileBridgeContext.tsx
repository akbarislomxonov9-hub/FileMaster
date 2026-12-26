import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

export interface ConversionHistoryEntry {
  id: string;
  fileName: string;
  sourceFormat: string;
  targetFormat: string;
  originalSize: number;
  outputSize?: number;
  engine: 'browser' | 'server-ffmpeg';
  status: 'completed' | 'failed';
  error?: string;
  timestamp: string;
}

interface FileBridgeContextValue {
  pendingViewerFile: File | null;
  setPendingViewerFile: (file: File | null) => void;
  pendingConverterFiles: File[];
  addPendingConverterFiles: (files: File[]) => void;
  consumePendingConverterFiles: () => File[];
  conversionHistory: ConversionHistoryEntry[];
  recordConversion: (entry: Omit<ConversionHistoryEntry, 'id' | 'timestamp'>) => void;
  clearConversionHistory: () => void;
}

const HISTORY_STORAGE_KEY = 'fm_real_conversion_history_v1';

const FileBridgeContext = createContext<FileBridgeContextValue | null>(null);

function loadHistory(): ConversionHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ConversionHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function FileBridgeProvider({ children }: { children: ReactNode }) {
  const [pendingViewerFile, setPendingViewerFile] = useState<File | null>(null);
  const [pendingConverterFiles, setPendingConverterFiles] = useState<File[]>([]);
  const [conversionHistory, setConversionHistory] = useState<ConversionHistoryEntry[]>(() =>
    typeof window !== 'undefined' ? loadHistory() : []
  );

  const addPendingConverterFiles = useCallback((files: File[]) => {
    setPendingConverterFiles((prev) => [...prev, ...files]);
  }, []);

  const consumePendingConverterFiles = useCallback(() => {
    let grabbed: File[] = [];
    setPendingConverterFiles((prev) => {
      grabbed = prev;
      return [];
    });
    return grabbed;
  }, []);

  const recordConversion = useCallback(
    (entry: Omit<ConversionHistoryEntry, 'id' | 'timestamp'>) => {
      const full: ConversionHistoryEntry = {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      setConversionHistory((prev) => {
        const next = [full, ...prev].slice(0, 40);
        try {
          window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
        return next;
      });
    },
    []
  );

  const clearConversionHistory = useCallback(() => {
    setConversionHistory([]);
    try {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  return (
    <FileBridgeContext.Provider
      value={{
        pendingViewerFile,
        setPendingViewerFile,
        pendingConverterFiles,
        addPendingConverterFiles,
        consumePendingConverterFiles,
        conversionHistory,
        recordConversion,
        clearConversionHistory,
      }}
    >
      {children}
    </FileBridgeContext.Provider>
  );
}

export function useFileBridge(): FileBridgeContextValue {
  const ctx = useContext(FileBridgeContext);
  if (!ctx) throw new Error('useFileBridge must be used inside FileBridgeProvider');
  return ctx;
}
