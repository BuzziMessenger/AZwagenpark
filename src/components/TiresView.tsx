import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Disc3 } from 'lucide-react';
import type { Vehicle } from '../types/fleet.ts';
import { TIRE_TYPE_LABELS } from '../lib/fleetData.ts';
import { formatDateNl, getDaysUntilDate } from '../lib/fleetUtils.ts';
import { LicensePlate } from './LicensePlate.tsx';

interface TiresViewProps {
  vehicles: Vehicle[];
  warningMm: number;
  onUpdateVehicle: (vehicleId: string, patch: Partial<Vehicle>) => Promise<void>;
  onSelectVehicle: (vehicleId: string) => void;
}

export function TiresView({
  vehicles,
  warningMm,
  onUpdateVehicle,
  onSelectVehicle,
}: TiresViewProps) {
  const [filter, setFilter] = useState<'alle' | 'laag_profiel' | 'wissel' | 'tweede_set'>('alle');
  const [editingId, setEditingId] = useState<string | null>(null);

  const [editType, setEditType] = useState<Vehicle['banden']['type']>('');
  const [editMaat, setEditMaat] = useState('');
  const [editVoor, setEditVoor] = useState('');
  const [editAchter, setEditAchter] = useState('');
  const [editLaatstGewisseld, setEditLaatstGewisseld] = useState('');
  const [editTweedeAanwezig, setEditTweedeAanwezig] = useState(false);
  const [editTweedeType, setEditTweedeType] = useState<Vehicle['banden']['type']>('');
  const [editLocatie, setEditLocatie] = useState('');
  const [editVolgendeWissel, setEditVolgendeWissel] = useState('');

  function startEdit(v: Vehicle) {
    setEditingId(v.id);
    setEditType(v.banden.type || '');
    setEditMaat(v.banden.maat || '');
    setEditVoor(v.banden.profielVoorMm !== null ? String(v.banden.profielVoorMm) : '');
    setEditAchter(v.banden.profielAchterMm !== null ? String(v.banden.profielAchterMm) : '');
    setEditLaatstGewisseld(v.banden.laatstGewisseld || '');
    setEditTweedeAanwezig(Boolean(v.banden.tweedeSetAanwezig));
    setEditTweedeType(v.banden.tweedeSetType || '');
    setEditLocatie(v.banden.tweedeSetLocatie || v.banden.opslagLocatie || '');
    setEditVolgendeWissel(v.banden.volgendeWisselDatum || '');
  }

  async function saveEdit(v: Vehicle) {
    await onUpdateVehicle(v.id, {
      banden: {
        ...v.banden,
        type: editType,
        maat: editMaat.trim(),
        profielVoorMm: editVoor.trim() === '' ? null : Number(editVoor),
        profielAchterMm: editAchter.trim() === '' ? null : Number(editAchter),
        laatstGewisseld: editLaatstGewisseld || null,
        tweedeSetAanwezig: editTweedeAanwezig,
        tweedeSetType: editTweedeType,
        tweedeSetLocatie: editLocatie.trim(),
        opslagLocatie: editLocatie.trim(),
        volgendeWisselDatum: editVolgendeWissel || null,
      },
    });
    setEditingId(null);
  }

  const stats = useMemo(() => {
    let lowProfile = 0;
    let swapSoon = 0;
    let secondSets = 0;
    for (const v of vehicles) {
      const pVoor = v.banden.profielVoorMm;
      const pAchter = v.banden.profielAchterMm;
      if ((pVoor !== null && pVoor < warningMm) || (pAchter !== null && pAchter < warningMm)) {
        lowProfile += 1;
      }
      const d = getDaysUntilDate(v.banden.volgendeWisselDatum);
      if (d !== null && d <= 30) swapSoon += 1;
      if (v.banden.tweedeSetAanwezig) secondSets += 1;
    }
    return { lowProfile, swapSoon, secondSets };
  }, [vehicles, warningMm]);

  const filtered = useMemo(() => {
    return [...vehicles]
      .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
      .filter((v) => {
        if (filter === 'laag_profiel') {
          return (
            (v.banden.profielVoorMm !== null && v.banden.profielVoorMm < warningMm) ||
            (v.banden.profielAchterMm !== null && v.banden.profielAchterMm < warningMm)
          );
        }
        if (filter === 'wissel') {
          const d = getDaysUntilDate(v.banden.volgendeWisselDatum);
          return d !== null && d <= 30;
        }
        if (filter === 'tweede_set') {
          return Boolean(v.banden.tweedeSetAanwezig);
        }
        return true;
      });
  }, [vehicles, filter, warningMm]);

  const currentMonth = new Date().getMonth() + 1;
  const seasonTip =
    currentMonth >= 10 || currentMonth <= 2
      ? 'Seizoensadvies: Controleer of alle bussen op winter- of all-season banden staan.'
      : currentMonth >= 3 && currentMonth <= 4
        ? 'Seizoensadvies: Plan de zomerbandenwissel in voor alle bussen met winterset in opslag.'
        : 'Seizoensadvies: Controleer regelmatig bandenspanning en profieldiepte (APK-grens: 1,6 mm).';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Bandenhotel & Seizoenswissel
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">{seasonTip}</p>
      </div>

      {/* KPI rij */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            Laag profiel (&lt; {warningMm.toFixed(1)} mm)
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.lowProfile}
          </div>
          <div className="mt-1 text-xs text-slate-500">Wettelijke APK-afkeurgrens is 1,6 mm</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Wissel binnen 30 dagen</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.swapSoon}
          </div>
          <div className="mt-1 text-xs text-slate-500">Op basis van geplande wisseldatum</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Sets in opslag (bandenhotel)</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.secondSets}
          </div>
          <div className="mt-1 text-xs text-slate-500">Inclusief reknummer / opslaglocatie</div>
        </div>
      </div>

      {/* Filtertabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-full sm:w-fit">
        {[
          { id: 'alle', label: `Alle (${vehicles.length})` },
          { id: 'laag_profiel', label: `Laag profiel (${stats.lowProfile})` },
          { id: 'wissel', label: `Wissel (${stats.swapSoon})` },
          { id: 'tweede_set', label: `Opslag (${stats.secondSets})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id as typeof filter)}
            className={`flex-1 sm:flex-initial min-h-[38px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              filter === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Mobiele kaartweergave */}
      <div className="space-y-3 md:hidden">
        {filtered.map((v) => {
          const isEditing = editingId === v.id;
          const lowFront = v.banden.profielVoorMm !== null && v.banden.profielVoorMm < warningMm;
          const lowRear = v.banden.profielAchterMm !== null && v.banden.profielAchterMm < warningMm;
          const hasWarning = lowFront || lowRear;

          if (isEditing) {
            return (
              <div key={v.id} className="rounded-xl border border-[#1E3A5F]/40 bg-white p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <LicensePlate kenteken={v.kenteken} size="md" />
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="min-h-[36px] px-2 text-xs font-medium text-slate-600"
                  >
                    Annuleer
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Bandentype</label>
                    <select
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as Vehicle['banden']['type'])}
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">Type onbekend</option>
                      <option value="zomer">Zomerbanden</option>
                      <option value="winter">Winterbanden</option>
                      <option value="all_season">All-season banden</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Bandenmaat</label>
                    <input
                      type="text"
                      value={editMaat}
                      onChange={(e) => setEditMaat(e.target.value)}
                      placeholder="Bijv. 215/70 R15C"
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Profiel voor (mm)</label>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={15}
                        value={editVoor}
                        onChange={(e) => setEditVoor(e.target.value)}
                        placeholder="mm"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Profiel achter (mm)</label>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={15}
                        value={editAchter}
                        onChange={(e) => setEditAchter(e.target.value)}
                        placeholder="mm"
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                  <label className="flex min-h-[40px] items-center gap-2.5 rounded-lg bg-slate-50 px-3 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      checked={editTweedeAanwezig}
                      onChange={(e) => setEditTweedeAanwezig(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-[#1E3A5F]"
                    />
                    2e set in bandenhotel / opslag
                  </label>
                  {editTweedeAanwezig && (
                    <select
                      value={editTweedeType}
                      onChange={(e) => setEditTweedeType(e.target.value as Vehicle['banden']['type'])}
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">Type 2e set kiezen</option>
                      <option value="zomer">Zomerbanden</option>
                      <option value="winter">Winterbanden</option>
                      <option value="all_season">All-season banden</option>
                    </select>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Rek / opslaglocatie</label>
                    <input
                      type="text"
                      value={editLocatie}
                      onChange={(e) => setEditLocatie(e.target.value)}
                      placeholder="Bijv. Rek B-12"
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Volgende wissel</label>
                      <input
                        type="date"
                        value={editVolgendeWissel}
                        onChange={(e) => setEditVolgendeWissel(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Laatst gewisseld</label>
                      <input
                        type="date"
                        value={editLaatstGewisseld}
                        onChange={(e) => setEditLaatstGewisseld(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => saveEdit(v)}
                  className="w-full min-h-[44px] rounded-lg bg-[#1E3A5F] text-sm font-medium text-white hover:bg-[#162C49]"
                >
                  Bandengegevens opslaan
                </button>
              </div>
            );
          }

          return (
            <div key={v.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <button type="button" onClick={() => onSelectVehicle(v.id)}>
                    <LicensePlate kenteken={v.kenteken} size="md" />
                  </button>
                  <div className="text-xs font-medium text-slate-800">
                    {TIRE_TYPE_LABELS[v.banden.type] || 'Bandentype niet ingesteld'}
                    {v.banden.maat ? ` · ${v.banden.maat}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startEdit(v)}
                  className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Bewerken
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500">Profiel voor / achter</div>
                  {v.banden.profielVoorMm === null && v.banden.profielAchterMm === null ? (
                    <div className="font-medium text-slate-400">Niet gemeten</div>
                  ) : (
                    <div
                      className={`inline-flex items-center gap-1 font-mono font-semibold ${
                        hasWarning ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {hasWarning ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {v.banden.profielVoorMm ?? '—'} / {v.banden.profielAchterMm ?? '—'} mm
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Volgende wissel</div>
                  <div className="font-mono font-semibold text-slate-800">
                    {formatDateNl(v.banden.volgendeWisselDatum)}
                  </div>
                </div>
              </div>

              {v.banden.tweedeSetAanwezig && (
                <div className="text-xs text-slate-600">
                  2e set: <strong className="text-slate-800">{TIRE_TYPE_LABELS[v.banden.tweedeSetType || ''] || 'In opslag'}</strong>
                  {(v.banden.tweedeSetLocatie || v.banden.opslagLocatie) &&
                    ` · ${v.banden.tweedeSetLocatie || v.banden.opslagLocatie}`}
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500">
            <Disc3 className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            Geen bussen gevonden in dit filter.
          </div>
        )}
      </div>

      {/* Desktop tabel */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <th className="px-4 py-3 font-semibold">Kenteken</th>
                <th className="px-3 py-3 font-semibold">Huidige banden & maat</th>
                <th className="px-3 py-3 font-semibold">Profiel voor / achter</th>
                <th className="px-3 py-3 font-semibold">Opslag / 2e set</th>
                <th className="px-3 py-3 font-semibold">Volgende wissel</th>
                <th className="px-4 py-3 text-right font-semibold">Actie</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((v) => {
                const isEditing = editingId === v.id;
                const lowFront = v.banden.profielVoorMm !== null && v.banden.profielVoorMm < warningMm;
                const lowRear = v.banden.profielAchterMm !== null && v.banden.profielAchterMm < warningMm;
                const hasWarning = lowFront || lowRear;

                if (isEditing) {
                  return (
                    <tr key={v.id} className="bg-slate-50">
                      <td className="px-4 py-3 align-top">
                        <LicensePlate kenteken={v.kenteken} size="sm" />
                      </td>
                      <td className="px-3 py-3 space-y-1.5">
                        <select
                          value={editType}
                          onChange={(e) => setEditType(e.target.value as Vehicle['banden']['type'])}
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          <option value="">Type onbekend</option>
                          <option value="zomer">Zomerbanden</option>
                          <option value="winter">Winterbanden</option>
                          <option value="all_season">All-season banden</option>
                        </select>
                        <input
                          type="text"
                          value={editMaat}
                          onChange={(e) => setEditMaat(e.target.value)}
                          placeholder="Maat (215/70 R15C)"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-3 space-y-1.5">
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          max={15}
                          value={editVoor}
                          onChange={(e) => setEditVoor(e.target.value)}
                          placeholder="Voor (mm)"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                        />
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          max={15}
                          value={editAchter}
                          onChange={(e) => setEditAchter(e.target.value)}
                          placeholder="Achter (mm)"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-3 space-y-1.5">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-700">
                          <input
                            type="checkbox"
                            checked={editTweedeAanwezig}
                            onChange={(e) => setEditTweedeAanwezig(e.target.checked)}
                          />
                          2e set in opslag
                        </label>
                        {editTweedeAanwezig && (
                          <select
                            value={editTweedeType}
                            onChange={(e) => setEditTweedeType(e.target.value as Vehicle['banden']['type'])}
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">Type 2e set</option>
                            <option value="zomer">Zomerbanden</option>
                            <option value="winter">Winterbanden</option>
                            <option value="all_season">All-season banden</option>
                          </select>
                        )}
                        <input
                          type="text"
                          value={editLocatie}
                          onChange={(e) => setEditLocatie(e.target.value)}
                          placeholder="Rek / opslaglocatie"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-3 space-y-1.5">
                        <input
                          type="date"
                          value={editVolgendeWissel}
                          onChange={(e) => setEditVolgendeWissel(e.target.value)}
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                        />
                        <input
                          type="date"
                          value={editLaatstGewisseld}
                          onChange={(e) => setEditLaatstGewisseld(e.target.value)}
                          title="Laatst gewisseld"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-3 text-right align-top space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => saveEdit(v)}
                          className="rounded bg-[#1E3A5F] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#162C49]"
                        >
                          Opslaan
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-xs text-slate-600 hover:underline"
                        >
                          Annuleer
                        </button>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => onSelectVehicle(v.id)}>
                        <LicensePlate kenteken={v.kenteken} size="sm" />
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-slate-900">
                        {TIRE_TYPE_LABELS[v.banden.type] || 'Niet ingesteld'}
                      </div>
                      <div className="text-[11px] text-slate-500">{v.banden.maat || 'Geen maat'}</div>
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {v.banden.profielVoorMm === null && v.banden.profielAchterMm === null ? (
                        <span className="text-slate-400">Niet gemeten</span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1.5 font-mono font-semibold ${
                            hasWarning ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {hasWarning ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {v.banden.profielVoorMm ?? '—'} / {v.banden.profielAchterMm ?? '—'} mm
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      {v.banden.tweedeSetAanwezig ? (
                        <div>
                          <div className="font-medium">
                            {TIRE_TYPE_LABELS[v.banden.tweedeSetType || ''] || '2e set'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {v.banden.tweedeSetLocatie || v.banden.opslagLocatie || 'Locatie onbekend'}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Geen 2e set</span>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDateNl(v.banden.volgendeWisselDatum)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => startEdit(v)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Bewerken
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            <Disc3 className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            Geen bussen gevonden in dit filter.
          </div>
        )}
      </div>
    </div>
  );
}
