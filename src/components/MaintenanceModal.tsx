import React, { useState } from 'react';
import { Paperclip, Trash2, X } from 'lucide-react';
import type {
  FileAttachment,
  FleetSettings,
  MaintenanceRecord,
  MaintenanceStatus,
  MaintenanceType,
  Vehicle,
} from '../types/fleet.ts';
import { MAINTENANCE_STATUS_LABELS, MAINTENANCE_TYPE_LABELS } from '../lib/fleetData.ts';
import { buildMaintenanceRecord, compressFileToAttachment } from '../lib/fleetStore.ts';
import { addMonthsIso, formatEuro, getTodayIso } from '../lib/fleetUtils.ts';

interface MaintenanceModalProps {
  vehicles: Vehicle[];
  defaultVehicleId?: string;
  defaultType?: MaintenanceType;
  settings: FleetSettings;
  editingRecord?: MaintenanceRecord | null;
  onClose: () => void;
  onSave: (
    record: MaintenanceRecord,
    extra: { nieuweApkDatum?: string; volgendeDatum?: string; volgendeKm?: number },
    isEdit: boolean,
  ) => void;
}

export function MaintenanceModal({
  vehicles,
  defaultVehicleId,
  defaultType = 'kleine_beurt',
  settings,
  editingRecord,
  onClose,
  onSave,
}: MaintenanceModalProps) {
  const initialVehicleId = editingRecord?.vehicleId || defaultVehicleId || vehicles[0]?.id || '';
  const [vehicleId, setVehicleId] = useState(initialVehicleId);
  const [datum, setDatum] = useState(editingRecord?.datum || getTodayIso());
  const [type, setType] = useState<MaintenanceType>(editingRecord?.type || defaultType);
  const [titel, setTitel] = useState(
    editingRecord?.titel || MAINTENANCE_TYPE_LABELS[defaultType] || '',
  );
  const [omschrijving, setOmschrijving] = useState(editingRecord?.omschrijving || '');
  const [kilometerstand, setKilometerstand] = useState(
    editingRecord?.kilometerstand !== null && editingRecord?.kilometerstand !== undefined
      ? String(editingRecord.kilometerstand)
      : '',
  );
  const [uitvoerder, setUitvoerder] = useState(editingRecord?.uitvoerder || '');
  const [kostenExclBtw, setKostenExclBtw] = useState(
    editingRecord ? String(editingRecord.kostenExclBtw) : '0',
  );
  const [btwPercentage, setBtwPercentage] = useState<0 | 9 | 21>(editingRecord?.btwPercentage ?? 21);
  const [factuurnummer, setFactuurnummer] = useState(editingRecord?.factuurnummer || '');
  const [status, setStatus] = useState<MaintenanceStatus>(editingRecord?.status || 'afgerond');
  const [bijlagen, setBijlagen] = useState<FileAttachment[]>(editingRecord?.bijlagen || []);
  const [uploading, setUploading] = useState(false);

  const [nieuweApkDatum, setNieuweApkDatum] = useState(() => addMonthsIso(getTodayIso(), 12));
  const [volgendeDatum, setVolgendeDatum] = useState(() =>
    addMonthsIso(
      getTodayIso(),
      defaultType === 'grote_beurt'
        ? settings.beurtIntervalMaandenGroot
        : settings.beurtIntervalMaandenKlein,
    ),
  );
  const [volgendeKm, setVolgendeKm] = useState('');
  const [error, setError] = useState('');

  const exclNum = Number(String(kostenExclBtw).replace(',', '.')) || 0;
  const inclNum = Math.round(exclNum * (1 + btwPercentage / 100) * 100) / 100;

  function handleTypeChange(nextType: MaintenanceType) {
    setType(nextType);
    if (!editingRecord) setTitel(MAINTENANCE_TYPE_LABELS[nextType]);
    if (nextType === 'kleine_beurt') {
      setVolgendeDatum(addMonthsIso(datum, settings.beurtIntervalMaandenKlein));
      const km = Number(kilometerstand);
      if (km > 0) setVolgendeKm(String(km + settings.beurtIntervalKmKlein));
    } else if (nextType === 'grote_beurt') {
      setVolgendeDatum(addMonthsIso(datum, settings.beurtIntervalMaandenGroot));
      const km = Number(kilometerstand);
      if (km > 0) setVolgendeKm(String(km + settings.beurtIntervalKmGroot));
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const att = await compressFileToAttachment(file);
      setBijlagen((prev) => [...prev, att]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kon bijlage niet toevoegen.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) {
      setError('Selecteer een bedrijfsbus.');
      return;
    }
    if (!titel.trim()) {
      setError('Vul een titel in voor de werkzaamheden.');
      return;
    }

    const record = buildMaintenanceRecord(
      vehicle,
      {
        datum,
        type,
        titel: titel.trim(),
        omschrijving: omschrijving.trim(),
        kilometerstand: kilometerstand.trim() === '' ? null : Number(kilometerstand),
        uitvoerder: uitvoerder.trim(),
        kostenExclBtw: exclNum,
        btwPercentage,
        factuurnummer: factuurnummer.trim(),
        status,
        bijlagen,
      },
      editingRecord || undefined,
    );

    const extra = {
      nieuweApkDatum: type === 'apk_keuring' ? nieuweApkDatum : undefined,
      volgendeDatum:
        type === 'kleine_beurt' || type === 'grote_beurt' ? volgendeDatum : undefined,
      volgendeKm:
        (type === 'kleine_beurt' || type === 'grote_beurt') && volgendeKm.trim() !== ''
          ? Number(volgendeKm)
          : undefined,
    };

    onSave(record, extra, Boolean(editingRecord));
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="maintenance-modal-title"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
          <h2 id="maintenance-modal-title" className="text-lg font-semibold text-slate-900">
            {editingRecord ? 'Onderhoudsregel bewerken' : 'Nieuw onderhoud registreren'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Sluiten"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Bedrijfsbus (kenteken)
              </label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                disabled={Boolean(editingRecord)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 disabled:bg-slate-100"
              >
                {[...vehicles]
                  .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.kenteken} — {v.merk}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Soort werkzaamheden
              </label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as MaintenanceType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
              >
                {(Object.keys(MAINTENANCE_TYPE_LABELS) as MaintenanceType[]).map((key) => (
                  <option key={key} value={key}>
                    {MAINTENANCE_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Datum</label>
              <input
                type="date"
                value={datum}
                onChange={(e) => setDatum(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MaintenanceStatus)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                {(Object.keys(MAINTENANCE_STATUS_LABELS) as MaintenanceStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {MAINTENANCE_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Titel</label>
            <input
              type="text"
              value={titel}
              onChange={(e) => setTitel(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>

          {!editingRecord && type === 'apk_keuring' && status === 'afgerond' && (
            <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-4">
              <label className="mb-1.5 block text-xs font-semibold text-sky-900">
                Nieuwe APK-vervaldatum
              </label>
              <input
                type="date"
                value={nieuweApkDatum}
                onChange={(e) => setNieuweApkDatum(e.target.value)}
                className="w-full rounded-lg border border-sky-300 bg-white px-3 py-2 text-sm tabular-nums sm:max-w-xs"
              />
            </div>
          )}

          {!editingRecord && (type === 'kleine_beurt' || type === 'grote_beurt') && status === 'afgerond' && (
            <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Volgende {type === 'kleine_beurt' ? 'kleine' : 'grote'} beurt (datum)
                </label>
                <input
                  type="date"
                  value={volgendeDatum}
                  onChange={(e) => setVolgendeDatum(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Volgende beurt bij km-stand
                </label>
                <input
                  type="number"
                  min={0}
                  value={volgendeKm}
                  onChange={(e) => setVolgendeKm(e.target.value)}
                  placeholder="Optioneel"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Kilometerstand
              </label>
              <input
                type="number"
                min={0}
                value={kilometerstand}
                onChange={(e) => setKilometerstand(e.target.value)}
                placeholder="Bijv. 142500"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Garage / Uitvoerder
              </label>
              <input
                type="text"
                value={uitvoerder}
                onChange={(e) => setUitvoerder(e.target.value)}
                placeholder="Bijv. Eigen beheer of garage"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Kosten excl. BTW (€)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={kostenExclBtw}
                onChange={(e) => setKostenExclBtw(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">BTW-tarief</label>
              <select
                value={btwPercentage}
                onChange={(e) => setBtwPercentage(Number(e.target.value) as 0 | 9 | 21)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm tabular-nums"
              >
                <option value={21}>21% BTW</option>
                <option value={9}>9% BTW</option>
                <option value={0}>0% / Vrijgesteld</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Factuurnummer
              </label>
              <input
                type="text"
                value={factuurnummer}
                onChange={(e) => setFactuurnummer(e.target.value)}
                placeholder="Bijv. F-2026-0142"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-2.5 text-sm">
            <span className="text-slate-600">Totaalbedrag incl. BTW</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatEuro(inclNum)}
            </span>
          </div>

          {/* Factuur / Foto bijlage */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                <Paperclip className="h-4 w-4" />
                {uploading ? 'Verwerken...' : 'Factuur of foto toevoegen'}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </label>
              <span className="text-xs text-slate-500">Afbeelding of PDF (max. 600 KB)</span>
            </div>
            {bijlagen.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {bijlagen.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                  >
                    <span className="max-w-[160px] truncate font-medium text-slate-700">{b.naam}</span>
                    <button
                      type="button"
                      onClick={() => setBijlagen((prev) => prev.filter((item) => item.id !== b.id))}
                      className="text-slate-400 hover:text-red-700"
                      aria-label="Bijlage verwijderen"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Uitgebreide omschrijving / opmerkingen
            </label>
            <textarea
              value={omschrijving}
              onChange={(e) => setOmschrijving(e.target.value)}
              rows={3}
              placeholder="Vervangen onderdelen, bijzonderheden, adviespunten..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Annuleren
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
            >
              {editingRecord ? 'Wijzigingen opslaan' : 'Onderhoud opslaan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
