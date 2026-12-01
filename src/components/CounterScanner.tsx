import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, RefreshCw } from 'lucide-react';

interface CounterScannerProps {
  onScanCode: (code: string) => void;
}

const SCANNER_REGION_ID = 'fibers-reception-qr-reader';

export const CounterScanner: React.FC<CounterScannerProps> = ({ onScanCode }) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastCodeRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopCamera = async () => {
    const instance = scannerRef.current;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors
    } finally {
      scannerRef.current = null;
      setActive(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    setStarting(true);
    try {
      await stopCamera();
      const instance = new Html5Qrcode(SCANNER_REGION_ID);
      scannerRef.current = instance;

      await instance.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1,
        },
        (decodedText) => {
          const cleaned = decodedText.trim();
          const now = Date.now();
          // Debounce duplicate consecutive scans of the same code (2.5s window)
          if (
            cleaned === lastCodeRef.current.code &&
            now - lastCodeRef.current.at < 2500
          ) {
            return;
          }
          lastCodeRef.current = { code: cleaned, at: now };
          onScanCode(cleaned);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
      setActive(true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Camera permission denied or unavailable on this device.';
      setCameraError(msg);
      setActive(false);
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  return (
    <div className="fibers-surface overflow-hidden rounded-3xl p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-[#38BDF8]" />
          <span className="font-display text-sm font-bold text-[#F8FAFC]">
            Front-Desk QR Camera
          </span>
        </div>
        {active ? (
          <button
            id="stop-camera-btn"
            type="button"
            onClick={() => void stopCamera()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 text-xs font-semibold text-rose-300 active:scale-95"
          >
            <CameraOff className="h-3.5 w-3.5" />
            Stop
          </button>
        ) : (
          <button
            id="start-camera-btn"
            type="button"
            disabled={starting}
            onClick={() => void startCamera()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white active:scale-95 disabled:opacity-60"
          >
            {starting ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
            {starting ? 'Starting...' : 'Start Camera'}
          </button>
        )}
      </div>

      {/* Camera Viewport */}
      <div className="relative mt-3 overflow-hidden rounded-2xl border border-white/10 bg-[#070D19]">
        <div
          id={SCANNER_REGION_ID}
          className={active ? 'min-h-64 w-full' : 'hidden'}
        />
        {!active && (
          <div className="flex min-h-40 flex-col items-center justify-center px-4 py-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#38BDF8]/12 text-[#38BDF8]">
              <Camera className="h-6 w-6" />
            </div>
            <p className="mt-3 text-xs font-semibold text-[#F8FAFC]">
              Ready for Member, Guest, or Recovery QR
            </p>
            <p className="mt-1 text-[11px] text-[#94A3B8]">
              Tap “Start Camera” to scan passes live, or enter a code below.
            </p>
          </div>
        )}
      </div>

      {cameraError && (
        <p className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          Camera unavailable: {cameraError}. Use manual code entry below.
        </p>
      )}
    </div>
  );
};
