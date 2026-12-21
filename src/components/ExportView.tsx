import React, { useRef, useState } from 'react';
import {
  Download,
  FileDown,
  FileSpreadsheet,
  Printer,
  QrCode,
  Upload,
} from 'lucide-react';
import type { FleetDatabase, FleetSettings } from '../types/fleet.ts';
import {
  exportApkPlanningPdf,
  exportBelastingdienstExcel,
  exportFleetDossierPdf,
  exportMileageFormsPdf,
  exportQrStickersPdf,
} from '../lib/exportUtils.ts';
import {
  exportCsvVehicles,
  exportJsonBackup,
  parseBackupFile,
} from '../lib/fleetStore.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface ExportViewProps {
  db: FleetDatabase;
  onUpdateSettings: (patch: Partial<FleetSettings>) => Promise<void>;
  onRestoreBackup: (restored: FleetDatabase) => void;
}

export function ExportView({ db, onUpdateSettings, onRestoreBackup }: ExportViewProps) {
  const [bedrijfsnaam, setBedrijfsnaam] = useState(db.settings.bedrijfsnaam);
  const [kvkNummer, setKvkNummer] = useState(db.settings.kvkNummer);
  const [btwNummer, setBtwNummer] = useState(db.settings.btwNummer);
  const [adres, setAdres] = useState(db.settings.adres);
  const [chauffeurKoppelingActief, setChauffeurKoppelingActief] = useState(
    db.settings.chauffeurKoppelingActief !== false,
  );
  const [kritiekDagen, setKritiekDagen] = useState(String(db.settings.apkWaarschuwingDagenKritiek));
  const [waarschuwingDagen, setWaarschuwingDagen] = useState(String(db.settings.apkWaarschuwingDagenWaarschuwing));
  const [infoDagen, setInfoDagen] = useState(String(db.settings.apkWaarschuwingDagenInfo));
  const [intervalKmKlein, setIntervalKmKlein] = useState(String(db.settings.beurtIntervalKmKlein));
  const [intervalKmGroot, setIntervalKmGroot] = useState(String(db.settings.beurtIntervalKmGroot));
  const [bandenMm, setBandenMm] = useState(String(db.settings.bandenProfielWaarschuwingMm ?? 2.0));
  const [periodeLabel, setPeriodeLabel] = useState(() =>
    new Date().toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' }),
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [backupMsg, setBackupMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateSettings({
        bedrijfsnaam,
        kvkNummer,
        btwNummer,
        adres,
        chauffeurKoppelingActief,
        apkWaarschuwingDagenKritiek: Number(kritiekDagen) || 14,
        apkWaarschuwingDagenWaarschuwing: Number(waarschuwingDagen) || 30,
        apkWaarschuwingDagenInfo: Number(infoDagen) || 60,
        beurtIntervalKmKlein: Number(intervalKmKlein) || 15000,
        beurtIntervalKmGroot: Number(intervalKmGroot) || 30000,
        bandenProfielWaarschuwingMm: Number(String(bandenMm).replace(',', '.')) || 2.0,
      });
      setSavedMsg('Instellingen opgeslagen.');
      setTimeout(() => setSavedMsg(''), 2500);
    } finally {
      setSaving(false);
    }
  }

  async function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseBackupFile(text);
      onRestoreBackup(restored);
      setBackupMsg(`Back-up hersteld (${restored.vehicles.length} bussen).`);
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Ongeldig back-upbestand.');
    } finally {
      e.target.value = '';
    }
  }

  const sortedVehicles = [...db.vehicles].sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'));
  const cleanBase = typeof window !== 'undefined' ? window.location.href.split('#')[0] : '';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Export, Back-up & Instellingen
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Exporteer naar Excel/PDF voor de Belastingdienst, print QR-stickers of kilometerformulieren en maak veilige back-ups (ideaal voor GitHub Pages).
        </p>
      </div>

      <PWAInstallButton variant="banner" />

      {/* Exports */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <div className="flex items-center gap-2 text-[#1E3A5F]">
              <FileSpreadsheet className="h-5 w-5" />
              <h2 className="text-sm font-semibold text-slate-900">Excel Belastingdienst (.xlsx)</h2>
            </div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              10 tabbladen: Wagenpark, Onderhoud & Facturen, APK, Checklist, Schades, BTW, Brandstof, Bandenhotel, Emissie & Terugroepacties, en Rittenregistratie-sjabloon.
            </p>
          </div>
          <button type="button" onClick={() => exportBelastingdienstExcel(db)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#162C49]">
            <FileSpreadsheet className="h-4 w-4" />
            Download Excel
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <div className="flex items-center gap-2 text-[#1E3A5F]">
              <FileDown className="h-5 w-5" />
              <h2 className="text-sm font-semibold text-slate-900">Compleet Dossier (PDF)</h2>
            </div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Volledig overzicht op A4-liggend met alle kentekens, APK-status, grote/kleine beurten, wasstatus en alle geboekte facturen incl. BTW.
            </p>
          </div>
          <button type="button" onClick={() => exportFleetDossierPdf(db)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#1E3A5F] bg-white px-4 py-2.5 text-xs font-medium text-[#1E3A5F] hover:bg-slate-50">
            <FileDown className="h-4 w-4" />
            Download Dossier PDF
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <div className="flex items-center gap-2 text-[#1E3A5F]">
              <Printer className="h-5 w-5" />
              <h2 className="text-sm font-semibold text-slate-900">Kilometerformulieren ({db.vehicles.length} PDF)</h2>
            </div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Printbare rittenregistratie voor elke bedrijfsbus om fysiek in de bus te leggen.
            </p>
            <input
              type="text"
              value={periodeLabel}
              onChange={(e) => setPeriodeLabel(e.target.value)}
              placeholder="Periode (bijv. Januari 2027)"
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
          </div>
          <button type="button" onClick={() => exportMileageFormsPdf(sortedVehicles, bedrijfsnaam, periodeLabel)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
            <Printer className="h-4 w-4" />
            Alle {db.vehicles.length} formulieren
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <div className="flex items-center gap-2 text-[#1E3A5F]">
              <QrCode className="h-5 w-5" />
              <h2 className="text-sm font-semibold text-slate-900">QR-code stickers (PDF)</h2>
            </div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Printbare A4-stickervellen (8 per blad). Scan de sticker in de bus om direct km-stand, wasbeurt of defect te melden.
            </p>
          </div>
          <button type="button" onClick={() => exportQrStickersPdf(sortedVehicles, cleanBase, bedrijfsnaam)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
            <QrCode className="h-4 w-4" />
            Download QR-stickers PDF
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <div className="flex items-center gap-2 text-[#1E3A5F]">
              <FileDown className="h-5 w-5" />
              <h2 className="text-sm font-semibold text-slate-900">APK Planning & CSV</h2>
            </div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Download de chronologische APK-lijst als PDF of een plat CSV-bestand voor andere software.
            </p>
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => exportApkPlanningPdf(db)} className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
              APK PDF
            </button>
            <button type="button" onClick={() => exportCsvVehicles(db)} className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
              CSV lijst
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <div className="flex items-center gap-2 text-[#1E3A5F]">
              <Download className="h-5 w-5" />
              <h2 className="text-sm font-semibold text-slate-900">Back-up & Herstel (JSON)</h2>
            </div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Omdat GitHub Pages lokaal in je browser opslaat, raden we aan maandelijks een back-upbestand op te slaan of naar een ander apparaat over te zetten.
            </p>
            {backupMsg && <p className="mt-2 text-xs font-medium text-[#1E3A5F]">{backupMsg}</p>}
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => exportJsonBackup(db)} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50">
              <Download className="h-3.5 w-3.5" />
              Back-up
            </button>
            <button type="button" onClick={() => fileInputRef.current?.click()} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100">
              <Upload className="h-3.5 w-3.5" />
              Herstel
            </button>
            <input ref={fileInputRef} type="file" accept="application/json" onChange={handleImportBackup} className="hidden" />
          </div>
        </div>
      </div>

      {/* Instellingen */}
      <form onSubmit={handleSaveSettings} className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Bedrijfsgegevens, opties & waarschuwingen
            </h2>
            <p className="text-xs text-slate-500">
              Pas zelf aan of je chauffeurs wilt koppelen en wanneer waarschuwingen verschijnen.
            </p>
          </div>
          {savedMsg && <span className="text-xs font-medium text-emerald-700">{savedMsg}</span>}
        </div>

        {/* Optionele chauffeurkoppeling */}
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <input
            type="checkbox"
            checked={chauffeurKoppelingActief}
            onChange={(e) => setChauffeurKoppelingActief(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#1E3A5F]"
          />
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Chauffeur- & routekoppeling gebruiken (optioneel)
            </div>
            <div className="text-xs text-slate-600">
              Schakel uit om namen en routes te verbergen uit het overzicht en de formulieren. Opgeslagen namen blijven bewaard als je dit later weer aanzet.
            </div>
          </div>
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Bedrijfsnaam</label>
            <input type="text" value={bedrijfsnaam} onChange={(e) => setBedrijfsnaam(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Adres</label>
            <input type="text" value={adres} onChange={(e) => setAdres(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">KvK-nummer</label>
            <input type="text" value={kvkNummer} onChange={(e) => setKvkNummer(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">BTW-nummer</label>
            <input type="text" value={btwNummer} onChange={(e) => setBtwNummer(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">APK dringend (d)</label>
            <input type="number" min={1} value={kritiekDagen} onChange={(e) => setKritiekDagen(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">APK binnenkort (d)</label>
            <input type="number" min={1} value={waarschuwingDagen} onChange={(e) => setWaarschuwingDagen(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">APK let op (d)</label>
            <input type="number" min={1} value={infoDagen} onChange={(e) => setInfoDagen(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Kleine beurt (km)</label>
            <input type="number" min={1000} step={1000} value={intervalKmKlein} onChange={(e) => setIntervalKmKlein(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Grote beurt (km)</label>
            <input type="number" min={1000} step={1000} value={intervalKmGroot} onChange={(e) => setIntervalKmGroot(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Banden alert (mm)</label>
            <input type="number" step="0.1" min={1.6} max={6} value={bandenMm} onChange={(e) => setBandenMm(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="w-full sm:w-auto rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]">
            {saving ? 'Opslaan...' : 'Instellingen opslaan'}
          </button>
        </div>
      </form>
    </div>
  );
}
