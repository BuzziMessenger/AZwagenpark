import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import type { FleetDatabase, Vehicle } from '../types/fleet.ts';
import {
  CHECKLIST_DEFINITIONS,
  MAINTENANCE_STATUS_LABELS,
  MAINTENANCE_TYPE_LABELS,
  OWNERSHIP_LABELS,
  TIRE_TYPE_LABELS,
} from './fleetData.ts';
import {
  formatDateNl,
  formatEuro,
  formatKm,
  getApkStatus,
  getChecklistProgress,
} from './fleetUtils.ts';

function getSafeFilename(prefix: string, ext: string): string {
  const today = new Date().toISOString().slice(0, 10);
  return `${prefix}_${today}.${ext}`;
}

/**
 * Exporteert de complete wagenparkadministratie naar een multi-tabblad Excel (.xlsx) bestand
 * geschikt voor eigen administratie, boekhouder en controle door de Belastingdienst.
 */
export function exportBelastingdienstExcel(db: FleetDatabase): void {
  const wb = XLSX.utils.book_new();

  // Tab 1: Overzicht Wagenpark
  const overviewRows = [...db.vehicles]
    .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
    .map((v) => {
      const apk = getApkStatus(v.apkVervaldatum, db.settings);
      const prog = getChecklistProgress(v);
      const totalExcl = db.maintenanceLogs
        .filter((l) => l.vehicleId === v.id)
        .reduce((acc, l) => acc + l.kostenExclBtw, 0);
      const totalIncl = db.maintenanceLogs
        .filter((l) => l.vehicleId === v.id)
        .reduce((acc, l) => acc + l.kostenInclBtw, 0);
      return {
        Kenteken: v.kenteken,
        Merk: v.merk,
        Handelsbenaming: v.handelsbenaming || '',
        Brandstof: v.brandstof || '',
        Bouwjaar: formatDateNl(v.bouwjaar),
        Chauffeur: v.chauffeur || '',
        Afdeling: v.afdeling || '',
        Eigendom: OWNERSHIP_LABELS[v.eigendomType] || '',
        'Huidige km-stand': v.kilometerstand ?? '',
        'APK vervaldatum': formatDateNl(v.apkVervaldatum),
        'APK status': apk.label,
        'Dagen tot APK': apk.dagenResterend ?? '',
        'Laatste kleine beurt': formatDateNl(v.kleineBeurt.laatsteDatum),
        'Volgende kleine beurt datum': formatDateNl(v.kleineBeurt.volgendeDatum),
        'Volgende kleine beurt km': v.kleineBeurt.volgendeKm ?? '',
        'Laatste grote beurt': formatDateNl(v.groteBeurt.laatsteDatum),
        'Volgende grote beurt datum': formatDateNl(v.groteBeurt.volgendeDatum),
        'Volgende grote beurt km': v.groteBeurt.volgendeKm ?? '',
        'Was buitenkant': v.checklist.wasBuitenkant.checked ? 'Ja' : 'Nee',
        'Was binnenkant': v.checklist.wasBinnenkant.checked ? 'Ja' : 'Nee',
        'Km-formulier aangemaakt': v.checklist.kmFormulierAangemaakt.checked ? 'Ja' : 'Nee',
        'Km-formulier in bus': v.checklist.kmFormulierInBus.checked ? 'Ja' : 'Nee',
        'Checklist voltooid': `${prog.done}/${prog.total}`,
        'Onderhoudskosten excl. BTW (€)': Number(totalExcl.toFixed(2)),
        'Onderhoudskosten incl. BTW (€)': Number(totalIncl.toFixed(2)),
        'Bandentype': TIRE_TYPE_LABELS[v.banden.type] || '',
        'Bandenmaat': v.banden.maat || '',
        Opmerkingen: v.opmerkingen || '',
      };
    });
  const wsOverview = XLSX.utils.json_to_sheet(overviewRows);
  XLSX.utils.book_append_sheet(wb, wsOverview, 'Overzicht Wagenpark');

  // Tab 2: Onderhoudshistorie & Facturen (Belastingdienst)
  const historyRows = [...db.maintenanceLogs]
    .sort((a, b) => b.datum.localeCompare(a.datum))
    .map((l) => {
      const btwBedrag = Number((l.kostenInclBtw - l.kostenExclBtw).toFixed(2));
      return {
        Datum: formatDateNl(l.datum),
        Kenteken: l.kenteken,
        Type: MAINTENANCE_TYPE_LABELS[l.type] || l.type,
        Titel: l.titel,
        Omschrijving: l.omschrijving,
        'Km-stand': l.kilometerstand ?? '',
        'Garage / Uitvoerder': l.uitvoerder || '',
        Factuurnummer: l.factuurnummer || '',
        Status: MAINTENANCE_STATUS_LABELS[l.status] || l.status,
        'Kosten excl. BTW (€)': Number(l.kostenExclBtw.toFixed(2)),
        'BTW %': l.btwPercentage,
        'BTW bedrag (€)': btwBedrag,
        'Kosten incl. BTW (€)': Number(l.kostenInclBtw.toFixed(2)),
      };
    });
  const wsHistory = XLSX.utils.json_to_sheet(
    historyRows.length > 0
      ? historyRows
      : [
          {
            Datum: '',
            Kenteken: '',
            Type: 'Nog geen onderhoudsregels geregistreerd',
            Titel: '',
            Omschrijving: '',
            'Km-stand': '',
            'Garage / Uitvoerder': '',
            Factuurnummer: '',
            Status: '',
            'Kosten excl. BTW (€)': 0,
            'BTW %': 21,
            'BTW bedrag (€)': 0,
            'Kosten incl. BTW (€)': 0,
          },
        ],
  );
  XLSX.utils.book_append_sheet(wb, wsHistory, 'Onderhoud & Facturen');

  // Tab 3: APK Planning (chronologisch)
  const apkRows = [...db.vehicles]
    .sort((a, b) => {
      if (!a.apkVervaldatum && !b.apkVervaldatum) return a.kenteken.localeCompare(b.kenteken, 'nl');
      if (!a.apkVervaldatum) return 1;
      if (!b.apkVervaldatum) return -1;
      return a.apkVervaldatum.localeCompare(b.apkVervaldatum);
    })
    .map((v) => {
      const apk = getApkStatus(v.apkVervaldatum, db.settings);
      return {
        'APK vervaldatum': formatDateNl(v.apkVervaldatum),
        'Dagen resterend': apk.dagenResterend ?? '',
        Status: apk.label,
        Kenteken: v.kenteken,
        Merk: v.merk,
        Model: v.handelsbenaming || '',
        Chauffeur: v.chauffeur || '',
        'Km-stand': v.kilometerstand ?? '',
        'Bron APK': v.apkHandmatig ? 'Handmatig' : v.rdwStatus === 'gesynchroniseerd' ? 'RDW Open Data' : 'Onbekend',
        Opmerking: v.apkOpmerking || '',
      };
    });
  const wsApk = XLSX.utils.json_to_sheet(apkRows);
  XLSX.utils.book_append_sheet(wb, wsApk, 'APK Planning');

  // Tab 4: Checklist Matrix
  const checklistRows = [...db.vehicles]
    .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
    .map((v) => {
      const row: Record<string, string> = {
        Kenteken: v.kenteken,
        Merk: v.merk,
        Chauffeur: v.chauffeur || '',
      };
      for (const def of CHECKLIST_DEFINITIONS) {
        row[def.label] = v.checklist[def.key]?.checked ? 'Ja' : 'Nee';
      }
      return row;
    });
  const wsChecklist = XLSX.utils.json_to_sheet(checklistRows);
  XLSX.utils.book_append_sheet(wb, wsChecklist, 'Checklist Matrix');

  // Tab 5: Schades
  const damageRows = [...db.damageReports].map((d) => ({
    Datum: formatDateNl(d.datum),
    Kenteken: d.kenteken,
    'Locatie op bus': d.locatieOpBus,
    Ernst: d.ernst,
    Status: d.status,
    Omschrijving: d.omschrijving,
    'Geschatte kosten (€)': Number(d.geschatteKosten.toFixed(2)),
    'Verzekering gemeld': d.verzekeringGemeld ? 'Ja' : 'Nee',
  }));
  const wsDamage = XLSX.utils.json_to_sheet(
    damageRows.length > 0
      ? damageRows
      : [
          {
            Datum: '',
            Kenteken: '',
            'Locatie op bus': 'Geen openstaande schademeldingen',
            Ernst: '',
            Status: '',
            Omschrijving: '',
            'Geschatte kosten (€)': 0,
            'Verzekering gemeld': '',
          },
        ],
  );
  XLSX.utils.book_append_sheet(wb, wsDamage, 'Schademeldingen');

  // Tab 6: BTW-overzicht voor Belastingdienst
  const btwMap = new Map<number, { excl: number; btw: number; incl: number; aantal: number }>();
  for (const pct of [21, 9, 0]) {
    btwMap.set(pct, { excl: 0, btw: 0, incl: 0, aantal: 0 });
  }
  for (const l of db.maintenanceLogs) {
    const entry = btwMap.get(l.btwPercentage) || { excl: 0, btw: 0, incl: 0, aantal: 0 };
    entry.excl += l.kostenExclBtw;
    entry.incl += l.kostenInclBtw;
    entry.btw += l.kostenInclBtw - l.kostenExclBtw;
    entry.aantal += 1;
    btwMap.set(l.btwPercentage, entry);
  }
  const btwRows = Array.from(btwMap.entries()).map(([pct, val]) => ({
    'BTW-tarief': `${pct}%`,
    'Aantal boekingen': val.aantal,
    'Grondslag excl. BTW (€)': Number(val.excl.toFixed(2)),
    'BTW bedrag (€)': Number(val.btw.toFixed(2)),
    'Totaal incl. BTW (€)': Number(val.incl.toFixed(2)),
  }));
  const totalExcl = btwRows.reduce((s, r) => s + r['Grondslag excl. BTW (€)'], 0);
  const totalBtw = btwRows.reduce((s, r) => s + r['BTW bedrag (€)'], 0);
  const totalIncl = btwRows.reduce((s, r) => s + r['Totaal incl. BTW (€)'], 0);
  btwRows.push({
    'BTW-tarief': 'TOTAAL',
    'Aantal boekingen': db.maintenanceLogs.length,
    'Grondslag excl. BTW (€)': Number(totalExcl.toFixed(2)),
    'BTW bedrag (€)': Number(totalBtw.toFixed(2)),
    'Totaal incl. BTW (€)': Number(totalIncl.toFixed(2)),
  });
  const wsBtw = XLSX.utils.json_to_sheet(btwRows);
  XLSX.utils.book_append_sheet(wb, wsBtw, 'BTW Overzicht');

  // Tab 7: Brandstof & Tankpassen
  const fuelLogs = db.fuelLogs || [];
  const fuelRows = [...fuelLogs]
    .sort((a, b) => b.datum.localeCompare(a.datum))
    .map((f) => ({
      Datum: formatDateNl(f.datum),
      Kenteken: f.kenteken,
      'Km-stand': f.kilometerstand,
      Liters: Number(f.liters.toFixed(2)),
      'Prijs per liter (€)': f.liters > 0 ? Number((f.bedragInclBtw / f.liters).toFixed(3)) : 0,
      'Excl. BTW (€)': Number(f.bedragExclBtw.toFixed(2)),
      'BTW %': f.btwPercentage,
      'Incl. BTW (€)': Number(f.bedragInclBtw.toFixed(2)),
      Tankpas: f.tankpasNummer || '',
      Station: f.station || '',
      Volgetankt: f.volgetankt ? 'Ja' : 'Nee',
      Opmerking: f.opmerking || '',
    }));
  const wsFuel = XLSX.utils.json_to_sheet(
    fuelRows.length > 0
      ? fuelRows
      : [{ Datum: '', Kenteken: '', 'Km-stand': '', Liters: 0, 'Excl. BTW (€)': 0, 'Incl. BTW (€)': 0, Opmerking: 'Nog geen tankbeurten geregistreerd' }],
  );
  XLSX.utils.book_append_sheet(wb, wsFuel, 'Brandstof & Tankpas');

  // Tab 8: Bandenhotel & Seizoenswissel
  const tireRows = [...db.vehicles]
    .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
    .map((v) => ({
      Kenteken: v.kenteken,
      Merk: v.merk,
      'Huidig type': TIRE_TYPE_LABELS[v.banden.type] || '',
      Bandenmaat: v.banden.maat || '',
      'Profiel voor (mm)': v.banden.profielVoorMm ?? '',
      'Profiel achter (mm)': v.banden.profielAchterMm ?? '',
      'Laatst gewisseld': formatDateNl(v.banden.laatstGewisseld),
      '2e set aanwezig': v.banden.tweedeSetAanwezig ? 'Ja' : 'Nee',
      '2e set type': TIRE_TYPE_LABELS[v.banden.tweedeSetType || ''] || '',
      'Opslaglocatie / rek': v.banden.tweedeSetLocatie || v.banden.opslagLocatie || '',
      'Volgende wissel': formatDateNl(v.banden.volgendeWisselDatum),
    }));
  const wsTires = XLSX.utils.json_to_sheet(tireRows);
  XLSX.utils.book_append_sheet(wb, wsTires, 'Bandenhotel');

  // Tab 9: Emissieklassen & RDW Terugroepacties
  const envRows = [...db.vehicles]
    .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
    .map((v) => {
      const openRecalls = (v.terugroepacties || []).filter((r) => r.openstaand);
      return {
        Kenteken: v.kenteken,
        Merk: v.merk,
        Brandstof: v.brandstof || '',
        Emissieklasse: v.emissieklasse || '',
        Uitlaatniveau: v.uitlaatemissieniveau || '',
        'CO2 (g/km)': v.co2Uitstoot ?? '',
        'RDW verbruik (l/100km)': v.rdwVerbruik ?? '',
        'Open terugroepacties': openRecalls.length,
        'Referentiecodes open': openRecalls.map((r) => r.referentiecode).join(', '),
        'Totaal terugroepacties': (v.terugroepacties || []).length,
      };
    });
  const wsEnv = XLSX.utils.json_to_sheet(envRows);
  XLSX.utils.book_append_sheet(wb, wsEnv, 'Emissie & Terugroep');

  // Tab 10: Sjabloon Rittenregistratie (Belastingdienst)
  const tripTemplate = [
    {
      Kenteken: 'V-001-SR',
      Datum: 'JJJJ-MM-DD',
      Beginstand_km: '',
      Eindstand_km: '',
      Gereden_km: '',
      'Rit aard (Zakelijk/Privé)': 'Zakelijk',
      'Vertrekadres': '',
      'Bestemmingsadres': '',
      'Bezoeknaam / Doel': '',
      'Omrijkilometers privé': '',
      'Chauffeur': '',
    },
  ];
  const wsTrips = XLSX.utils.json_to_sheet(tripTemplate);
  XLSX.utils.book_append_sheet(wb, wsTrips, 'Sjabloon Rittenregistratie');

  XLSX.writeFile(wb, getSafeFilename('Wagenpark_Belastingdienst', 'xlsx'));
}

/**
 * Exporteert een compleet PDF-dossier voor Belastingdienst / administratie.
 */
export function exportFleetDossierPdf(db: FleetDatabase): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const today = formatDateNl(new Date().toISOString().slice(0, 10));

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Wagenpark Administratie & Onderhoudsdossier', 14, 16);

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const companyInfo = [
    db.settings.bedrijfsnaam || 'Bedrijfsnaam niet ingesteld',
    db.settings.kvkNummer ? `KvK: ${db.settings.kvkNummer}` : '',
    db.settings.btwNummer ? `BTW: ${db.settings.btwNummer}` : '',
    `Exportdatum: ${today}`,
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(companyInfo, 14, 22);

  const totalExcl = db.maintenanceLogs.reduce((s, l) => s + l.kostenExclBtw, 0);
  const totalIncl = db.maintenanceLogs.reduce((s, l) => s + l.kostenInclBtw, 0);
  const totalBtw = totalIncl - totalExcl;

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Aantal voertuigen: ${db.vehicles.length}   |   Onderhoudsregels: ${db.maintenanceLogs.length}   |   Totaal excl. BTW: ${formatEuro(totalExcl)}   |   BTW: ${formatEuro(totalBtw)}   |   Totaal incl. BTW: ${formatEuro(totalIncl)}`,
    14,
    29,
  );

  // Tabel 1: Wagenpark
  autoTable(doc, {
    startY: 34,
    head: [['Kenteken', 'Merk / Type', 'Chauffeur', 'Km-stand', 'APK vervaldatum', 'APK status', 'Kleine beurt', 'Grote beurt', 'Was (Bui/Bin)', 'Km-form.']],
    body: [...db.vehicles]
      .sort((a, b) => a.kenteken.localeCompare(b.kenteken, 'nl'))
      .map((v) => {
        const apk = getApkStatus(v.apkVervaldatum, db.settings);
        return [
          v.kenteken,
          `${v.merk}${v.handelsbenaming ? ` ${v.handelsbenaming}` : ''}`,
          v.chauffeur || '—',
          formatKm(v.kilometerstand),
          formatDateNl(v.apkVervaldatum),
          apk.shortLabel,
          formatDateNl(v.kleineBeurt.laatsteDatum),
          formatDateNl(v.groteBeurt.laatsteDatum),
          `${v.checklist.wasBuitenkant.checked ? 'Ja' : 'Nee'} / ${v.checklist.wasBinnenkant.checked ? 'Ja' : 'Nee'}`,
          v.checklist.kmFormulierInBus.checked ? 'In bus' : v.checklist.kmFormulierAangemaakt.checked ? 'Gemaakt' : 'Nee',
        ];
      }),
    styles: { fontSize: 7.5, cellPadding: 2.2 },
    headStyles: { fillColor: [30, 58, 95], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  // Pagina 2: Onderhoudshistorie & facturen
  doc.addPage('a4', 'landscape');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('Onderhoudshistorie & Kostenoverzicht (Belastingdienst)', 14, 16);

  autoTable(doc, {
    startY: 22,
    head: [['Datum', 'Kenteken', 'Type', 'Werkzaamheden', 'Uitvoerder', 'Factuurnr.', 'Km-stand', 'Excl. BTW', 'BTW %', 'Incl. BTW']],
    body:
      db.maintenanceLogs.length > 0
        ? [...db.maintenanceLogs]
            .sort((a, b) => b.datum.localeCompare(a.datum))
            .map((l) => [
              formatDateNl(l.datum),
              l.kenteken,
              MAINTENANCE_TYPE_LABELS[l.type],
              l.titel,
              l.uitvoerder || '—',
              l.factuurnummer || '—',
              formatKm(l.kilometerstand),
              formatEuro(l.kostenExclBtw),
              `${l.btwPercentage}%`,
              formatEuro(l.kostenInclBtw),
            ])
        : [['—', '—', '—', 'Nog geen onderhoudsregels geregistreerd', '—', '—', '—', '€ 0,00', '—', '€ 0,00']],
    styles: { fontSize: 7.5, cellPadding: 2.2 },
    headStyles: { fillColor: [30, 58, 95], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(getSafeFilename('Wagenpark_Dossier_Belastingdienst', 'pdf'));
}

/**
 * Exporteert APK & Beurten planning naar PDF (gesorteerd op APK-vervaldatum).
 */
export function exportApkPlanningPdf(db: FleetDatabase): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const today = formatDateNl(new Date().toISOString().slice(0, 10));

  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('APK & Onderhoudsbeurten Overzicht', 14, 16);
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`${db.settings.bedrijfsnaam || 'Wagenpark Beheer'}  ·  Datum: ${today}  ·  Gesorteerd op APK-vervaldatum`, 14, 22);

  const sorted = [...db.vehicles].sort((a, b) => {
    if (!a.apkVervaldatum && !b.apkVervaldatum) return a.kenteken.localeCompare(b.kenteken, 'nl');
    if (!a.apkVervaldatum) return 1;
    if (!b.apkVervaldatum) return -1;
    return a.apkVervaldatum.localeCompare(b.apkVervaldatum);
  });

  autoTable(doc, {
    startY: 28,
    head: [['Kenteken', 'Merk', 'APK datum', 'Status', 'Kleine beurt', 'Grote beurt', 'Chauffeur']],
    body: sorted.map((v) => {
      const apk = getApkStatus(v.apkVervaldatum, db.settings);
      return [
        v.kenteken,
        v.merk,
        formatDateNl(v.apkVervaldatum),
        apk.shortLabel,
        formatDateNl(v.kleineBeurt.volgendeDatum),
        formatDateNl(v.groteBeurt.volgendeDatum),
        v.chauffeur || '—',
      ];
    }),
    styles: { fontSize: 8, cellPadding: 2.3 },
    headStyles: { fillColor: [30, 58, 95], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(getSafeFilename('APK_Beurten_Overzicht', 'pdf'));
}

/**
 * Genereert printbare A4-kilometerformulieren om fysiek in één of alle bedrijfsbussen te leggen.
 * Voldoet aan de kolommen van de Belastingdienst voor sluitende rittenregistratie.
 */
export function exportMileageFormsPdf(
  vehicles: Vehicle[],
  bedrijfsnaam: string,
  periodeLabel?: string,
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const now = new Date();
  const defaultPeriod =
    periodeLabel ||
    now.toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' });

  vehicles.forEach((v, idx) => {
    if (idx > 0) doc.addPage('a4', 'landscape');

    // Kopregel
    doc.setFillColor(30, 58, 95);
    doc.rect(0, 0, 297, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.text('RITTEN- & KILOMETERREGISTRATIEFORMULIER (BELASTINGDIENST)', 14, 12.5);
    doc.setFontSize(11);
    doc.text(`Kenteken: ${v.kenteken}`, 235, 12.5);

    // Voertuiggegevens blok
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.text(`Bedrijf: ${bedrijfsnaam || '_______________________________'}`, 14, 29);
    doc.text(`Periode: ${defaultPeriod}`, 115, 29);
    doc.text(`Merk / Model: ${v.merk}${v.handelsbenaming ? ` ${v.handelsbenaming}` : ''}`, 195, 29);

    doc.text(`Chauffeur: ${v.chauffeur || '___________________________'}`, 14, 36);
    doc.text(
      `Beginstand maand: ${v.kilometerstand !== null ? formatKm(v.kilometerstand) : '_________________ km'}`,
      115,
      36,
    );
    doc.text(`APK geldig t/m: ${formatDateNl(v.apkVervaldatum)}`, 195, 36);

    // Invultabel voor 18 ritten per blad
    const rows = Array.from({ length: 18 }, () => ['', '', '', '', '', '', '', '', '']);
    autoTable(doc, {
      startY: 42,
      head: [
        [
          'Datum',
          'Begin km',
          'Eind km',
          'Totaal km',
          'Zakelijk / Privé',
          'Vertrekadres (incl. plaats)',
          'Bestemmingsadres (incl. plaats)',
          'Bezoeknaam / Opdracht / Doel',
          'Paraaf',
        ],
      ],
      body: rows,
      styles: {
        fontSize: 8,
        minCellHeight: 7.8,
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        lineColor: [148, 163, 184],
        lineWidth: 0.3,
      },
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 22 },
        2: { cellWidth: 22 },
        3: { cellWidth: 18 },
        4: { cellWidth: 24 },
        5: { cellWidth: 50 },
        6: { cellWidth: 50 },
        7: { cellWidth: 46 },
        8: { cellWidth: 15 },
      },
      margin: { left: 14, right: 14 },
    });

    // Voettekst met handtekening & controle-checklist
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      'Eindstand maand: __________________ km    |    Totaal zakelijk: ______________ km    |    Totaal privé: ______________ km    |    Handtekening chauffeur: __________________________',
      14,
      198,
    );
    doc.text(
      'Bewaar dit formulier in de bedrijfsbus en lever het aan het einde van de maand in bij de administratie (fiscale bewaarplicht: 7 jaar).',
      14,
      204,
    );
  });

  const label = vehicles.length === 1 ? `Kilometerformulier_${vehicles[0].kenteken}` : 'Kilometerformulieren_Alle_Bussen';
  doc.save(getSafeFilename(label, 'pdf'));
}

/**
 * Exporteert de volledige onderhoudshistorie van één specifieke bus naar PDF.
 */
export function exportVehicleHistoryPdf(vehicle: Vehicle, db: FleetDatabase): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logs = db.maintenanceLogs
    .filter((l) => l.vehicleId === vehicle.id)
    .sort((a, b) => b.datum.localeCompare(a.datum));

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(`Voertuigdossier ${vehicle.kenteken}`, 14, 16);

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${vehicle.merk}${vehicle.handelsbenaming ? ` ${vehicle.handelsbenaming}` : ''}  ·  Brandstof: ${vehicle.brandstof || '—'}  ·  Chauffeur: ${vehicle.chauffeur || '—'}`,
    14,
    22,
  );
  doc.text(
    `APK vervaldatum: ${formatDateNl(vehicle.apkVervaldatum)}  ·  Km-stand: ${formatKm(vehicle.kilometerstand)}  ·  Kleine beurt: ${formatDateNl(vehicle.kleineBeurt.laatsteDatum)}  ·  Grote beurt: ${formatDateNl(vehicle.groteBeurt.laatsteDatum)}`,
    14,
    28,
  );

  autoTable(doc, {
    startY: 35,
    head: [['Datum', 'Type', 'Werkzaamheden', 'Uitvoerder', 'Km-stand', 'Excl. BTW', 'Incl. BTW']],
    body:
      logs.length > 0
        ? logs.map((l) => [
            formatDateNl(l.datum),
            MAINTENANCE_TYPE_LABELS[l.type],
            l.titel,
            l.uitvoerder || '—',
            formatKm(l.kilometerstand),
            formatEuro(l.kostenExclBtw),
            formatEuro(l.kostenInclBtw),
          ])
        : [['—', '—', 'Nog geen onderhoudshistorie geregistreerd voor deze bus.', '—', '—', '—', '—']],
    styles: { fontSize: 8, cellPadding: 2.3 },
    headStyles: { fillColor: [30, 58, 95], textColor: 255 },
  });

  doc.save(getSafeFilename(`Onderhoudshistorie_${vehicle.kenteken}`, 'pdf'));
}

/**
 * Genereert een printbaar PDF-vel met scanbare QR-code stickers (8 per A4-pagina)
 * zodat elke bus zijn eigen QR-sticker krijgt die direct naar het mobiele incheckscherm opent.
 */
export async function exportQrStickersPdf(
  vehicles: Vehicle[],
  baseUrl: string,
  bedrijfsnaam: string,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const cleanBase = baseUrl.split('#')[0];

  const cols = 2;
  const rows = 4;
  const perPage = cols * rows;
  const marginX = 12;
  const marginY = 12;
  const gapX = 6;
  const gapY = 6;
  const cardW = (210 - marginX * 2 - gapX * (cols - 1)) / cols;
  const cardH = (297 - marginY * 2 - gapY * (rows - 1)) / rows;

  for (let i = 0; i < vehicles.length; i += 1) {
    const v = vehicles[i];
    if (i > 0 && i % perPage === 0) doc.addPage('a4', 'portrait');

    const slot = i % perPage;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    const qrUrl = `${cleanBase}#/incheck/${v.id}`;
    const qrDataUrl = await QRCode.toDataURL(qrUrl, {
      width: 280,
      margin: 1,
      errorCorrectionLevel: 'M',
    });

    // Kaartkader
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, cardW, cardH, 3, 3);

    // Gele NL kentekenbalk bovenaan
    doc.setFillColor(245, 196, 0);
    doc.rect(x + 6, y + 6, cardW - 12, 11, 'F');
    doc.setFillColor(0, 51, 153);
    doc.rect(x + 6, y + 6, 7, 11, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7);
    doc.text('NL', x + 7.7, y + 14.5);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(15);
    doc.setFont('courier', 'bold');
    doc.text(v.kenteken, x + cardW / 2 + 3, y + 13.7, { align: 'center' });

    // QR-code
    doc.addImage(qrDataUrl, 'PNG', x + 6, y + 21, 36, 36);

    // Tekst rechts naast QR
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(v.merk || 'Bedrijfsbus', x + 46, y + 28);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    if (v.handelsbenaming) doc.text(v.handelsbenaming.slice(0, 22), x + 46, y + 33);
    doc.text('Scan deze QR-code:', x + 46, y + 41);
    doc.text('• Km-stand invoeren', x + 46, y + 46);
    doc.text('• Wassen / km-formulier', x + 46, y + 50.5);
    doc.text('• Schade of defect melden', x + 46, y + 55);

    if (bedrijfsnaam) {
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(bedrijfsnaam, x + 6, y + cardH - 4);
    }
  }

  const name = vehicles.length === 1 ? `QR_Sticker_${vehicles[0].kenteken}` : 'QR_Stickers_Alle_Bussen';
  doc.save(getSafeFilename(name, 'pdf'));
}
