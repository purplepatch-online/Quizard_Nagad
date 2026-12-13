# AI Story Studio & Content Publishing

## 1. Overview

The AI Story Studio empowers CMS editors to generate long-form, culturally nuanced Bengali educational articles and story content from scanned historical books, PDF documents, and topic outlines using Google Gemini and local OCR engines.

---

## 2. Infrastructure & Configuration

Configured in the backend environment (`.env`):
- `GEMINI_API_KEY`: Server-side API key for Google Gemini
- `GEMINI_CONTENT_MODEL`: Defaults to `gemini-3.5-flash`
- `GEMINI_CONTENT_MAX_OUTPUT_TOKENS`: Defaults to `24000`
- `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`: S3-compatible credentials
- `MINIO_CONTENT_SOURCE_BUCKET`: Dedicated private bucket for uploaded source books and PDFs (no public-read)
- `TESSERACT_LANGS`: `ben+eng` (Bengali and English)

---

## 3. PDF OCR & Text Extraction Pipeline

```mermaid
flowchart TD
    A["Upload PDF Source (up to 200 MiB)"] --> B["Save to MinIO Private Bucket"]
    B --> C{"Text Cache Exists in PostgreSQL?"}
    C -- Yes --> D["Load Cached Passages (up to 60k chars)"]
    C -- No --> E["Render Pages via Poppler (pdftoppm)"]
    E --> F["Perform Local OCR via Tesseract.js (ben+eng)"]
    F --> G["Cache Extracted Text by Page in PostgreSQL"]
    G --> D
    D --> H["Send Structured Prompt to Gemini AI"]
    H --> I{"Word Count = 1,800 - 2,000?"}
    I -- No --> J["Focused Length Correction Request"]
    J --> I
    I -- Yes --> K["Save Draft Article in quizard_story_articles"]
```

### PDF Text Caching (`source_pdf_text_cache`)
Extracted page text and OCR progress are persisted in PostgreSQL. Subsequent drafts or regenerations referencing the same uploaded source file bypass OCR entirely, reducing generation latency from minutes to seconds.

---

## 4. Quality Controls & Anti-Duplication
1. **Target Word Count:** Strict enforcement of 1,800–2,000 words per story body (excluding citations).
2. **Catalog History Checking:** Every generation request receives a compact summary of existing Quizard stories and prior drafts, rejecting repetitive titles and themes.
3. **Draft Workflow:** Generated content remains in `draft` status until reviewed and scheduled by an editor.

---

## 5. Scheduled Publishing

Editors configure `scheduled_at` in Asia/Dhaka. VPS cron invokes `scripts/publish-scheduled-content.sh` once per minute. The command publishes due drafts in `quizard_content_items`, preserves the scheduled timestamp as `published_at`, clears `scheduled_at`, and invalidates backend caches. A PostgreSQL advisory transaction lock prevents overlapping publication transactions. Web startup has no publication poller.

See [Content reads and VPS cron](CONTENT_READS_AND_VPS_CRON.md) for deployment order and a complete crontab example.

---

## 6. Qualified Article Reads

The full article page records a read immediately on browser mount through one POST with a visitor ID. No timer or Redis read session is required. PostgreSQL atomically deduplicates article + reader hash + Bangladesh date and increments `quizard_content_items.read_count`. Daily read records live in `quizard_content_reads`; they do not require a flush scheduler.

The former click endpoint returns 410. Historical click totals and `quizard_content_metrics_daily` remain separate legacy data. The Content analytics overview reports current page-load reads directly from `quizard_content_reads`, including distinct readers deduplicated across the selected date range. The CMS article list exposes lifetime page-load `readCount` separately. See the [read API contract](CONTENT_READS_AND_VPS_CRON.md).

---

## 7. Content Performance Analytics API (`GET /api/admin/analytics/content`)

Accessible to CMS administrators to monitor real-time reader engagement, published content volumes, and daily traffic trajectories.

### Request Query Parameters:
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `page` | `integer` | `1` | Pagination page number |
| `limit` | `integer` | `10` | Records per page (max 100) |
| `search` | `string` | `""` | Search query matching story title or slug |
| `status` | `string` | `all` | Filter by `published`, `draft`, or `all` |
| `from` | `string` | `null` | Start date boundary (`YYYY-MM-DD` in Asia/Dhaka) |
| `to` | `string` | `null` | End date boundary (`YYYY-MM-DD` in Asia/Dhaka) |
| `sort_by` | `string` | `clicks` | Sort column: `clicks`, `unique`, `date`, `title` |
| `sort_order` | `string` | `desc` | Sort direction: `desc` or `asc` |

### Response Schema:
```json
{
  "summary": {
    "total_clicks": 18450,
    "unique_visitors": 12380,
    "published_stories": 42,
    "ctr_estimate": 67.1,
    "top_performing_story": {
      "id": 14,
      "title": "মুক্তিযুদ্ধের ঐতিহাসিক প্রেক্ষাপট",
      "clicks": 3420
    }
  },
  "daily_timeline": [
    { "date": "2026-10-10", "clicks": 2150, "unique_visitors": 1640 },
    { "date": "2026-10-11", "clicks": 3890, "unique_visitors": 2980 }
  ],
  "stories": [
    {
      "id": 14,
      "title": "মুক্তিযুদ্ধের ঐতিহাসিক প্রেক্ষাপট",
      "slug": "muktiyuddher-itihashik-prekkhapot",
      "status": "published",
      "published_at": "2026-10-09T10:00:00",
      "total_clicks": 3420,
      "period_clicks": 1250,
      "unique_visitors": 980
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 42,
    "total_pages": 5
  }
}
```

---

## 8. Content Analytics Admin Panel (`/admin/analytics`)

The frontend CMS features a dedicated Analytics dashboard connecting directly to the real-time API:
- **KPI Summary Cards:** Total reads/clicks, verified unique visitors, published story count, and estimated engagement rate.
- **Dynamic Filters:** Date range selector with presets (All Time, Last 7 Days, Last 30 Days, This Month), title/slug search bar, and publication status filter.
- **Server-Side Pagination:** Strict pagination controls with configurable page sizing to handle large catalogs smoothly.
- **Zero Mock Data:** 100% powered by live database rollups and Redis cache buffer sync.

---

## 9. Public Click Ingestion Endpoint

- **Endpoints:**
  - `POST /api/v1/content/:id/click`
  - `POST /api/v1/content/:slug/click`
- **Payload:** Optional `{ "source": "feed" }` or empty body.
- **Rate-Limiting & Idempotency:** Extracts IP and User-Agent headers, hashes them cryptographically, and records the click without storing personally identifiable information (PII).

---

## 10. High-Performance Caching & Feed Optimization

To satisfy high concurrent load (sub-second p95 latency under 300 virtual users), content endpoints implement shared Redis caching and selective database projections:

1. **Selective Quiz & Content Projection:**
   - Public content feed (`GET /api/v1/content`) and story detail (`GET /api/v1/content/:slug`) omit heavy answer explanations and answer keys from PostgreSQL reads. Answers are only revealed on explicit quiz submission (`GET /api/v1/content/:contentId/quizzes/:quizId/answer`).
2. **Shared Redis Response Caching:**
   - **Content Feed (`quizard:content:feed:{limit}:{cursor}`):** Caches JSON feed responses with a 120s TTL.
   - **Story Detail (`quizard:content:story:{slug}`):** Caches full story article payloads with a 300s TTL.
3. **Automated Cache Invalidation:**
   - The helper `invalidateContentCache(slug?: string)` clears active feed cache keys, sitemap cache, and story keys immediately upon:
     - New content draft creation or publication (`POST /admin/content`)
     - Content story edits (`PUT /admin/content/:id`)
     - Publication state changes (`POST /admin/content/:id/publish`, `unpublish`, `archive`)
     - Content deletion (`DELETE /admin/content/:id`)
     - Automated background scheduled publisher (`contentPublishScheduler`)

---

## 11. Lightweight Content Sitemap Endpoint (`GET /api/v1/content/sitemap`)

Previous sitemap requests fetched full article markdown bodies capped at 10 items. The dedicated `/api/v1/content/sitemap` endpoint:
- **Lightweight Projection:** Returns only `{ slug, lastModified }` per published article.
- **Uncapped Discovery:** Includes all published articles without pagination cutoffs.
- **Cache TTL:** Caches the generated catalog in Redis (`quizard:content:sitemap`) for 3,600s (1 hour).
- **Frontend Integration:** Next.js `src/app/sitemap.js` queries `/api/v1/content/sitemap` to dynamically build XML sitemaps containing all published articles with minimal bandwidth.

---

## 12. Multi-Platform Document Sharing & Social Previews

The document reading page (`/content/[slug]`) provides rich social media integration and OpenGraph preview support:

1. **Claymorphism Share Component (`ContentShareButton.jsx`):**
   - Renders a buoyant `clay-btn clay-btn-emerald` action button at the bottom of each article.
   - Interactive dialog displays an article preview card with thumbnail, category badge, and title.
   - 1-click sharing links for:
     - **WhatsApp:** `https://api.whatsapp.com/send?text=...`
     - **Facebook:** `https://www.facebook.com/sharer/sharer.php?u=...`
     - **Telegram:** `https://t.me/share/url?url=...&text=...`
     - **X (Twitter):** `https://twitter.com/intent/tweet?text=...&url=...`
     - **LinkedIn:** `https://www.linkedin.com/sharing/share-offsite/?url=...`
   - Mobile Native Share API integration (`navigator.share`) for device apps.
   - One-click copy-to-clipboard with instant visual feedback ("কপি হয়েছে! ✓").
2. **Social Crawler Preview Optimization:**
   - **Inline Content-Disposition:** Configured `images.contentDispositionType: 'inline'` in `next.config.js` so Next.js optimized images (`/_next/image?url=...`) are served as inline graphics rather than downloads, ensuring WhatsApp and Facebook scrapers render preview cards.
   - **Standard OpenGraph Dimensions:** `generateMetadata` exports explicit `1200x630` dimensions, `secureUrl`, and `type: "image/jpeg"`, with fallback to `/logo512.png`.

---

## 13. Automated Scheduled Content Upload CLI (`~/Documents/Story/Scripts/upload_scheduled_content.sh`)

An automated CLI tool to inspect local story JSON files and schedule unpushed parts day-by-day starting from the day after the last scheduled/published item:

- **Script Path:** `~/Documents/Story/Scripts/upload_scheduled_content.sh`
- **API target:** Defaults to `https://cms.quizard.live`; use `--local` for port 5001 or `--base-url` for another backend. Keep `upload_common.sh` beside the upload scripts; it checks HTTP status and JSON responses before parsing. JSON request bodies stream through stdin (`--data-binary @-`) to support large bulk files without exceeding OS argument limits.
- **Credential lookup:** Reads `.env` from `/home/fedora/projects/Quizard-Backend-Node` by default. Set `QUIZARD_BACKEND_ROOT` if the checkout is elsewhere.
- **Default Category:** `canaan_to_gaza` (কানআন থেকে গাজা)
- **Auto-Detection:** Automatically queries existing content from `GET /api/v1/admin/content?category=canaan_to_gaza`, finds the highest pushed part number and latest scheduled timestamp (`scheduledAt`), and continues scheduling unpushed files from the next calendar day at `06:00:00` (Asia/Dhaka).
- **Usage:**
  ```bash
  # Dry-run preview
  ~/Documents/Story/Scripts/upload_scheduled_content.sh --dry-run

  # Target local backend
  ~/Documents/Story/Scripts/upload_scheduled_content.sh --local --dry-run

  # Execute live upload to production
  ~/Documents/Story/Scripts/upload_scheduled_content.sh -y
  ```



## Qualified reads and VPS publishing

Article tracking counts immediately on page load, once per browser/article/Dhaka day. Startup publication and click-flush polling have been removed. See [Content reads and VPS cron](CONTENT_READS_AND_VPS_CRON.md) for migration order, API contracts, historical click handling and the production crontab.
