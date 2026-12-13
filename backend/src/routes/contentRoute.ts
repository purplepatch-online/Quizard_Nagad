import { recordContentRead } from '../controllers/contentReadControllers'
import { Hono } from 'hono'
import { archiveAdminContent, createAdminContent, deleteAdminContent, getAdminContent, getContentFeed, getContentSitemap, getPublishedContentBySlug, publishAdminContent, recordContentClick, revealContentAnswer, triggerContentClickFlush, unpublishAdminContent, updateAdminContent } from '../controllers/contentControllers'
import { createGeneratedStory, deleteSourceAsset, downloadNextContentTopic, getGenerationHistoryItem, getGenerationResources, getSourceAssets, prepareSourceAsset, uploadSourceAsset } from '../controllers/contentAuthoringControllers'

const route = new Hono()
route.get('/content', getContentFeed)
route.get('/content/sitemap', getContentSitemap)
route.get('/content-sitemap', getContentSitemap)
route.get('/content/:slug', getPublishedContentBySlug)
route.post('/content/:identifier/click', recordContentClick)
route.post('/content/:slug/read/start', c => c.json({ error: 'Read sessions have been retired. Post visitorId directly to /read.' }, 410))
route.post('/content/:slug/read', recordContentRead)
route.get('/content/:contentId/quizzes/:quizId/answer', revealContentAnswer)
route.post('/admin/content/clicks/flush', triggerContentClickFlush)
route.get('/admin/content', getAdminContent)
route.post('/admin/content', createAdminContent)
route.get('/admin/content/source-assets', getSourceAssets)
route.post('/admin/content/source-assets', uploadSourceAsset)
route.post('/admin/content/source-assets/:id/extract', prepareSourceAsset)
route.delete('/admin/content/source-assets/:id', deleteSourceAsset)
route.get('/admin/content/generation/resources', getGenerationResources)
route.get('/admin/content/generation/sessions/:id', getGenerationHistoryItem)
route.post('/admin/content/generation', createGeneratedStory)
route.post('/admin/content/generation/topics/next', downloadNextContentTopic)
route.put('/admin/content/:id', updateAdminContent)
route.delete('/admin/content/:id', deleteAdminContent)
route.post('/admin/content/:id/publish', publishAdminContent)
route.post('/admin/content/:id/unpublish', unpublishAdminContent)
route.post('/admin/content/:id/archive', archiveAdminContent)
export default route
