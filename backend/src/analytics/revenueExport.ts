import ExcelJS from 'exceljs'

export interface DailyRevenueExportOptions {
  from: string
  to: string
  portal: number
  portalName: string
}

export async function createDailyRevenueWorkbook(rows: any[], options: DailyRevenueExportOptions): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Quizard CMS'
  const sheet = workbook.addWorksheet('Daily Revenue Performance', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  })

  const fields = [
    ['Date', 'date', 14],
    ['Service', 'service_name', 28],
    ['Active Players', 'active_players', 16],
    ['Active Player Days', 'active_player_days', 20],
    ['Completed Rounds', 'completed_rounds', 20],
    ['Correct Answers', 'correct_answers', 18],
    ['Total Questions', 'total_questions', 18],
    ['Accuracy (%)', 'accuracy_pct', 18],
    ['Average Score', 'average_score', 18],
    ['Average Round Time (s)', 'average_round_seconds', 24],
    ['Renewal Payments', 'renewal_charging', 20],
    ['Successful Payments', 'total_charging', 22],
    ['Failed Payments', 'failed_payments', 20],
    ['Unverified Success Records', 'unverified_payments', 26],
    ['Unclassified Success Records', 'unclassified_payments', 28],
    ['New Paid Subscriptions', 'new_paid_subscriptions', 22],
    ['Current Campaign New Paid Subscriptions', 'current_campaign_new_paid_subscriptions', 36],
    ['Previous Campaign New Paid Subscriptions', 'previous_campaign_new_paid_subscriptions', 36],
    ['Organic New Paid Subscriptions', 'organic_new_paid_subscriptions', 28],
    ['Referral New Paid Subscriptions', 'referral_new_paid_subscriptions', 28],
    ['Revenue (BDT)', 'revenue', 18],
    ['Unsubscribe Count', 'cancellations', 20],
    ['Unsubscribe Rate', 'unsubscribe_rate_str', 18],
    ['Referral Growth', 'referral_growth', 18],
  ] as [string, string, number][]

  sheet.columns = fields.map(([, key, width]) => ({ key, width }))
  sheet.mergeCells(1, 1, 1, fields.length)
  sheet.getCell(1, 1).value = `Daily Revenue & User Performance Report - ${options.portalName || 'Quizard'}`
  sheet.getRow(1).height = 32
  sheet.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D9488' } }
  sheet.getCell(1, 1).font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 16 }
  sheet.getCell(1, 1).alignment = { vertical: 'middle', horizontal: 'center' }

  sheet.mergeCells(2, 1, 2, fields.length)
  sheet.getCell(2, 1).value = `Date Range: ${options.from} to ${options.to} · Portal: ${options.portalName} (ID: ${options.portal}) · Time Zone: Asia/Dhaka · Rows: ${rows.length}`
  sheet.getCell(2, 1).font = { color: { argb: 'FF475569' }, size: 11 }
  sheet.getRow(2).height = 20

  const values = rows.map(r => {
    const rowObj = {
      date: typeof r.date === 'string' ? r.date : (r.date?.toISOString ? r.date.toISOString().slice(0, 10) : String(r.date || '')),
      service_name: r.service_name || r.service_type || 'Unknown',
      active_players: Number(r.active_players || r.active_users || 0),
      failed_payments: r.failed_payment == null && r.renew_failed_payment == null ? null : Number(r.failed_payment || 0) + Number(r.renew_failed_payment || 0),
      unverified_payments: r.unverified_payments ?? null,
      unclassified_payments: r.unclassified_payments ?? null,
      active_player_days: r.active_player_days ?? r.active_players ?? null,
      completed_rounds: r.completed_rounds ?? null,
      correct_answers: r.correct_answers ?? null,
      total_questions: r.total_questions ?? null,
      accuracy_pct: r.accuracy_pct ?? null,
      average_score: r.average_score ?? null,
      average_round_seconds: r.average_round_seconds ?? null,
      renewal_charging: r.renewal_charging ?? null,
      total_charging: r.total_charging ?? null,
      new_paid_subscriptions: Number(r.new_paid_subscriptions || r.paid_subscription || 0),
      current_campaign_new_paid_subscriptions: Number(r.current_campaign_new_paid_subscriptions || 0),
      previous_campaign_new_paid_subscriptions: Number(r.previous_campaign_new_paid_subscriptions || 0),
      organic_new_paid_subscriptions: Number(r.organic_new_paid_subscriptions || 0),
      referral_new_paid_subscriptions: Number(
        r.referral_new_paid_subscriptions ?? (
          Number(r.organic_referral_new_paid_subscriptions || 0) +
          Number(r.current_campaign_referral_new_paid_subscriptions || 0) +
          Number(r.previous_campaign_referral_new_paid_subscriptions || 0)
        )
      ),
      revenue: Number(r.revenue || 0),
      unsubscribe_rate_str: typeof r.unsubscribe_rate_pct === 'number'
        ? `${r.unsubscribe_rate_pct.toFixed(2)}%`
        : (r.churn_growth_percentage != null ? `${Number(r.churn_growth_percentage).toFixed(2)}%` : 'Unavailable'),
      cancellations: r.cancellations ?? null,
      referral_growth: r.referral_growth ?? null
    }
    return fields.map(([, key]) => (rowObj as any)[key] ?? null)
  })

  sheet.addTable({
    name: 'DailyRevenueData',
    ref: 'A4',
    headerRow: true,
    totalsRow: false,
    style: { theme: 'TableStyleMedium2', showRowStripes: true },
    columns: fields.map(([name]) => ({ name, filterButton: true })),
    rows: values,
  })

  sheet.getRow(4).height = 26
  sheet.getColumn('date').numFmt = '@'
  sheet.getColumn('active_players').numFmt = '#,##0'
  sheet.getColumn('new_paid_subscriptions').numFmt = '#,##0'
  sheet.getColumn('current_campaign_new_paid_subscriptions').numFmt = '#,##0'
  sheet.getColumn('previous_campaign_new_paid_subscriptions').numFmt = '#,##0'
  sheet.getColumn('organic_new_paid_subscriptions').numFmt = '#,##0'
  sheet.getColumn('referral_new_paid_subscriptions').numFmt = '#,##0'
  sheet.getColumn('revenue').numFmt = '#,##0.00'
  sheet.getColumn('referral_growth').numFmt = '#,##0'

  sheet.eachRow((row, n) => {
    if (n > 4) {
      row.height = 22
      row.alignment = { vertical: 'middle' }
    }
  })
  sheet.pageSetup.printTitlesRow = '1:4'
  const methodology = workbook.addWorksheet('Definitions')
  methodology.columns = [{width: 30}, {width: 110}]
  methodology.addRows([
    ['Metric', 'Definition'],
    ['Active players', 'Daily view: distinct per date/service. Accumulated view: distinct over the selected period per service. Do not sum service counts for portal-wide unique users.'],
    ['Active player days', 'Sum of daily service player counts; a returning player contributes again on another day. Accumulated averages are weighted over all recorded rounds/questions.'],
    ['Completed rounds', 'Valid quiz summaries with a positive recorded question count; invalid/incomplete rounds excluded.'],
    ['Accuracy (%)', '100 × total correct answers / total questions. Average score is correct answers per completed round.'],
    ['Average round time (s)', 'Mean recorded elapsed seconds per completed round. Blank when there are no completed rounds.'],
    ['Revenue (BDT)', 'Deduplicated verified successful subscription and renewal amounts from provider evidence. Failed, unknown-type, unverified payments and refunds excluded.'],
    ['New vs renewal', 'New paid agreements use their first observed positive verified charge and check earlier payment history, independently of provider firstPayment flags. Later receipts on the agreement are renewals in this report.'],
    ['Campaign categories', 'Current: campaign-attributed subscription paid on its creation date. Previous: first paid later. Organic: no campaign. Referral overlaps these categories.'],
    ['Unsubscribe Rate', '100 × dated agreement cancellations / exposed registered or successful agreements. Period exposure counts each agreement once. Uncompleted checkouts and undated/inconsistent historical cancellations are excluded. Zero when exposure is zero.'],
    ['Referral Growth', 'Newly recorded referred buyers by link date, deduplicated across referral tables; attributed to buyer services known by period end. Not the number of referral payments.'],
    ['Scope', 'Quizard uses current CMS billing-service mapping and raw payment evidence. Other portals retain their legacy reporting source. No data in the workbook is a fabricated estimate of cash.'],
  ])
  methodology.getRow(1).font = {bold:true}
  methodology.eachRow(row => {row.alignment={vertical:'top',wrapText:true};row.height=44})
  return new Uint8Array(await workbook.xlsx.writeBuffer())
}

export async function createRevenueVerifyDetailsWorkbook(rows: any[], options: DailyRevenueExportOptions): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Quizard CMS'
  const sheet = workbook.addWorksheet('Revenue Verify Details', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  })

  const fields = [
    ['MSISDN', 'msisdn', 18],
    ['Campaign Name', 'campaign_name', 36],
    ['Company ID', 'company_id', 14],
    ['Campaign ID', 'campaign_id', 14],
    ['Payer', 'payer', 18],
    ['Service Type', 'serviceType', 20],
    ['Subscription Date', 'subscription_date', 22],
    ['Trx ID', 'trxId', 20],
    ['First Payment Date', 'first_payment_date', 22],
    ['Referral', 'referral', 18],
    ['Refer Date', 'refer_date', 22],
  ] as [string, string, number][]

  sheet.columns = fields.map(([, key, width]) => ({ key, width }))
  sheet.mergeCells(1, 1, 1, fields.length)
  sheet.getCell(1, 1).value = `Revenue Verify Details Report - ${options.portalName || 'Quizard'}`
  sheet.getRow(1).height = 32
  sheet.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D9488' } }
  sheet.getCell(1, 1).font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 16 }
  sheet.getCell(1, 1).alignment = { vertical: 'middle', horizontal: 'center' }

  sheet.mergeCells(2, 1, 2, fields.length)
  sheet.getCell(2, 1).value = `Date Range: ${options.from} to ${options.to} · Portal: ${options.portalName} (ID: ${options.portal}) · Time Zone: Asia/Dhaka · Records: ${rows.length}`
  sheet.getCell(2, 1).font = { color: { argb: 'FF475569' }, size: 11 }
  sheet.getRow(2).height = 20

  const formatDhakaDate = (d: any) => {
    if (!d) return ''
    try {
      const dt = typeof d === 'string' ? new Date(d) : d
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).format(dt).replace(',', '')
    } catch {
      return String(d)
    }
  }

  const values = rows.map(r => {
    const rowObj = {
      msisdn: r.msisdn ? String(r.msisdn) : '',
      campaign_name: r.campaign_name || '',
      company_id: r.company_id != null ? String(r.company_id) : '',
      campaign_id: r.campaign_id != null ? String(r.campaign_id) : '',
      payer: r.payer ? String(r.payer) : '',
      serviceType: r.serviceType || '',
      subscription_date: formatDhakaDate(r.subscription_date),
      trxId: r.trxId ? String(r.trxId) : '',
      first_payment_date: formatDhakaDate(r.first_payment_date),
      referral: r.referral ? String(r.referral) : '',
      refer_date: formatDhakaDate(r.refer_date)
    }
    return fields.map(([, key]) => (rowObj as any)[key] ?? null)
  })

  sheet.addTable({
    name: 'RevenueVerifyData',
    ref: 'A4',
    headerRow: true,
    totalsRow: false,
    style: { theme: 'TableStyleMedium2', showRowStripes: true },
    columns: fields.map(([name]) => ({ name, filterButton: true })),
    rows: values,
  })

  sheet.getRow(4).height = 26
  sheet.getColumn('msisdn').numFmt = '@'
  sheet.getColumn('payer').numFmt = '@'
  sheet.getColumn('trxId').numFmt = '@'
  sheet.getColumn('referral').numFmt = '@'

  sheet.eachRow((row, n) => {
    if (n > 4) {
      row.height = 22
      row.alignment = { vertical: 'middle' }
    }
  })
  sheet.pageSetup.printTitlesRow = '1:4'
  return new Uint8Array(await workbook.xlsx.writeBuffer())
}
