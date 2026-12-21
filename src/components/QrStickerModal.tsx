import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, X } from 'lucide-react';
import type { Vehicle } from '../types/fleet.ts';
import { exportQrStickersPdf } from '../lib/exportUtils.ts';
import { LicensePlate } from './LicensePlate.tsx';

interface QrStickerModalProps {
  vehicle: Vehicle;
  allVehicles: Vehicle[];
  bedrijfsnaam: string;
  onClose: () => void;
}

export function QrStickerModal({
  vehicle,
  allVehicles,
  bedrijfsnaam,
  onClose,
}: QrStickerModalProps) {
  const [dataUrl, setDataUrl] = useState('');
  const cleanBase = typeof window !== 'undefined' ? window.location.href.split('#')[0] : '';
  const targetUrl = `${cleanBase}#/incheck/${vehicle.id}`;

  useEffect(() => {
    QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
    })
      .then(setDataUrl)
      .catch(() => setDataUrl(''));
  }, [targetUrl]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`QR-sticker voor ${vehicle.kenteken}`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">QR-code sticker</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Sluiten"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 text-center space-y-4">
          <div className="flex justify-center">
            <LicensePlate kenteken={vehicle.kenteken} size="lg" />
          </div>
          <p className="text-xs text-slate-600">
            Scan deze QR-code met een telefoon om direct het incheckscherm van {vehicle.kenteken} te openen (km-stand, wassen en schade met foto).
          </p>

          <div className="mx-auto flex h-56 w-56 items-center justify-center rounded-xl border border-slate-200 bg-white p-3">
            {dataUrl ? (
              <img src={dataUrl} alt={`QR-code voor ${vehicle.kenteken}`} className="h-full w-full" />
            ) : (
              <span className="text-xs text-slate-400">QR-code genereren...</span>
            )}
          </div>

          <p className="break-all font-mono text-[10px] text-slate-400">{targetUrl}</p>

          <div className="flex flex-col gap-2 pt-2">
            {dataUrl && (
              <a
                href={dataUrl}
                download={`QR_${vehicle.kenteken}.png`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
              >
                <Download className="h-4 w-4" />
                Download PNG voor {vehicle.kenteken}
              </a>
            )}
            <button
              type="button"
              onClick={() => exportQrStickersPdf([vehicle], cleanBase, bedrijfsnaam)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Printbare sticker (PDF)
            </button>
            <button
              type="button"
              onClick={() =>
                exportQrStickersPdf(
                  [...allVehicles].sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl')),
                  cleanBase,
                  bedrijfsnaam,
                )
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Printer className="h-3.5 w-3.5" />
              Alle {allVehicles.length} QR-stickers als PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
