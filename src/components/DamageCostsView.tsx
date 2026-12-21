import React, { useMemo, useState } from 'react';
import { Camera, Plus, Trash2 } from 'lucide-react';
import type {
  DamageReport,
  DamageSeverity,
  DamageStatus,
  FileAttachment,
  FleetDatabase,
} from '../types/fleet.ts';
import { buildDamageReport, compressFileToAttachment } from '../lib/fleetStore.ts';
import { formatDateNl, formatEuro, getTodayIso } from '../lib/fleetUtils.ts';
import { MAINTENANCE_TYPE_LABELS } from '../lib/fleetData.ts';
import { LicensePlate } from './LicensePlate.tsx';

interface DamageCostsViewProps {
  db: FleetDatabase;
  onAddDamage: (report: DamageReport) => void;
  onUpdateDamageStatus: (id: string, status: DamageStatus) => void;
  onDeleteDamage: (id: string) => void;
  onSelectVehicle: (vehicleId: string) => void;
  onAddMaintenance: () => void;
}

const SEVERITY_LABELS: Record<DamageSeverity, string> = {
  licht: 'Licht',
  matig: 'Matig',
  ernstig: 'Ernstig',
};

const DAMAGE_STATUS_LABELS: Record<DamageStatus, string> = {
  gemeld: 'Gemeld',
  in_behandeling: 'In behandeling',
  hersteld: 'Hersteld',
};

export function DamageCostsView({
  db,
  onAddDamage,
  onUpdateDamageStatus,
  onDeleteDamage,
  onSelectVehicle,
  onAddMaintenance,
}: DamageCostsViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [vehicleId, setVehicleId] = useState(db.vehicles[0]?.id || '');
  const [datum, setDatum] = useState(getTodayIso());
  const [locatieOpBus, setLocatieOpBus] = useState('');
  const [ernst, setErnst] = useState<DamageSeverity>('licht');
  const [status, setStatus] = useState<DamageStatus>('gemeld');
  const [omschrijving, setOmschrijving] = useState('');
  const [geschatteKosten, setGeschatteKosten] = useState('0');
  const [verzekeringGemeld, setVerzekeringGemeld] = useState(false);
  const [fotos, setFotos] = useState<FileAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const btwSummary = useMemo(() => {
    const map = new Map<number, { excl: number; btw: number; incl: number; count: number }>();
    for (const pct of [21, 9, 0]) {
      map.set(pct, { excl: 0, btw: 0, incl: 0, count: 0 });
    }
    for (const log of db.maintenanceLogs) {
      const e = map.get(log.btwPercentage) || { excl: 0, btw: 0, incl: 0, count: 0 };
      e.excl += log.kostenExclBtw;
      e.incl += log.kostenInclBtw;
      e.btw += log.kostenInclBtw - log.kostenExclBtw;
      e.count += 1;
      map.set(log.btwPercentage, e);
    }
    return Array.from(map.entries()).map(([pct, v]) => ({ pct, ...v }));
  }, [db.maintenanceLogs]);

  const totals = useMemo(() => {
    const excl = db.maintenanceLogs.reduce((s, l) => s + l.kostenExclBtw, 0);
    const incl = db.maintenanceLogs.reduce((s, l) => s + l.kostenInclBtw, 0);
    const damageTotal = db.damageReports.reduce((s, d) => s + d.geschatteKosten, 0);
    const openDamages = db.damageReports.filter((d) => d.status !== 'hersteld').length;
    return { excl, btw: incl - excl, incl, damageTotal, openDamages };
  }, [db.maintenanceLogs, db.damageReports]);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    setUploading(true);
    try {
      const att = await compressFileToAttachment(file);
      setFotos((prev) => [...prev, att]);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Kon foto niet verwerken.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function handleSubmitDamage(e: React.FormEvent) {
    e.preventDefault();
    const vehicle = db.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle || !locatieOpBus.trim()) return;
    const report = buildDamageReport(vehicle, {
      datum,
      locatieOpBus: locatieOpBus.trim(),
      ernst,
      status,
      omschrijving: omschrijving.trim(),
      geschatteKosten: Number(geschatteKosten) || 0,
      verzekeringGemeld,
      fotos,
    });
    onAddDamage(report);
    setLocatieOpBus('');
    setOmschrijving('');
    setGeschatteKosten('0');
    setVerzekeringGemeld(false);
    setFotos([]);
    setShowForm(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Schade & Kosten</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Schademeldingen met foto's en volledig BTW-overzicht voor de Belastingdienst.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddMaintenance}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Factuur
          </button>
          <button
            type="button"
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#162C49]"
          >
            <Plus className="h-3.5 w-3.5" />
            Schademelding
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Excl. BTW</div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatEuro(totals.excl)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">{db.maintenanceLogs.length} boekingen</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">BTW totaal</div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatEuro(totals.btw)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">21% / 9% / 0%</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Incl. BTW</div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatEuro(totals.incl)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Alle onderhoud</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Open schades</div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {totals.openDamages}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {formatEuro(totals.damageTotal)}
          </div>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmitDamage} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Nieuwe schademelding</h2>
          {photoError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {photoError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Kenteken</label>
              <select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                {[...db.vehicles]
                  .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
                  .map((v) => (
                    <option key={v.id} value={v.id}>{v.kenteken} — {v.merk}</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Datum</label>
              <input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Locatie op bus</label>
              <input type="text" value={locatieOpBus} onChange={(e) => setLocatieOpBus(e.target.value)} placeholder="Bijv. Rechter schuifdeur" required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Ernst</label>
              <select value={ernst} onChange={(e) => setErnst(e.target.value as DamageSeverity)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="licht">Licht</option>
                <option value="matig">Matig</option>
                <option value="ernstig">Ernstig</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">Omschrijving</label>
              <input type="text" value={omschrijving} onChange={(e) => setOmschrijving(e.target.value)} placeholder="Toelichting bij schade..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Geschatte kosten (€)</label>
              <input type="number" step="0.01" min={0} value={geschatteKosten} onChange={(e) => setGeschatteKosten(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
              <Camera className="h-4 w-4" />
              {uploading ? 'Foto verwerken...' : 'Schadefoto toevoegen'}
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={verzekeringGemeld} onChange={(e) => setVerzekeringGemeld(e.target.checked)} className="h-4 w-4 rounded accent-[#1E3A5F]" />
              Gemeld bij verzekering
            </label>
          </div>
          {fotos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {fotos.map((f) => (
                <img key={f.id} src={f.dataUrl} alt={f.naam} className="h-16 w-16 rounded-lg border border-slate-200 object-cover" />
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700">Annuleren</button>
            <button type="submit" className="rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white">Schade opslaan</button>
          </div>
        </form>
      )}

      {/* Schademeldingen */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Schademeldingen ({db.damageReports.length})</h2>
        </div>
        {db.damageReports.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            Geen schademeldingen geregistreerd.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {db.damageReports.map((d) => (
              <div key={d.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => onSelectVehicle(d.vehicleId)}>
                      <LicensePlate kenteken={d.kenteken} size="sm" />
                    </button>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">{formatDateNl(d.datum)}</span>
                    <span className="text-xs font-medium text-slate-700">{SEVERITY_LABELS[d.ernst]}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{d.locatieOpBus}</div>
                  {d.omschrijving && <p className="text-xs text-slate-600">{d.omschrijving}</p>}
                  {d.fotos && d.fotos.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {d.fotos.map((f) => (
                        <a key={f.id} href={f.dataUrl} target="_blank" rel="noreferrer">
                          <img src={f.dataUrl} alt={f.naam} className="h-16 w-16 rounded-lg border border-slate-200 object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={d.status}
                    onChange={(e) => onUpdateDamageStatus(d.id, e.target.value as DamageStatus)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {(Object.keys(DAMAGE_STATUS_LABELS) as DamageStatus[]).map((s) => (
                      <option key={s} value={s}>{DAMAGE_STATUS_LABELS[s]}</option>
                    ))}
                  </select>
                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {formatEuro(d.geschatteKosten)}
                  </span>
                  <button type="button" onClick={() => onDeleteDamage(d.id)} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700" aria-label="Verwijderen">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* BTW overzicht */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">BTW-overzicht (Belastingdienst)</h2>
        </div>
        {/* Mobiele BTW-kaarten */}
        <div className="divide-y divide-slate-200 md:hidden">
          {btwSummary.map((row) => (
            <div key={row.pct} className="p-4 space-y-2 tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">{row.pct}% BTW</span>
                <span className="text-xs text-slate-500">{row.count} boekingen</span>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center font-mono text-xs">
                <div>
                  <div className="font-sans text-[11px] text-slate-500">Excl.</div>
                  <div className="text-slate-800">{formatEuro(row.excl)}</div>
                </div>
                <div>
                  <div className="font-sans text-[11px] text-slate-500">BTW</div>
                  <div className="text-slate-800">{formatEuro(row.btw)}</div>
                </div>
                <div>
                  <div className="font-sans text-[11px] text-slate-500">Incl.</div>
                  <div className="font-bold text-slate-900">{formatEuro(row.incl)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
        {/* Desktop BTW-tabel */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-2.5 font-semibold">Tarief</th>
                <th className="px-4 py-2.5 text-right font-semibold">Boekingen</th>
                <th className="px-4 py-2.5 text-right font-semibold">Excl. BTW</th>
                <th className="px-4 py-2.5 text-right font-semibold">BTW</th>
                <th className="px-4 py-2.5 text-right font-semibold">Incl. BTW</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums font-mono">
              {btwSummary.map((row) => (
                <tr key={row.pct}>
                  <td className="px-4 py-2.5 font-sans font-medium text-slate-900">{row.pct}% BTW</td>
                  <td className="px-4 py-2.5 text-right text-slate-600">{row.count}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{formatEuro(row.excl)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{formatEuro(row.btw)}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-slate-900">{formatEuro(row.incl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {db.maintenanceLogs.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Alle geboekte onderhoudsregels</h2>
          </div>
          <div className="divide-y divide-slate-200">
            {[...db.maintenanceLogs]
              .sort((a, b) => b.datum.localeCompare(a.datum))
              .map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <LicensePlate kenteken={l.kenteken} size="sm" />
                      <span className="font-mono text-slate-500 tabular-nums">{formatDateNl(l.datum)}</span>
                      <span className="text-slate-600">{MAINTENANCE_TYPE_LABELS[l.type]}</span>
                    </div>
                    <div className="mt-1 font-medium text-slate-900 truncate">{l.titel}</div>
                  </div>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                    {formatEuro(l.kostenInclBtw)}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
