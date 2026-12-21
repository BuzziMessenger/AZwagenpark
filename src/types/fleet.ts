export type ChecklistKey =
  | 'wasBuitenkant'
  | 'wasBinnenkant'
  | 'kmFormulierAangemaakt'
  | 'kmFormulierInBus'
  | 'olieGecontroleerd'
  | 'koelvloeistofGecontroleerd'
  | 'ruitensproeierBijgevuld'
  | 'bandenspanningGecontroleerd'
  | 'verlichtingGecontroleerd'
  | 'ehboDoosAanwezig'
  | 'gevarendriehoekAanwezig'
  | 'brandblusserAanwezig'
  | 'veiligheidshesjeAanwezig';

export interface ChecklistItemState {
  checked: boolean;
  updatedAt: string | null;
  note?: string;
}

export interface FileAttachment {
  id: string;
  naam: string;
  mimeType: string;
  dataUrl: string;
  createdAt: string;
}

export type MaintenanceType =
  | 'kleine_beurt'
  | 'grote_beurt'
  | 'apk_keuring'
  | 'was_buitenkant'
  | 'was_binnenkant'
  | 'kilometerformulier'
  | 'banden'
  | 'remmen'
  | 'olie_vloeistoffen'
  | 'distributieriem'
  | 'schadeherstel'
  | 'accu_elektra'
  | 'ruiten'
  | 'overig';

export type MaintenanceStatus = 'afgerond' | 'gepland' | 'in_uitvoering';

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  kenteken: string;
  datum: string;
  type: MaintenanceType;
  titel: string;
  omschrijving: string;
  kilometerstand: number | null;
  uitvoerder: string;
  kostenExclBtw: number;
  btwPercentage: 0 | 9 | 21;
  kostenInclBtw: number;
  factuurnummer: string;
  status: MaintenanceStatus;
  bijlagen?: FileAttachment[];
  createdAt: string;
  updatedAt: string;
}

export type DamageSeverity = 'licht' | 'matig' | 'ernstig';
export type DamageStatus = 'gemeld' | 'in_behandeling' | 'hersteld';

export interface DamageReport {
  id: string;
  vehicleId: string;
  kenteken: string;
  datum: string;
  locatieOpBus: string;
  ernst: DamageSeverity;
  status: DamageStatus;
  omschrijving: string;
  geschatteKosten: number;
  verzekeringGemeld: boolean;
  fotos?: FileAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface FuelRecord {
  id: string;
  vehicleId: string;
  kenteken: string;
  datum: string;
  kilometerstand: number;
  liters: number;
  bedragExclBtw: number;
  btwPercentage: 0 | 9 | 21;
  bedragInclBtw: number;
  tankpasNummer: string;
  station: string;
  volgetankt: boolean;
  opmerking: string;
  createdAt: string;
}

export interface RdwRecall {
  referentiecode: string;
  codeStatus: string;
  status: string;
  openstaand: boolean;
}

export interface ServiceSchedule {
  laatsteDatum: string | null;
  laatsteKm: number | null;
  volgendeDatum: string | null;
  volgendeKm: number | null;
  opmerking: string;
}

export interface TireInfo {
  type: 'zomer' | 'winter' | 'all_season' | '';
  maat: string;
  profielVoorMm: number | null;
  profielAchterMm: number | null;
  laatstGewisseld: string | null;
  opslagLocatie?: string;
  tweedeSetAanwezig?: boolean;
  tweedeSetType?: 'zomer' | 'winter' | 'all_season' | '';
  tweedeSetLocatie?: string;
  volgendeWisselDatum?: string | null;
}

export interface TimingBeltInfo {
  laatsteDatum: string | null;
  laatsteKm: number | null;
  volgendeKm: number | null;
  volgendeDatum: string | null;
  opmerking: string;
}

export interface Vehicle {
  id: string;
  kenteken: string;
  merk: string;
  handelsbenaming: string;
  inrichting: string;
  brandstof: string;
  kleur: string;
  bouwjaar: string;
  massaRijklaar: number | null;
  laadvermogen: number | null;
  emissieklasse?: string;
  uitlaatemissieniveau?: string;
  co2Uitstoot?: number | null;
  rdwVerbruik?: number | null;
  terugroepacties?: RdwRecall[];
  rdwStatus: 'niet_opgehaald' | 'gesynchroniseerd' | 'niet_gevonden' | 'fout';
  rdwFoutmelding?: string;
  rdwLaatstBijgewerkt: string | null;
  apkVervaldatum: string | null;
  apkHandmatig: boolean;
  apkOpmerking: string;
  kilometerstand: number | null;
  kilometerstandDatum: string | null;
  chauffeur: string;
  afdeling: string;
  eigendomType: 'eigendom' | 'financial_lease' | 'operational_lease' | 'huur' | '';
  kleineBeurt: ServiceSchedule;
  groteBeurt: ServiceSchedule;
  distributieriem: TimingBeltInfo;
  banden: TireInfo;
  opmerkingen: string;
  checklist: Record<ChecklistKey, ChecklistItemState>;
  updatedAt: string;
}

export interface FleetSettings {
  bedrijfsnaam: string;
  kvkNummer: string;
  btwNummer: string;
  adres: string;
  chauffeurKoppelingActief?: boolean;
  apkWaarschuwingDagenKritiek: number;
  apkWaarschuwingDagenWaarschuwing: number;
  apkWaarschuwingDagenInfo: number;
  beurtIntervalKmKlein: number;
  beurtIntervalKmGroot: number;
  beurtIntervalMaandenKlein: number;
  beurtIntervalMaandenGroot: number;
  bandenProfielWaarschuwingMm?: number;
}

export interface FleetDatabase {
  vehicles: Vehicle[];
  maintenanceLogs: MaintenanceRecord[];
  damageReports: DamageReport[];
  fuelLogs?: FuelRecord[];
  settings: FleetSettings;
  lastModified: string;
}

export type ApkUrgency = 'verlopen' | 'kritiek' | 'waarschuwing' | 'info' | 'geldig' | 'onbekend';

export interface ApkStatusInfo {
  urgency: ApkUrgency;
  dagenResterend: number | null;
  label: string;
  shortLabel: string;
}

export type ActiveTab =
  | 'overzicht'
  | 'wagenpark'
  | 'checklist'
  | 'apk_beurten'
  | 'kilometerformulieren'
  | 'brandstof'
  | 'banden'
  | 'schade_kosten'
  | 'incheck'
  | 'export';

export interface SyncProgressEvent {
  type: 'rdw_progress';
  completed: number;
  total: number;
  kenteken: string;
  status: Vehicle['rdwStatus'];
}
