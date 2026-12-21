import type {
  ApkStatusInfo,
  FleetSettings,
  MaintenanceRecord,
  Vehicle,
} from '../types/fleet.ts';
import { CHECKLIST_DEFINITIONS } from './fleetData.ts';

export function getDaysUntilDate(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  const todayClean = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diffMs = target.getTime() - todayClean.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function getApkStatus(
  apkDate: string | null | undefined,
  settings: Pick<
    FleetSettings,
    'apkWaarschuwingDagenKritiek' | 'apkWaarschuwingDagenWaarschuwing' | 'apkWaarschuwingDagenInfo'
  >,
): ApkStatusInfo {
  const days = getDaysUntilDate(apkDate);
  if (days === null) {
    return {
      urgency: 'onbekend',
      dagenResterend: null,
      label: 'Onbekend',
      shortLabel: 'Onbekend',
    };
  }
  if (days < 0) {
    const abs = Math.abs(days);
    return {
      urgency: 'verlopen',
      dagenResterend: days,
      label: `APK verlopen (${abs} ${abs === 1 ? 'dag' : 'dagen'} geleden)`,
      shortLabel: `Verlopen (${abs}d)`,
    };
  }
  if (days === 0) {
    return {
      urgency: 'verlopen',
      dagenResterend: 0,
      label: 'APK verloopt vandaag',
      shortLabel: 'Vandaag',
    };
  }
  if (days <= settings.apkWaarschuwingDagenKritiek) {
    return {
      urgency: 'kritiek',
      dagenResterend: days,
      label: `Dringend — over ${days} ${days === 1 ? 'dag' : 'dagen'}`,
      shortLabel: `Over ${days}d`,
    };
  }
  if (days <= settings.apkWaarschuwingDagenWaarschuwing) {
    return {
      urgency: 'waarschuwing',
      dagenResterend: days,
      label: `Binnenkort — over ${days} dagen`,
      shortLabel: `Over ${days}d`,
    };
  }
  if (days <= settings.apkWaarschuwingDagenInfo) {
    return {
      urgency: 'info',
      dagenResterend: days,
      label: `Let op — over ${days} dagen`,
      shortLabel: `Over ${days}d`,
    };
  }
  return {
    urgency: 'geldig',
    dagenResterend: days,
    label: `Geldig (${days} dagen)`,
    shortLabel: `${days}d`,
  };
}

export function getApkBadgeClasses(urgency: ApkStatusInfo['urgency']): string {
  switch (urgency) {
    case 'verlopen':
      return 'text-red-700 bg-red-50 border-red-200';
    case 'kritiek':
      return 'text-orange-800 bg-orange-50 border-orange-200';
    case 'waarschuwing':
      return 'text-amber-800 bg-amber-50 border-amber-200';
    case 'info':
      return 'text-sky-800 bg-sky-50 border-sky-200';
    case 'geldig':
      return 'text-emerald-800 bg-emerald-50 border-emerald-200';
    default:
      return 'text-slate-600 bg-slate-100 border-slate-200';
  }
}

export function formatDateNl(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const iso = dateStr.slice(0, 10);
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  return `${String(parts[2]).padStart(2, '0')}-${String(parts[1]).padStart(2, '0')}-${parts[0]}`;
}

export function formatDateTimeNl(isoStr: string | null | undefined): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatEuro(amount: number | null | undefined): string {
  const num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(num);
}

export function formatKm(km: number | null | undefined): string {
  if (km === null || km === undefined || !Number.isFinite(km)) return '—';
  return `${new Intl.NumberFormat('nl-NL').format(km)} km`;
}

export function getChecklistProgress(vehicle: Vehicle): { done: number; total: number; percent: number } {
  const total = CHECKLIST_DEFINITIONS.length;
  let done = 0;
  for (const def of CHECKLIST_DEFINITIONS) {
    if (vehicle.checklist?.[def.key]?.checked) done += 1;
  }
  return { done, total, percent: total > 0 ? Math.round((done / total) * 100) : 0 };
}

export function getServiceUrgency(
  currentKm: number | null,
  nextDatum: string | null,
  nextKm: number | null,
): { level: 'verlopen' | 'binnenkort' | 'ok' | 'onbekend'; text: string } {
  const days = getDaysUntilDate(nextDatum);
  const kmLeft = currentKm !== null && nextKm !== null ? nextKm - currentKm : null;

  if ((days !== null && days < 0) || (kmLeft !== null && kmLeft < 0)) {
    const reasons: string[] = [];
    if (days !== null && days < 0) reasons.push(`${Math.abs(days)}d over datum`);
    if (kmLeft !== null && kmLeft < 0) reasons.push(`${new Intl.NumberFormat('nl-NL').format(Math.abs(kmLeft))} km over`);
    return { level: 'verlopen', text: reasons.join(' · ') };
  }
  if ((days !== null && days <= 30) || (kmLeft !== null && kmLeft <= 2000)) {
    const reasons: string[] = [];
    if (days !== null && days <= 30) reasons.push(`over ${days}d`);
    if (kmLeft !== null && kmLeft <= 2000) reasons.push(`nog ${new Intl.NumberFormat('nl-NL').format(kmLeft)} km`);
    return { level: 'binnenkort', text: reasons.join(' · ') };
  }
  if (days !== null || kmLeft !== null) {
    const parts: string[] = [];
    if (nextDatum) parts.push(formatDateNl(nextDatum));
    if (nextKm !== null) parts.push(formatKm(nextKm));
    return { level: 'ok', text: parts.join(' · ') };
  }
  return { level: 'onbekend', text: 'Niet gepland' };
}

export function getVehicleTotalCosts(vehicleId: string, logs: MaintenanceRecord[]): {
  exclBtw: number;
  inclBtw: number;
  count: number;
} {
  let exclBtw = 0;
  let inclBtw = 0;
  let count = 0;
  for (const log of logs) {
    if (log.vehicleId === vehicleId) {
      exclBtw += log.kostenExclBtw || 0;
      inclBtw += log.kostenInclBtw || 0;
      count += 1;
    }
  }
  return { exclBtw, inclBtw, count };
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsIso(dateStr: string, months: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1 + months, parts[2]);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
