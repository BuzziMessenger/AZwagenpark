import type { ChecklistItemState, ChecklistKey, MaintenanceType } from '../types/fleet.ts';

export interface InitialVehicleSeed {
  kenteken: string;
  merk: string;
  chauffeur?: string;
  afdeling?: string;
}

/**
 * Exacte 41 bedrijfsbussen overgenomen uit de aangeleverde screenshots (Ongegroepeerd 41),
 * verrijkt met chauffeurs en routes uit de Week 52-planning.
 * Voertuigspecificaties en APK-vervaldata worden live bijgewerkt via de officiële RDW Open Data API.
 */
export const INITIAL_VEHICLES: InitialVehicleSeed[] = [
  { kenteken: 'V-001-SR', merk: 'Mercedes-Benz', chauffeur: 'Silviu', afdeling: 'Oostergast 448' },
  { kenteken: 'V-039-HH', merk: 'Fiat' },
  { kenteken: 'V-118-ST', merk: 'Mercedes-Benz', chauffeur: 'Abel', afdeling: 'Aduard 445' },
  { kenteken: 'V-143-BV', merk: 'Fiat' },
  { kenteken: 'V-147-ST', merk: 'Mercedes-Benz', chauffeur: 'Michail', afdeling: 'Vinkhuizen Zuid 451' },
  { kenteken: 'V-162-HP', merk: 'Fiat' },
  { kenteken: 'V-195-JH', merk: 'Fiat' },
  { kenteken: 'V-255-SV', merk: 'Mercedes-Benz', chauffeur: 'Mihai', afdeling: 'Niekerk 446' },
  { kenteken: 'V-273-HJ', merk: 'Fiat' },
  { kenteken: 'V-32-FXH', merk: 'Ford', chauffeur: 'Jeroen', afdeling: 'Oldehove 444' },
  { kenteken: 'V-362-LF', merk: 'Fiat' },
  { kenteken: 'V-403-TR', merk: 'Mercedes-Benz' },
  { kenteken: 'V-448-L', merk: 'Fiat' },
  { kenteken: 'V-465-NR', merk: 'Ford' },
  { kenteken: 'V-47-NJS', merk: 'Onbekend', chauffeur: 'Yehven', afdeling: 'Reitdiep 452' },
  { kenteken: 'V-50-NHH', merk: 'Opel', chauffeur: 'Michael / Joris', afdeling: 'Oostergast 448' },
  { kenteken: 'V-741-GV', merk: 'Fiat', chauffeur: 'Dmytro', afdeling: 'Stadspark 450 / Support' },
  { kenteken: 'V-75-DRT', merk: 'Ford' },
  { kenteken: 'V-794-HS', merk: 'Fiat', chauffeur: 'Marius', afdeling: 'Postnl 538' },
  { kenteken: 'V-807-ST', merk: 'Mercedes-Benz', chauffeur: 'Iulian', afdeling: 'Burum 442' },
  { kenteken: 'V-815-KT', merk: 'Fiat' },
  { kenteken: 'V-822-LP', merk: 'Fiat', chauffeur: 'Ivan', afdeling: 'Zeeheldenbuurt 443' },
  { kenteken: 'V-843-JV', merk: 'Fiat', chauffeur: 'Chip', afdeling: 'Gravenburg 440' },
  { kenteken: 'V-915-ZN', merk: 'Fiat', chauffeur: 'Mohamed', afdeling: 'Grijpsker 441' },
  { kenteken: 'V-984-SP', merk: 'Mercedes-Benz', chauffeur: 'Misharo', afdeling: 'Hoogkerk 449' },
  { kenteken: 'VDH-11-X', merk: 'Fiat' },
  { kenteken: 'VDJ-46-S', merk: 'Fiat' },
  { kenteken: 'VGN-07-X', merk: 'Fiat' },
  { kenteken: 'VHG-16-X', merk: 'Mercedes-Benz' },
  { kenteken: 'VJT-92-D', merk: 'Fiat' },
  { kenteken: 'VP-067-X', merk: 'Mercedes-Benz' },
  { kenteken: 'VPF-53-S', merk: 'Ford' },
  { kenteken: 'VPF-54-S', merk: 'Ford' },
  { kenteken: 'VPF-55-S', merk: 'Ford' },
  { kenteken: 'VPF-83-X', merk: 'Ford', chauffeur: 'Gabriel', afdeling: 'Zuidhorn 447' },
  { kenteken: 'VR-598-D', merk: 'Fiat' },
  { kenteken: 'VS-415-J', merk: 'Fiat' },
  { kenteken: 'VSJ-88-F', merk: 'Ford', chauffeur: 'Ziia', afdeling: 'Stadspark 450' },
  { kenteken: 'VV-139-T', merk: 'Fiat' },
  { kenteken: 'VV-161-T', merk: 'Fiat' },
  { kenteken: 'VZ-872-D', merk: 'Fiat' },
];

export interface ChecklistDefinition {
  key: ChecklistKey;
  label: string;
  shortLabel: string;
  group: 'wassen' | 'formulieren' | 'technisch' | 'veiligheid';
}

export const CHECKLIST_DEFINITIONS: ChecklistDefinition[] = [
  { key: 'wasBuitenkant', label: 'Wassen buitenkant', shortLabel: 'Was buiten', group: 'wassen' },
  { key: 'wasBinnenkant', label: 'Wassen binnenkant', shortLabel: 'Was binnen', group: 'wassen' },
  { key: 'kmFormulierAangemaakt', label: 'Kilometerformulier aangemaakt', shortLabel: 'Km-form. gemaakt', group: 'formulieren' },
  { key: 'kmFormulierInBus', label: 'Kilometerformulier in bus gelegd', shortLabel: 'Km-form. in bus', group: 'formulieren' },
  { key: 'olieGecontroleerd', label: 'Oliepeil gecontroleerd', shortLabel: 'Olie', group: 'technisch' },
  { key: 'koelvloeistofGecontroleerd', label: 'Koelvloeistof gecontroleerd', shortLabel: 'Koelvloeistof', group: 'technisch' },
  { key: 'ruitensproeierBijgevuld', label: 'Ruitensproeiervloeistof bijgevuld', shortLabel: 'Ruitensproeier', group: 'technisch' },
  { key: 'bandenspanningGecontroleerd', label: 'Bandenspanning & profiel gecontroleerd', shortLabel: 'Banden', group: 'technisch' },
  { key: 'verlichtingGecontroleerd', label: 'Verlichting & ruitenwissers', shortLabel: 'Verlichting', group: 'technisch' },
  { key: 'ehboDoosAanwezig', label: 'EHBO-doos aanwezig & geldig', shortLabel: 'EHBO', group: 'veiligheid' },
  { key: 'gevarendriehoekAanwezig', label: 'Gevarendriehoek aanwezig', shortLabel: 'Driehoek', group: 'veiligheid' },
  { key: 'brandblusserAanwezig', label: 'Brandblusser aanwezig & gekeurd', shortLabel: 'Blusser', group: 'veiligheid' },
  { key: 'veiligheidshesjeAanwezig', label: 'Veiligheidshesjes aanwezig', shortLabel: 'Hesjes', group: 'veiligheid' },
];

export const CHECKLIST_GROUP_LABELS: Record<ChecklistDefinition['group'], string> = {
  wassen: 'Schoonmaak & Wassen',
  formulieren: 'Kilometerformulieren',
  technisch: 'Technische Controle',
  veiligheid: 'Veiligheidsuitrusting',
};

export function createEmptyChecklist(): Record<ChecklistKey, ChecklistItemState> {
  const result = {} as Record<ChecklistKey, ChecklistItemState>;
  for (const def of CHECKLIST_DEFINITIONS) {
    result[def.key] = { checked: false, updatedAt: null };
  }
  return result;
}

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceType, string> = {
  kleine_beurt: 'Kleine beurt',
  grote_beurt: 'Grote beurt',
  apk_keuring: 'APK-keuring',
  was_buitenkant: 'Wassen buitenkant',
  was_binnenkant: 'Wassen binnenkant',
  kilometerformulier: 'Kilometerformulier geplaatst',
  banden: 'Banden & uitlijnen',
  remmen: 'Remmen',
  olie_vloeistoffen: 'Olie & vloeistoffen',
  distributieriem: 'Distributieriem',
  schadeherstel: 'Schadeherstel',
  accu_elektra: 'Accu & elektra',
  ruiten: 'Ruiten & spiegels',
  overig: 'Overig onderhoud',
};

export const MAINTENANCE_STATUS_LABELS: Record<'afgerond' | 'gepland' | 'in_uitvoering', string> = {
  afgerond: 'Afgerond',
  gepland: 'Gepland',
  in_uitvoering: 'In uitvoering',
};

export const OWNERSHIP_LABELS: Record<string, string> = {
  '': 'Niet ingesteld',
  eigendom: 'Eigendom',
  financial_lease: 'Financial lease',
  operational_lease: 'Operational lease',
  huur: 'Huur / Shortlease',
};

export const TIRE_TYPE_LABELS: Record<string, string> = {
  '': 'Onbekend',
  zomer: 'Zomerbanden',
  winter: 'Winterbanden',
  all_season: 'All-season banden',
};
