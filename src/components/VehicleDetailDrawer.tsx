import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  FileDown,
  Paperclip,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChecklistKey,
  FleetDatabase,
  MaintenanceRecord,
  MaintenanceType,
  Vehicle,
} from '../types/fleet.ts';
import {
  CHECKLIST_DEFINITIONS,
  CHECKLIST_GROUP_LABELS,
  MAINTENANCE_STATUS_LABELS,
  MAINTENANCE_TYPE_LABELS,
  OWNERSHIP_LABELS,
} from '../lib/fleetData.ts';
import {
  formatDateNl,
  formatDateTimeNl,
  formatEuro,
  formatKm,
  getApkStatus,
  getChecklistProgress,
  getServiceUrgency,
  getVehicleTotalCosts,
} from '../lib/fleetUtils.ts';
import { exportMileageFormsPdf, exportVehicleHistoryPdf } from '../lib/exportUtils.ts';
import { LicensePlate } from './LicensePlate.tsx';
import { ApkBadge } from './ApkBadge.tsx';

type DrawerTab = 'apk_beurten' | 'historie' | 'checklist' | 'gegevens';

interface VehicleDetailDrawerProps {
  vehicle: Vehicle;
  db: FleetDatabase;
  onClose: () => void;
  onRefreshRdw: (vehicleId: string, forceApk?: boolean) => Promise<void>;
  onToggleChecklist: (vehicleId: string, key: ChecklistKey, checked: boolean) => Promise<void>;
  onUpdateVehicle: (vehicleId: string, patch: Partial<Vehicle>) => Promise<void>;
  onAddMaintenance: (vehicleId: string, defaultType?: MaintenanceType) => void;
  onEditMaintenance: (record: MaintenanceRecord) => void;
  onDeleteMaintenance: (recordId: string) => Promise<void>;
  onDeleteVehicle: (vehicleId: string) => Promise<void>;
  onShowQr: (vehicle: Vehicle) => void;
}

export function VehicleDetailDrawer({
  vehicle,
  db,
  onClose,
  onRefreshRdw,
  onToggleChecklist,
  onUpdateVehicle,
  onAddMaintenance,
  onEditMaintenance,
  onDeleteMaintenance,
  onDeleteVehicle,
  onShowQr,
}: VehicleDetailDrawerProps) {
  const showDriver = db.settings.chauffeurKoppelingActief !== false;
  const [tab, setTab] = useState<DrawerTab>('apk_beurten');
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [chauffeur, setChauffeur] = useState(vehicle.chauffeur);
  const [afdeling, setAfdeling] = useState(vehicle.afdeling);
  const [eigendomType, setEigendomType] = useState(vehicle.eigendomType);
  const [kilometerstand, setKilometerstand] = useState(
    vehicle.kilometerstand !== null ? String(vehicle.kilometerstand) : '',
  );
  const [opmerkingen, setOpmerkingen] = useState(vehicle.opmerkingen);
  const [bandenType, setBandenType] = useState(vehicle.banden.type);
  const [bandenMaat, setBandenMaat] = useState(vehicle.banden.maat);
  const [profielVoor, setProfielVoor] = useState(
    vehicle.banden.profielVoorMm !== null ? String(vehicle.banden.profielVoorMm) : '',
  );
  const [profielAchter, setProfielAchter] = useState(
    vehicle.banden.profielAchterMm !== null ? String(vehicle.banden.profielAchterMm) : '',
  );

  const [apkVervaldatum, setApkVervaldatum] = useState(vehicle.apkVervaldatum || '');
  const [apkHandmatig, setApkHandmatig] = useState(vehicle.apkHandmatig);
  const [apkOpmerking, setApkOpmerking] = useState(vehicle.apkOpmerking);
  const [kleinLaatsteDatum, setKleinLaatsteDatum] = useState(vehicle.kleineBeurt.laatsteDatum || '');
  const [kleinLaatsteKm, setKleinLaatsteKm] = useState(
    vehicle.kleineBeurt.laatsteKm !== null ? String(vehicle.kleineBeurt.laatsteKm) : '',
  );
  const [kleinVolgendeDatum, setKleinVolgendeDatum] = useState(vehicle.kleineBeurt.volgendeDatum || '');
  const [kleinVolgendeKm, setKleinVolgendeKm] = useState(
    vehicle.kleineBeurt.volgendeKm !== null ? String(vehicle.kleineBeurt.volgendeKm) : '',
  );
  const [kleinOpmerking, setKleinOpmerking] = useState(vehicle.kleineBeurt.opmerking || '');

  const [grootLaatsteDatum, setGrootLaatsteDatum] = useState(vehicle.groteBeurt.laatsteDatum || '');
  const [grootLaatsteKm, setGrootLaatsteKm] = useState(
    vehicle.groteBeurt.laatsteKm !== null ? String(vehicle.groteBeurt.laatsteKm) : '',
  );
  const [grootVolgendeDatum, setGrootVolgendeDatum] = useState(vehicle.groteBeurt.volgendeDatum || '');
  const [grootVolgendeKm, setGrootVolgendeKm] = useState(
    vehicle.groteBeurt.volgendeKm !== null ? String(vehicle.groteBeurt.volgendeKm) : '',
  );
  const [grootOpmerking, setGrootOpmerking] = useState(vehicle.groteBeurt.opmerking || '');

  const [riemLaatsteDatum, setRiemLaatsteDatum] = useState(vehicle.distributieriem.laatsteDatum || '');
  const [riemVolgendeKm, setRiemVolgendeKm] = useState(
    vehicle.distributieriem.volgendeKm !== null ? String(vehicle.distributieriem.volgendeKm) : '',
  );
  const [riemOpmerking, setRiemOpmerking] = useState(vehicle.distributieriem.opmerking || '');

  useEffect(() => {
    setChauffeur(vehicle.chauffeur);
    setAfdeling(vehicle.afdeling);
    setEigendomType(vehicle.eigendomType);
    setKilometerstand(vehicle.kilometerstand !== null ? String(vehicle.kilometerstand) : '');
    setOpmerkingen(vehicle.opmerkingen);
    setBandenType(vehicle.banden.type);
    setBandenMaat(vehicle.banden.maat);
    setProfielVoor(vehicle.banden.profielVoorMm !== null ? String(vehicle.banden.profielVoorMm) : '');
    setProfielAchter(vehicle.banden.profielAchterMm !== null ? String(vehicle.banden.profielAchterMm) : '');
    setApkVervaldatum(vehicle.apkVervaldatum || '');
    setApkHandmatig(vehicle.apkHandmatig);
    setApkOpmerking(vehicle.apkOpmerking);
    setKleinLaatsteDatum(vehicle.kleineBeurt.laatsteDatum || '');
    setKleinLaatsteKm(vehicle.kleineBeurt.laatsteKm !== null ? String(vehicle.kleineBeurt.laatsteKm) : '');
    setKleinVolgendeDatum(vehicle.kleineBeurt.volgendeDatum || '');
    setKleinVolgendeKm(vehicle.kleineBeurt.volgendeKm !== null ? String(vehicle.kleineBeurt.volgendeKm) : '');
    setKleinOpmerking(vehicle.kleineBeurt.opmerking || '');
    setGrootLaatsteDatum(vehicle.groteBeurt.laatsteDatum || '');
    setGrootLaatsteKm(vehicle.groteBeurt.laatsteKm !== null ? String(vehicle.groteBeurt.laatsteKm) : '');
    setGrootVolgendeDatum(vehicle.groteBeurt.volgendeDatum || '');
    setGrootVolgendeKm(vehicle.groteBeurt.volgendeKm !== null ? String(vehicle.groteBeurt.volgendeKm) : '');
    setGrootOpmerking(vehicle.groteBeurt.opmerking || '');
    setRiemLaatsteDatum(vehicle.distributieriem.laatsteDatum || '');
    setRiemVolgendeKm(vehicle.distributieriem.volgendeKm !== null ? String(vehicle.distributieriem.volgendeKm) : '');
    setRiemOpmerking(vehicle.distributieriem.opmerking || '');
  }, [vehicle]);

  const apkStatus = getApkStatus(vehicle.apkVervaldatum, db.settings);
  const progress = getChecklistProgress(vehicle);
  const costs = getVehicleTotalCosts(vehicle.id, db.maintenanceLogs);
  const logs = db.maintenanceLogs
    .filter((l) => l.vehicleId === vehicle.id)
    .sort((a, b) => b.datum.localeCompare(a.datum) || b.createdAt.localeCompare(a.createdAt));

  const openRecalls = (vehicle.terugroepacties || []).filter((r) => r.openstaand);
  const smallServiceUrgency = getServiceUrgency(
    vehicle.kilometerstand,
    vehicle.kleineBeurt.volgendeDatum,
    vehicle.kleineBeurt.volgendeKm,
  );
  const bigServiceUrgency = getServiceUrgency(
    vehicle.kilometerstand,
    vehicle.groteBeurt.volgendeDatum,
    vehicle.groteBeurt.volgendeKm,
  );

  function showSaved() {
    setSavedNotice('Opgeslagen');
    setTimeout(() => setSavedNotice(''), 2200);
  }

  async function handleSyncRdw(forceApk = false) {
    setSyncing(true);
    try {
      await onRefreshRdw(vehicle.id, forceApk);
    } finally {
      setSyncing(false);
    }
  }

  async function handleSaveDetails() {
    setSaving(true);
    try {
      await onUpdateVehicle(vehicle.id, {
        chauffeur,
        afdeling,
        eigendomType,
        kilometerstand: kilometerstand.trim() === '' ? null : Number(kilometerstand),
        opmerkingen,
        banden: {
          ...vehicle.banden,
          type: bandenType,
          maat: bandenMaat,
          profielVoorMm: profielVoor.trim() === '' ? null : Number(profielVoor),
          profielAchterMm: profielAchter.trim() === '' ? null : Number(profielAchter),
        },
      });
      showSaved();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveServiceAndApk() {
    setSaving(true);
    try {
      await onUpdateVehicle(vehicle.id, {
        apkVervaldatum: apkVervaldatum || null,
        apkHandmatig,
        apkOpmerking,
        kleineBeurt: {
          laatsteDatum: kleinLaatsteDatum || null,
          laatsteKm: kleinLaatsteKm.trim() === '' ? null : Number(kleinLaatsteKm),
          volgendeDatum: kleinVolgendeDatum || null,
          volgendeKm: kleinVolgendeKm.trim() === '' ? null : Number(kleinVolgendeKm),
          opmerking: kleinOpmerking,
        },
        groteBeurt: {
          laatsteDatum: grootLaatsteDatum || null,
          laatsteKm: grootLaatsteKm.trim() === '' ? null : Number(grootLaatsteKm),
          volgendeDatum: grootVolgendeDatum || null,
          volgendeKm: grootVolgendeKm.trim() === '' ? null : Number(grootVolgendeKm),
          opmerking: grootOpmerking,
        },
        distributieriem: {
          ...vehicle.distributieriem,
          laatsteDatum: riemLaatsteDatum || null,
          volgendeKm: riemVolgendeKm.trim() === '' ? null : Number(riemVolgendeKm),
          opmerking: riemOpmerking,
        },
      });
      showSaved();
    } finally {
      setSaving(false);
    }
  }

  const checklistGroups: Array<'wassen' | 'formulieren' | 'technisch' | 'veiligheid'> = [
    'wassen',
    'formulieren',
    'technisch',
    'veiligheid',
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Details van ${vehicle.kenteken}`}
      >
        {/* Kop */}
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <LicensePlate kenteken={vehicle.kenteken} size="lg" />
                <ApkBadge status={apkStatus} />
                {savedNotice && (
                  <span className="text-xs font-medium text-emerald-700">{savedNotice}</span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                {vehicle.merk}
                {vehicle.handelsbenaming ? ` ${vehicle.handelsbenaming}` : ''}
                {vehicle.brandstof ? ` · ${vehicle.brandstof}` : ''}
                {vehicle.emissieklasse ? ` · ${vehicle.emissieklasse}` : ''}
                {vehicle.bouwjaar ? ` · ${vehicle.bouwjaar.slice(0, 4)}` : ''}
                {showDriver && vehicle.chauffeur ? ` · ${vehicle.chauffeur}` : ''}
              </p>
              {openRecalls.length > 0 && (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {openRecalls.length} openstaande RDW terugroepactie(s)
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
              aria-label="Sluiten"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onAddMaintenance(vehicle.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3 py-2 text-xs font-medium text-white hover:bg-[#162C49] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Onderhoud loggen
            </button>
            <button
              type="button"
              onClick={() => handleSyncRdw(false)}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              RDW
            </button>
            <button
              type="button"
              onClick={() => onShowQr(vehicle)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <QrCode className="h-3.5 w-3.5" />
              QR-sticker
            </button>
            <button
              type="button"
              onClick={() => exportMileageFormsPdf([vehicle], db.settings.bedrijfsnaam)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5" />
              Km-form. PDF
            </button>
            <button
              type="button"
              onClick={() => exportVehicleHistoryPdf(vehicle, db)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5" />
              Dossier PDF
            </button>
          </div>

          <div className="mt-3 flex items-center gap-1 overflow-x-auto">
            {[
              { id: 'apk_beurten', label: 'APK & Beurten' },
              { id: 'historie', label: `Historie (${logs.length})` },
              { id: 'checklist', label: `Checklist (${progress.done}/${progress.total})` },
              { id: 'gegevens', label: 'RDW & Banden' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as DrawerTab)}
                className={`border-b-2 px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'border-[#1E3A5F] text-[#1E3A5F]'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Inhoud */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'apk_beurten' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-xs text-slate-500">APK vervaldatum</div>
                  <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                    {formatDateNl(vehicle.apkVervaldatum)}
                  </div>
                  <div className="mt-1">
                    <ApkBadge status={apkStatus} compact />
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-xs text-slate-500">Volgende kleine beurt</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {smallServiceUrgency.text}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Laatst: {formatDateNl(vehicle.kleineBeurt.laatsteDatum)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-xs text-slate-500">Volgende grote beurt</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {bigServiceUrgency.text}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Laatst: {formatDateNl(vehicle.groteBeurt.laatsteDatum)}
                  </div>
                </div>
              </div>

              <section className="space-y-3 border-t border-slate-200 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">APK-keuring</h3>
                  <button
                    type="button"
                    onClick={() => onAddMaintenance(vehicle.id, 'apk_keuring')}
                    className="text-xs font-medium text-[#1E3A5F] hover:underline"
                  >
                    + APK-keuring loggen
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      APK vervaldatum
                    </label>
                    <input
                      type="date"
                      value={apkVervaldatum}
                      onChange={(e) => {
                        setApkVervaldatum(e.target.value);
                        setApkHandmatig(true);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                      <span>{apkHandmatig ? 'Handmatig' : 'Live RDW'}</span>
                      {apkHandmatig && (
                        <button
                          type="button"
                          onClick={() => handleSyncRdw(true)}
                          className="text-[#1E3A5F] hover:underline"
                        >
                          Reset naar RDW
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      APK-opmerking / adviespunt
                    </label>
                    <input
                      type="text"
                      value={apkOpmerking}
                      onChange={(e) => setApkOpmerking(e.target.value)}
                      placeholder="Bijv. Remblokken aandachtspunt"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </section>

              <section className="space-y-3 border-t border-slate-200 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">Kleine beurt</h3>
                  <button
                    type="button"
                    onClick={() => onAddMaintenance(vehicle.id, 'kleine_beurt')}
                    className="text-xs font-medium text-[#1E3A5F] hover:underline"
                  >
                    + Kleine beurt loggen
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Laatste datum</label>
                    <input type="date" value={kleinLaatsteDatum} onChange={(e) => setKleinLaatsteDatum(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Laatste km-stand</label>
                    <input type="number" min={0} value={kleinLaatsteKm} onChange={(e) => setKleinLaatsteKm(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Volgende datum</label>
                    <input type="date" value={kleinVolgendeDatum} onChange={(e) => setKleinVolgendeDatum(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Volgende km-stand</label>
                    <input type="number" min={0} value={kleinVolgendeKm} onChange={(e) => setKleinVolgendeKm(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                </div>
                <input type="text" value={kleinOpmerking} onChange={(e) => setKleinOpmerking(e.target.value)} placeholder="Opmerking..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </section>

              <section className="space-y-3 border-t border-slate-200 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">Grote beurt</h3>
                  <button
                    type="button"
                    onClick={() => onAddMaintenance(vehicle.id, 'grote_beurt')}
                    className="text-xs font-medium text-[#1E3A5F] hover:underline"
                  >
                    + Grote beurt loggen
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Laatste datum</label>
                    <input type="date" value={grootLaatsteDatum} onChange={(e) => setGrootLaatsteDatum(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Laatste km-stand</label>
                    <input type="number" min={0} value={grootLaatsteKm} onChange={(e) => setGrootLaatsteKm(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Volgende datum</label>
                    <input type="date" value={grootVolgendeDatum} onChange={(e) => setGrootVolgendeDatum(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Volgende km-stand</label>
                    <input type="number" min={0} value={grootVolgendeKm} onChange={(e) => setGrootVolgendeKm(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                </div>
                <input type="text" value={grootOpmerking} onChange={(e) => setGrootOpmerking(e.target.value)} placeholder="Opmerking..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </section>

              <section className="space-y-3 border-t border-slate-200 pt-5">
                <h3 className="text-sm font-semibold text-slate-900">Distributieriem</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Laatst vervangen</label>
                    <input type="date" value={riemLaatsteDatum} onChange={(e) => setRiemLaatsteDatum(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Volgende bij (km)</label>
                    <input type="number" min={0} value={riemVolgendeKm} onChange={(e) => setRiemVolgendeKm(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                </div>
                <input type="text" value={riemOpmerking} onChange={(e) => setRiemOpmerking(e.target.value)} placeholder="Opmerking..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </section>

              <div className="hidden sm:flex justify-end border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={handleSaveServiceAndApk}
                  disabled={saving}
                  className="rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49] disabled:opacity-60"
                >
                  {saving ? 'Opslaan...' : 'APK & beurten opslaan'}
                </button>
              </div>
            </div>
          )}

          {tab === 'historie' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Onderhoudshistorie ({logs.length})</h3>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Excl. BTW: {formatEuro(costs.exclBtw)} · Incl. BTW: {formatEuro(costs.inclBtw)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAddMaintenance(vehicle.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#162C49]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nieuwe regel
                </button>
              </div>

              {logs.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    Nog geen onderhoudshistorie voor {vehicle.kenteken}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Voeg een beurt, APK-keuring, wasbeurt of factuur toe.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                  {logs.map((record) => (
                    <div key={record.id} className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-slate-700 tabular-nums">
                              {formatDateNl(record.datum)}
                            </span>
                            <span>·</span>
                            <span className="font-medium text-slate-700">
                              {MAINTENANCE_TYPE_LABELS[record.type]}
                            </span>
                            <span>·</span>
                            <span>{MAINTENANCE_STATUS_LABELS[record.status]}</span>
                            {record.kilometerstand !== null && (
                              <>
                                <span>·</span>
                                <span className="tabular-nums">{formatKm(record.kilometerstand)}</span>
                              </>
                            )}
                          </div>
                          <div className="text-sm font-semibold text-slate-900">{record.titel}</div>
                          {record.omschrijving && (
                            <p className="text-xs text-slate-600 leading-relaxed">{record.omschrijving}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-slate-500 tabular-nums">
                            {record.uitvoerder && <span>Uitvoerder: {record.uitvoerder}</span>}
                            {record.factuurnummer && <span>Factuur: {record.factuurnummer}</span>}
                            <span className="font-medium text-slate-700">
                              {formatEuro(record.kostenInclBtw)} incl. BTW ({record.btwPercentage}%)
                            </span>
                          </div>
                          {record.bijlagen && record.bijlagen.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-2">
                              {record.bijlagen.map((att) => (
                                <a
                                  key={att.id}
                                  href={att.dataUrl}
                                  download={att.naam}
                                  className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-[#1E3A5F] hover:bg-slate-100"
                                >
                                  <Paperclip className="h-3 w-3" />
                                  {att.naam}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button type="button" onClick={() => onEditMaintenance(record)} className="rounded-md p-2 text-slate-500 hover:bg-slate-100" aria-label="Bewerken">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => onDeleteMaintenance(record.id)} className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700" aria-label="Verwijderen">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'checklist' && (
            <div className="space-y-6">
              {/* Datum laatste wasbeurt (handmatig instelbaar + automatisch bij afvinken) */}
              <section className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">Datum laatste wasbeurt</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Buitenkant gewassen op
                    </label>
                    <input
                      type="date"
                      value={vehicle.checklist.wasBuitenkant?.updatedAt?.slice(0, 10) || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        void onUpdateVehicle(vehicle.id, {
                          checklist: {
                            ...vehicle.checklist,
                            wasBuitenkant: {
                              ...vehicle.checklist.wasBuitenkant,
                              checked: Boolean(val),
                              updatedAt: val ? `${val}T12:00:00.000Z` : null,
                            },
                          },
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Binnenkant gewassen op
                    </label>
                    <input
                      type="date"
                      value={vehicle.checklist.wasBinnenkant?.updatedAt?.slice(0, 10) || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        void onUpdateVehicle(vehicle.id, {
                          checklist: {
                            ...vehicle.checklist,
                            wasBinnenkant: {
                              ...vehicle.checklist.wasBinnenkant,
                              checked: Boolean(val),
                              updatedAt: val ? `${val}T12:00:00.000Z` : null,
                            },
                          },
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>
              </section>

              {checklistGroups.map((group) => {
                const items = CHECKLIST_DEFINITIONS.filter((d) => d.group === group);
                return (
                  <section key={group} className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-500">
                      {CHECKLIST_GROUP_LABELS[group]}
                    </h3>
                    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                      {items.map((def) => {
                        const state = vehicle.checklist[def.key];
                        const isChecked = Boolean(state?.checked);
                        return (
                          <button
                            key={def.key}
                            type="button"
                            onClick={() => onToggleChecklist(vehicle.id, def.key, !isChecked)}
                            className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left hover:bg-slate-50"
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={`flex h-6 w-6 items-center justify-center rounded border shrink-0 ${
                                  isChecked
                                    ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {isChecked && <Check className="h-4 w-4" strokeWidth={2.5} />}
                              </span>
                              <span className={`text-sm ${isChecked ? 'font-medium text-slate-900' : 'text-slate-700'}`}>
                                {def.label}
                              </span>
                            </div>
                            <span className="hidden sm:inline text-xs text-slate-400 tabular-nums shrink-0">
                              {isChecked && state?.updatedAt ? formatDateTimeNl(state.updatedAt) : 'Niet gedaan'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {tab === 'gegevens' && (
            <div className="space-y-6">
              {/* RDW live specificaties + emissieklasse */}
              <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">RDW, Milieuzone & Emissie</h3>
                  <span className="text-xs text-slate-500">
                    {vehicle.rdwLaatstBijgewerkt
                      ? formatDateTimeNl(vehicle.rdwLaatstBijgewerkt)
                      : 'Nog niet opgehaald'}
                  </span>
                </div>
                {vehicle.rdwFoutmelding && (
                  <p className="mt-2 text-xs text-amber-700">{vehicle.rdwFoutmelding}</p>
                )}
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs sm:grid-cols-3">
                  <div><dt className="text-slate-500">Merk</dt><dd className="mt-0.5 font-medium text-slate-900">{vehicle.merk || '—'}</dd></div>
                  <div><dt className="text-slate-500">Handelsbenaming</dt><dd className="mt-0.5 font-medium text-slate-900">{vehicle.handelsbenaming || '—'}</dd></div>
                  <div><dt className="text-slate-500">Brandstof</dt><dd className="mt-0.5 font-medium text-slate-900">{vehicle.brandstof || '—'}</dd></div>
                  <div><dt className="text-slate-500">Emissieklasse</dt><dd className="mt-0.5 font-semibold text-slate-900">{vehicle.emissieklasse || '—'}</dd></div>
                  <div><dt className="text-slate-500">Uitlaatniveau</dt><dd className="mt-0.5 font-medium text-slate-900">{vehicle.uitlaatemissieniveau || '—'}</dd></div>
                  <div><dt className="text-slate-500">CO₂ / Verbruik</dt><dd className="mt-0.5 font-medium text-slate-900 tabular-nums">{vehicle.co2Uitstoot ? `${vehicle.co2Uitstoot} g/km` : '—'}{vehicle.rdwVerbruik ? ` · ${vehicle.rdwVerbruik} L/100km` : ''}</dd></div>
                  <div><dt className="text-slate-500">Eerste toelating</dt><dd className="mt-0.5 font-medium text-slate-900 tabular-nums">{formatDateNl(vehicle.bouwjaar)}</dd></div>
                  <div><dt className="text-slate-500">Massa rijklaar</dt><dd className="mt-0.5 font-medium text-slate-900 tabular-nums">{vehicle.massaRijklaar ? `${vehicle.massaRijklaar} kg` : '—'}</dd></div>
                  <div><dt className="text-slate-500">Laadvermogen</dt><dd className="mt-0.5 font-medium text-slate-900 tabular-nums">{vehicle.laadvermogen ? `${vehicle.laadvermogen} kg` : '—'}</dd></div>
                </dl>
              </section>

              {/* Terugroepacties */}
              <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  RDW Terugroepacties ({(vehicle.terugroepacties || []).length})
                </h3>
                {(vehicle.terugroepacties || []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Geen geregistreerde terugroepacties bekend voor dit kenteken.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {(vehicle.terugroepacties || []).map((r) => (
                      <div key={r.referentiecode} className="flex items-center justify-between py-2 gap-3">
                        <span className="font-mono font-semibold text-slate-800">{r.referentiecode}</span>
                        <span className={r.openstaand ? 'font-semibold text-red-700' : 'text-emerald-700'}>
                          {r.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Beheer */}
              <section className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">Kilometerstand & eigendom</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {showDriver && (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600">Vaste chauffeur (optioneel)</label>
                        <input type="text" value={chauffeur} onChange={(e) => setChauffeur(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-600">Route / Afdeling (optioneel)</label>
                        <input type="text" value={afdeling} onChange={(e) => setAfdeling(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                      </div>
                    </>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Huidige kilometerstand</label>
                    <input type="number" min={0} value={kilometerstand} onChange={(e) => setKilometerstand(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Eigendom / Lease</label>
                    <select value={eigendomType} onChange={(e) => setEigendomType(e.target.value as Vehicle['eigendomType'])} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                      {Object.entries(OWNERSHIP_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>{label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              <section className="space-y-4 border-t border-slate-200 pt-5">
                <h3 className="text-sm font-semibold text-slate-900">Banden & profiel</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Type banden</label>
                    <select value={bandenType} onChange={(e) => setBandenType(e.target.value as Vehicle['banden']['type'])} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                      <option value="">Onbekend</option>
                      <option value="zomer">Zomerbanden</option>
                      <option value="winter">Winterbanden</option>
                      <option value="all_season">All-season banden</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Bandenmaat</label>
                    <input type="text" value={bandenMaat} onChange={(e) => setBandenMaat(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Profiel voor (mm)</label>
                    <input type="number" step="0.1" min={0} max={15} value={profielVoor} onChange={(e) => setProfielVoor(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Profiel achter (mm)</label>
                    <input type="number" step="0.1" min={0} max={15} value={profielAchter} onChange={(e) => setProfielAchter(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
                  </div>
                </div>
              </section>

              <section className="border-t border-slate-200 pt-5">
                <label className="mb-1 block text-xs font-medium text-slate-600">Opmerkingen</label>
                <textarea value={opmerkingen} onChange={(e) => setOpmerkingen(e.target.value)} rows={3} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </section>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                {!confirmDelete ? (
                  <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:underline">
                    <Trash2 className="h-3.5 w-3.5" />
                    Bus verwijderen
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-red-700">Zeker weten?</span>
                    <button type="button" onClick={() => onDeleteVehicle(vehicle.id)} className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white">Ja, verwijder</button>
                    <button type="button" onClick={() => setConfirmDelete(false)} className="text-xs text-slate-600 hover:underline">Annuleer</button>
                  </div>
                )}
                <button type="button" onClick={handleSaveDetails} disabled={saving} className="hidden sm:inline-flex rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49] disabled:opacity-60">
                  {saving ? 'Opslaan...' : 'Gegevens opslaan'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Vaste mobiele opslaan-balk onderin de lade */}
        {(tab === 'apk_beurten' || tab === 'gegevens') && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:hidden">
            <button
              type="button"
              onClick={tab === 'apk_beurten' ? handleSaveServiceAndApk : handleSaveDetails}
              disabled={saving}
              className="w-full min-h-[46px] rounded-lg bg-[#1E3A5F] text-sm font-semibold text-white hover:bg-[#162C49] disabled:opacity-60"
            >
              {saving
                ? 'Opslaan...'
                : tab === 'apk_beurten'
                  ? 'APK & beurten opslaan'
                  : 'Gegevens opslaan'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
