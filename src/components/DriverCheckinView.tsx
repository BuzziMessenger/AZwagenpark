import React, { useEffect, useState } from 'react';
import { Camera, Check, CheckCircle2, QrCode } from 'lucide-react';
import type { ChecklistKey, DamageReport, FileAttachment, Vehicle } from '../types/fleet.ts';
import { compressFileToAttachment } from '../lib/fleetStore.ts';
import { getTodayIso } from '../lib/fleetUtils.ts';
import { LicensePlate } from './LicensePlate.tsx';

interface DriverCheckinViewProps {
  vehicles: Vehicle[];
  initialVehicleId?: string;
  onUpdateKm: (vehicleId: string, km: number) => void;
  onToggleChecklist: (vehicleId: string, key: ChecklistKey, checked: boolean) => void;
  onReportDamage: (report: DamageReport) => void;
  onShowQr: (vehicle: Vehicle) => void;
}

export function DriverCheckinView({
  vehicles,
  initialVehicleId,
  onUpdateKm,
  onToggleChecklist,
  onReportDamage,
  onShowQr,
}: DriverCheckinViewProps) {
  const [selectedId, setSelectedId] = useState(initialVehicleId || vehicles[0]?.id || '');
  const [kmInput, setKmInput] = useState('');
  const [damageLocation, setDamageLocation] = useState('');
  const [damageDesc, setDamageDesc] = useState('');
  const [fotos, setFotos] = useState<FileAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (initialVehicleId && vehicles.some((v) => v.id === initialVehicleId)) {
      setSelectedId(initialVehicleId);
    }
  }, [initialVehicleId, vehicles]);

  const vehicle = vehicles.find((v) => v.id === selectedId) || vehicles[0];

  useEffect(() => {
    if (vehicle) {
      setKmInput(vehicle.kilometerstand !== null ? String(vehicle.kilometerstand) : '');
    }
  }, [vehicle?.id]);

  if (!vehicle) return null;

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const att = await compressFileToAttachment(file);
      setFotos((prev) => [...prev, att]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kon foto niet toevoegen.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function handleSaveKm(e: React.FormEvent) {
    e.preventDefault();
    const num = Number(kmInput);
    if (!Number.isFinite(num) || num < 0) return;
    onUpdateKm(vehicle.id, Math.round(num));
    setSuccessMsg(`Kilometerstand voor ${vehicle.kenteken} bijgewerkt naar ${num.toLocaleString('nl-NL')} km.`);
    window.setTimeout(() => setSuccessMsg(''), 3500);
  }

  function handleSaveIssue(e: React.FormEvent) {
    e.preventDefault();
    if (!damageLocation.trim()) {
      setError('Vul de plek of aard van het mankement in.');
      return;
    }
    const report: DamageReport = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `dmg-${Date.now()}`,
      vehicleId: vehicle.id,
      kenteken: vehicle.kenteken,
      datum: getTodayIso(),
      locatieOpBus: damageLocation.trim(),
      ernst: 'licht',
      status: 'gemeld',
      omschrijving: damageDesc.trim(),
      geschatteKosten: 0,
      verzekeringGemeld: false,
      fotos,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    onReportDamage(report);
    setDamageLocation('');
    setDamageDesc('');
    setFotos([]);
    setSuccessMsg(`Melding voor ${vehicle.kenteken} opgeslagen.`);
    window.setTimeout(() => setSuccessMsg(''), 3500);
  }

  const quickChecks: Array<{ key: ChecklistKey; label: string }> = [
    { key: 'wasBuitenkant', label: 'Buitenkant gewassen' },
    { key: 'wasBinnenkant', label: 'Binnenkant schoongemaakt' },
    { key: 'kmFormulierInBus', label: 'Kilometerformulier ligt in de bus' },
    { key: 'olieGecontroleerd', label: 'Oliepeil gecontroleerd' },
    { key: 'bandenspanningGecontroleerd', label: 'Bandenspanning OK' },
    { key: 'verlichtingGecontroleerd', label: 'Verlichting & ruitenwissers OK' },
  ];

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Snel inchecken (Mobiel / QR)
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Scan de QR-code in de bus of kies een kenteken om direct bij te werken.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onShowQr(vehicle)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <QrCode className="h-4 w-4" />
          QR-sticker tonen
        </button>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Bus kiezen */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <label className="block text-xs font-semibold text-slate-700">Geselecteerde bus</label>
        <select
          value={vehicle.id}
          onChange={(e) => setSelectedId(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900"
        >
          {[...vehicles]
            .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
            .map((v) => (
              <option key={v.id} value={v.id}>
                {v.kenteken} — {v.merk}
              </option>
            ))}
        </select>
        <div className="flex items-center gap-3 pt-1">
          <LicensePlate kenteken={vehicle.kenteken} size="lg" />
          <div className="text-xs text-slate-600">
            <div className="font-semibold text-slate-900">
              {vehicle.merk} {vehicle.handelsbenaming}
            </div>
            <div>APK t/m {vehicle.apkVervaldatum || 'onbekend'}</div>
          </div>
        </div>
      </div>

      {/* Kilometerstand */}
      <form onSubmit={handleSaveKm} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <label className="block text-sm font-semibold text-slate-900">
          1. Huidige kilometerstand
        </label>
        <div className="flex gap-2">
          <input
            type="number"
            min={0}
            value={kmInput}
            onChange={(e) => setKmInput(e.target.value)}
            placeholder="Bijv. 142500"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-base tabular-nums focus:border-[#1E3A5F] focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
          >
            Opslaan
          </button>
        </div>
      </form>

      {/* Snelle vinkjes */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">2. Snelle controle afvinken</h2>
        <div className="divide-y divide-slate-100">
          {quickChecks.map((item) => {
            const checked = Boolean(vehicle.checklist[item.key]?.checked);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onToggleChecklist(vehicle.id, item.key, !checked)}
                className="flex w-full items-center justify-between py-3 text-left"
              >
                <span className={`text-sm ${checked ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                  {item.label}
                </span>
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                    checked
                      ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {checked && <Check className="h-4 w-4" strokeWidth={2.5} />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Schade / mankement melden met foto */}
      <form onSubmit={handleSaveIssue} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">3. Mankement of schade melden</h2>
        <input
          type="text"
          value={damageLocation}
          onChange={(e) => setDamageLocation(e.target.value)}
          placeholder="Wat/waar? Bijv. Ster in voorruit of kapotte koplamp"
          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
        />
        <textarea
          value={damageDesc}
          onChange={(e) => setDamageDesc(e.target.value)}
          rows={2}
          placeholder="Extra toelichting (optioneel)"
          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
            <Camera className="h-4 w-4" />
            {uploading ? 'Foto verwerken...' : 'Foto toevoegen'}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </label>
          <span className="text-xs text-slate-500">{fotos.length} foto('s) toegevoegd</span>
        </div>
        {fotos.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {fotos.map((f) => (
              <img
                key={f.id}
                src={f.dataUrl}
                alt={f.naam}
                className="h-16 w-16 rounded-lg border border-slate-200 object-cover"
              />
            ))}
          </div>
        )}
        <button
          type="submit"
          className="w-full rounded-lg bg-[#1E3A5F] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
        >
          Melding opslaan
        </button>
      </form>
    </div>
  );
}
