import type {
  ChecklistKey,
  DamageReport,
  FileAttachment,
  FleetDatabase,
  FleetSettings,
  FuelRecord,
  MaintenanceRecord,
  MaintenanceType,
  RdwRecall,
  Vehicle,
} from '../types/fleet.ts';
import { CHECKLIST_DEFINITIONS, INITIAL_VEHICLES, createEmptyChecklist } from './fleetData.ts';
import { addMonthsIso } from './fleetUtils.ts';

const STORAGE_KEY = 'wagenpark_beheer_db_v1';
const CHANNEL_NAME = 'wagenpark_beheer_realtime';

let broadcastChannel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!broadcastChannel) {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
  }
  return broadcastChannel;
}

export function normalizePlate(plate: string): string {
  return plate.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function formatRdwDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^\d{8}$/.test(trimmed)) {
    return `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  return null;
}

function titleCaseNl(input: string | undefined | null): string {
  if (!input) return '';
  return input
    .toLowerCase()
    .split(' ')
    .map((word) => (word.length > 0 ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

function roundCurrency(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createDefaultSettings(): FleetSettings {
  return {
    bedrijfsnaam: '',
    kvkNummer: '',
    btwNummer: '',
    adres: '',
    chauffeurKoppelingActief: true,
    apkWaarschuwingDagenKritiek: 14,
    apkWaarschuwingDagenWaarschuwing: 30,
    apkWaarschuwingDagenInfo: 60,
    beurtIntervalKmKlein: 15000,
    beurtIntervalKmGroot: 30000,
    beurtIntervalMaandenKlein: 12,
    beurtIntervalMaandenGroot: 24,
    bandenProfielWaarschuwingMm: 2.0,
  };
}

export function createInitialVehicle(
  kenteken: string,
  merk: string,
  chauffeur = '',
  afdeling = '',
): Vehicle {
  const cleanKenteken = kenteken.toUpperCase().trim();
  const now = new Date().toISOString();
  return {
    id: normalizePlate(cleanKenteken),
    kenteken: cleanKenteken,
    merk,
    handelsbenaming: '',
    inrichting: '',
    brandstof: '',
    kleur: '',
    bouwjaar: '',
    massaRijklaar: null,
    laadvermogen: null,
    emissieklasse: '',
    uitlaatemissieniveau: '',
    co2Uitstoot: null,
    rdwVerbruik: null,
    terugroepacties: [],
    rdwStatus: 'niet_opgehaald',
    rdwLaatstBijgewerkt: null,
    apkVervaldatum: null,
    apkHandmatig: false,
    apkOpmerking: '',
    kilometerstand: null,
    kilometerstandDatum: null,
    chauffeur,
    afdeling,
    eigendomType: '',
    kleineBeurt: {
      laatsteDatum: null,
      laatsteKm: null,
      volgendeDatum: null,
      volgendeKm: null,
      opmerking: '',
    },
    groteBeurt: {
      laatsteDatum: null,
      laatsteKm: null,
      volgendeDatum: null,
      volgendeKm: null,
      opmerking: '',
    },
    distributieriem: {
      laatsteDatum: null,
      laatsteKm: null,
      volgendeKm: null,
      volgendeDatum: null,
      opmerking: '',
    },
    banden: {
      type: '',
      maat: '',
      profielVoorMm: null,
      profielAchterMm: null,
      laatstGewisseld: null,
      opslagLocatie: '',
      tweedeSetAanwezig: false,
      tweedeSetType: '',
      tweedeSetLocatie: '',
      volgendeWisselDatum: null,
    },
    opmerkingen: '',
    checklist: createEmptyChecklist(),
    updatedAt: now,
  };
}

export function normalizeDatabase(raw: Partial<FleetDatabase> | null | undefined): FleetDatabase {
  const vehicles: Vehicle[] =
    raw && Array.isArray(raw.vehicles) && raw.vehicles.length > 0
      ? raw.vehicles.map((v) => {
          const base = createInitialVehicle(v.kenteken, v.merk || 'Onbekend', v.chauffeur || '', v.afdeling || '');
          return {
            ...base,
            ...v,
            kleineBeurt: { ...base.kleineBeurt, ...(v.kleineBeurt || {}) },
            groteBeurt: { ...base.groteBeurt, ...(v.groteBeurt || {}) },
            distributieriem: { ...base.distributieriem, ...(v.distributieriem || {}) },
            banden: { ...base.banden, ...(v.banden || {}) },
            terugroepacties: Array.isArray(v.terugroepacties) ? v.terugroepacties : [],
            checklist: { ...createEmptyChecklist(), ...(v.checklist || {}) },
          };
        })
      : INITIAL_VEHICLES.map((s) =>
          createInitialVehicle(s.kenteken, s.merk, s.chauffeur || '', s.afdeling || ''),
        );

  return {
    vehicles,
    maintenanceLogs: Array.isArray(raw?.maintenanceLogs) ? raw.maintenanceLogs : [],
    damageReports: Array.isArray(raw?.damageReports) ? raw.damageReports : [],
    fuelLogs: Array.isArray(raw?.fuelLogs) ? raw.fuelLogs : [],
    settings: { ...createDefaultSettings(), ...(raw?.settings || {}) },
    lastModified: raw?.lastModified || new Date().toISOString(),
  };
}

// Detecteer of de optionele Node/Express backend bereikbaar is (uit in GitHub Pages!)
let backendAvailable: boolean | null = null;

export function isBackendConnected(): boolean {
  return backendAvailable === true;
}

export async function loadInitialDatabase(): Promise<FleetDatabase> {
  // Probeer eerst lokaal opgeslagen state te lezen
  let localDb: FleetDatabase | null = null;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      localDb = normalizeDatabase(JSON.parse(saved) as Partial<FleetDatabase>);
    }
  } catch {
    localDb = null;
  }

  // Probeer Express backend (werkt in AI Studio / lokale Node, niet op GitHub Pages)
  try {
    const res = await fetch('/api/fleet', { signal: AbortSignal.timeout(2500) });
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
      const serverDb = normalizeDatabase((await res.json()) as Partial<FleetDatabase>);
      backendAvailable = true;
      // Kies nieuwste versie op basis van lastModified
      const chosen =
        localDb && localDb.lastModified > serverDb.lastModified ? localDb : serverDb;
      saveLocalOnly(chosen);
      if (chosen === localDb) {
        void pushToBackend(chosen);
      }
      return chosen;
    }
    backendAvailable = false;
  } catch {
    backendAvailable = false;
  }

  const fallback = localDb || normalizeDatabase(null);
  saveLocalOnly(fallback);
  return fallback;
}

function saveLocalOnly(db: FleetDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.warn('Lokale opslag zit mogelijk vol (verwijder grote bijlagen of exporteer een back-up):', err);
  }
}

async function pushToBackend(db: FleetDatabase): Promise<void> {
  if (backendAvailable !== true) return;
  try {
    await fetch('/api/fleet', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(db),
    });
  } catch {
    // Geen fatale fout; lokaal blijft alles bewaard
  }
}

export function persistDatabase(db: FleetDatabase): FleetDatabase {
  const updated: FleetDatabase = {
    ...db,
    lastModified: new Date().toISOString(),
  };
  saveLocalOnly(updated);
  try {
    getChannel()?.postMessage({ type: 'db_updated', lastModified: updated.lastModified });
  } catch {
    // BroadcastChannel niet ondersteund
  }
  void pushToBackend(updated);
  return updated;
}

export function subscribeRealtime(onExternalChange: (db: FleetDatabase) => void): () => void {
  const reloadLocal = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) onExternalChange(normalizeDatabase(JSON.parse(saved) as Partial<FleetDatabase>));
    } catch {
      // Negeer parse fout
    }
  };

  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) reloadLocal();
  };
  window.addEventListener('storage', onStorage);

  const channel = getChannel();
  const onMessage = (e: MessageEvent) => {
    if (e.data?.type === 'db_updated') reloadLocal();
  };
  channel?.addEventListener('message', onMessage);

  return () => {
    window.removeEventListener('storage', onStorage);
    channel?.removeEventListener('message', onMessage);
  };
}

/**
 * Haalt LIVE voertuiggegevens, APK-vervaldatum, brandstof, emissieklasse (Euro-norm / milieuzone)
 * en openstaande terugroepacties rechtstreeks op uit de officiële RDW Open Data API (CORS enabled!).
 * Werkt 100% zelfstandig in de browser — dus ook op GitHub Pages zonder server.
 */
export async function fetchRdwVehicleLive(vehicle: Vehicle, forceApk = false): Promise<Vehicle> {
  const plateClean = normalizePlate(vehicle.kenteken);
  const now = new Date().toISOString();

  try {
    const [baseRes, fuelRes, recallRes] = await Promise.all([
      fetch(`https://opendata.rdw.nl/resource/m9d7-ebf2.json?kenteken=${encodeURIComponent(plateClean)}`, {
        signal: AbortSignal.timeout(9000),
      }),
      fetch(`https://opendata.rdw.nl/resource/8ys7-d773.json?kenteken=${encodeURIComponent(plateClean)}`, {
        signal: AbortSignal.timeout(9000),
      }).catch(() => null),
      fetch(`https://opendata.rdw.nl/resource/t49b-isb7.json?kenteken=${encodeURIComponent(plateClean)}`, {
        signal: AbortSignal.timeout(9000),
      }).catch(() => null),
    ]);

    if (!baseRes.ok) {
      return {
        ...vehicle,
        rdwStatus: 'fout',
        rdwFoutmelding: `RDW API fout (${baseRes.status})`,
        rdwLaatstBijgewerkt: now,
        updatedAt: now,
      };
    }

    const baseJson = (await baseRes.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(baseJson) || baseJson.length === 0) {
      return {
        ...vehicle,
        rdwStatus: 'niet_gevonden',
        rdwFoutmelding: 'Kenteken niet gevonden in RDW-register',
        rdwLaatstBijgewerkt: now,
        updatedAt: now,
      };
    }

    const row = baseJson[0];
    let brandstof = vehicle.brandstof;
    let emissieklasse = vehicle.emissieklasse || '';
    let uitlaatemissieniveau = vehicle.uitlaatemissieniveau || '';
    let co2Uitstoot = vehicle.co2Uitstoot ?? null;
    let rdwVerbruik = vehicle.rdwVerbruik ?? null;

    if (fuelRes && fuelRes.ok) {
      const fuelJson = (await fuelRes.json()) as Array<Record<string, unknown>>;
      if (Array.isArray(fuelJson) && fuelJson.length > 0) {
        const oms = fuelJson
          .map((f) => (typeof f.brandstof_omschrijving === 'string' ? f.brandstof_omschrijving : ''))
          .filter(Boolean);
        if (oms.length > 0) brandstof = [...new Set(oms)].join(' / ');

        const firstFuel = fuelJson[0];
        if (typeof firstFuel.emissiecode_omschrijving === 'string' && firstFuel.emissiecode_omschrijving.trim()) {
          emissieklasse = `Euro ${firstFuel.emissiecode_omschrijving.trim()}`;
        }
        if (typeof firstFuel.uitlaatemissieniveau === 'string' && firstFuel.uitlaatemissieniveau.trim()) {
          uitlaatemissieniveau = firstFuel.uitlaatemissieniveau.trim();
        }
        const co2Num = Number(firstFuel.co2_uitstoot_gecombineerd);
        if (!Number.isNaN(co2Num) && co2Num > 0) co2Uitstoot = co2Num;
        const verbruikNum = Number(firstFuel.brandstofverbruik_gecombineerd);
        if (!Number.isNaN(verbruikNum) && verbruikNum > 0) rdwVerbruik = verbruikNum;
      }
    }

    let terugroepacties: RdwRecall[] = vehicle.terugroepacties || [];
    if (recallRes && recallRes.ok) {
      const recallJson = (await recallRes.json()) as Array<Record<string, unknown>>;
      if (Array.isArray(recallJson)) {
        terugroepacties = recallJson.map((r) => {
          const codeStatus = typeof r.code_status === 'string' ? r.code_status.trim() : '';
          const status = typeof r.status === 'string' ? r.status.trim() : '';
          return {
            referentiecode: typeof r.referentiecode_rdw === 'string' ? r.referentiecode_rdw.trim() : 'Onbekend',
            codeStatus,
            status: status || (codeStatus === 'O' ? 'Openstaand' : 'Herstel gemeld'),
            openstaand: codeStatus === 'O' || status.toLowerCase().includes('openstaand'),
          };
        });
      }
    }

    const rdwApk = formatRdwDate(row.vervaldatum_apk_dt) || formatRdwDate(row.vervaldatum_apk);
    const merkRaw = typeof row.merk === 'string' ? row.merk.trim() : '';
    const formattedMerk =
      merkRaw.toUpperCase() === 'MERCEDES-BENZ'
        ? 'Mercedes-Benz'
        : merkRaw
          ? titleCaseNl(merkRaw)
          : vehicle.merk;

    const bouwjaar =
      formatRdwDate(row.datum_eerste_toelating_dt) ||
      formatRdwDate(row.datum_eerste_toelating) ||
      vehicle.bouwjaar;

    const massaRaw = Number(row.massa_rijklaar);
    const laadRaw = Number(row.laadvermogen);
    const toegestaanRaw = Number(row.toegestane_maximum_massa_voertuig);
    const computedLaadvermogen =
      !Number.isNaN(laadRaw) && laadRaw > 0
        ? laadRaw
        : !Number.isNaN(toegestaanRaw) && !Number.isNaN(massaRaw) && toegestaanRaw > massaRaw
          ? toegestaanRaw - massaRaw
          : vehicle.laadvermogen;

    const keepManualApk = !forceApk && vehicle.apkHandmatig && vehicle.apkVervaldatum;

    return {
      ...vehicle,
      merk: formattedMerk,
      handelsbenaming:
        typeof row.handelsbenaming === 'string' ? row.handelsbenaming.trim() : vehicle.handelsbenaming,
      inrichting: typeof row.inrichting === 'string' ? titleCaseNl(row.inrichting) : vehicle.inrichting,
      brandstof,
      kleur: typeof row.eerste_kleur === 'string' ? titleCaseNl(row.eerste_kleur) : vehicle.kleur,
      bouwjaar: bouwjaar || '',
      massaRijklaar: !Number.isNaN(massaRaw) && massaRaw > 0 ? massaRaw : vehicle.massaRijklaar,
      laadvermogen: computedLaadvermogen,
      emissieklasse:
        brandstof.toLowerCase().includes('elektr') ? 'Zero-emissie (EV)' : emissieklasse,
      uitlaatemissieniveau,
      co2Uitstoot,
      rdwVerbruik,
      terugroepacties,
      apkVervaldatum: keepManualApk ? vehicle.apkVervaldatum : rdwApk,
      apkHandmatig: keepManualApk ? true : false,
      rdwStatus: 'gesynchroniseerd',
      rdwFoutmelding: undefined,
      rdwLaatstBijgewerkt: now,
      updatedAt: now,
    };
  } catch (err) {
    return {
      ...vehicle,
      rdwStatus: 'fout',
      rdwFoutmelding: err instanceof Error ? err.message : 'Verbindingsfout met RDW',
      rdwLaatstBijgewerkt: now,
      updatedAt: now,
    };
  }
}

export function applyMaintenanceToVehicle(
  vehicle: Vehicle,
  record: MaintenanceRecord,
  settings: FleetSettings,
  extra?: { nieuweApkDatum?: string; volgendeDatum?: string; volgendeKm?: number },
): Vehicle {
  if (record.status !== 'afgerond') return vehicle;
  const now = new Date().toISOString();
  const next: Vehicle = { ...vehicle, updatedAt: now };

  if (record.kilometerstand !== null && Number.isFinite(record.kilometerstand)) {
    if (next.kilometerstand === null || record.kilometerstand >= next.kilometerstand) {
      next.kilometerstand = record.kilometerstand;
      next.kilometerstandDatum = record.datum;
    }
  }

  if (record.type === 'kleine_beurt') {
    const isNewer = !next.kleineBeurt.laatsteDatum || record.datum >= next.kleineBeurt.laatsteDatum;
    if (isNewer) {
      next.kleineBeurt = {
        ...next.kleineBeurt,
        laatsteDatum: record.datum,
        laatsteKm: record.kilometerstand ?? next.kleineBeurt.laatsteKm,
        volgendeDatum:
          extra?.volgendeDatum ||
          addMonthsIso(record.datum, settings.beurtIntervalMaandenKlein) ||
          next.kleineBeurt.volgendeDatum,
        volgendeKm:
          extra?.volgendeKm !== undefined
            ? extra.volgendeKm
            : record.kilometerstand !== null
              ? record.kilometerstand + settings.beurtIntervalKmKlein
              : next.kleineBeurt.volgendeKm,
      };
    }
  } else if (record.type === 'grote_beurt') {
    const isNewer = !next.groteBeurt.laatsteDatum || record.datum >= next.groteBeurt.laatsteDatum;
    if (isNewer) {
      next.groteBeurt = {
        ...next.groteBeurt,
        laatsteDatum: record.datum,
        laatsteKm: record.kilometerstand ?? next.groteBeurt.laatsteKm,
        volgendeDatum:
          extra?.volgendeDatum ||
          addMonthsIso(record.datum, settings.beurtIntervalMaandenGroot) ||
          next.groteBeurt.volgendeDatum,
        volgendeKm:
          extra?.volgendeKm !== undefined
            ? extra.volgendeKm
            : record.kilometerstand !== null
              ? record.kilometerstand + settings.beurtIntervalKmGroot
              : next.groteBeurt.volgendeKm,
      };
    }
  } else if (record.type === 'apk_keuring' && extra?.nieuweApkDatum) {
    next.apkVervaldatum = extra.nieuweApkDatum;
    next.apkHandmatig = true;
  } else if (record.type === 'distributieriem') {
    next.distributieriem = {
      ...next.distributieriem,
      laatsteDatum: record.datum,
      laatsteKm: record.kilometerstand ?? next.distributieriem.laatsteKm,
    };
  } else if (record.type === 'was_buitenkant') {
    next.checklist = { ...next.checklist, wasBuitenkant: { checked: true, updatedAt: now } };
  } else if (record.type === 'was_binnenkant') {
    next.checklist = { ...next.checklist, wasBinnenkant: { checked: true, updatedAt: now } };
  } else if (record.type === 'kilometerformulier') {
    next.checklist = {
      ...next.checklist,
      kmFormulierAangemaakt: { checked: true, updatedAt: now },
      kmFormulierInBus: { checked: true, updatedAt: now },
    };
  } else if (record.type === 'olie_vloeistoffen') {
    next.checklist = {
      ...next.checklist,
      olieGecontroleerd: { checked: true, updatedAt: now },
      koelvloeistofGecontroleerd: { checked: true, updatedAt: now },
      ruitensproeierBijgevuld: { checked: true, updatedAt: now },
    };
  }

  return next;
}

export function buildMaintenanceRecord(
  vehicle: Vehicle,
  input: {
    datum: string;
    type: MaintenanceType;
    titel: string;
    omschrijving: string;
    kilometerstand: number | null;
    uitvoerder: string;
    kostenExclBtw: number;
    btwPercentage: 0 | 9 | 21;
    factuurnummer: string;
    status: MaintenanceRecord['status'];
    bijlagen?: FileAttachment[];
  },
  existing?: MaintenanceRecord,
): MaintenanceRecord {
  const now = new Date().toISOString();
  const excl = roundCurrency(input.kostenExclBtw);
  const incl = roundCurrency(excl * (1 + input.btwPercentage / 100));
  return {
    id: existing?.id || makeUuid(),
    vehicleId: vehicle.id,
    kenteken: vehicle.kenteken,
    datum: input.datum,
    type: input.type,
    titel: input.titel.trim(),
    omschrijving: input.omschrijving.trim(),
    kilometerstand: input.kilometerstand,
    uitvoerder: input.uitvoerder.trim(),
    kostenExclBtw: excl,
    btwPercentage: input.btwPercentage,
    kostenInclBtw: incl,
    factuurnummer: input.factuurnummer.trim(),
    status: input.status,
    bijlagen: input.bijlagen ?? existing?.bijlagen ?? [],
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}

export function buildDamageReport(
  vehicle: Vehicle,
  input: Omit<DamageReport, 'id' | 'vehicleId' | 'kenteken' | 'createdAt' | 'updatedAt'>,
): DamageReport {
  const now = new Date().toISOString();
  return {
    id: makeUuid(),
    vehicleId: vehicle.id,
    kenteken: vehicle.kenteken,
    ...input,
    geschatteKosten: roundCurrency(input.geschatteKosten),
    fotos: input.fotos || [],
    createdAt: now,
    updatedAt: now,
  };
}

export function buildFuelRecord(
  vehicle: Vehicle,
  input: Omit<FuelRecord, 'id' | 'vehicleId' | 'kenteken' | 'bedragInclBtw' | 'createdAt'>,
): FuelRecord {
  const excl = roundCurrency(input.bedragExclBtw);
  const incl = roundCurrency(excl * (1 + input.btwPercentage / 100));
  return {
    id: makeUuid(),
    vehicleId: vehicle.id,
    kenteken: vehicle.kenteken,
    ...input,
    bedragExclBtw: excl,
    bedragInclBtw: incl,
    createdAt: new Date().toISOString(),
  };
}

export function buildChecklistHistoryLog(
  vehicle: Vehicle,
  key: ChecklistKey,
  note?: string,
): MaintenanceRecord {
  const def = CHECKLIST_DEFINITIONS.find((d) => d.key === key);
  let logType: MaintenanceType = 'overig';
  if (key === 'wasBuitenkant') logType = 'was_buitenkant';
  else if (key === 'wasBinnenkant') logType = 'was_binnenkant';
  else if (key === 'kmFormulierAangemaakt' || key === 'kmFormulierInBus') logType = 'kilometerformulier';
  else if (key === 'olieGecontroleerd' || key === 'koelvloeistofGecontroleerd' || key === 'ruitensproeierBijgevuld') {
    logType = 'olie_vloeistoffen';
  }
  return buildMaintenanceRecord(vehicle, {
    datum: new Date().toISOString().slice(0, 10),
    type: logType,
    titel: def?.label || key,
    omschrijving: note?.trim() || 'Afgevinkt via snelle checklist.',
    kilometerstand: vehicle.kilometerstand,
    uitvoerder: 'Eigen beheer',
    kostenExclBtw: 0,
    btwPercentage: 21,
    factuurnummer: '',
    status: 'afgerond',
  });
}

/**
 * Comprimeert foto's naar max 1024px JPEG zodat ze vlot en compact opgeslagen kunnen worden
 * (ook binnen localStorage op GitHub Pages). PDF-bestanden worden geaccepteerd t/m 600 KB.
 */
export async function compressFileToAttachment(file: File): Promise<FileAttachment> {
  const maxPdfBytes = 600 * 1024;
  const now = new Date().toISOString();

  if (file.type === 'application/pdf') {
    if (file.size > maxPdfBytes) {
      throw new Error('PDF is groter dan 600 KB. Maak een foto of verklein de PDF voor browseropslag.');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Kon bestand niet lezen.'));
      reader.readAsDataURL(file);
    });
    return {
      id: makeUuid(),
      naam: file.name,
      mimeType: file.type,
      dataUrl,
      createdAt: now,
    };
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Alleen afbeeldingen (JPG, PNG, WebP) of PDF-bestanden zijn toegestaan.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Kon afbeelding niet lezen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ongeldige afbeelding.'));
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas niet beschikbaar.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

  return {
    id: makeUuid(),
    naam: file.name,
    mimeType: 'image/jpeg',
    dataUrl,
    createdAt: now,
  };
}

export function exportJsonBackup(db: FleetDatabase): void {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Wagenpark_Backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCsvVehicles(db: FleetDatabase): void {
  const showDriver = db.settings.chauffeurKoppelingActief !== false;
  const headers = [
    'Kenteken',
    'Merk',
    'Model',
    'Brandstof',
    'Emissieklasse',
    ...(showDriver ? ['Chauffeur', 'Route/Afdeling'] : []),
    'APK-vervaldatum',
    'Kilometerstand',
    'Laatste kleine beurt',
    'Laatste grote beurt',
    'Openstaande terugroepacties',
    'Was buiten',
    'Was binnen',
    'Km-formulier in bus',
  ];
  const esc = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = [...db.vehicles]
    .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
    .map((v) =>
      [
        v.kenteken,
        v.merk,
        v.handelsbenaming,
        v.brandstof,
        v.emissieklasse || '',
        ...(showDriver ? [v.chauffeur, v.afdeling] : []),
        v.apkVervaldatum || '',
        v.kilometerstand ?? '',
        v.kleineBeurt.laatsteDatum || '',
        v.groteBeurt.laatsteDatum || '',
        (v.terugroepacties || []).filter((r) => r.openstaand).length,
        v.checklist.wasBuitenkant.checked ? 'Ja' : 'Nee',
        v.checklist.wasBinnenkant.checked ? 'Ja' : 'Nee',
        v.checklist.kmFormulierInBus.checked ? 'Ja' : 'Nee',
      ]
        .map(esc)
        .join(';'),
    );

  const csv = '\uFEFF' + [headers.map(esc).join(';'), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Wagenpark_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseBackupFile(text: string): FleetDatabase {
  const parsed = JSON.parse(text) as Partial<FleetDatabase>;
  if (!parsed || !Array.isArray(parsed.vehicles) || parsed.vehicles.length === 0) {
    throw new Error('Ongeldig back-upbestand: geen voertuiglijst gevonden.');
  }
  return normalizeDatabase(parsed);
}
