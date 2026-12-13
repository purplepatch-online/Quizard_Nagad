import ExcelJS from 'exceljs'
import type {ReportFilters} from './filters'

export const winnerStatusLabel=(status:unknown)=>({[-1]:'Disqualified',0:'Unreviewed',1:'Pending audit',2:'Approved',3:'Disbursed'}[Number(status)]||'Unknown')
export async function createWinnerWorkbook(period:'daily'|'weekly',rows:any[],filters:ReportFilters){
 const workbook=new ExcelJS.Workbook()
 workbook.creator='Quizard CMS'
 const sheet=workbook.addWorksheet(period==='weekly'?'Weekly Winners':'Daily Winners',{views:[{state:'frozen',ySplit:4}],pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}})
 const fields=[['ID','id',14],['Player Name','player_name',26],['MSISDN','msisdn',18],['Payer','payer',18],['Quiz / Tournament','quiz_name',30],['Event ID','event_id',12],['Service Type','service_type',18],['Category','category',18],['Right Count','score',14],['Time Taken (s)','time_taken',16],['Serial No','rank',12],['User ID','user_id',14],...(period==='weekly'?[['Week Start Date','period_start',18],['Week End Date','period_end',18]]:[['Date','date',18]]),['Portal ID','portal_id',12],['Audit Status','audit_status',18],['Prize Amount (BDT)','prize',20],['Paid Amount (BDT)','paid',20],['Payer Source','payer_source',24]] as [string,string,number][]
 sheet.columns=fields.map(([,key,width])=>({key,width}))
 sheet.mergeCells(1,1,1,fields.length)
 sheet.getCell(1,1).value=`Quizard ${period==='weekly'?'Weekly':'Daily'} Winner Report`
 sheet.getRow(1).height=32
 sheet.getCell(1,1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF4F46E5'}}
 sheet.getCell(1,1).font={bold:true,color:{argb:'FFFFFFFF'},size:18}
 sheet.getCell(1,1).alignment={vertical:'middle',horizontal:'center'}
 sheet.mergeCells(2,1,2,fields.length)
 sheet.getCell(2,1).value=`${filters.from} to ${filters.to} · Asia/Dhaka (UTC+6) · ${rows.length} winners · ${filters.eventId?`Quiz ${filters.eventId}`:'All quizzes'} · Status: ${filters.status||'All'}${filters.q?` · Search: ${filters.q}`:''}`
 sheet.getCell(2,1).font={color:{argb:'FF475569'},size:11}
 const values=rows.map(row=>{const r={...row,audit_status:winnerStatusLabel(row.status),prize:row.expected_minor==null?null:Number(row.expected_minor)/100,paid:row.paid_amount==null?null:Number(row.paid_amount)};return fields.map(([,key])=>r[key]??null)})
 sheet.addTable({name:'WinnerData',ref:'A4',headerRow:true,totalsRow:false,style:{theme:'TableStyleMedium2',showRowStripes:true},columns:fields.map(([name])=>({name,filterButton:true})),rows:values})
 sheet.getRow(4).height=26
 for(const key of ['id','msisdn','payer','user_id','event_id']) sheet.getColumn(key).numFmt='@'
 for(const key of ['prize','paid']) sheet.getColumn(key).numFmt='#,##0.00'
 sheet.eachRow((row,n)=>{if(n>4){row.height=24;row.alignment={vertical:'middle'}}})
 sheet.pageSetup.printTitlesRow='1:4'
 return new Uint8Array(await workbook.xlsx.writeBuffer())
}
