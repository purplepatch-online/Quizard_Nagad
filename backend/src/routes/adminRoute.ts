import {previewPrizes,ruleVersions,saveRuleVersion} from '../analytics/ruleControllers'
import { Hono } from 'hono'
import { bulkCreateAdminQuestions, bulkModerateAdminQuestions, confirmAdminReferralPayment, createAdminQuestion, deleteAdminQuestion, getAdminOverview, getAdminQuestionCategories, getAdminQuestions, getAdminReferralPayments, getAdminRules, getAdminWinners, updateAdminQuestion, updateAdminQuestionStatus, updateAdminRule, updateAdminWinnerStatus } from '../controllers/adminControllers'

import { deleteRule, saveRule } from '../controllers/adminRuleControllers'

const route = new Hono()
route.get('/admin/overview', getAdminOverview)
route.get('/admin/questions', getAdminQuestions)
route.get('/admin/question-categories', getAdminQuestionCategories)
route.get('/admin/rules', getAdminRules)
route.post('/admin/rules/prize-preview',previewPrizes)
route.get('/admin/rules/:id/versions',ruleVersions)
route.post('/admin/rules/:id/versions',saveRuleVersion)
route.post('/admin/rules', saveRule(true))
route.post('/admin/questions', createAdminQuestion)
route.post('/admin/questions/bulk', bulkCreateAdminQuestions)
route.post('/admin/questions/bulk-action', bulkModerateAdminQuestions)
route.put('/admin/questions/:id', updateAdminQuestion)
route.put('/admin/questions/:id/status', updateAdminQuestionStatus)
route.delete('/admin/questions/:id', deleteAdminQuestion)
route.get('/admin/winners', getAdminWinners)
route.put('/admin/winners/:type/:id/status', updateAdminWinnerStatus)
route.get('/admin/referral-payments', getAdminReferralPayments)
route.put('/admin/referral-payments/:id/confirm', confirmAdminReferralPayment)
route.put('/admin/rules/:id', saveRule(false))
route.delete('/admin/rules/:id', deleteRule)
export default route
