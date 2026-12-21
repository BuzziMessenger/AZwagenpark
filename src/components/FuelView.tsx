import React, { useMemo, useState } from 'react';
import { AlertTriangle, Fuel, Plus, Trash2 } from 'lucide-react';
import type { FleetDatabase, FuelRecord } from '../types/fleet.ts';
import { formatDateNl, formatEuro, formatKm, getTodayIso } from '../lib/fleetUtils.ts';
import { LicensePlate } from './LicensePlate.tsx';

interface FuelViewProps {
  db: FleetDatabase;
  onAddFuel: (record: FuelRecord) => void;
  onDeleteFuel: (id: string) => void;
  onSelectVehicle: (vehicleId: string) => void;
}

interface ConsumptionEntry {
  record: FuelRecord;
  geredenKm: number | null;
  literPer100Km: number | null;
  euroPerKm: number | null;
  afwijkend: boolean;
}

export function FuelView({ db, onAddFuel, onDeleteFuel, onSelectVehicle }: FuelViewProps) {
  const fuelLogs = db.fuelLogs || [];
  const [showForm, setShowForm] = useState(false);
  const [vehicleFilter, setVehicleFilter] = useState('alle');

  const [vehicleId, setVehicleId] = useState(db.vehicles[0]?.id || '');
  const [datum, setDatum] = useState(getTodayIso());
  const [kilometerstand, setKilometerstand] = useState('');
  const [liters, setLiters] = useState('');
  const [bedragExclBtw, setBedragExclBtw] = useState('');
  const [btwPercentage, setBtwPercentage] = useState<0 | 9 | 21>(21);
  const [tankpasNummer, setTankpasNummer] = useState('');
  const [station, setStation] = useState('');
  const [volgetankt, setVolgetankt] = useState(true);
  const [opmerking, setOpmerking] = useState('');

  // Bereken per bus echt verbruik (l/100km) en €/km op basis van opeenvolgende tankbeurten
  const enrichedEntries = useMemo(() => {
    const byVehicle = new Map<string, FuelRecord[]>();
    for (const f of fuelLogs) {
      const list = byVehicle.get(f.vehicleId) || [];
      list.push(f);
      byVehicle.set(f.vehicleId, list);
    }

    const result = new Map<string, ConsumptionEntry>();
    for (const [, list] of byVehicle.entries()) {
      const sorted = [...list].sort(
        (a, b) => a.datum.localeCompare(b.datum) || a.kilometerstand - b.kilometerstand,
      );
      const validConsumptions: number[] = [];
      const temp: ConsumptionEntry[] = sorted.map((rec, idx) => {
        const prev = idx > 0 ? sorted[idx - 1] : null;
        const diffKm = prev && rec.kilometerstand > prev.kilometerstand ? rec.kilometerstand - prev.kilometerstand : null;
        const lPer100 =
          diffKm && rec.volgetankt && prev?.volgetankt && rec.liters > 0
            ? (rec.liters / diffKm) * 100
            : null;
        const euroPerKm = diffKm && rec.bedragInclBtw > 0 ? rec.bedragInclBtw / diffKm : null;
        if (lPer100 !== null && lPer100 > 1 && lPer100 < 50) validConsumptions.push(lPer100);
        return {
          record: rec,
          geredenKm: diffKm,
          literPer100Km: lPer100,
          euroPerKm,
          afwijkend: false,
        };
      });

      const avg =
        validConsumptions.length > 0
          ? validConsumptions.reduce((s, n) => s + n, 0) / validConsumptions.length
          : null;

      for (const entry of temp) {
        const vehicle = db.vehicles.find((v) => v.id === entry.record.vehicleId);
        const baseline = avg ?? vehicle?.rdwVerbruik ?? null;
        if (entry.literPer100Km !== null && baseline !== null && baseline > 0) {
          if (entry.literPer100Km > baseline * 1.2) {
            entry.afwijkend = true;
          }
        }
        result.set(entry.record.id, entry);
      }
    }
    return result;
  }, [fuelLogs, db.vehicles]);

  const visibleEntries = useMemo(() => {
    return [...fuelLogs]
      .filter((f) => vehicleFilter === 'alle' || f.vehicleId === vehicleFilter)
      .sort((a, b) => b.datum.localeCompare(a.datum) || b.kilometerstand - a.kilometerstand)
      .map((f) => enrichedEntries.get(f.id)!)
      .filter(Boolean);
  }, [fuelLogs, vehicleFilter, enrichedEntries]);

  const totals = useMemo(() => {
    const totalLiters = visibleEntries.reduce((s, e) => s + e.record.liters, 0);
    const totalExcl = visibleEntries.reduce((s, e) => s + e.record.bedragExclBtw, 0);
    const totalIncl = visibleEntries.reduce((s, e) => s + e.record.bedragInclBtw, 0);
    const validL = visibleEntries.filter((e) => e.literPer100Km !== null);
    const avgL =
      validL.length > 0
        ? validL.reduce((s, e) => s + (e.literPer100Km || 0), 0) / validL.length
        : null;
    const validEur = visibleEntries.filter((e) => e.euroPerKm !== null);
    const avgEur =
      validEur.length > 0
        ? validEur.reduce((s, e) => s + (e.euroPerKm || 0), 0) / validEur.length
        : null;
    const alerts = visibleEntries.filter((e) => e.afwijkend).length;
    return { totalLiters, totalExcl, totalIncl, avgL, avgEur, alerts };
  }, [visibleEntries]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const vehicle = db.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) return;
    const km = Number(kilometerstand);
    const ltr = Number(String(liters).replace(',', '.'));
    const excl = Number(String(bedragExclBtw).replace(',', '.'));
    if (!Number.isFinite(km) || km <= 0 || !Number.isFinite(ltr) || ltr <= 0) return;

    const incl = Math.round(excl * (1 + btwPercentage / 100) * 100) / 100;
    const newRec: FuelRecord = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `fuel-${Date.now()}`,
      vehicleId: vehicle.id,
      kenteken: vehicle.kenteken,
      datum,
      kilometerstand: Math.round(km),
      liters: Math.round(ltr * 100) / 100,
      bedragExclBtw: Math.round(excl * 100) / 100,
      btwPercentage,
      bedragInclBtw: incl,
      tankpasNummer: tankpasNummer.trim(),
      station: station.trim(),
      volgetankt,
      opmerking: opmerking.trim(),
      createdAt: new Date().toISOString(),
    };
    onAddFuel(newRec);
    setKilometerstand('');
    setLiters('');
    setBedragExclBtw('');
    setOpmerking('');
    setShowForm(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Brandstof & Tankpasregistratie
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Houd tankbeurten bij per bus met automatische berekening van l/100 km, kosten per km en afwijkend-verbruik waarschuwingen.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#162C49]"
        >
          <Plus className="h-3.5 w-3.5" />
          Tankbeurt toevoegen
        </button>
      </div>

      {/* KPI rij */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Totaal getankt</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totals.totalLiters.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} L
          </div>
          <div className="mt-1 text-xs text-slate-500">{visibleEntries.length} tankbeurten</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Brandstofkosten incl. BTW</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatEuro(totals.totalIncl)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Excl. BTW: {formatEuro(totals.totalExcl)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Gem. verbruik / km-prijs</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totals.avgL !== null ? `${totals.avgL.toFixed(1)} L/100km` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {totals.avgEur !== null ? `${formatEuro(totals.avgEur)} per km` : 'Min. 2 volle tankbeurten per bus'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Afwijkend verbruik</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totals.alerts}
          </div>
          <div className="mt-1 text-xs text-slate-500">&gt;20% boven gemiddelde/RDW</div>
        </div>
      </div>

      {/* Formulier */}
      {showForm && (
        <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Nieuwe tankbeurt registreren</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Kenteken</label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {[...db.vehicles]
                  .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.kenteken} — {v.merk}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Datum</label>
              <input
                type="date"
                value={datum}
                onChange={(e) => setDatum(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Kilometerstand</label>
              <input
                type="number"
                min={0}
                value={kilometerstand}
                onChange={(e) => setKilometerstand(e.target.value)}
                placeholder="Bijv. 142500"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Aantal liters</label>
              <input
                type="number"
                step="0.01"
                min={0.1}
                value={liters}
                onChange={(e) => setLiters(e.target.value)}
                placeholder="Bijv. 62.50"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Bedrag excl. BTW (€)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={bedragExclBtw}
                onChange={(e) => setBedragExclBtw(e.target.value)}
                placeholder="Bijv. 98.40"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">BTW-tarief</label>
              <select
                value={btwPercentage}
                onChange={(e) => setBtwPercentage(Number(e.target.value) as 0 | 9 | 21)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
              >
                <option value={21}>21% BTW</option>
                <option value={9}>9% BTW</option>
                <option value={0}>0% / Buitenland</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Tankpasnummer</label>
              <input
                type="text"
                value={tankpasNummer}
                onChange={(e) => setTankpasNummer(e.target.value)}
                placeholder="Bijv. TP-041"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Tankstation</label>
              <input
                type="text"
                value={station}
                onChange={(e) => setStation(e.target.value)}
                placeholder="Bijv. Shell / TinQ"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={volgetankt}
                onChange={(e) => setVolgetankt(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#1E3A5F]"
              />
              Volledig volgetankt (nodig voor nauwkeurig l/100 km verbruik)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Annuleren
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#162C49]"
              >
                Tankbeurt opslaan
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={vehicleFilter}
          onChange={(e) => setVehicleFilter(e.target.value)}
          className="w-full sm:w-auto min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:text-xs font-medium text-slate-700"
        >
          <option value="alle">Alle bussen ({db.vehicles.length})</option>
          {[...db.vehicles]
            .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
            .map((v) => (
              <option key={v.id} value={v.id}>
                {v.kenteken} — {v.merk}
              </option>
            ))}
        </select>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <Fuel className="mx-auto h-7 w-7 text-slate-300" />
          <p className="mt-2 text-sm font-medium text-slate-700">Nog geen tankbeurten vastgelegd</p>
          <p className="mt-1 text-xs text-slate-500">
            Voeg de eerste tankbeurt toe om automatisch verbruik (l/100 km) en kosten per kilometer bij te houden.
          </p>
        </div>
      ) : (
        <>
          {/* Mobiele kaartweergave */}
          <div className="space-y-3 md:hidden">
            {visibleEntries.map((entry) => (
              <div
                key={entry.record.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <button type="button" onClick={() => onSelectVehicle(entry.record.vehicleId)}>
                      <LicensePlate kenteken={entry.record.kenteken} size="sm" />
                    </button>
                    <div className="font-mono text-xs text-slate-500 tabular-nums">
                      {formatDateNl(entry.record.datum)}
                      {entry.record.station ? ` · ${entry.record.station}` : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {formatEuro(entry.record.bedragInclBtw)}
                    </div>
                    <div className="font-mono text-xs text-slate-500 tabular-nums">
                      {entry.record.liters.toFixed(2)} L
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-500">Km-stand</div>
                    <div className="font-mono text-xs font-semibold text-slate-900">
                      {formatKm(entry.record.kilometerstand)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Verbruik</div>
                    <div
                      className={`inline-flex items-center justify-center gap-0.5 font-mono text-xs font-semibold ${
                        entry.afwijkend ? 'text-red-700' : 'text-slate-900'
                      }`}
                    >
                      {entry.afwijkend && <AlertTriangle className="h-3 w-3" />}
                      {entry.literPer100Km !== null ? `${entry.literPer100Km.toFixed(1)} L` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">€/km</div>
                    <div className="font-mono text-xs font-semibold text-slate-900">
                      {entry.euroPerKm !== null ? formatEuro(entry.euroPerKm) : '—'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="truncate">
                    {entry.record.tankpasNummer ? `Pas: ${entry.record.tankpasNummer}` : 'Geen tankpasnummer'}
                    {entry.geredenKm !== null ? ` · +${entry.geredenKm} km` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteFuel(entry.record.id)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    aria-label="Verwijderen"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Wis
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop tabel */}
          <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                    <th className="px-4 py-3 font-semibold">Datum</th>
                    <th className="px-3 py-3 font-semibold">Kenteken</th>
                    <th className="px-3 py-3 text-right font-semibold">Km-stand</th>
                    <th className="px-3 py-3 text-right font-semibold">Gereden</th>
                    <th className="px-3 py-3 text-right font-semibold">Liters</th>
                    <th className="px-3 py-3 text-right font-semibold">Verbruik</th>
                    <th className="px-3 py-3 text-right font-semibold">€/km</th>
                    <th className="px-3 py-3 text-right font-semibold">Incl. BTW</th>
                    <th className="px-3 py-3 font-semibold">Tankpas / Station</th>
                    <th className="px-4 py-3 text-right font-semibold">Actie</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 tabular-nums">
                  {visibleEntries.map((entry) => (
                    <tr key={entry.record.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                        {formatDateNl(entry.record.datum)}
                      </td>
                      <td className="px-3 py-2.5">
                        <button type="button" onClick={() => onSelectVehicle(entry.record.vehicleId)}>
                          <LicensePlate kenteken={entry.record.kenteken} size="sm" />
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-800">
                        {formatKm(entry.record.kilometerstand)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-600">
                        {entry.geredenKm !== null ? `${entry.geredenKm} km` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-800">
                        {entry.record.liters.toFixed(2)} L
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {entry.literPer100Km !== null ? (
                          <span
                            className={`inline-flex items-center gap-1 font-mono font-semibold ${
                              entry.afwijkend ? 'text-red-700' : 'text-slate-800'
                            }`}
                          >
                            {entry.afwijkend && <AlertTriangle className="h-3.5 w-3.5" />}
                            {entry.literPer100Km.toFixed(1)} L
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                        {entry.euroPerKm !== null ? formatEuro(entry.euroPerKm) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                        {formatEuro(entry.record.bedragInclBtw)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {entry.record.tankpasNummer || '—'}
                        {entry.record.station ? ` · ${entry.record.station}` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteFuel(entry.record.id)}
                          className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                          aria-label="Verwijderen"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
