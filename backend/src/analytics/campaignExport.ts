import ExcelJS from 'exceljs'
import type { ReportFilters } from './filters'

export async function createCampaignWorkbook(rows: any[], filters: ReportFilters) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Quizard CMS'
  const sheet = workbook.addWorksheet('Campaign Performance', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  })

  const fields: [string, string, number][] = [
    ['Date', 'date', 14],
    ['Campaign ID', 'campaign_id', 14],
    ['Campaign Name', 'campaign_name', 36],
    ['Vendor Name', 'vendor_name', 20],
    ['Landing page visitor', 'landing_page_visitors', 20],
    ['Click on Registration', 'click_on_reg', 22],
    ['Registration', 'registrations', 16],
    ['Subscription', 'subscriptions', 16],
    ['Paid Subscriptions', 'paid_subscriptions', 18],
    ['Previous Paid Subscriptions', 'previous_paid_subscriptions', 26],
    ['Total Paid Subscriptions', 'total_paid_subscriptions', 22],
    ['Churn', 'churn', 12],
    ['Success Rate', 'success_rate_label', 14],
    ['Postback', 'postbacks', 12],
    ['Lookback', 'lookback_days', 12],
    ['New Cohort Revenue (BDT)', 'new_cohort_revenue_bdt', 26],
    ['Previous Cohort Revenue (BDT)', 'previous_cohort_revenue_bdt', 28],
    ['Revenue (BDT)', 'revenue_bdt', 20],
  ]

  sheet.columns = fields.map(([, key, width]) => ({ key, width }))

  // Title Banner matching Image 1
  sheet.mergeCells(1, 1, 1, fields.length)
  sheet.getCell(1, 1).value = 'CampaignReportExport'
  sheet.getRow(1).height = 28
  sheet.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }
  sheet.getCell(1, 1).font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 16 }
  sheet.getCell(1, 1).alignment = { vertical: 'middle', horizontal: 'center' }

  // Subtitle / Filters summary
  sheet.mergeCells(2, 1, 2, fields.length)
  sheet.getCell(2, 1).value = `Period: ${filters.from} to ${filters.to} · Asia/Dhaka (UTC+6) · ${rows.length} records${filters.vendorId ? ` · Vendor ${filters.vendorId}` : ''}${filters.campaignId ? ` · Campaign ${filters.campaignId}` : ''}${filters.q ? ` · Filter: ${filters.q}` : ''}`
  sheet.getCell(2, 1).font = { color: { argb: 'FF64748B' }, size: 10 }
  sheet.getRow(2).height = 18

  // Empty row 3
  sheet.getRow(3).height = 8

  // Header row 4
  const headerRow = sheet.getRow(4)
  headerRow.height = 24
  fields.forEach(([label], idx) => {
    const cell = headerRow.getCell(idx + 1)
    cell.value = label
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }
    cell.font = { bold: true, color: { argb: 'FF0F172A' }, size: 10 }
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
    }
    cell.alignment = {
      vertical: 'middle',
      horizontal: ['date', 'campaign_id', 'postbacks', 'lookback_days'].includes(fields[idx][1])
        ? 'center'
        : ['landing_page_visitors', 'click_on_reg', 'registrations', 'subscriptions', 'paid_subscriptions', 'previous_paid_subscriptions', 'total_paid_subscriptions', 'churn', 'revenue_bdt', 'success_rate_label'].includes(fields[idx][1])
        ? 'right'
        : 'left'
    }
  })

  // Data rows
  rows.forEach((row, i) => {
    const successRateVal = row.success_rate != null ? Number(row.success_rate) : 0
    const newPaidVal = Number(row.paid_subscriptions ?? row.confirmed_payments ?? 0)
    const prevPaidVal = Number(row.previous_paid_subscriptions ?? 0)
    const totalPaidVal = Number(row.total_paid_subscriptions ?? (newPaidVal + prevPaidVal))
    const r = sheet.addRow({
      date: row.date || '—',
      campaign_id: Number(row.campaign_id || row.id || 0),
      campaign_name: row.campaign_name || row.name || '—',
      vendor_name: row.vendor_name || row.vendor || 'Unassigned',
      landing_page_visitors: Number(row.landing_page_visitors ?? row.visits ?? 0),
      click_on_reg: Number(row.click_on_reg ?? row.visitor_sessions ?? 0),
      registrations: Number(row.registrations ?? 0),
      subscriptions: Number(row.subscriptions ?? row.checkouts ?? 0),
      paid_subscriptions: newPaidVal,
      previous_paid_subscriptions: prevPaidVal,
      total_paid_subscriptions: totalPaidVal,
      churn: Number(row.churn ?? 0),
      success_rate_label: `${successRateVal.toFixed(0)}%`,
      postbacks: Number(row.postbacks ?? 0),
      lookback_days: Number(row.lookback_days ?? 0),
      new_cohort_revenue_bdt: Number(row.revenue_bdt || 0),
      previous_cohort_revenue_bdt: Number(row.total_revenue_bdt ?? row.revenue_bdt ?? 0) - Number(row.revenue_bdt || 0),
      revenue_bdt: Number(row.total_revenue_bdt ?? row.revenue_bdt ?? 0),
    })
    r.height = 20
    const isEven = i % 2 === 0
    r.eachCell((cell, colNumber) => {
      cell.font = { size: 9, color: { argb: 'FF1E293B' } }
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFF1F5F9' } }
      }
      if (isEven) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAFAFA' } }
      }
      const key = fields[colNumber - 1][1]
      if (['date', 'campaign_id', 'postbacks', 'lookback_days'].includes(key)) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' }
      } else if (['landing_page_visitors', 'click_on_reg', 'registrations', 'subscriptions', 'paid_subscriptions', 'previous_paid_subscriptions', 'total_paid_subscriptions', 'churn', 'revenue_bdt', 'success_rate_label'].includes(key)) {
        cell.alignment = { vertical: 'middle', horizontal: 'right' }
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' }
      }
    })
  })

  return new Uint8Array(await workbook.xlsx.writeBuffer())
}
