import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, RefreshCw } from 'lucide-react';

interface CounterScannerProps {
  onScanCode: (code: string) => void;
  onCameraStart?: () => void;
  hasResult?: boolean;
}

const SCANNER_REGION_ID = 'fibers-reception-qr-reader';

export const CounterScanner: React.FC<CounterScannerProps> = ({
  onScanCode,
  onCameraStart,
  hasResult = false,
}) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scanLockRef = useRef<boolean>(false);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopCamera = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setActive(false);
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors
    }
  };

  const handleDecoded = (decodedText: string) => {
    // Hard lock: guarantee only 1 scan fires per camera session
    if (scanLockRef.current) return;
    const cleaned = decodedText.trim();
    if (!cleaned) return;

    scanLockRef.current = true;
    void stopCamera().then(() => {
      onScanCode(cleaned);
    });
  };

  const startCamera = async () => {
    setCameraError(null);
    setStarting(true);
    onCameraStart?.();
    scanLockRef.current = false;

    try {
      await stopCamera();
      // Reveal container BEFORE starting html5-qrcode so video/canvas never measures 0x0 on iOS
      setActive(true);
      await new Promise((resolve) => window.requestAnimationFrame(() => resolve(undefined)));

      const instance = new Html5Qrcode(SCANNER_REGION_ID);
      scannerRef.current = instance;

      const scanConfig = {
        fps: 10,
        qrbox: { width: 220, height: 220 },
        aspectRatio: 1,
      };

      // Explicitly prefer rear/back camera on iPhone & Android
      let cameraSource: string | MediaTrackConstraints = { facingMode: 'environment' };
      try {
        const cameras = await Html5Qrcode.getCameras();
        if (cameras && cameras.length > 0) {
          const backCam =
            cameras.find((c) => /back|rear|environment|wide/i.test(c.label)) ??
            cameras[cameras.length - 1];
          if (backCam?.id) {
            cameraSource = backCam.id;
          }
        }
      } catch {
        // Fallback to facingMode constraint if getCameras fails before permission
      }

      try {
        await instance.start(
          cameraSource,
          scanConfig,
          handleDecoded,
          () => {}
        );
      } catch {
        await instance.start(
          { facingMode: 'environment' },
          scanConfig,
          handleDecoded,
          () => {}
        );
      }

      // Ensure iOS Safari plays inline without black video element
      const videoEl = document.querySelector(`#${SCANNER_REGION_ID} video`) as HTMLVideoElement | null;
      if (videoEl) {
        videoEl.setAttribute('playsinline', 'true');
        videoEl.setAttribute('webkit-playsinline', 'true');
        videoEl.muted = true;
        await videoEl.play().catch(() => {});
      }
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
            {starting ? 'Starting...' : hasResult ? 'Scan Next Pass' : 'Start Camera'}
          </button>
        )}
      </div>

      {/* Camera Viewport */}
      <div className="relative mt-3 overflow-hidden rounded-2xl border border-white/10 bg-[#070D19]">
        <div
          id={SCANNER_REGION_ID}
          className={active ? 'min-h-72 w-full' : 'h-0 w-full overflow-hidden'}
        />
        {!active && (
          <div className="flex min-h-36 flex-col items-center justify-center px-4 py-5 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#38BDF8]/12 text-[#38BDF8]">
              <Camera className="h-5 w-5" />
            </div>
            <p className="mt-2.5 text-xs font-semibold text-[#F8FAFC]">
              {hasResult
                ? 'Scan complete — camera paused'
                : 'Ready for Member, Guest, or Recovery QR'}
            </p>
            <p className="mt-1 text-[11px] text-[#94A3B8]">
              {hasResult
                ? 'Tap “Scan Next Pass” above to scan another member.'
                : 'Tap “Start Camera” to open the back camera, or enter a code below.'}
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
