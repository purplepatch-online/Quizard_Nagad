import { Hono } from 'hono'
import {
  getReportEmailSettingsHandler, saveReportEmailSettingsHandler, campaignReportEmailHandler, campaignReportEmailPreviewHandler,
  getAnalyticsEvents,
  getContentAnalytics,
  getUserAnalytics,
  getUserAnalyticsDetail,
  getUnifiedReport,
  getUserAnalyticsSubReport,
  getAnalyticsMetadata,
  getDailyRevenueAnalytics,
  getRevenueVerifyDetails,
  exportDailyRevenueAnalytics,
  exportRevenueVerifyDetailsAnalytics,
  exportWinnerAnalytics,
  exportReferralAnalytics,
  exportCampaignAnalytics,
  sendDailyRevenueEmailHandler,
  previewDailyRevenueEmailHandler,
} from '../controllers/analyticsReportControllers'

const route = new Hono()

route.get('/admin/analytics/email-settings',getReportEmailSettingsHandler)
route.put('/admin/analytics/email-settings',saveReportEmailSettingsHandler)
route.post('/admin/analytics/campaigns/send-email',campaignReportEmailHandler)
route.get('/admin/analytics/campaigns/preview-email',campaignReportEmailPreviewHandler)

// Daily revenue report & email endpoints
route.get('/admin/analytics/revenue/daily', getDailyRevenueAnalytics)
route.get('/admin/analytics/daily-revenue', getDailyRevenueAnalytics)
route.get('/admin/analytics/revenue/export', exportDailyRevenueAnalytics)
route.get('/admin/analytics/daily-revenue/export', exportDailyRevenueAnalytics)

// Revenue verification details report & export
route.get('/admin/analytics/revenue/verify-details', getRevenueVerifyDetails)
route.get('/admin/analytics/revenue/verify-details/export', exportRevenueVerifyDetailsAnalytics)

route.post('/admin/analytics/revenue/send-email', sendDailyRevenueEmailHandler)
route.post('/admin/analytics/daily-revenue/send-email', sendDailyRevenueEmailHandler)
route.get('/admin/analytics/revenue/preview-email', previewDailyRevenueEmailHandler)
route.get('/admin/analytics/daily-revenue/preview-email', previewDailyRevenueEmailHandler)

// Existing specific endpoints
route.get('/admin/analytics/events', getAnalyticsEvents)
route.get('/admin/analytics/content', getContentAnalytics)
route.get('/admin/analytics/users', getUserAnalytics)
route.get('/admin/analytics/users/:id', getUserAnalyticsDetail)
route.get('/admin/analytics/users/:id/:report', getUserAnalyticsSubReport)

route.get('/admin/analytics/winners/export', exportWinnerAnalytics)
route.get('/admin/analytics/referrals/export', exportReferralAnalytics)
route.get('/admin/analytics/campaigns/export', exportCampaignAnalytics)
route.get('/admin/analytics/campaign/export', exportCampaignAnalytics)

// Unified endpoints
route.get('/admin/analytics/metadata', getAnalyticsMetadata)
route.get('/admin/analytics/overview', getUnifiedReport)
route.get('/admin/analytics/report/:section', getUnifiedReport)
route.get('/admin/analytics/report/:section/:topic', getUnifiedReport)
route.get('/admin/analytics/:section/:topic', getUnifiedReport)

export default route

