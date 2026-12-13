import type { ContentCategoryId } from './contentCategoryIds'

export interface TopicFeedConfig {
  id: ContentCategoryId
  title: string
  titleEn: string
  description: string
  icon: string
  feeds: string[]
}

export interface ParsedFeedItem {
  title: string
  link: string
  pubDate: string
  description: string
  source: string
}

export const TOPIC_DEFINITIONS: TopicFeedConfig[] = [
  {
    id: 'science_tech',
    title: 'বিজ্ঞান ও প্রযুক্তি',
    titleEn: 'Science & Technology',
    description: 'সর্বশেষ প্রযুক্তি, কৃত্রিম বুদ্ধিমত্তা, উদ্ভাবন, রোবোটিক্স ও বিজ্ঞান গবেষণা',
    icon: 'Cpu',
    feeds: [
      'http://feeds.bbci.co.uk/news/technology/rss.xml',
      'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY',
      'https://feeds.bbci.co.uk/bengali/rss.xml',
    ],
  },
  {
    id: 'mystery_exploration',
    title: 'রহস্য ও অনুসন্ধান',
    titleEn: 'Mystery, Exploration & Archaeology',
    description: 'ঐতিহাসিক রহস্য, প্রত্নতাত্ত্বিক আবিষ্কার, বৈজ্ঞানিক অনুসন্ধান ও অজানা তথ্য',
    icon: 'Compass',
    feeds: [
      'https://www.livescience.com/feeds/all',
      'https://news.google.com/rss/search?q=archaeological+discovery+OR+ancient+mystery&hl=en-US&gl=US&ceid=US:en',
    ],
  },
  {
    id: 'economy_business',
    title: 'অর্থনীতি ও ব্যবসা',
    titleEn: 'Economy & Business',
    description: 'বৈশ্বিক ও স্থানীয় অর্থনীতি, আন্তর্জাতিক বাণিজ্য, মুদ্রা, মূল্যস্ফীতি ও পুঁজিবাজার',
    icon: 'TrendingUp',
    feeds: [
      'http://feeds.bbci.co.uk/news/business/rss.xml',
      'https://news.google.com/rss/headlines/section/topic/BUSINESS',
      'https://news.google.com/rss/search?q=Bangladesh+business+economy&hl=en-US&gl=US&ceid=US:en',
      'https://www.aljazeera.com/xml/rss/all.xml',
    ],
  },
  {
    id: 'earth_geography',
    title: 'পৃথিবী ও ভূগোল',
    titleEn: 'Earth & Geography',
    description: 'ভূগোল, মহাসাগর, জলবায়ু পরিবর্তন, স্যাটেলাইট পর্যবেক্ষণ, আগ্নেয়গিরি ও নদীব্যবস্থা',
    icon: 'Globe',
    feeds: [
      'https://earthobservatory.nasa.gov/feeds/earth-observatory.rss',
      'https://geographical.co.uk/feed',
      'https://news.google.com/rss/search?q=geology+OR+geography+OR+earth+science&hl=en-US&gl=US&ceid=US:en',
    ],
  },
  {
    id: 'nature_travel',
    title: 'প্রকৃতি, ভ্রমণ ও দর্শনীয় স্থান',
    titleEn: 'Nature, Travel & Natural Wonders',
    description: 'বিশ্বের দর্শনীয় প্রাকৃতিক স্থান, ট্যুরিজম, জাতীয় উদ্যান, সুন্দরবন, সাজেক ও ইকো-ট্রাভেল',
    icon: 'Palmtree',
    feeds: [
      'https://news.google.com/rss/search?q=natural+wonders+OR+national+parks+OR+travel+destinations&hl=en-US&gl=US&ceid=US:en',
      'https://news.google.com/rss/search?q=site:bbc.com/travel&hl=en-US&gl=US&ceid=US:en',
      'https://news.google.com/rss/search?q=ecotourism+national+parks+travel+nature&hl=en-US&gl=US&ceid=US:en',
      'https://news.google.com/rss/search?q=Sundarbans+OR+Sajek+Valley+OR+Ratargul+travel&hl=en-US&gl=US&ceid=US:en',
    ],
  },
  {
    id: 'health_medicine',
    title: 'স্বাস্থ্য ও চিকিৎসাবিজ্ঞান',
    titleEn: 'Health & Medical Science',
    description: 'চিকিৎসা গবেষণা, বিশ্ব স্বাস্থ্য সংস্থা (WHO), পুষ্টি, মানসিক স্বাস্থ্য ও রোগ প্রতিরোধ',
    icon: 'HeartPulse',
    feeds: [
      'https://www.who.int/rss-feeds/news-english.xml',
      'https://www.sciencedaily.com/rss/health_medicine.xml',
      'https://news.google.com/rss/headlines/section/topic/HEALTH',
      'http://feeds.bbci.co.uk/news/health/rss.xml',
    ],
  },
  {
    id: 'bangladesh_current',
    title: 'বাংলাদেশের সাম্প্রতিক পরিস্থিতি',
    titleEn: 'Bangladesh Current Affairs',
    description: 'বাংলাদেশের জাতীয় রাজনীতি, প্রশাসন, সমসাময়িক সংকট ও উন্নয়ন পর্যালোচনা',
    icon: 'Flag',
    feeds: [
      'https://feeds.bbci.co.uk/bengali/rss.xml',
      'https://www.prothomalo.com/feed',
      'https://news.google.com/rss/search?q=বাংলাদেশ&hl=bn&gl=BD&ceid=BD:bn',
      'https://news.google.com/rss/search?q=Bangladesh+news&hl=en-US&gl=US&ceid=US:en',
    ],
  },
  {
    id: 'international_world',
    title: 'আন্তর্জাতিক আলোচিত বিষয়',
    titleEn: 'International Trending & World News',
    description: 'বিশ্ব ভূরাজনীতি, আন্তর্জাতিক চুক্তি, শীর্ষ সংঘাত, কূটনীতি ও বৈশ্বিক নেতৃত্ব',
    icon: 'Compass',
    feeds: [
      'https://www.aljazeera.com/xml/rss/all.xml',
      'http://feeds.bbci.co.uk/news/world/rss.xml',
      'https://news.google.com/rss/headlines/section/topic/WORLD',
      'https://rss.dw.com/rdf/rss-en-all',
    ],
  },
  {
    id: 'history_heritage',
    title: 'ইতিহাস ও ঐতিহ্য',
    titleEn: 'History & Heritage',
    description: 'বাংলাদেশ ও বিশ্বের ইতিহাস, সভ্যতা, ঐতিহ্যবাহী স্থান, নিদর্শন ও সংস্কৃতি',
    icon: 'Landmark',
    feeds: [
      'https://news.google.com/rss/search?q=history+OR+heritage+OR+archaeology&hl=en-US&gl=US&ceid=US:en',
      'https://news.google.com/rss/search?q=Bangladesh+history+heritage&hl=en-US&gl=US&ceid=US:en',
    ],
  },
  {
    id: 'canaan_to_gaza',
    title: 'কানআন থেকে গাজা',
    titleEn: 'Canaan to Gaza',
    description: 'ফিলিস্তিনের আদি-অন্ত ও মুক্তিসংগ্রাম: ইতিহাস, ভূখণ্ড ও সংস্কৃতি',
    icon: 'Globe',
    feeds: [
      'https://news.google.com/rss/search?q=Palestine+history+Gaza+Canaan&hl=en-US&gl=US&ceid=US:en',
      'https://www.aljazeera.com/xml/rss/all.xml',
      'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml',
    ],
  },
]

const decodeHtmlEntities = (text: string): string => {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
}

const stripHtml = (html: string): string => {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
}

export async function fetchXmlFeed(url: string, timeoutMs = 8000): Promise<ParsedFeedItem[]> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) return []
    const xml = await res.text()

    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
    return items.map((m) => {
      const block = m[1]
      const title = block.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/)?.[1]
        || block.match(/<title>(.*?)<\/title>/)?.[1] || ''
      const link = block.match(/<link>(.*?)<\/link>/)?.[1]
        || block.match(/<guid[^>]*>(https?:\/\/[^<]+)<\/guid>/)?.[1] || ''
      const pubDate = block.match(/<pubDate>(.*?)<\/pubDate>/)?.[1]
        || block.match(/<dc:date>(.*?)<\/dc:date>/)?.[1] || ''
      const rawDesc = block.match(/<description><!\[CDATA\[(.*?)\]\]><\/description>/)?.[1]
        || block.match(/<description>(.*?)<\/description>/)?.[1] || ''
      const source = block.match(/<source[^>]*>(.*?)<\/source>/)?.[1]
        || (link ? new URL(link).hostname.replace(/^www\./, '') : '')

      return {
        title: stripHtml(title),
        link: link.trim(),
        pubDate: pubDate.trim(),
        description: stripHtml(rawDesc),
        source: stripHtml(source),
      }
    }).filter((item) => item.title.length > 5 && item.link.startsWith('http'))
  } catch {
    return []
  }
}

export async function generateMergedTopicMarkdown(topicId: string, customQuery?: string) {
  const topic = TOPIC_DEFINITIONS.find((t) => t.id === topicId) || TOPIC_DEFINITIONS[0]
  let feedUrls = [...topic.feeds]

  if (customQuery && customQuery.trim().length > 2) {
    const encoded = encodeURIComponent(customQuery.trim())
    feedUrls.unshift(`https://news.google.com/rss/search?q=${encoded}&hl=en-US&gl=US&ceid=US:en`)
    feedUrls.unshift(`https://news.google.com/rss/search?q=${encoded}&hl=bn&gl=BD&ceid=BD:bn`)
  }

  const results = (await Promise.all(feedUrls.map((url) => fetchXmlFeed(url)))).flat()

  // Deduplicate items based on normalized title or link
  const seenLinks = new Set<string>()
  const seenTitles = new Set<string>()
  const uniqueItems: ParsedFeedItem[] = []

  for (const item of results) {
    const cleanLink = item.link.split('?')[0]
    const normTitle = item.title.toLowerCase().replace(/[^a-z0-9\u0980-\u09FF]/g, '')
    if (seenLinks.has(cleanLink) || seenTitles.has(normTitle)) continue
    seenLinks.add(cleanLink)
    seenTitles.add(normTitle)
    uniqueItems.push(item)
  }

  // Format Bangladesh Standard Time
  const nowDhaka = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    dateStyle: 'full',
    timeStyle: 'medium',
  }).format(new Date())

  const dateSlug = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

  const fileName = `${topic.id}-${dateSlug}.md`

  // Compile Markdown document
  const mdLines: string[] = []
  mdLines.push(`# ${topic.title} (${topic.titleEn})`)
  mdLines.push('')
  mdLines.push(`> **সংগৃহীত বিষয়ের বিবরণ:** ${topic.description}`)
  mdLines.push(`> **উৎস সংকলন সময়:** ${nowDhaka} (বাংলাদেশ প্রমাণ সময়)`)
  mdLines.push(`> **মোট সফলভাবে মার্জ করা আর্টিকেলের সংখ্যা:** ${uniqueItems.length}টি`)
  mdLines.push(`> **ফিড উৎসসমূহ:** ${feedUrls.length}টি লাইভ RSS/XML চ্যানেল`)
  mdLines.push('')
  mdLines.push('---')
  mdLines.push('')
  mdLines.push('## সূচিপত্র (Table of Contents)')
  mdLines.push('')

  uniqueItems.slice(0, 50).forEach((item, index) => {
    mdLines.push(`${index + 1}. [${item.title}](#story-${index + 1}) — *${item.source || 'Online'}*`)
  })

  mdLines.push('')
  mdLines.push('---')
  mdLines.push('')
  mdLines.push('## সংকলিত সংবাদের বিস্তারিত তথ্য (Merged Articles & Feeds)')
  mdLines.push('')

  uniqueItems.forEach((item, index) => {
    mdLines.push(`<a id="story-${index + 1}"></a>`)
    mdLines.push(`### ${index + 1}. ${item.title}`)
    mdLines.push('')
    mdLines.push(`- **প্রকাশের তারিখ:** ${item.pubDate || 'অজানা'}`)
    mdLines.push(`- **উৎস:** ${item.source || 'Online Portal'}`)
    mdLines.push(`- **মূল লিংক:** [সরাসরি পড়ুন](${item.link})`)
    mdLines.push('')
    if (item.description) {
      mdLines.push(`**সারসংক্ষেপ / মূল বিবরণ:**`)
      mdLines.push(`> ${item.description}`)
      mdLines.push('')
    }
    mdLines.push('---')
    mdLines.push('')
  })

  return {
    topic: topic.id,
    topicTitle: topic.title,
    topicTitleEn: topic.titleEn,
    totalArticles: uniqueItems.length,
    fileName,
    markdown: mdLines.join('\n'),
    items: uniqueItems.slice(0, 50),
  }
}
