import ExcelJS from 'exceljs'
import type { ReportFilters } from './filters'

export const referralStatusLabel = (status: unknown) => {
  const s = String(status ?? '').toUpperCase()
  if (['CONFIRMED', 'APPROVED', 'SUBSCRIPTION_CREDITED', 'EARNED'].includes(s)) return 'Confirmed'
  if (['PENDING', 'UNREVIEWED'].includes(s)) return 'Pending'
  if (['FORFEITED_UNSUBSCRIBED', 'FORFEITED', 'DISQUALIFIED'].includes(s)) return 'Forfeited'
  return s || 'Pending'
}

export async function createReferralWorkbook(topic: string, rows: any[], filters: ReportFilters) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Quizard CMS'
  const isCommissions = topic === 'commissions'
  const sheet = workbook.addWorksheet(isCommissions ? 'Referral Commissions' : 'Referral Relationships', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  })

  const fields: [string, string, number][] = isCommissions ? [
    ['Record ID', 'id', 16],
    ['Date & Time (Asia/Dhaka)', 'date', 22],
    ['Commission Type', 'commission_type', 22],
    ['Tournament / Event', 'event_name', 26],
    ['Event ID', 'event_id', 12],
    ['Referrer Name', 'referrer_name', 22],
    ['Referrer Phone', 'referrer_msisdn', 18],
    ['Referrer Payer', 'referrer_payer', 18],
    ['Referrer ID', 'referrer_id', 14],
    ['Referrer Subscribed', 'referrer_is_subscribed', 18],
    ['Referred Player', 'buyer_name', 22],
    ['Referred Phone', 'buyer_msisdn', 18],
    ['Referred User ID', 'buyer_id', 14],
    ['Base Price (BDT)', 'base_price', 16],
    ['Price Paid (BDT)', 'price_paid', 16],
    ['Commission (BDT)', 'commission_amount', 18],
    ['Status', 'status_label', 16],
  ] : [
    ['Relationship ID', 'id', 16],
    ['Date & Time (Asia/Dhaka)', 'date', 22],
    ['Referrer Name', 'referrer_name', 22],
    ['Referrer Phone', 'referrer_msisdn', 18],
    ['Referrer Payer', 'referrer_payer', 18],
    ['Referrer ID', 'referrer_id', 14],
    ['Referred Player', 'buyer_name', 22],
    ['Referred Phone', 'buyer_msisdn', 18],
    ['Referred User ID', 'buyer_id', 14],
    ['Referral Code', 'referral_code', 18],
    ['Bonus XP', 'bonus_xp', 14],
    ['Tournament Purchases', 'events_purchased', 20],
    ['Commission (BDT)', 'commission_amount', 18],
    ['Status', 'status_label', 16],
  ]

  sheet.columns = fields.map(([, key, width]) => ({ key, width }))
  sheet.mergeCells(1, 1, 1, fields.length)
  sheet.getCell(1, 1).value = `Quizard ${isCommissions ? 'Referral Commissions' : 'Referral Relationships'} Report`
  sheet.getRow(1).height = 32
  sheet.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } }
  sheet.getCell(1, 1).font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 18 }
  sheet.getCell(1, 1).alignment = { vertical: 'middle', horizontal: 'center' }

  sheet.mergeCells(2, 1, 2, fields.length)
  sheet.getCell(2, 1).value = `${filters.from} to ${filters.to} · Asia/Dhaka (UTC+6) · ${rows.length} records · Status: ${filters.status || 'All'}${filters.eventId ? ` · Quiz ${filters.eventId}` : ''}${filters.q ? ` · Search: ${filters.q}` : ''}`
  sheet.getCell(2, 1).font = { color: { argb: 'FF475569' }, size: 11 }

  const values = rows.map(row => {
    const r = {
      ...row,
      status_label: referralStatusLabel(row.status),
      referrer_is_subscribed: row.referrer_is_subscribed ? 'Yes' : 'No',
      referrer_msisdn: row.referrer_msisdn ? (String(row.referrer_msisdn).length === 10 && !String(row.referrer_msisdn).startsWith('0') ? `0${row.referrer_msisdn}` : String(row.referrer_msisdn)) : '',
      referrer_payer: row.referrer_payer ? (String(row.referrer_payer).length === 10 && !String(row.referrer_payer).startsWith('0') ? `0${row.referrer_payer}` : String(row.referrer_payer)) : '',
      buyer_msisdn: row.buyer_msisdn ? (String(row.buyer_msisdn).length === 10 && !String(row.buyer_msisdn).startsWith('0') ? `0${row.buyer_msisdn}` : String(row.buyer_msisdn)) : '',
      commission_amount: Number(row.commission_amount || 0),
      base_price: row.base_price != null ? Number(row.base_price) : null,
      price_paid: row.price_paid != null ? Number(row.price_paid) : null,
    }
    return fields.map(([, key]) => r[key] ?? '')
  })

  sheet.addTable({
    name: isCommissions ? 'ReferralCommissionsData' : 'ReferralRelationshipsData',
    ref: 'A4',
    headerRow: true,
    totalsRow: false,
    style: { theme: 'TableStyleMedium2', showRowStripes: true },
    columns: fields.map(([name]) => ({ name, filterButton: true })),
    rows: values,
  })

  sheet.getRow(4).height = 26
  const existingKeys = new Set(fields.map(([, key]) => key))
  for (const key of ['id', 'referrer_msisdn', 'referrer_payer', 'referrer_id', 'buyer_msisdn', 'buyer_id', 'referral_code', 'event_id']) {
    if (existingKeys.has(key)) sheet.getColumn(key).numFmt = '@'
  }
  for (const key of ['commission_amount', 'base_price', 'price_paid']) {
    if (existingKeys.has(key)) sheet.getColumn(key).numFmt = '#,##0.00'
  }
  sheet.eachRow((row, n) => {
    if (n > 4) {
      row.height = 24
      row.alignment = { vertical: 'middle' }
    }
  })
  sheet.pageSetup.printTitlesRow = '1:4'
  return new Uint8Array(await workbook.xlsx.writeBuffer())
}
