import ExcelJS from 'exceljs'
import { jsPDF } from 'jspdf'
import { autoTable } from 'jspdf-autotable'
import type { Activite, TableauDeBord } from '../shared/types.ts'
import { PRIORITES, STATUTS, TYPES } from '../shared/types.ts'

export interface Rapport { tdb: TableauDeBord; activites: Activite[]; perimetre: string; du: string; au: string; edite: string }

const VERT = 'FF0B4F3A'
const jj = (d: string | null) => (d ? d.split('-').reverse().join('/') : '')
const p = (n: number | null) => (n === null ? '-' : `${Math.round(n)} %`)
const n1 = (n: number | null) => (n === null ? '-' : n.toFixed(1).replace('.', ','))

function indicateurs(t: TableauDeBord): [string, string][] {
  const i = t.indicateurs
  return [
    ['Activités prévues', String(i.prevues)], ['Activités réalisées', String(i.realisees)],
    ['Activités en retard', String(i.en_retard)], ["Taux d'exécution", p(i.taux_execution)],
    ['Respect des délais', p(i.taux_delais)], ['Qualité moyenne /100', n1(i.qualite)], ['Impact moyen /100', n1(i.impact)],
  ]
}

export async function excel(r: Rapport) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Suivi DCSI'
  const entete = (ws: ExcelJS.Worksheet, ligne: number) => {
    const l = ws.getRow(ligne)
    l.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    l.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERT } } })
    l.alignment = { vertical: 'middle', wrapText: true }
  }
  const s = wb.addWorksheet('Synthèse')
  s.columns = [{ width: 34 }, { width: 60 }]
  s.addRow(['Suivi des activités des DCSI']).font = { bold: true, size: 14 }
  s.addRow(['Période (échéance)', `${jj(r.du)} au ${jj(r.au)}`])
  s.addRow(['Périmètre', r.perimetre])
  s.addRow(['Édité le', jj(r.edite)])
  s.addRow([])
  s.addRow(['Indicateur', 'Valeur'])
  entete(s, 6)
  const i = r.tdb.indicateurs
  const valeurs: [string, number | null, string?][] = [
    ['Activités prévues', i.prevues], ['Activités réalisées', i.realisees], ['Activités en retard', i.en_retard],
    ["Taux d'exécution", i.taux_execution === null ? null : i.taux_execution / 100, '0%'],
    ['Respect des délais', i.taux_delais === null ? null : i.taux_delais / 100, '0%'],
    ['Qualité moyenne (/100)', i.qualite, '0.0'], ['Impact moyen (/100)', i.impact, '0.0'],
  ]
  for (const [l, v, f] of valeurs) {
    const c = s.addRow([l, v]).getCell(2)
    c.alignment = { horizontal: 'left' }
    if (f) c.numFmt = f
  }

  const c = wb.addWorksheet('Classement', { views: [{ state: 'frozen', ySplit: 1 }] })
  c.columns = [
    { header: 'Rang', width: 7 }, { header: 'Direction', width: 52 }, { header: 'Ministère', width: 52 },
    { header: 'Note /100', width: 10, style: { numFmt: '0.0' } }, { header: 'Avant bonus/malus', width: 12, style: { numFmt: '0.0' } },
    { header: 'Provisoire', width: 11 }, { header: 'Prévues', width: 9 }, { header: 'Réalisées', width: 10 }, { header: 'En retard', width: 10 },
    { header: 'Réalisation (%)', width: 12, style: { numFmt: '0.0' } }, { header: 'Délais (%)', width: 10, style: { numFmt: '0.0' } },
    { header: 'Qualité', width: 9, style: { numFmt: '0.0' } }, { header: 'Impact', width: 9, style: { numFmt: '0.0' } },
  ]
  for (const l of r.tdb.classement) {
    const x = l.stats
    c.addRow([l.rang, l.direction, l.ministere, l.note.note, l.note.base, l.note.provisoire ? 'Oui' : 'Non', x.prevues, x.realisees, x.en_retard, x.taux_realisation, x.taux_delais, x.qualite, x.impact])
  }
  entete(c, 1)

  const a = wb.addWorksheet('Activités', { views: [{ state: 'frozen', ySplit: 1 }] })
  const date = { numFmt: 'dd/mm/yyyy' }
  a.columns = [
    { header: 'Référence', width: 15 }, { header: 'Titre', width: 52 }, { header: 'Type', width: 17 }, { header: 'Ministère', width: 14 },
    { header: 'Direction', width: 48 }, { header: 'Service', width: 36 }, { header: 'Responsable', width: 24 }, { header: 'Lieu', width: 18 },
    { header: 'Priorité', width: 10 }, { header: 'Début', width: 12, style: date }, { header: 'Échéance', width: 12, style: date },
    { header: 'Réalisation', width: 12, style: date }, { header: 'Statut', width: 12 }, { header: 'En retard', width: 10 },
    { header: 'Qualité', width: 9 }, { header: 'Impact', width: 9 },
  ]
  const d = (v: string | null) => (v ? new Date(`${v}T00:00:00Z`) : null)
  for (const x of r.activites) {
    a.addRow([x.reference, x.titre, TYPES[x.type], x.ministere_sigle, x.direction_nom, x.service_nom, x.responsable, x.lieu, PRIORITES[x.priorite],
      d(x.date_debut), d(x.date_fin), d(x.date_realisation), STATUTS[x.statut], x.en_retard ? 'Oui' : 'Non', x.note_qualite, x.note_impact])
  }
  entete(a, 1)
  a.autoFilter = { from: 'A1', to: 'P1' }
  return Buffer.from(await wb.xlsx.writeBuffer())
}

export function pdf(r: Rapport) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const vert: [number, number, number] = [11, 79, 58]
  const largeur = 210
  doc.setFillColor(...vert).rect(0, 0, largeur, 26, 'F')
  doc.setFillColor(0, 158, 96).rect(0, 26, 70, 1.2, 'F')
  doc.setFillColor(252, 209, 22).rect(70, 26, 70, 1.2, 'F')
  doc.setFillColor(58, 117, 196).rect(140, 26, 70, 1.2, 'F')
  doc.setTextColor(255).setFont('helvetica', 'bold').setFontSize(16).text('Rapport de suivi des DCSI', 14, 12)
  doc.setFont('helvetica', 'normal').setFontSize(9.5).text(`Échéances du ${jj(r.du)} au ${jj(r.au)}  -  Édité le ${jj(r.edite)}`, 14, 19)
  doc.setTextColor(40).setFontSize(9.5)
  const lignes = doc.splitTextToSize(`Périmètre : ${r.perimetre}`, 182)
  doc.text(lignes, 14, 35)
  let y = 35 + lignes.length * 4.5 + 3

  const commun = {
    margin: { left: 14, right: 14, bottom: 18, top: 16 },
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.8, textColor: 40, lineColor: 225, lineWidth: 0.1 },
    headStyles: { fillColor: vert, textColor: 255 }, rowPageBreak: 'avoid',
  } as const
  const titre = (t: string) => {
    if (y > 250) { doc.addPage(); y = 18 }
    doc.setFont('helvetica', 'bold').setFontSize(11.5).setTextColor(...vert).text(t, 14, y)
    y += 3
  }
  const table = (head: string[], body: string[][], columnStyles: Record<number, any> = {}) => {
    autoTable(doc, { ...commun, startY: y, head: [head], body, columnStyles })
    y = (doc as any).lastAutoTable.finalY + 10
  }
  const dr = { halign: 'right' }

  titre('Indicateurs clés')
  const ind = indicateurs(r.tdb)
  table(ind.map((x) => x[0]), [ind.map((x) => x[1])])
  titre('Classement des directions')
  table(['Rang', 'Direction', 'Ministère', 'Note /100', 'Réalisation', 'Délais', 'Qualité', 'Impact'],
    r.tdb.classement.map((l) => [l.rang ? String(l.rang) : '-', l.direction, l.ministere_sigle, n1(l.note.note) + (l.note.note !== null && l.note.provisoire ? ' *' : ''),
      p(l.stats.taux_realisation), p(l.stats.taux_delais), n1(l.stats.qualite), n1(l.stats.impact)]),
    { 0: { cellWidth: 12 }, 1: { cellWidth: 62 }, 3: { ...dr, fontStyle: 'bold' }, 4: dr, 5: dr, 6: dr, 7: dr })
  if (r.tdb.classement.some((l) => l.note.note !== null && l.note.provisoire)) {
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(90).text('* Note provisoire : qualité et impact non encore évalués.', 14, y - 5)
  }
  titre('Répartition par type')
  table(['Type', 'Prévues', 'Réalisées'], r.tdb.par_type.map((t) => [TYPES[t.type], String(t.prevues), String(t.realisees)]), { 1: dr, 2: dr })
  const retards = r.activites.filter((a) => a.en_retard).sort((a, b) => a.date_fin.localeCompare(b.date_fin))
  titre(`Activités en retard (${retards.length})`)
  table(['Référence', 'Titre', 'Direction', 'Responsable', 'Échéance'],
    retards.length ? retards.map((a) => [a.reference, a.titre, `${a.ministere_sigle} / ${a.direction_sigle}`, a.responsable, jj(a.date_fin)]) : [['-', 'Aucune activité en retard', '', '', '']],
    { 0: { cellWidth: 25 }, 1: { cellWidth: 68 }, 4: { cellWidth: 20 } })

  const total = doc.getNumberOfPages()
  for (let k = 1; k <= total; k++) {
    doc.setPage(k)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(110)
    doc.text('Suivi DCSI - document interne', 14, 289).text(`Page ${k} / ${total}`, 196, 289, { align: 'right' })
  }
  return Buffer.from(doc.output('arraybuffer'))
}
