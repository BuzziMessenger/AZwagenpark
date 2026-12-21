import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarClock,
  Check,
  CheckSquare,
  ClipboardList,
  Disc3,
  Download,
  FileDown,
  Fuel,
  LayoutDashboard,
  Menu,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  ChecklistKey,
  DamageReport,
  DamageStatus,
  FleetDatabase,
  FleetSettings,
  FuelRecord,
  MaintenanceRecord,
  MaintenanceType,
  Vehicle,
} from './types/fleet.ts';
import { MAINTENANCE_TYPE_LABELS } from './lib/fleetData.ts';
import {
  applyMaintenanceToVehicle,
  buildChecklistHistoryLog,
  fetchRdwVehicleLive,
  isBackendConnected,
  loadInitialDatabase,
  persistDatabase,
  subscribeRealtime,
} from './lib/fleetStore.ts';
import {
  formatDateNl,
  formatEuro,
  formatKm,
  getApkStatus,
  getChecklistProgress,
  getServiceUrgency,
} from './lib/fleetUtils.ts';
import {
  exportApkPlanningPdf,
  exportBelastingdienstExcel,
  exportMileageFormsPdf,
  exportQrStickersPdf,
} from './lib/exportUtils.ts';
import { LicensePlate } from './components/LicensePlate.tsx';
import { ApkBadge } from './components/ApkBadge.tsx';
import { VehicleDetailDrawer } from './components/VehicleDetailDrawer.tsx';
import { MaintenanceModal } from './components/MaintenanceModal.tsx';
import { AddVehicleModal } from './components/AddVehicleModal.tsx';
import { ChecklistView } from './components/ChecklistView.tsx';
import { DamageCostsView } from './components/DamageCostsView.tsx';
import { ExportView } from './components/ExportView.tsx';
import { FuelView } from './components/FuelView.tsx';
import { TiresView } from './components/TiresView.tsx';
import { DriverCheckinView } from './components/DriverCheckinView.tsx';
import { QrStickerModal } from './components/QrStickerModal.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';

type SortField =
  | 'kenteken'
  | 'apk'
  | 'merk'
  | 'chauffeur'
  | 'km'
  | 'wasdatum'
  | 'checklist'
  | 'kleineBeurt'
  | 'groteBeurt';

type SortDir = 'asc' | 'desc';

type FleetFilter =
  | 'alle'
  | 'apk_waarschuwing'
  | 'niet_gewassen'
  | 'geen_km_formulier'
  | 'beurt_nodig'
  | 'terugroepactie';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overzicht', label: 'Overzicht', icon: LayoutDashboard },
  { id: 'wagenpark', label: 'Wagenpark', icon: Truck },
  { id: 'checklist', label: 'Was & Checklist', icon: CheckSquare },
  { id: 'apk_beurten', label: 'APK & Beurten', icon: CalendarClock },
  { id: 'kilometerformulieren', label: 'Kilometerformulieren', icon: ClipboardList },
  { id: 'brandstof', label: 'Brandstof', icon: Fuel },
  { id: 'banden', label: 'Bandenhotel', icon: Disc3 },
  { id: 'schade_kosten', label: 'Schade & Kosten', icon: Wrench },
  { id: 'incheck', label: 'QR / Incheck', icon: QrCode },
  { id: 'export', label: 'Export & Back-up', icon: Download },
];

function getLatestWashIso(v: Vehicle): string | null {
  const a = v.checklist.wasBuitenkant?.updatedAt || '';
  const b = v.checklist.wasBinnenkant?.updatedAt || '';
  const latest = a >= b ? a : b;
  return latest || null;
}

export default function App() {
  const [db, setDb] = useState<FleetDatabase | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overzicht');
  const [checkinVehicleId, setCheckinVehicleId] = useState<string | undefined>(undefined);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');

  const [syncingRdw, setSyncingRdw] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ completed: number; total: number; kenteken: string } | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' | 'ok' } | null>(null);
  const autoSyncedRef = useRef(false);
  const dbRef = useRef<FleetDatabase | null>(null);

  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('alle');
  const [fleetFilter, setFleetFilter] = useState<FleetFilter>('alle');
  const [sortField, setSortField] = useState<SortField>('apk');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [qrModalVehicle, setQrModalVehicle] = useState<Vehicle | null>(null);
  const [maintenanceModalState, setMaintenanceModalState] = useState<{
    open: boolean;
    vehicleId?: string;
    defaultType?: MaintenanceType;
    editing?: MaintenanceRecord | null;
  }>({ open: false });
  const [showAddVehicle, setShowAddVehicle] = useState(false);

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const showToast = useCallback((text: string, tone: 'info' | 'error' | 'ok' = 'ok') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  const commitDb = useCallback((updater: (prev: FleetDatabase) => FleetDatabase) => {
    setDb((prev) => {
      if (!prev) return prev;
      const next = persistDatabase(updater(prev));
      dbRef.current = next;
      return next;
    });
  }, []);

  // Hash-routing voor QR-code stickers (#/incheck/V001SR)
  useEffect(() => {
    const parseHash = () => {
      const hash = window.location.hash;
      const match = hash.match(/^#\/incheck\/([A-Za-z0-9]+)/);
      if (match) {
        setCheckinVehicleId(match[1].toUpperCase());
        setActiveTab('incheck');
      }
    };
    parseHash();
    window.addEventListener('hashchange', parseHash);
    return () => window.removeEventListener('hashchange', parseHash);
  }, []);

  // Initieel laden + realtime multi-tab sync + optionele Express SSE
  useEffect(() => {
    let source: EventSource | null = null;
    loadInitialDatabase().then((loaded) => {
      setDb(loaded);
      dbRef.current = loaded;
      setLoading(false);

      if (!autoSyncedRef.current) {
        const needsSync = loaded.vehicles.filter(
          (v) => v.rdwStatus === 'niet_opgehaald' || (v.rdwStatus === 'gesynchroniseerd' && !v.emissieklasse),
        );
        if (needsSync.length > 0) {
          autoSyncedRef.current = true;
          void runRdwSync(loaded, true);
        }
      }

      if (isBackendConnected()) {
        source = new EventSource('/api/events');
        source.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data) as { type: string };
            if (msg.type === 'fleet_update') {
              void loadInitialDatabase().then((fresh) => {
                if (!dbRef.current || fresh.lastModified > dbRef.current.lastModified) {
                  setDb(fresh);
                  dbRef.current = fresh;
                }
              });
            }
          } catch {
            // Negeer heartbeat
          }
        };
      }
    });

    const unsubLocal = subscribeRealtime((fresh) => {
      if (!dbRef.current || fresh.lastModified > dbRef.current.lastModified) {
        setDb(fresh);
        dbRef.current = fresh;
      }
    });

    return () => {
      unsubLocal();
      source?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runRdwSync(baseDb?: FleetDatabase, onlyNeeded = false) {
    const current = baseDb || dbRef.current;
    if (!current || syncingRdw) return;
    const targets = onlyNeeded
      ? current.vehicles.filter(
          (v) => v.rdwStatus === 'niet_opgehaald' || (v.rdwStatus === 'gesynchroniseerd' && !v.emissieklasse),
        )
      : [...current.vehicles];
    if (targets.length === 0) return;

    setSyncingRdw(true);
    setSyncProgress({ completed: 0, total: targets.length, kenteken: '' });

    let completed = 0;
    let syncedCount = 0;
    let failedCount = 0;
    const batchSize = 5;

    try {
      for (let i = 0; i < targets.length; i += batchSize) {
        const batch = targets.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map(async (v) => {
            const updated = await fetchRdwVehicleLive(v, false);
            completed += 1;
            if (updated.rdwStatus === 'gesynchroniseerd') syncedCount += 1;
            else failedCount += 1;
            setSyncProgress({ completed, total: targets.length, kenteken: updated.kenteken });
            return updated;
          }),
        );
        const map = new Map(results.map((r) => [r.id, r]));
        commitDb((prev) => ({
          ...prev,
          vehicles: prev.vehicles.map((v) => map.get(v.id) || v),
        }));
      }
      showToast(
        `RDW bijgewerkt: ${syncedCount} van ${targets.length} bussen gesynchroniseerd (APK, emissie & terugroepacties).`,
        failedCount > 0 ? 'info' : 'ok',
      );
    } finally {
      setSyncingRdw(false);
      setSyncProgress(null);
    }
  }

  async function handleRefreshSingleRdw(vehicleId: string, forceApk = false) {
    const v = dbRef.current?.vehicles.find((x) => x.id === vehicleId);
    if (!v) return;
    const updated = await fetchRdwVehicleLive(v, forceApk);
    commitDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((x) => (x.id === vehicleId ? updated : x)),
    }));
    showToast(
      updated.rdwStatus === 'gesynchroniseerd'
        ? `RDW-gegevens voor ${updated.kenteken} bijgewerkt.`
        : updated.rdwFoutmelding || `Geen RDW-resultaat voor ${updated.kenteken}.`,
      updated.rdwStatus === 'gesynchroniseerd' ? 'ok' : 'error',
    );
  }

  async function handleToggleChecklist(
    vehicleId: string,
    key: ChecklistKey,
    checked: boolean,
    logToHistory = false,
  ) {
    const now = new Date().toISOString();
    commitDb((prev) => {
      const target = prev.vehicles.find((v) => v.id === vehicleId);
      const nextVehicles = prev.vehicles.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              checklist: {
                ...v.checklist,
                [key]: { ...v.checklist[key], checked, updatedAt: checked ? now : null },
              },
              updatedAt: now,
            }
          : v,
      );
      const nextLogs =
        checked && logToHistory && target
          ? [buildChecklistHistoryLog(target, key), ...prev.maintenanceLogs]
          : prev.maintenanceLogs;
      return { ...prev, vehicles: nextVehicles, maintenanceLogs: nextLogs };
    });
  }

  async function handleBulkChecklist(key: ChecklistKey, checked: boolean, vehicleIds: string[]) {
    const set = new Set(vehicleIds);
    const now = new Date().toISOString();
    commitDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) =>
        set.has(v.id)
          ? {
              ...v,
              checklist: {
                ...v.checklist,
                [key]: { ...v.checklist[key], checked, updatedAt: checked ? now : null },
              },
              updatedAt: now,
            }
          : v,
      ),
    }));
    showToast(`${vehicleIds.length} bussen bijgewerkt.`);
  }

  async function handleUpdateVehicle(vehicleId: string, patch: Partial<Vehicle>) {
    commitDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) =>
        v.id === vehicleId ? { ...v, ...patch, updatedAt: new Date().toISOString() } : v,
      ),
    }));
  }

  function handleAddVehicle(vehicle: Vehicle) {
    commitDb((prev) => ({
      ...prev,
      vehicles: [...prev.vehicles, vehicle],
    }));
    showToast(`Bedrijfsbus ${vehicle.kenteken} toegevoegd.`);
  }

  async function handleDeleteVehicle(vehicleId: string) {
    commitDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.filter((v) => v.id !== vehicleId),
    }));
    setSelectedVehicleId(null);
    showToast('Bedrijfsbus verwijderd.');
  }

  function handleSaveMaintenance(
    record: MaintenanceRecord,
    extra: { nieuweApkDatum?: string; volgendeDatum?: string; volgendeKm?: number },
    isEdit: boolean,
  ) {
    commitDb((prev) => {
      const nextLogs = isEdit
        ? prev.maintenanceLogs.map((l) => (l.id === record.id ? record : l))
        : [record, ...prev.maintenanceLogs];
      const nextVehicles = prev.vehicles.map((v) =>
        v.id === record.vehicleId
          ? applyMaintenanceToVehicle(v, record, prev.settings, extra)
          : v,
      );
      return { ...prev, maintenanceLogs: nextLogs, vehicles: nextVehicles };
    });
    showToast(isEdit ? 'Onderhoudsregel bijgewerkt.' : 'Onderhoud opgeslagen in historie.');
  }

  async function handleDeleteMaintenance(recordId: string) {
    commitDb((prev) => ({
      ...prev,
      maintenanceLogs: prev.maintenanceLogs.filter((l) => l.id !== recordId),
    }));
    showToast('Onderhoudsregel verwijderd.');
  }

  function handleAddDamage(report: DamageReport) {
    commitDb((prev) => ({ ...prev, damageReports: [report, ...prev.damageReports] }));
    showToast(`Schademelding voor ${report.kenteken} opgeslagen.`);
  }

  function handleUpdateDamageStatus(id: string, status: DamageStatus) {
    commitDb((prev) => ({
      ...prev,
      damageReports: prev.damageReports.map((d) =>
        d.id === id ? { ...d, status, updatedAt: new Date().toISOString() } : d,
      ),
    }));
  }

  function handleDeleteDamage(id: string) {
    commitDb((prev) => ({
      ...prev,
      damageReports: prev.damageReports.filter((d) => d.id !== id),
    }));
    showToast('Schademelding verwijderd.');
  }

  function handleAddFuel(record: FuelRecord) {
    commitDb((prev) => ({
      ...prev,
      fuelLogs: [record, ...(prev.fuelLogs || [])],
      vehicles: prev.vehicles.map((v) =>
        v.id === record.vehicleId && (v.kilometerstand === null || record.kilometerstand > v.kilometerstand)
          ? { ...v, kilometerstand: record.kilometerstand, kilometerstandDatum: record.datum }
          : v,
      ),
    }));
    showToast(`Tankbeurt voor ${record.kenteken} opgeslagen.`);
  }

  function handleDeleteFuel(id: string) {
    commitDb((prev) => ({
      ...prev,
      fuelLogs: (prev.fuelLogs || []).filter((f) => f.id !== id),
    }));
    showToast('Tankbeurt verwijderd.');
  }

  async function handleUpdateSettings(patch: Partial<FleetSettings>) {
    commitDb((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }

  function handleRestoreBackup(restored: FleetDatabase) {
    const saved = persistDatabase(restored);
    setDb(saved);
    dbRef.current = saved;
    showToast(`Back-up hersteld (${saved.vehicles.length} bussen).`);
  }

  function toggleSort(field: SortField) {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir('asc');
    }
  }

  const showDriver = db?.settings.chauffeurKoppelingActief !== false;
  const tireWarnMm = db?.settings.bandenProfielWaarschuwingMm ?? 2.0;

  const stats = useMemo(() => {
    if (!db) return null;
    const total = db.vehicles.length;
    let apkVerlopen = 0;
    let apkKritiek = 0;
    let apkWaarschuwing = 0;
    let apkInfo = 0;
    let washedOut = 0;
    let washedIn = 0;
    let kmFormMade = 0;
    let kmFormInBus = 0;
    let serviceDue = 0;
    let openRecallsCount = 0;
    let lowTireCount = 0;
    const brandCounts = new Map<string, number>();
    const apkAlerts: Array<{ vehicle: Vehicle; status: ReturnType<typeof getApkStatus> }> = [];

    for (const v of db.vehicles) {
      const apk = getApkStatus(v.apkVervaldatum, db.settings);
      if (apk.urgency === 'verlopen') apkVerlopen += 1;
      else if (apk.urgency === 'kritiek') apkKritiek += 1;
      else if (apk.urgency === 'waarschuwing') apkWaarschuwing += 1;
      else if (apk.urgency === 'info') apkInfo += 1;
      if (apk.urgency !== 'geldig' && apk.urgency !== 'onbekend') {
        apkAlerts.push({ vehicle: v, status: apk });
      }
      if (v.checklist.wasBuitenkant?.checked) washedOut += 1;
      if (v.checklist.wasBinnenkant?.checked) washedIn += 1;
      if (v.checklist.kmFormulierAangemaakt?.checked) kmFormMade += 1;
      if (v.checklist.kmFormulierInBus?.checked) kmFormInBus += 1;

      const s1 = getServiceUrgency(v.kilometerstand, v.kleineBeurt.volgendeDatum, v.kleineBeurt.volgendeKm);
      const s2 = getServiceUrgency(v.kilometerstand, v.groteBeurt.volgendeDatum, v.groteBeurt.volgendeKm);
      if (s1.level === 'verlopen' || s1.level === 'binnenkort' || s2.level === 'verlopen' || s2.level === 'binnenkort') {
        serviceDue += 1;
      }
      if ((v.terugroepacties || []).some((r) => r.openstaand)) openRecallsCount += 1;
      if (
        (v.banden.profielVoorMm !== null && v.banden.profielVoorMm < tireWarnMm) ||
        (v.banden.profielAchterMm !== null && v.banden.profielAchterMm < tireWarnMm)
      ) {
        lowTireCount += 1;
      }

      const brand = v.merk || 'Onbekend';
      brandCounts.set(brand, (brandCounts.get(brand) || 0) + 1);
    }

    apkAlerts.sort((a, b) => (a.status.dagenResterend ?? 9999) - (b.status.dagenResterend ?? 9999));

    const totalCostIncl = db.maintenanceLogs.reduce((s, l) => s + l.kostenInclBtw, 0);
    const fuelCostIncl = (db.fuelLogs || []).reduce((s, l) => s + l.bedragInclBtw, 0);
    const openDamages = db.damageReports.filter((d) => d.status !== 'hersteld').length;

    return {
      total,
      apkVerlopen,
      apkKritiek,
      apkWaarschuwing,
      apkInfo,
      apkUrgentTotal: apkVerlopen + apkKritiek + apkWaarschuwing,
      apkAlerts,
      washedOut,
      washedIn,
      kmFormMade,
      kmFormInBus,
      serviceDue,
      openRecallsCount,
      lowTireCount,
      totalCostIncl,
      fuelCostIncl,
      openDamages,
      brands: Array.from(brandCounts.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [db, tireWarnMm]);

  const brandOptions = useMemo(() => {
    if (!db) return [];
    return [...new Set(db.vehicles.map((v) => v.merk).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'nl'),
    );
  }, [db]);

  const sortedVehicles = useMemo(() => {
    if (!db) return [];
    const q = search.trim().toLowerCase();

    const filtered = db.vehicles.filter((v) => {
      if (brandFilter !== 'alle' && v.merk !== brandFilter) return false;
      if (fleetFilter === 'apk_waarschuwing') {
        const u = getApkStatus(v.apkVervaldatum, db.settings).urgency;
        if (u === 'geldig' || u === 'onbekend') return false;
      } else if (fleetFilter === 'niet_gewassen') {
        if (v.checklist.wasBuitenkant?.checked && v.checklist.wasBinnenkant?.checked) return false;
      } else if (fleetFilter === 'geen_km_formulier') {
        if (v.checklist.kmFormulierInBus?.checked) return false;
      } else if (fleetFilter === 'beurt_nodig') {
        const s1 = getServiceUrgency(v.kilometerstand, v.kleineBeurt.volgendeDatum, v.kleineBeurt.volgendeKm);
        const s2 = getServiceUrgency(v.kilometerstand, v.groteBeurt.volgendeDatum, v.groteBeurt.volgendeKm);
        if (s1.level !== 'verlopen' && s1.level !== 'binnenkort' && s2.level !== 'verlopen' && s2.level !== 'binnenkort') {
          return false;
        }
      } else if (fleetFilter === 'terugroepactie') {
        if (!(v.terugroepacties || []).some((r) => r.openstaand)) return false;
      }

      if (!q) return true;
      return (
        v.kenteken.toLowerCase().includes(q) ||
        v.merk.toLowerCase().includes(q) ||
        v.handelsbenaming.toLowerCase().includes(q) ||
        (showDriver && v.chauffeur.toLowerCase().includes(q)) ||
        (showDriver && v.afdeling.toLowerCase().includes(q))
      );
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return filtered.sort((a, b) => {
      if (sortField === 'kenteken') return a.kenteken.localeCompare(b.kenteken, 'nl') * mult;
      if (sortField === 'merk') return `${a.merk} ${a.handelsbenaming}`.localeCompare(`${b.merk} ${b.handelsbenaming}`, 'nl') * mult;
      if (sortField === 'chauffeur') return (a.chauffeur || 'zzz').localeCompare(b.chauffeur || 'zzz', 'nl') * mult;
      if (sortField === 'km') return ((a.kilometerstand ?? -1) - (b.kilometerstand ?? -1)) * mult;
      if (sortField === 'wasdatum') {
        const aw = getLatestWashIso(a) || '0000';
        const bw = getLatestWashIso(b) || '0000';
        return aw.localeCompare(bw) * mult;
      }
      if (sortField === 'checklist') return (getChecklistProgress(a).done - getChecklistProgress(b).done) * mult;
      if (sortField === 'kleineBeurt') return (a.kleineBeurt.volgendeDatum || '9999').localeCompare(b.kleineBeurt.volgendeDatum || '9999') * mult;
      if (sortField === 'groteBeurt') return (a.groteBeurt.volgendeDatum || '9999').localeCompare(b.groteBeurt.volgendeDatum || '9999') * mult;
      const aDate = a.apkVervaldatum;
      const bDate = b.apkVervaldatum;
      if (!aDate && !bDate) return a.kenteken.localeCompare(b.kenteken, 'nl');
      if (!aDate) return 1;
      if (!bDate) return -1;
      return aDate.localeCompare(bDate) * mult;
    });
  }, [db, search, brandFilter, fleetFilter, sortField, sortDir, showDriver]);

  const selectedVehicle = useMemo(
    () => db?.vehicles.find((v) => v.id === selectedVehicleId) || null,
    [db, selectedVehicleId],
  );

  function renderSortIcon(field: SortField) {
    if (sortField !== field) return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />;
    return sortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-[#1E3A5F]" /> : <ArrowDown className="h-3.5 w-3.5 text-[#1E3A5F]" />;
  }

  if (loading || !db || !stats) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="text-center">
          <RefreshCw className="mx-auto h-6 w-6 animate-spin text-[#1E3A5F]" />
          <p className="mt-3 text-sm font-medium text-slate-700">Wagenparkgegevens laden...</p>
        </div>
      </div>
    );
  }

  const cleanBase = typeof window !== 'undefined' ? window.location.href.split('#')[0] : '';

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Zijbalk */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-slate-200 bg-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('overzicht');
              setMobileMenuOpen(false);
            }}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Wagenpark Beheer
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Menu sluiten"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const countLabel =
              item.id === 'wagenpark'
                ? String(stats.total)
                : item.id === 'apk_beurten' && stats.apkUrgentTotal > 0
                  ? `${stats.apkUrgentTotal}!`
                  : '';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'bg-[#1E3A5F] text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {countLabel && (
                  <span className={`font-mono text-xs tabular-nums ${active ? 'text-white/85' : item.id === 'apk_beurten' ? 'font-semibold text-red-700' : 'text-slate-400'}`}>
                    {countLabel}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] text-xs text-slate-500 space-y-2">
          <div className="flex items-center justify-between">
            <span>Bedrijfsbussen</span>
            <span className="font-mono font-semibold text-slate-800 tabular-nums">{stats.total}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>RDW-gekoppeld</span>
            <span className="font-mono font-semibold text-slate-800 tabular-nums">
              {db.vehicles.filter((v) => v.rdwStatus === 'gesynchroniseerd').length}/{stats.total}
            </span>
          </div>
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={() => exportBelastingdienstExcel(db)}
            className="mt-1 inline-flex w-full min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" />
            Excel-export
          </button>
        </div>
      </aside>

      {/* Hoofdgebied */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 sm:h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Menu openen"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-slate-800 truncate">
              {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setQuickSearchQuery('');
                setQuickSearchOpen(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              aria-label="Snel kenteken zoeken"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Zoek kenteken</span>
            </button>
            <button
              type="button"
              onClick={() => runRdwSync(undefined, false)}
              disabled={syncingRdw}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
              aria-label="RDW synchroniseren"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingRdw ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {syncingRdw && syncProgress
                  ? `${syncProgress.completed}/${syncProgress.total}`
                  : 'RDW sync'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMaintenanceModalState({ open: true })}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#162C49] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Onderhoud loggen</span>
              <span className="sm:hidden">Loggen</span>
            </button>
          </div>
        </header>

        <OfflineIndicator />

        {syncProgress && (
          <div className="h-1 w-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-[#1E3A5F] transition-transform duration-150 origin-left"
              style={{
                transform: `scaleX(${Math.max(0.03, syncProgress.completed / Math.max(1, syncProgress.total))})`,
              }}
            />
          </div>
        )}

        {toast && (
          <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 right-4 left-4 sm:left-auto z-50 max-w-sm rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <span className={toast.tone === 'error' ? 'text-red-700' : toast.tone === 'ok' ? 'text-emerald-700' : 'text-[#1E3A5F]'}>
                {toast.text}
              </span>
              <button type="button" onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-700" aria-label="Sluiten">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 pb-main-mobile sm:p-6 lg:p-8">
          {activeTab === 'overzicht' && (
            <div className="space-y-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">Overzicht wagenpark</h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {stats.total} bedrijfsbussen · live RDW APK, emissie & terugroepacties · klaar voor GitHub Pages
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setShowAddVehicle(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Plus className="h-3.5 w-3.5" />
                    Bus toevoegen
                  </button>
                  <button
                    type="button"
                    onClick={() => exportQrStickersPdf([...db.vehicles].sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl')), cleanBase, db.settings.bedrijfsnaam)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    QR-stickers PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => exportMileageFormsPdf([...db.vehicles].sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl')), db.settings.bedrijfsnaam)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Km-formulieren PDF
                  </button>
                </div>
              </div>

              {/* KPI rij */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('apk_beurten')}
                  className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 text-left hover:border-slate-300"
                >
                  <div className="text-xs font-medium text-slate-500">APK-waarschuwingen</div>
                  <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                    {stats.apkAlerts.length}
                  </div>
                  <div className="mt-1 text-[11px] sm:text-xs text-slate-600 tabular-nums">
                    {stats.apkVerlopen} verlopen · {stats.apkKritiek} ≤{db.settings.apkWaarschuwingDagenKritiek}d
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('checklist')}
                  className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 text-left hover:border-slate-300"
                >
                  <div className="text-xs font-medium text-slate-500">Gewassen (buiten)</div>
                  <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                    {stats.washedOut}/{stats.total}
                  </div>
                  <div className="mt-1 text-[11px] sm:text-xs text-slate-600 tabular-nums">
                    Binnen: {stats.washedIn}/{stats.total}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('kilometerformulieren')}
                  className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 text-left hover:border-slate-300"
                >
                  <div className="text-xs font-medium text-slate-500">Km-formulier in bus</div>
                  <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                    {stats.kmFormInBus}/{stats.total}
                  </div>
                  <div className="mt-1 text-[11px] sm:text-xs text-slate-600 tabular-nums">
                    Gemaakt: {stats.kmFormMade}/{stats.total}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('schade_kosten')}
                  className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 text-left hover:border-slate-300"
                >
                  <div className="text-xs font-medium text-slate-500">Totale kosten incl.</div>
                  <div className="mt-1.5 font-mono text-xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                    {formatEuro(stats.totalCostIncl + stats.fuelCostIncl)}
                  </div>
                  <div className="mt-1 text-[11px] sm:text-xs text-slate-600 tabular-nums">
                    {stats.openDamages} schades · {stats.openRecallsCount} recalls
                  </div>
                </button>
              </div>

              {/* Wekelijks takenoverzicht */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <h2 className="text-sm font-semibold text-slate-900">Wekelijks takenoverzicht</h2>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  {[
                    { label: 'APK verloopt binnenkort / verlopen', count: stats.apkAlerts.length, tab: 'apk_beurten' as ActiveTab },
                    { label: 'Kleine / grote beurt nodig', count: stats.serviceDue, tab: 'apk_beurten' as ActiveTab },
                    { label: 'Nog te wassen (buiten of binnen)', count: db.vehicles.filter((v) => !v.checklist.wasBuitenkant?.checked || !v.checklist.wasBinnenkant?.checked).length, tab: 'checklist' as ActiveTab },
                    { label: 'Km-formulier ontbreekt in bus', count: stats.total - stats.kmFormInBus, tab: 'kilometerformulieren' as ActiveTab },
                    { label: `Bandenprofiel < ${tireWarnMm.toFixed(1)} mm`, count: stats.lowTireCount, tab: 'banden' as ActiveTab },
                    { label: 'Openstaande RDW terugroepacties', count: stats.openRecallsCount, tab: 'wagenpark' as ActiveTab, filter: 'terugroepactie' as FleetFilter },
                  ].map((task) => (
                    <button
                      key={task.label}
                      type="button"
                      onClick={() => {
                        if (task.filter) setFleetFilter(task.filter);
                        setActiveTab(task.tab);
                      }}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-left hover:bg-slate-100"
                    >
                      <span className="font-medium text-slate-700">{task.label}</span>
                      <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {task.count}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* APK waarschuwingen */}
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-orange-700" />
                    <h2 className="text-sm font-semibold text-slate-900">
                      APK-waarschuwingen (≤ {db.settings.apkWaarschuwingDagenInfo} dagen)
                    </h2>
                  </div>
                  <button type="button" onClick={() => setActiveTab('apk_beurten')} className="text-xs font-medium text-[#1E3A5F] hover:underline">
                    Alle bekijken
                  </button>
                </div>

                {stats.apkAlerts.length === 0 ? (
                  <div className="px-5 py-7 text-sm text-slate-600">
                    {db.vehicles.some((v) => v.apkVervaldatum)
                      ? `Geen urgente APK-keuringen binnen ${db.settings.apkWaarschuwingDagenInfo} dagen.`
                      : 'RDW APK-data wordt opgehaald...'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {stats.apkAlerts.slice(0, 10).map(({ vehicle, status }) => (
                      <div
                        key={vehicle.id}
                        onClick={() => setSelectedVehicleId(vehicle.id)}
                        className="flex flex-col gap-2 px-4 py-3 hover:bg-slate-50 cursor-pointer sm:flex-row sm:items-center sm:justify-between sm:px-5"
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          <LicensePlate kenteken={vehicle.kenteken} size="sm" />
                          <span className="text-xs font-medium text-slate-800">{vehicle.merk}</span>
                          {showDriver && vehicle.chauffeur && (
                            <span className="text-xs text-slate-500">· {vehicle.chauffeur}</span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {formatDateNl(vehicle.apkVervaldatum)}
                          </span>
                          <ApkBadge status={status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'wagenpark' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    Wagenpark ({sortedVehicles.length}/{stats.total})
                  </h1>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Sorteer op APK-datum, kenteken of laatste wasbeurt. Tik op een bus voor volledige historie en QR-code.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setShowAddVehicle(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Plus className="h-3.5 w-3.5" />
                    Bus toevoegen
                  </button>
                  <button type="button" onClick={() => exportBelastingdienstExcel(db)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Download className="h-3.5 w-3.5" />
                    Excel
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {[
                    { id: 'alle', label: `Alle (${stats.total})` },
                    { id: 'apk_waarschuwing', label: `APK (${stats.apkAlerts.length})` },
                    { id: 'niet_gewassen', label: 'Te wassen' },
                    { id: 'geen_km_formulier', label: 'Geen km-form.' },
                    { id: 'beurt_nodig', label: `Beurt (${stats.serviceDue})` },
                    { id: 'terugroepactie', label: `Recalls (${stats.openRecallsCount})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFleetFilter(f.id as FleetFilter)}
                      className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        fleetFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative flex-1 sm:w-56 sm:flex-none">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Zoek kenteken..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
                    />
                  </div>
                  <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700">
                    <option value="alle">Alle merken</option>
                    {brandOptions.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <select
                    value={sortField}
                    onChange={(e) => setSortField(e.target.value as SortField)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 md:hidden"
                  >
                    <option value="apk">Sorteer: APK-datum</option>
                    <option value="kenteken">Sorteer: Kenteken</option>
                    <option value="wasdatum">Sorteer: Laatste wasbeurt</option>
                    <option value="merk">Sorteer: Merk</option>
                  </select>
                </div>
              </div>

              {/* Mobiele kaartweergave */}
              <div className="space-y-3 md:hidden">
                {sortedVehicles.map((v) => {
                  const apk = getApkStatus(v.apkVervaldatum, db.settings);
                  const latestWash = getLatestWashIso(v);
                  const wasOut = Boolean(v.checklist.wasBuitenkant?.checked);
                  const wasIn = Boolean(v.checklist.wasBinnenkant?.checked);
                  const kmIn = Boolean(v.checklist.kmFormulierInBus?.checked);
                  const openRecalls = (v.terugroepacties || []).filter((r) => r.openstaand).length;
                  return (
                    <div
                      key={v.id}
                      onClick={() => setSelectedVehicleId(v.id)}
                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 active:bg-slate-50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <LicensePlate kenteken={v.kenteken} size="md" />
                          <div className="text-xs text-slate-600">
                            {v.merk}
                            {v.handelsbenaming ? ` ${v.handelsbenaming}` : ''}
                            {v.emissieklasse ? ` · ${v.emissieklasse}` : ''}
                          </div>
                          {showDriver && v.chauffeur && (
                            <div className="text-xs text-slate-500">{v.chauffeur}{v.afdeling ? ` · ${v.afdeling}` : ''}</div>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                            {formatDateNl(v.apkVervaldatum)}
                          </div>
                          <ApkBadge status={apk} compact />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                        <span>Laatste was: {latestWash ? formatDateNl(latestWash) : '—'}</span>
                        <span>Km: {formatKm(v.kilometerstand)}</span>
                        {openRecalls > 0 && (
                          <span className="font-semibold text-red-700">{openRecalls} open recall(s)</span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleToggleChecklist(v.id, 'wasBuitenkant', !wasOut, true)}
                          className={`flex min-h-[40px] items-center justify-center gap-1 rounded-lg border text-xs font-medium ${wasOut ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white' : 'border-slate-300 bg-slate-50 text-slate-700'}`}
                        >
                          {wasOut && <Check className="h-3.5 w-3.5" />}
                          Was bui
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleChecklist(v.id, 'wasBinnenkant', !wasIn, true)}
                          className={`flex min-h-[40px] items-center justify-center gap-1 rounded-lg border text-xs font-medium ${wasIn ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white' : 'border-slate-300 bg-slate-50 text-slate-700'}`}
                        >
                          {wasIn && <Check className="h-3.5 w-3.5" />}
                          Was bin
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleChecklist(v.id, 'kmFormulierInBus', !kmIn, true)}
                          className={`flex min-h-[40px] items-center justify-center gap-1 rounded-lg border text-xs font-medium ${kmIn ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white' : 'border-slate-300 bg-slate-50 text-slate-700'}`}
                        >
                          {kmIn && <Check className="h-3.5 w-3.5" />}
                          Km-form.
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop tabel */}
              <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                        <th className="px-4 py-3"><button type="button" onClick={() => toggleSort('kenteken')} className="inline-flex items-center gap-1 font-semibold">Kenteken {renderSortIcon('kenteken')}</button></th>
                        <th className="px-3 py-3"><button type="button" onClick={() => toggleSort('merk')} className="inline-flex items-center gap-1 font-semibold">Merk / Emissie {renderSortIcon('merk')}</button></th>
                        {showDriver && <th className="px-3 py-3"><button type="button" onClick={() => toggleSort('chauffeur')} className="inline-flex items-center gap-1 font-semibold">Chauffeur {renderSortIcon('chauffeur')}</button></th>}
                        <th className="px-3 py-3"><button type="button" onClick={() => toggleSort('apk')} className="inline-flex items-center gap-1 font-semibold">APK-datum {renderSortIcon('apk')}</button></th>
                        <th className="px-3 py-3"><button type="button" onClick={() => toggleSort('wasdatum')} className="inline-flex items-center gap-1 font-semibold whitespace-nowrap">Laatste was {renderSortIcon('wasdatum')}</button></th>
                        <th className="px-3 py-3 text-center font-semibold whitespace-nowrap">Was Bui / Bin</th>
                        <th className="px-3 py-3 text-center font-semibold whitespace-nowrap">Km-form.</th>
                        <th className="px-3 py-3"><button type="button" onClick={() => toggleSort('kleineBeurt')} className="inline-flex items-center gap-1 font-semibold whitespace-nowrap">Kleine beurt {renderSortIcon('kleineBeurt')}</button></th>
                        <th className="px-3 py-3"><button type="button" onClick={() => toggleSort('groteBeurt')} className="inline-flex items-center gap-1 font-semibold whitespace-nowrap">Grote beurt {renderSortIcon('groteBeurt')}</button></th>
                        <th className="px-3 py-3 text-right"><button type="button" onClick={() => toggleSort('checklist')} className="inline-flex items-center gap-1 font-semibold">Check {renderSortIcon('checklist')}</button></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {sortedVehicles.map((v) => {
                        const apk = getApkStatus(v.apkVervaldatum, db.settings);
                        const prog = getChecklistProgress(v);
                        const latestWash = getLatestWashIso(v);
                        const wasOut = Boolean(v.checklist.wasBuitenkant?.checked);
                        const wasIn = Boolean(v.checklist.wasBinnenkant?.checked);
                        const kmIn = Boolean(v.checklist.kmFormulierInBus?.checked);
                        const openRecalls = (v.terugroepacties || []).filter((r) => r.openstaand).length;
                        return (
                          <tr key={v.id} onClick={() => setSelectedVehicleId(v.id)} className="cursor-pointer hover:bg-slate-50/90">
                            <td className="px-4 py-2.5"><LicensePlate kenteken={v.kenteken} size="sm" /></td>
                            <td className="px-3 py-2.5">
                              <div className="font-medium text-slate-900">{v.merk}</div>
                              <div className="text-[11px] text-slate-500">
                                {v.emissieklasse || v.brandstof || '—'}
                                {openRecalls > 0 && <span className="ml-1.5 font-semibold text-red-700">· {openRecalls} recall</span>}
                              </div>
                            </td>
                            {showDriver && (
                              <td className="px-3 py-2.5">
                                <div className="text-slate-800">{v.chauffeur || '—'}</div>
                                {v.afdeling && <div className="text-[11px] text-slate-500">{v.afdeling}</div>}
                              </td>
                            )}
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <div className="font-mono font-semibold text-slate-900 tabular-nums">{formatDateNl(v.apkVervaldatum)}</div>
                              <ApkBadge status={apk} compact />
                            </td>
                            <td className="px-3 py-2.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                              {latestWash ? formatDateNl(latestWash) : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                              <div className="inline-flex items-center gap-1.5">
                                <button type="button" title="Wassen buitenkant" onClick={() => handleToggleChecklist(v.id, 'wasBuitenkant', !wasOut, true)} className={`flex h-6 w-6 items-center justify-center rounded border ${wasOut ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white' : 'border-slate-300 bg-white'}`}>
                                  {wasOut && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                                </button>
                                <button type="button" title="Wassen binnenkant" onClick={() => handleToggleChecklist(v.id, 'wasBinnenkant', !wasIn, true)} className={`flex h-6 w-6 items-center justify-center rounded border ${wasIn ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white' : 'border-slate-300 bg-white'}`}>
                                  {wasIn && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                                </button>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                              <button type="button" title="Km-formulier in bus" onClick={() => handleToggleChecklist(v.id, 'kmFormulierInBus', !kmIn, true)} className={`mx-auto flex h-6 w-6 items-center justify-center rounded border ${kmIn ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white' : 'border-slate-300 bg-white'}`}>
                                {kmIn && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                              </button>
                            </td>
                            <td className="px-3 py-2.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">{formatDateNl(v.kleineBeurt.volgendeDatum)}</td>
                            <td className="px-3 py-2.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">{formatDateNl(v.groteBeurt.volgendeDatum)}</td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">{prog.done}/{prog.total}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'checklist' && (
            <ChecklistView
              vehicles={db.vehicles}
              showDriver={showDriver}
              onToggleChecklist={handleToggleChecklist}
              onBulkChecklist={handleBulkChecklist}
              onSelectVehicle={(id) => setSelectedVehicleId(id)}
            />
          )}

          {activeTab === 'apk_beurten' && (
            <div className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">APK & Onderhoudsbeurten</h1>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Chronologisch overzicht met automatische APK-waarschuwingen, grote beurten en kleine beurten.
                  </p>
                </div>
                <button type="button" onClick={() => exportApkPlanningPdf(db)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <FileDown className="h-3.5 w-3.5" />
                  APK-lijst PDF
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-4"><div className="text-xs font-medium text-red-800">Verlopen</div><div className="mt-1 font-mono text-2xl font-bold text-red-900 tabular-nums">{stats.apkVerlopen}</div></div>
                <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-4"><div className="text-xs font-medium text-orange-800">≤ {db.settings.apkWaarschuwingDagenKritiek} d</div><div className="mt-1 font-mono text-2xl font-bold text-orange-900 tabular-nums">{stats.apkKritiek}</div></div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4"><div className="text-xs font-medium text-amber-800">≤ {db.settings.apkWaarschuwingDagenWaarschuwing} d</div><div className="mt-1 font-mono text-2xl font-bold text-amber-900 tabular-nums">{stats.apkWaarschuwing}</div></div>
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4"><div className="text-xs font-medium text-sky-800">≤ {db.settings.apkWaarschuwingDagenInfo} d</div><div className="mt-1 font-mono text-2xl font-bold text-sky-900 tabular-nums">{stats.apkInfo}</div></div>
              </div>

              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {[...db.vehicles]
                  .sort((a, b) => {
                    if (!a.apkVervaldatum && !b.apkVervaldatum) return a.kenteken.localeCompare(b.kenteken, 'nl');
                    if (!a.apkVervaldatum) return 1;
                    if (!b.apkVervaldatum) return -1;
                    return a.apkVervaldatum.localeCompare(b.apkVervaldatum);
                  })
                  .map((v) => {
                    const apk = getApkStatus(v.apkVervaldatum, db.settings);
                    const small = getServiceUrgency(v.kilometerstand, v.kleineBeurt.volgendeDatum, v.kleineBeurt.volgendeKm);
                    const big = getServiceUrgency(v.kilometerstand, v.groteBeurt.volgendeDatum, v.groteBeurt.volgendeKm);
                    return (
                      <div
                        key={v.id}
                        onClick={() => setSelectedVehicleId(v.id)}
                        className="flex flex-col gap-3 p-4 hover:bg-slate-50 cursor-pointer lg:flex-row lg:items-center lg:justify-between"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono text-sm font-bold text-slate-900 tabular-nums w-24 shrink-0">
                            {formatDateNl(v.apkVervaldatum)}
                          </span>
                          <LicensePlate kenteken={v.kenteken} size="sm" />
                          <ApkBadge status={apk} />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                          <span>Klein: {small.text}</span>
                          <span>Groot: {big.text}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button type="button" onClick={() => setMaintenanceModalState({ open: true, vehicleId: v.id, defaultType: 'kleine_beurt' })} className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">Klein</button>
                          <button type="button" onClick={() => setMaintenanceModalState({ open: true, vehicleId: v.id, defaultType: 'grote_beurt' })} className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">Groot</button>
                          <button type="button" onClick={() => setMaintenanceModalState({ open: true, vehicleId: v.id, defaultType: 'apk_keuring' })} className="rounded border border-[#1E3A5F] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E3A5F] hover:bg-slate-100">APK</button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {activeTab === 'kilometerformulieren' && (
            <div className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">Kilometerformulieren</h1>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Printbare rittenregistratie per bus en snel afvinken of het formulier gemaakt en neergelegd is.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => exportMileageFormsPdf([...db.vehicles].sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl')), db.settings.bedrijfsnaam)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A5F] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#162C49]"
                >
                  <Printer className="h-4 w-4" />
                  Alle {stats.total} formulieren PDF
                </button>
              </div>

              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {[...db.vehicles]
                  .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
                  .map((v) => {
                    const made = Boolean(v.checklist.kmFormulierAangemaakt?.checked);
                    const inBus = Boolean(v.checklist.kmFormulierInBus?.checked);
                    return (
                      <div key={v.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3">
                          <button type="button" onClick={() => setSelectedVehicleId(v.id)}>
                            <LicensePlate kenteken={v.kenteken} size="sm" />
                          </button>
                          <div className="text-xs">
                            <div className="font-medium text-slate-900">{v.merk}</div>
                            {showDriver && v.chauffeur && <div className="text-slate-500">{v.chauffeur}</div>}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleChecklist(v.id, 'kmFormulierAangemaakt', !made, true)}
                            className={`flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${made ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white' : 'border-slate-300 bg-slate-50 text-slate-700'}`}
                          >
                            {made && <Check className="h-3.5 w-3.5" />}
                            Gemaakt
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleChecklist(v.id, 'kmFormulierInBus', !inBus, true)}
                            className={`flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${inBus ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white' : 'border-slate-300 bg-slate-50 text-slate-700'}`}
                          >
                            {inBus && <Check className="h-3.5 w-3.5" />}
                            In bus
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              exportMileageFormsPdf([v], db.settings.bedrijfsnaam);
                              if (!made) void handleToggleChecklist(v.id, 'kmFormulierAangemaakt', true, false);
                            }}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <FileDown className="h-3.5 w-3.5" />
                            PDF
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {activeTab === 'brandstof' && (
            <FuelView
              db={db}
              onAddFuel={handleAddFuel}
              onDeleteFuel={handleDeleteFuel}
              onSelectVehicle={(id) => setSelectedVehicleId(id)}
            />
          )}

          {activeTab === 'banden' && (
            <TiresView
              vehicles={db.vehicles}
              warningMm={tireWarnMm}
              onUpdateVehicle={handleUpdateVehicle}
              onSelectVehicle={(id) => setSelectedVehicleId(id)}
            />
          )}

          {activeTab === 'schade_kosten' && (
            <DamageCostsView
              db={db}
              onAddDamage={handleAddDamage}
              onUpdateDamageStatus={handleUpdateDamageStatus}
              onDeleteDamage={handleDeleteDamage}
              onSelectVehicle={(id) => setSelectedVehicleId(id)}
              onAddMaintenance={() => setMaintenanceModalState({ open: true })}
            />
          )}

          {activeTab === 'incheck' && (
            <DriverCheckinView
              vehicles={db.vehicles}
              initialVehicleId={checkinVehicleId}
              onUpdateKm={(id, km) => void handleUpdateVehicle(id, { kilometerstand: km, kilometerstandDatum: new Date().toISOString().slice(0, 10) })}
              onToggleChecklist={(id, key, checked) => void handleToggleChecklist(id, key, checked, true)}
              onReportDamage={handleAddDamage}
              onShowQr={(v) => setQrModalVehicle(v)}
            />
          )}

          {activeTab === 'export' && (
            <ExportView
              db={db}
              onUpdateSettings={handleUpdateSettings}
              onRestoreBackup={handleRestoreBackup}
            />
          )}
        </main>
      </div>

      {/* Snelle kentekenzoeker overlay (vanaf elk scherm bereikbaar) */}
      {quickSearchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-3 pt-10 sm:pt-20"
          onClick={() => setQuickSearchOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2.5">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={quickSearchQuery}
                onChange={(e) => setQuickSearchQuery(e.target.value)}
                placeholder="Typ kenteken, merk of chauffeur..."
                className="flex-1 bg-transparent py-1.5 text-sm text-slate-900 outline-none placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setQuickSearchOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Sluiten"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
              {[...db.vehicles]
                .filter((v) => {
                  const q = quickSearchQuery.trim().toLowerCase().replace(/[^a-z0-9 ]/g, '');
                  if (!q) return true;
                  const hay = `${v.kenteken} ${v.kenteken.replace(/-/g, '')} ${v.merk} ${v.handelsbenaming} ${showDriver ? v.chauffeur : ''}`.toLowerCase();
                  return hay.includes(q);
                })
                .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
                .slice(0, 18)
                .map((v) => {
                  const apk = getApkStatus(v.apkVervaldatum, db.settings);
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVehicleId(v.id);
                        setQuickSearchOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 active:bg-slate-100"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <LicensePlate kenteken={v.kenteken} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-slate-900">{v.merk}</div>
                          {showDriver && v.chauffeur && (
                            <div className="truncate text-[11px] text-slate-500">{v.chauffeur}</div>
                          )}
                        </div>
                      </div>
                      <ApkBadge status={apk} compact />
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Mobiele ondernavigatie (compacte duimbediening met veilige onderruimte) */}
      <nav className="fixed inset-x-0 bottom-0 z-20 flex min-h-16 pb-safe items-center justify-around border-t border-slate-200 bg-white px-1 lg:hidden">
        {[
          { id: 'overzicht' as ActiveTab, label: 'Overzicht', icon: LayoutDashboard },
          { id: 'wagenpark' as ActiveTab, label: 'Bussen', icon: Truck },
          { id: 'checklist' as ActiveTab, label: 'Checklist', icon: CheckSquare },
          { id: 'apk_beurten' as ActiveTab, label: 'APK', icon: CalendarClock },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-1 min-h-[56px] flex-col items-center justify-center gap-1 py-1.5 text-[10px] font-semibold ${
                active ? 'text-[#1E3A5F]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-1 min-h-[56px] flex-col items-center justify-center gap-1 py-1.5 text-[10px] font-semibold text-slate-500"
        >
          <Menu className="h-5 w-5" />
          <span>Meer</span>
        </button>
      </nav>

      {/* Modals & Drawer */}
      {selectedVehicle && (
        <VehicleDetailDrawer
          vehicle={selectedVehicle}
          db={db}
          onClose={() => setSelectedVehicleId(null)}
          onRefreshRdw={handleRefreshSingleRdw}
          onToggleChecklist={(id, key, checked) => handleToggleChecklist(id, key, checked, true)}
          onUpdateVehicle={handleUpdateVehicle}
          onAddMaintenance={(vehicleId, defaultType) =>
            setMaintenanceModalState({ open: true, vehicleId, defaultType })
          }
          onEditMaintenance={(record) =>
            setMaintenanceModalState({ open: true, editing: record, vehicleId: record.vehicleId })
          }
          onDeleteMaintenance={handleDeleteMaintenance}
          onDeleteVehicle={handleDeleteVehicle}
          onShowQr={(v) => setQrModalVehicle(v)}
        />
      )}

      {qrModalVehicle && (
        <QrStickerModal
          vehicle={qrModalVehicle}
          allVehicles={db.vehicles}
          bedrijfsnaam={db.settings.bedrijfsnaam}
          onClose={() => setQrModalVehicle(null)}
        />
      )}

      {maintenanceModalState.open && (
        <MaintenanceModal
          vehicles={db.vehicles}
          defaultVehicleId={maintenanceModalState.vehicleId}
          defaultType={maintenanceModalState.defaultType}
          settings={db.settings}
          editingRecord={maintenanceModalState.editing}
          onClose={() => setMaintenanceModalState({ open: false })}
          onSave={handleSaveMaintenance}
        />
      )}

      {showAddVehicle && (
        <AddVehicleModal
          existingVehicles={db.vehicles}
          onClose={() => setShowAddVehicle(false)}
          onAdd={handleAddVehicle}
        />
      )}
    </div>
  );
}
