import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import type { ChecklistKey, Vehicle } from '../types/fleet.ts';
import { CHECKLIST_DEFINITIONS, CHECKLIST_GROUP_LABELS } from '../lib/fleetData.ts';
import { formatDateNl, getChecklistProgress } from '../lib/fleetUtils.ts';
import { LicensePlate } from './LicensePlate.tsx';

interface ChecklistViewProps {
  vehicles: Vehicle[];
  showDriver: boolean;
  onToggleChecklist: (
    vehicleId: string,
    key: ChecklistKey,
    checked: boolean,
    logToHistory?: boolean,
  ) => Promise<void>;
  onBulkChecklist: (key: ChecklistKey, checked: boolean, vehicleIds: string[]) => Promise<void>;
  onSelectVehicle: (vehicleId: string) => void;
}

type GroupFilter = 'alle' | 'wassen' | 'formulieren' | 'technisch' | 'veiligheid';

export function ChecklistView({
  vehicles,
  showDriver,
  onToggleChecklist,
  onBulkChecklist,
  onSelectVehicle,
}: ChecklistViewProps) {
  const [group, setGroup] = useState<GroupFilter>('alle');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'kenteken' | 'voortgang_asc' | 'voortgang_desc' | 'wasdatum'>('kenteken');
  const [logToHistory, setLogToHistory] = useState(true);
  const [bulkBusy, setBulkBusy] = useState<string | null>(null);

  const visibleColumns = useMemo(() => {
    if (group === 'alle') return CHECKLIST_DEFINITIONS;
    return CHECKLIST_DEFINITIONS.filter((d) => d.group === group);
  }, [group]);

  function getLatestWash(v: Vehicle): string {
    const a = v.checklist.wasBuitenkant?.updatedAt || '';
    const b = v.checklist.wasBinnenkant?.updatedAt || '';
    return a >= b ? a : b;
  }

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = vehicles.filter((v) => {
      if (!q) return true;
      return (
        v.kenteken.toLowerCase().includes(q) ||
        v.merk.toLowerCase().includes(q) ||
        (showDriver && v.chauffeur.toLowerCase().includes(q)) ||
        (showDriver && v.afdeling.toLowerCase().includes(q))
      );
    });
    return list.sort((a, b) => {
      if (sortBy === 'voortgang_asc') {
        return getChecklistProgress(a).done - getChecklistProgress(b).done || a.kenteken.localeCompare(b.kenteken, 'nl');
      }
      if (sortBy === 'voortgang_desc') {
        return getChecklistProgress(b).done - getChecklistProgress(a).done || a.kenteken.localeCompare(b.kenteken, 'nl');
      }
      if (sortBy === 'wasdatum') {
        const wa = getLatestWash(a) || '0000';
        const wb = getLatestWash(b) || '0000';
        return wa.localeCompare(wb);
      }
      return a.kenteken.localeCompare(b.kenteken, 'nl');
    });
  }, [vehicles, search, sortBy, showDriver]);

  async function handleBulk(key: ChecklistKey, checked: boolean) {
    setBulkBusy(`${key}-${checked}`);
    try {
      await onBulkChecklist(
        key,
        checked,
        filteredVehicles.map((v) => v.id),
      );
    } finally {
      setBulkBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Was & Checklist</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Vink snel af welke bussen gewassen zijn (inclusief datum laatste wasbeurt) en waar kilometerformulieren in liggen.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0">
          <input
            type="checkbox"
            checked={logToHistory}
            onChange={(e) => setLogToHistory(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 accent-[#1E3A5F]"
          />
          Aanvinken ook opslaan in historie
        </label>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'alle', label: 'Alles (13)' },
            { id: 'wassen', label: 'Wassen' },
            { id: 'formulieren', label: 'Km-form.' },
            { id: 'technisch', label: 'Technisch' },
            { id: 'veiligheid', label: 'Veiligheid' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGroup(tab.id as GroupFilter)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                group === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Zoek kenteken..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="kenteken">Sorteer: Kenteken A-Z</option>
            <option value="wasdatum">Sorteer: Langst niet gewassen</option>
            <option value="voortgang_asc">Sorteer: Minst afgevinkt</option>
            <option value="voortgang_desc">Sorteer: Meest afgevinkt</option>
          </select>
        </div>
      </div>

      {/* Snelle bulkacties */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs">
        <span className="font-semibold text-slate-700 mr-1">
          Snel ({filteredVehicles.length} bussen):
        </span>
        {(['wasBuitenkant', 'wasBinnenkant', 'kmFormulierAangemaakt', 'kmFormulierInBus'] as ChecklistKey[]).map(
          (key) => {
            const def = CHECKLIST_DEFINITIONS.find((d) => d.key === key)!;
            const allChecked =
              filteredVehicles.length > 0 && filteredVehicles.every((v) => v.checklist[key]?.checked);
            return (
              <button
                key={key}
                type="button"
                disabled={bulkBusy !== null || filteredVehicles.length === 0}
                onClick={() => handleBulk(key, !allChecked)}
                className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {allChecked ? `Reset: ${def.shortLabel}` : `Alles aan: ${def.shortLabel}`}
              </button>
            );
          },
        )}
      </div>

      {/* Mobiele kaartweergave (grote duimvriendelijke knoppen, geen horizontaal scrollen!) */}
      <div className="space-y-3 md:hidden">
        {filteredVehicles.map((v) => {
          const prog = getChecklistProgress(v);
          const washOutDate = v.checklist.wasBuitenkant?.updatedAt;
          const washInDate = v.checklist.wasBinnenkant?.updatedAt;
          return (
            <div key={v.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onSelectVehicle(v.id)}
                  className="flex flex-col items-start gap-1 text-left"
                >
                  <LicensePlate kenteken={v.kenteken} size="md" />
                  <span className="text-xs text-slate-500">
                    {v.merk}
                    {showDriver && v.chauffeur ? ` · ${v.chauffeur}` : ''}
                  </span>
                </button>
                <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                  {prog.done}/{prog.total}
                </span>
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                <span>Was buiten: {washOutDate ? formatDateNl(washOutDate) : '—'}</span>
                <span>Was binnen: {washInDate ? formatDateNl(washInDate) : '—'}</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {visibleColumns.map((col) => {
                  const isChecked = Boolean(v.checklist[col.key]?.checked);
                  return (
                    <button
                      key={col.key}
                      type="button"
                      onClick={() => onToggleChecklist(v.id, col.key, !isChecked, logToHistory)}
                      className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                        isChecked
                          ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                          : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">{col.shortLabel}</span>
                      <span className="flex h-5 w-5 items-center justify-center rounded shrink-0">
                        {isChecked && <Check className="h-4 w-4" strokeWidth={2.5} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop matrixtabel */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="sticky left-0 z-10 min-w-[200px] border-r border-slate-200 bg-slate-50 px-4 py-3 font-semibold text-slate-700">
                  Kenteken
                </th>
                <th className="px-3 py-3 font-semibold text-slate-700 whitespace-nowrap">
                  Laatste wasbeurt
                </th>
                <th className="px-3 py-3 text-center font-semibold text-slate-700 whitespace-nowrap">
                  Klaar
                </th>
                {visibleColumns.map((col) => (
                  <th
                    key={col.key}
                    title={`${CHECKLIST_GROUP_LABELS[col.group]}: ${col.label}`}
                    className="min-w-[84px] px-2 py-3 text-center font-semibold text-slate-700"
                  >
                    <span className="block leading-tight">{col.shortLabel}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredVehicles.map((v) => {
                const prog = getChecklistProgress(v);
                const latestWash = getLatestWash(v);
                return (
                  <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectVehicle(v.id)}
                        className="flex flex-col items-start gap-0.5 text-left"
                      >
                        <LicensePlate kenteken={v.kenteken} size="sm" />
                        <span className="text-[11px] text-slate-500 truncate max-w-[168px]">
                          {v.merk}
                          {showDriver && v.chauffeur ? ` · ${v.chauffeur}` : ''}
                        </span>
                      </button>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                      {latestWash ? formatDateNl(latestWash) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                      {prog.done}/{prog.total}
                    </td>
                    {visibleColumns.map((col) => {
                      const isChecked = Boolean(v.checklist[col.key]?.checked);
                      return (
                        <td key={col.key} className="px-2 py-2.5 text-center">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isChecked}
                            title={
                              v.checklist[col.key]?.updatedAt
                                ? `Laatst: ${formatDateNl(v.checklist[col.key].updatedAt)}`
                                : col.label
                            }
                            aria-label={`${v.kenteken}: ${col.label}`}
                            onClick={() => onToggleChecklist(v.id, col.key, !isChecked, logToHistory)}
                            className={`mx-auto flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                              isChecked
                                ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                                : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50'
                            }`}
                          >
                            {isChecked && <Check className="h-4 w-4" strokeWidth={2.5} />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filteredVehicles.length === 0 && (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            Geen bussen gevonden voor "{search}".
          </div>
        )}
      </div>
    </div>
  );
}
