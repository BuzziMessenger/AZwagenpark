import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { INITIAL_VEHICLES, CHECKLIST_DEFINITIONS, createEmptyChecklist } from './src/lib/fleetData.ts';
import type {
  ChecklistKey,
  DamageReport,
  FleetDatabase,
  FleetSettings,
  MaintenanceRecord,
  MaintenanceType,
  SyncProgressEvent,
  Vehicle,
} from './src/types/fleet.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'fleet-store.json');

function normalizePlate(plate: string): string {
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

function addMonths(dateStr: string, months: number): string | null {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const d = new Date(parts[0], parts[1] - 1 + months, parts[2]);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createInitialVehicle(kenteken: string, merk: string, chauffeur = '', afdeling = ''): Vehicle {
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
    },
    opmerkingen: '',
    checklist: createEmptyChecklist(),
    updatedAt: now,
  };
}

function createDefaultSettings(): FleetSettings {
  return {
    bedrijfsnaam: '',
    kvkNummer: '',
    btwNummer: '',
    adres: '',
    apkWaarschuwingDagenKritiek: 14,
    apkWaarschuwingDagenWaarschuwing: 30,
    apkWaarschuwingDagenInfo: 60,
    beurtIntervalKmKlein: 15000,
    beurtIntervalKmGroot: 30000,
    beurtIntervalMaandenKlein: 12,
    beurtIntervalMaandenGroot: 24,
  };
}

function loadDatabase(): FleetDatabase {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<FleetDatabase>;
      const vehicles = Array.isArray(parsed.vehicles)
        ? parsed.vehicles.map((v) => ({
            ...createInitialVehicle(v.kenteken, v.merk || 'Onbekend'),
            ...v,
            checklist: { ...createEmptyChecklist(), ...(v.checklist || {}) },
          }))
        : INITIAL_VEHICLES.map((s) => createInitialVehicle(s.kenteken, s.merk, s.chauffeur || '', s.afdeling || ''));
      return {
        vehicles,
        maintenanceLogs: Array.isArray(parsed.maintenanceLogs) ? parsed.maintenanceLogs : [],
        damageReports: Array.isArray(parsed.damageReports) ? parsed.damageReports : [],
        settings: { ...createDefaultSettings(), ...(parsed.settings || {}) },
        lastModified: parsed.lastModified || new Date().toISOString(),
      };
    } catch (err) {
      console.error('Kon bestaande database niet lezen, maak nieuw bestand aan:', err);
    }
  }

  const fresh: FleetDatabase = {
    vehicles: INITIAL_VEHICLES.map((s) => createInitialVehicle(s.kenteken, s.merk, s.chauffeur || '', s.afdeling || '')),
    maintenanceLogs: [],
    damageReports: [],
    settings: createDefaultSettings(),
    lastModified: new Date().toISOString(),
  };
  saveDatabase(fresh);
  return fresh;
}

function saveDatabase(data: FleetDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  data.lastModified = new Date().toISOString();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

let db: FleetDatabase = loadDatabase();

// Realtime Server-Sent Events clients
const sseClients = new Set<express.Response>();

function broadcastUpdate(reason: string): void {
  const payload = JSON.stringify({
    type: 'fleet_update',
    reason,
    lastModified: db.lastModified,
  });
  for (const res of sseClients) {
    try {
      res.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

function broadcastEvent(eventData: SyncProgressEvent): void {
  const payload = JSON.stringify(eventData);
  for (const res of sseClients) {
    try {
      res.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

async function fetchRdwForVehicle(vehicle: Vehicle): Promise<Vehicle> {
  const plateClean = normalizePlate(vehicle.kenteken);
  const now = new Date().toISOString();

  try {
    const [baseRes, fuelRes] = await Promise.all([
      fetch(`https://opendata.rdw.nl/resource/m9d7-ebf2.json?kenteken=${encodeURIComponent(plateClean)}`, {
        signal: AbortSignal.timeout(9000),
        headers: { Accept: 'application/json' },
      }),
      fetch(`https://opendata.rdw.nl/resource/8ys7-d773.json?kenteken=${encodeURIComponent(plateClean)}`, {
        signal: AbortSignal.timeout(9000),
        headers: { Accept: 'application/json' },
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
    if (fuelRes && fuelRes.ok) {
      const fuelJson = (await fuelRes.json()) as Array<Record<string, unknown>>;
      if (Array.isArray(fuelJson) && fuelJson.length > 0) {
        const oms = fuelJson
          .map((f) => (typeof f.brandstof_omschrijving === 'string' ? f.brandstof_omschrijving : ''))
          .filter(Boolean);
        if (oms.length > 0) {
          brandstof = [...new Set(oms)].join(' / ');
        }
      }
    }

    const rdwApk =
      formatRdwDate(row.vervaldatum_apk_dt) ||
      formatRdwDate(row.vervaldatum_apk);

    const merkRaw = typeof row.merk === 'string' ? row.merk.trim() : '';
    const formattedMerk =
      merkRaw.toUpperCase() === 'MERCEDES-BENZ'
        ? 'Mercedes-Benz'
        : merkRaw
          ? titleCaseNl(merkRaw)
          : vehicle.merk;

    const bouwjaar = formatRdwDate(row.datum_eerste_toelating_dt) || formatRdwDate(row.datum_eerste_toelating) || vehicle.bouwjaar;
    const massaRaw = Number(row.massa_rijklaar);
    const laadRaw = Number(row.laadvermogen);
    const toegestaanRaw = Number(row.toegestane_maximum_massa_voertuig);
    const computedLaadvermogen =
      !Number.isNaN(laadRaw) && laadRaw > 0
        ? laadRaw
        : !Number.isNaN(toegestaanRaw) && !Number.isNaN(massaRaw) && toegestaanRaw > massaRaw
          ? toegestaanRaw - massaRaw
          : vehicle.laadvermogen;

    return {
      ...vehicle,
      merk: formattedMerk,
      handelsbenaming: typeof row.handelsbenaming === 'string' ? row.handelsbenaming.trim() : vehicle.handelsbenaming,
      inrichting: typeof row.inrichting === 'string' ? titleCaseNl(row.inrichting) : vehicle.inrichting,
      brandstof,
      kleur: typeof row.eerste_kleur === 'string' ? titleCaseNl(row.eerste_kleur) : vehicle.kleur,
      bouwjaar: bouwjaar || '',
      massaRijklaar: !Number.isNaN(massaRaw) && massaRaw > 0 ? massaRaw : vehicle.massaRijklaar,
      laadvermogen: computedLaadvermogen,
      apkVervaldatum: vehicle.apkHandmatig && vehicle.apkVervaldatum ? vehicle.apkVervaldatum : rdwApk,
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

function roundCurrency(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function applyMaintenanceEffects(vehicle: Vehicle, record: MaintenanceRecord, settings: FleetSettings): Vehicle {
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
        volgendeDatum: addMonths(record.datum, settings.beurtIntervalMaandenKlein) || next.kleineBeurt.volgendeDatum,
        volgendeKm:
          record.kilometerstand !== null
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
        volgendeDatum: addMonths(record.datum, settings.beurtIntervalMaandenGroot) || next.groteBeurt.volgendeDatum,
        volgendeKm:
          record.kilometerstand !== null
            ? record.kilometerstand + settings.beurtIntervalKmGroot
            : next.groteBeurt.volgendeKm,
      };
    }
  } else if (record.type === 'distributieriem') {
    const isNewer = !next.distributieriem.laatsteDatum || record.datum >= next.distributieriem.laatsteDatum;
    if (isNewer) {
      next.distributieriem = {
        ...next.distributieriem,
        laatsteDatum: record.datum,
        laatsteKm: record.kilometerstand ?? next.distributieriem.laatsteKm,
      };
    }
  } else if (record.type === 'was_buitenkant') {
    next.checklist = {
      ...next.checklist,
      wasBuitenkant: { checked: true, updatedAt: now },
    };
  } else if (record.type === 'was_binnenkant') {
    next.checklist = {
      ...next.checklist,
      wasBinnenkant: { checked: true, updatedAt: now },
    };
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

const VALID_CHECKLIST_KEYS = new Set<string>(CHECKLIST_DEFINITIONS.map((d) => d.key));
const VALID_MAINTENANCE_TYPES = new Set<MaintenanceType>([
  'kleine_beurt',
  'grote_beurt',
  'apk_keuring',
  'was_buitenkant',
  'was_binnenkant',
  'kilometerformulier',
  'banden',
  'remmen',
  'olie_vloeistoffen',
  'distributieriem',
  'schadeherstel',
  'accu_elektra',
  'ruiten',
  'overig',
]);

let isBulkSyncing = false;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Realtime SSE stream
  app.get('/api/events', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write(`data: ${JSON.stringify({ type: 'connected', lastModified: db.lastModified })}\n\n`);
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Volledige database ophalen
  app.get('/api/fleet', (_req, res) => {
    res.json(db);
  });

  // Volledige database synchroniseren vanuit client (inclusief brandstof, bijlagen, bandenhotel, instellingen)
  app.put('/api/fleet', (req, res) => {
    const incoming = req.body as Partial<FleetDatabase>;
    if (!incoming || !Array.isArray(incoming.vehicles)) {
      res.status(400).json({ error: 'Ongeldige database-payload.' });
      return;
    }
    db = {
      vehicles: incoming.vehicles,
      maintenanceLogs: Array.isArray(incoming.maintenanceLogs) ? incoming.maintenanceLogs : [],
      damageReports: Array.isArray(incoming.damageReports) ? incoming.damageReports : [],
      fuelLogs: Array.isArray(incoming.fuelLogs) ? incoming.fuelLogs : [],
      settings: { ...createDefaultSettings(), ...(incoming.settings || {}) },
      lastModified: new Date().toISOString(),
    };
    saveDatabase(db);
    broadcastUpdate('fleet_synced');
    res.json({ ok: true, lastModified: db.lastModified });
  });

  // Nieuwe bus toevoegen
  app.post('/api/vehicles', async (req, res) => {
    const rawPlate = typeof req.body?.kenteken === 'string' ? req.body.kenteken.trim().toUpperCase() : '';
    const merk = typeof req.body?.merk === 'string' && req.body.merk.trim() ? req.body.merk.trim() : 'Onbekend';
    if (!rawPlate || normalizePlate(rawPlate).length < 4) {
      res.status(400).json({ error: 'Voer een geldig Nederlands kenteken in.' });
      return;
    }
    const id = normalizePlate(rawPlate);
    if (db.vehicles.some((v) => v.id === id)) {
      res.status(409).json({ error: `Kenteken ${rawPlate} staat al in het wagenpark.` });
      return;
    }

    let vehicle = createInitialVehicle(rawPlate, merk);
    if (req.body?.autoRdw !== false) {
      vehicle = await fetchRdwForVehicle(vehicle);
    }
    db.vehicles.push(vehicle);
    saveDatabase(db);
    broadcastUpdate('vehicle_added');
    res.status(201).json(vehicle);
  });

  // Busgegevens bijwerken
  app.patch('/api/vehicles/:id', (req, res) => {
    const idx = db.vehicles.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Voertuig niet gevonden.' });
      return;
    }
    const current = db.vehicles[idx];
    const body = req.body || {};
    const now = new Date().toISOString();

    const updated: Vehicle = {
      ...current,
      merk: typeof body.merk === 'string' ? body.merk.slice(0, 80) : current.merk,
      handelsbenaming: typeof body.handelsbenaming === 'string' ? body.handelsbenaming.slice(0, 120) : current.handelsbenaming,
      chauffeur: typeof body.chauffeur === 'string' ? body.chauffeur.slice(0, 120) : current.chauffeur,
      afdeling: typeof body.afdeling === 'string' ? body.afdeling.slice(0, 80) : current.afdeling,
      eigendomType:
        typeof body.eigendomType === 'string' &&
        ['', 'eigendom', 'financial_lease', 'operational_lease', 'huur'].includes(body.eigendomType)
          ? (body.eigendomType as Vehicle['eigendomType'])
          : current.eigendomType,
      apkVervaldatum:
        body.apkVervaldatum === null || typeof body.apkVervaldatum === 'string'
          ? body.apkVervaldatum
          : current.apkVervaldatum,
      apkHandmatig: typeof body.apkHandmatig === 'boolean' ? body.apkHandmatig : current.apkHandmatig,
      apkOpmerking: typeof body.apkOpmerking === 'string' ? body.apkOpmerking.slice(0, 300) : current.apkOpmerking,
      kilometerstand:
        body.kilometerstand === null
          ? null
          : typeof body.kilometerstand === 'number' && Number.isFinite(body.kilometerstand) && body.kilometerstand >= 0
            ? Math.round(body.kilometerstand)
            : current.kilometerstand,
      kilometerstandDatum:
        body.kilometerstand !== undefined && body.kilometerstand !== current.kilometerstand
          ? typeof body.kilometerstandDatum === 'string'
            ? body.kilometerstandDatum
            : now.slice(0, 10)
          : current.kilometerstandDatum,
      kleineBeurt: body.kleineBeurt ? { ...current.kleineBeurt, ...body.kleineBeurt } : current.kleineBeurt,
      groteBeurt: body.groteBeurt ? { ...current.groteBeurt, ...body.groteBeurt } : current.groteBeurt,
      distributieriem: body.distributieriem
        ? { ...current.distributieriem, ...body.distributieriem }
        : current.distributieriem,
      banden: body.banden ? { ...current.banden, ...body.banden } : current.banden,
      opmerkingen: typeof body.opmerkingen === 'string' ? body.opmerkingen.slice(0, 2000) : current.opmerkingen,
      updatedAt: now,
    };

    db.vehicles[idx] = updated;
    saveDatabase(db);
    broadcastUpdate('vehicle_updated');
    res.json(updated);
  });

  // Bus verwijderen
  app.delete('/api/vehicles/:id', (req, res) => {
    const idx = db.vehicles.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Voertuig niet gevonden.' });
      return;
    }
    db.vehicles.splice(idx, 1);
    saveDatabase(db);
    broadcastUpdate('vehicle_deleted');
    res.json({ ok: true });
  });

  // Enkele checklist-vinkje realtime bijwerken
  app.post('/api/vehicles/:id/checklist', (req, res) => {
    const idx = db.vehicles.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Voertuig niet gevonden.' });
      return;
    }
    const { key, checked, logToHistory, note } = req.body || {};
    if (typeof key !== 'string' || !VALID_CHECKLIST_KEYS.has(key) || typeof checked !== 'boolean') {
      res.status(400).json({ error: 'Ongeldig checklist-item.' });
      return;
    }

    const typedKey = key as ChecklistKey;
    const now = new Date().toISOString();
    const vehicle = db.vehicles[idx];
    vehicle.checklist = {
      ...vehicle.checklist,
      [typedKey]: {
        checked,
        updatedAt: checked ? now : null,
        note: typeof note === 'string' ? note.slice(0, 200) : vehicle.checklist[typedKey]?.note,
      },
    };
    vehicle.updatedAt = now;

    if (checked && logToHistory) {
      const def = CHECKLIST_DEFINITIONS.find((d) => d.key === typedKey);
      let logType: MaintenanceType = 'overig';
      if (typedKey === 'wasBuitenkant') logType = 'was_buitenkant';
      else if (typedKey === 'wasBinnenkant') logType = 'was_binnenkant';
      else if (typedKey === 'kmFormulierAangemaakt' || typedKey === 'kmFormulierInBus') logType = 'kilometerformulier';
      else if (
        typedKey === 'olieGecontroleerd' ||
        typedKey === 'koelvloeistofGecontroleerd' ||
        typedKey === 'ruitensproeierBijgevuld'
      ) {
        logType = 'olie_vloeistoffen';
      }

      const log: MaintenanceRecord = {
        id: crypto.randomUUID(),
        vehicleId: vehicle.id,
        kenteken: vehicle.kenteken,
        datum: now.slice(0, 10),
        type: logType,
        titel: def?.label || typedKey,
        omschrijving: typeof note === 'string' && note.trim() ? note.trim() : 'Afgevinkt via snelle checklist.',
        kilometerstand: vehicle.kilometerstand,
        uitvoerder: 'Eigen beheer',
        kostenExclBtw: 0,
        btwPercentage: 21,
        kostenInclBtw: 0,
        factuurnummer: '',
        status: 'afgerond',
        createdAt: now,
        updatedAt: now,
      };
      db.maintenanceLogs.unshift(log);
    }

    saveDatabase(db);
    broadcastUpdate('checklist_updated');
    res.json(vehicle);
  });

  // Bulk checklist-actie
  app.post('/api/checklist/bulk', (req, res) => {
    const { key, checked, vehicleIds } = req.body || {};
    if (typeof key !== 'string' || !VALID_CHECKLIST_KEYS.has(key) || typeof checked !== 'boolean') {
      res.status(400).json({ error: 'Ongeldige bulkactie.' });
      return;
    }
    const targetSet = Array.isArray(vehicleIds) ? new Set<string>(vehicleIds) : null;
    const now = new Date().toISOString();
    const typedKey = key as ChecklistKey;
    let count = 0;

    for (const v of db.vehicles) {
      if (targetSet && !targetSet.has(v.id)) continue;
      v.checklist = {
        ...v.checklist,
        [typedKey]: {
          checked,
          updatedAt: checked ? now : null,
        },
      };
      v.updatedAt = now;
      count += 1;
    }

    saveDatabase(db);
    broadcastUpdate('checklist_bulk');
    res.json({ ok: true, count });
  });

  // Onderhoudsrecord toevoegen
  app.post('/api/maintenance', (req, res) => {
    const body = req.body || {};
    const vIdx = db.vehicles.findIndex((v) => v.id === body.vehicleId);
    if (vIdx === -1) {
      res.status(404).json({ error: 'Voertuig niet gevonden.' });
      return;
    }
    const type: MaintenanceType = VALID_MAINTENANCE_TYPES.has(body.type) ? body.type : 'overig';
    const datum = typeof body.datum === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.datum)
      ? body.datum
      : new Date().toISOString().slice(0, 10);
    const titel = typeof body.titel === 'string' && body.titel.trim() ? body.titel.trim().slice(0, 150) : '';
    if (!titel) {
      res.status(400).json({ error: 'Vul een titel of omschrijving in voor de werkzaamheden.' });
      return;
    }
    const btwPercentage: 0 | 9 | 21 = [0, 9, 21].includes(Number(body.btwPercentage))
      ? (Number(body.btwPercentage) as 0 | 9 | 21)
      : 21;
    const kostenExclBtw = roundCurrency(Number(body.kostenExclBtw || 0));
    const kostenInclBtw = roundCurrency(kostenExclBtw * (1 + btwPercentage / 100));
    const kmRaw = body.kilometerstand === '' || body.kilometerstand === null || body.kilometerstand === undefined
      ? null
      : Number(body.kilometerstand);
    const kilometerstand = kmRaw !== null && Number.isFinite(kmRaw) && kmRaw >= 0 ? Math.round(kmRaw) : null;
    const status = ['afgerond', 'gepland', 'in_uitvoering'].includes(body.status) ? body.status : 'afgerond';

    const vehicle = db.vehicles[vIdx];
    const now = new Date().toISOString();
    const record: MaintenanceRecord = {
      id: crypto.randomUUID(),
      vehicleId: vehicle.id,
      kenteken: vehicle.kenteken,
      datum,
      type,
      titel,
      omschrijving: typeof body.omschrijving === 'string' ? body.omschrijving.slice(0, 2000) : '',
      kilometerstand,
      uitvoerder: typeof body.uitvoerder === 'string' ? body.uitvoerder.slice(0, 120) : '',
      kostenExclBtw,
      btwPercentage,
      kostenInclBtw,
      factuurnummer: typeof body.factuurnummer === 'string' ? body.factuurnummer.slice(0, 80) : '',
      status,
      createdAt: now,
      updatedAt: now,
    };

    db.maintenanceLogs.unshift(record);
    let updatedVehicle = applyMaintenanceEffects(vehicle, record, db.settings);

    // Indien nieuwe APK-vervaldatum wordt meegegeven bij APK-keuring, sla die ook op
    if (
      type === 'apk_keuring' &&
      status === 'afgerond' &&
      typeof body.nieuweApkDatum === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(body.nieuweApkDatum)
    ) {
      updatedVehicle = {
        ...updatedVehicle,
        apkVervaldatum: body.nieuweApkDatum,
        apkHandmatig: true,
        updatedAt: now,
      };
    }

    // Indien bij grote/kleine beurt expliciete volgende datum/km is opgegeven
    if (type === 'kleine_beurt' && status === 'afgerond') {
      if (typeof body.volgendeDatum === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.volgendeDatum)) {
        updatedVehicle.kleineBeurt.volgendeDatum = body.volgendeDatum;
      }
      if (body.volgendeKm !== undefined && body.volgendeKm !== '' && body.volgendeKm !== null) {
        const vKm = Number(body.volgendeKm);
        if (Number.isFinite(vKm) && vKm >= 0) updatedVehicle.kleineBeurt.volgendeKm = Math.round(vKm);
      }
    }
    if (type === 'grote_beurt' && status === 'afgerond') {
      if (typeof body.volgendeDatum === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.volgendeDatum)) {
        updatedVehicle.groteBeurt.volgendeDatum = body.volgendeDatum;
      }
      if (body.volgendeKm !== undefined && body.volgendeKm !== '' && body.volgendeKm !== null) {
        const vKm = Number(body.volgendeKm);
        if (Number.isFinite(vKm) && vKm >= 0) updatedVehicle.groteBeurt.volgendeKm = Math.round(vKm);
      }
    }

    db.vehicles[vIdx] = updatedVehicle;
    saveDatabase(db);
    broadcastUpdate('maintenance_added');
    res.status(201).json({ record, vehicle: updatedVehicle });
  });

  // Onderhoudsrecord bijwerken
  app.patch('/api/maintenance/:id', (req, res) => {
    const idx = db.maintenanceLogs.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Onderhoudsregel niet gevonden.' });
      return;
    }
    const existing = db.maintenanceLogs[idx];
    const body = req.body || {};
    const btwPercentage: 0 | 9 | 21 = [0, 9, 21].includes(Number(body.btwPercentage ?? existing.btwPercentage))
      ? (Number(body.btwPercentage ?? existing.btwPercentage) as 0 | 9 | 21)
      : existing.btwPercentage;
    const kostenExclBtw = roundCurrency(
      body.kostenExclBtw !== undefined ? Number(body.kostenExclBtw) : existing.kostenExclBtw,
    );
    const updated: MaintenanceRecord = {
      ...existing,
      datum: typeof body.datum === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.datum) ? body.datum : existing.datum,
      type: VALID_MAINTENANCE_TYPES.has(body.type) ? body.type : existing.type,
      titel: typeof body.titel === 'string' && body.titel.trim() ? body.titel.trim().slice(0, 150) : existing.titel,
      omschrijving: typeof body.omschrijving === 'string' ? body.omschrijving.slice(0, 2000) : existing.omschrijving,
      kilometerstand:
        body.kilometerstand === null || body.kilometerstand === ''
          ? body.kilometerstand === undefined
            ? existing.kilometerstand
            : null
          : typeof body.kilometerstand === 'number' && Number.isFinite(body.kilometerstand)
            ? Math.round(body.kilometerstand)
            : existing.kilometerstand,
      uitvoerder: typeof body.uitvoerder === 'string' ? body.uitvoerder.slice(0, 120) : existing.uitvoerder,
      kostenExclBtw,
      btwPercentage,
      kostenInclBtw: roundCurrency(kostenExclBtw * (1 + btwPercentage / 100)),
      factuurnummer: typeof body.factuurnummer === 'string' ? body.factuurnummer.slice(0, 80) : existing.factuurnummer,
      status: ['afgerond', 'gepland', 'in_uitvoering'].includes(body.status) ? body.status : existing.status,
      updatedAt: new Date().toISOString(),
    };
    db.maintenanceLogs[idx] = updated;
    const vIdx = db.vehicles.findIndex((v) => v.id === updated.vehicleId);
    if (vIdx !== -1) {
      db.vehicles[vIdx] = applyMaintenanceEffects(db.vehicles[vIdx], updated, db.settings);
    }
    saveDatabase(db);
    broadcastUpdate('maintenance_updated');
    res.json(updated);
  });

  // Onderhoudsrecord verwijderen
  app.delete('/api/maintenance/:id', (req, res) => {
    const idx = db.maintenanceLogs.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Onderhoudsregel niet gevonden.' });
      return;
    }
    db.maintenanceLogs.splice(idx, 1);
    saveDatabase(db);
    broadcastUpdate('maintenance_deleted');
    res.json({ ok: true });
  });

  // Schademelding toevoegen
  app.post('/api/damage', (req, res) => {
    const body = req.body || {};
    const vehicle = db.vehicles.find((v) => v.id === body.vehicleId);
    if (!vehicle) {
      res.status(404).json({ error: 'Voertuig niet gevonden.' });
      return;
    }
    const now = new Date().toISOString();
    const report: DamageReport = {
      id: crypto.randomUUID(),
      vehicleId: vehicle.id,
      kenteken: vehicle.kenteken,
      datum: typeof body.datum === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.datum) ? body.datum : now.slice(0, 10),
      locatieOpBus: typeof body.locatieOpBus === 'string' ? body.locatieOpBus.trim().slice(0, 120) : '',
      ernst: ['licht', 'matig', 'ernstig'].includes(body.ernst) ? body.ernst : 'licht',
      status: ['gemeld', 'in_behandeling', 'hersteld'].includes(body.status) ? body.status : 'gemeld',
      omschrijving: typeof body.omschrijving === 'string' ? body.omschrijving.trim().slice(0, 1500) : '',
      geschatteKosten: roundCurrency(Number(body.geschatteKosten || 0)),
      verzekeringGemeld: Boolean(body.verzekeringGemeld),
      createdAt: now,
      updatedAt: now,
    };
    db.damageReports.unshift(report);
    saveDatabase(db);
    broadcastUpdate('damage_added');
    res.status(201).json(report);
  });

  // Schademelding bijwerken
  app.patch('/api/damage/:id', (req, res) => {
    const idx = db.damageReports.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Schademelding niet gevonden.' });
      return;
    }
    const current = db.damageReports[idx];
    const body = req.body || {};
    const updated: DamageReport = {
      ...current,
      locatieOpBus: typeof body.locatieOpBus === 'string' ? body.locatieOpBus.slice(0, 120) : current.locatieOpBus,
      ernst: ['licht', 'matig', 'ernstig'].includes(body.ernst) ? body.ernst : current.ernst,
      status: ['gemeld', 'in_behandeling', 'hersteld'].includes(body.status) ? body.status : current.status,
      omschrijving: typeof body.omschrijving === 'string' ? body.omschrijving.slice(0, 1500) : current.omschrijving,
      geschatteKosten:
        body.geschatteKosten !== undefined ? roundCurrency(Number(body.geschatteKosten)) : current.geschatteKosten,
      verzekeringGemeld:
        typeof body.verzekeringGemeld === 'boolean' ? body.verzekeringGemeld : current.verzekeringGemeld,
      updatedAt: new Date().toISOString(),
    };
    db.damageReports[idx] = updated;
    saveDatabase(db);
    broadcastUpdate('damage_updated');
    res.json(updated);
  });

  // Schademelding verwijderen
  app.delete('/api/damage/:id', (req, res) => {
    const idx = db.damageReports.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Schademelding niet gevonden.' });
      return;
    }
    db.damageReports.splice(idx, 1);
    saveDatabase(db);
    broadcastUpdate('damage_deleted');
    res.json({ ok: true });
  });

  // Instellingen bijwerken
  app.patch('/api/settings', (req, res) => {
    const body = req.body || {};
    db.settings = {
      ...db.settings,
      bedrijfsnaam: typeof body.bedrijfsnaam === 'string' ? body.bedrijfsnaam.slice(0, 150) : db.settings.bedrijfsnaam,
      kvkNummer: typeof body.kvkNummer === 'string' ? body.kvkNummer.slice(0, 40) : db.settings.kvkNummer,
      btwNummer: typeof body.btwNummer === 'string' ? body.btwNummer.slice(0, 40) : db.settings.btwNummer,
      adres: typeof body.adres === 'string' ? body.adres.slice(0, 200) : db.settings.adres,
      apkWaarschuwingDagenKritiek:
        Number.isFinite(Number(body.apkWaarschuwingDagenKritiek)) && Number(body.apkWaarschuwingDagenKritiek) >= 1
          ? Math.round(Number(body.apkWaarschuwingDagenKritiek))
          : db.settings.apkWaarschuwingDagenKritiek,
      apkWaarschuwingDagenWaarschuwing:
        Number.isFinite(Number(body.apkWaarschuwingDagenWaarschuwing)) && Number(body.apkWaarschuwingDagenWaarschuwing) >= 1
          ? Math.round(Number(body.apkWaarschuwingDagenWaarschuwing))
          : db.settings.apkWaarschuwingDagenWaarschuwing,
      apkWaarschuwingDagenInfo:
        Number.isFinite(Number(body.apkWaarschuwingDagenInfo)) && Number(body.apkWaarschuwingDagenInfo) >= 1
          ? Math.round(Number(body.apkWaarschuwingDagenInfo))
          : db.settings.apkWaarschuwingDagenInfo,
      beurtIntervalKmKlein:
        Number.isFinite(Number(body.beurtIntervalKmKlein)) && Number(body.beurtIntervalKmKlein) >= 1000
          ? Math.round(Number(body.beurtIntervalKmKlein))
          : db.settings.beurtIntervalKmKlein,
      beurtIntervalKmGroot:
        Number.isFinite(Number(body.beurtIntervalKmGroot)) && Number(body.beurtIntervalKmGroot) >= 1000
          ? Math.round(Number(body.beurtIntervalKmGroot))
          : db.settings.beurtIntervalKmGroot,
      beurtIntervalMaandenKlein:
        Number.isFinite(Number(body.beurtIntervalMaandenKlein)) && Number(body.beurtIntervalMaandenKlein) >= 1
          ? Math.round(Number(body.beurtIntervalMaandenKlein))
          : db.settings.beurtIntervalMaandenKlein,
      beurtIntervalMaandenGroot:
        Number.isFinite(Number(body.beurtIntervalMaandenGroot)) && Number(body.beurtIntervalMaandenGroot) >= 1
          ? Math.round(Number(body.beurtIntervalMaandenGroot))
          : db.settings.beurtIntervalMaandenGroot,
    };
    saveDatabase(db);
    broadcastUpdate('settings_updated');
    res.json(db.settings);
  });

  // Live RDW-synchronisatie voor één voertuig
  app.post('/api/rdw/sync/:id', async (req, res) => {
    const idx = db.vehicles.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Voertuig niet gevonden.' });
      return;
    }
    const forceApk = Boolean(req.body?.forceApk);
    const target = forceApk ? { ...db.vehicles[idx], apkHandmatig: false } : db.vehicles[idx];
    const updated = await fetchRdwForVehicle(target);
    db.vehicles[idx] = updated;
    saveDatabase(db);
    broadcastUpdate('rdw_vehicle_synced');
    res.json(updated);
  });

  // Live RDW-synchronisatie voor alle voertuigen
  app.post('/api/rdw/sync-all', async (req, res) => {
    if (isBulkSyncing) {
      res.status(409).json({ error: 'RDW-synchronisatie is al bezig.' });
      return;
    }
    isBulkSyncing = true;
    const onlyUnsynced = Boolean(req.body?.onlyUnsynced);
    const targets = onlyUnsynced
      ? db.vehicles.filter((v) => v.rdwStatus === 'niet_opgehaald')
      : [...db.vehicles];

    let completed = 0;
    let syncedCount = 0;
    let failedCount = 0;

    try {
      const batchSize = 6;
      for (let i = 0; i < targets.length; i += batchSize) {
        const batch = targets.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map(async (v) => {
            const updated = await fetchRdwForVehicle(v);
            completed += 1;
            if (updated.rdwStatus === 'gesynchroniseerd') syncedCount += 1;
            else failedCount += 1;
            broadcastEvent({
              type: 'rdw_progress',
              completed,
              total: targets.length,
              kenteken: updated.kenteken,
              status: updated.rdwStatus,
            });
            return updated;
          }),
        );

        for (const updated of results) {
          const idx = db.vehicles.findIndex((v) => v.id === updated.id);
          if (idx !== -1) {
            db.vehicles[idx] = updated;
          }
        }
        saveDatabase(db);
      }

      broadcastUpdate('rdw_all_synced');
      res.json({ ok: true, total: targets.length, syncedCount, failedCount });
    } finally {
      isBulkSyncing = false;
    }
  });

  // Vite dev middleware of productie static build
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    // Voorkom dat Vite's @vite/client een WebSocket probeert te openen in de preview-iframe
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  return url.includes('?') ? url + '&' + queryToInject : url + '?' + queryToInject;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export default {};
`);
    });

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Wagenpark Beheer server gestart op poort ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fout bij opstarten server:', err);
  process.exit(1);
});
