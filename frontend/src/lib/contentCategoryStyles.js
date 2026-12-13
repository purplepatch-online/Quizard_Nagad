const themes = {
  nature_travel: {
    background: 'linear-gradient(135deg, #064e3b 0%, #047857 52%, #65a30d 100%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #ecfdf5 100%)', accent: '#a3e635',
  },
  science_tech: {
    background: 'linear-gradient(135deg, #172554 0%, #1d4ed8 52%, #0891b2 100%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)', accent: '#67e8f9',
  },
  mystery_exploration: {
    background: 'linear-gradient(135deg, #312e81 0%, #6d28d9 55%, #d97706 100%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #f5f3ff 60%, #fffbeb 100%)', accent: '#fcd34d',
  },
  economy_business: {
    background: 'linear-gradient(135deg, #082f49 0%, #0369a1 52%, #059669 100%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #eff6ff 55%, #ecfdf5 100%)', accent: '#6ee7b7',
  },
  earth_geography: {
    background: 'linear-gradient(135deg, #0c4a6e 0%, #0f766e 55%, #06b6d4 100%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #f0f9ff 55%, #ccfbf1 100%)', accent: '#67e8f9',
  },
  health_medicine: {
    background: 'linear-gradient(135deg, #881337 0%, #be123c 55%, #c026d3 100%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #fff1f2 55%, #fdf2f8 100%)', accent: '#fda4af',
  },
  bangladesh_current: {
    background: 'linear-gradient(135deg, #064e3b 0%, #047857 58%, #b91c1c 100%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #f0fdf4 55%, #fff1f2 100%)', accent: '#fca5a5',
  },
  international_world: {
    background: 'linear-gradient(135deg, #1e1b4b 0%, #5b21b6 52%, #c026d3 100%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #eef2ff 55%, #fae8ff 100%)', accent: '#e879f9',
  },
  history_heritage: {
    background: 'linear-gradient(135deg, #78350f 0%, #b45309 55%, #ca8a04 100%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #fffbeb 55%, #ffedd5 100%)', accent: '#fcd34d',
  },
  canaan_to_gaza: {
    background: 'linear-gradient(135deg, #351522 0%, #7f2037 54%, #b84a45 115%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #fff3f2 54%, #fce8e7 100%)', accent: '#f3d28a',
  },
  uncategorized: {
    background: 'linear-gradient(135deg, #312e81 0%, #4338ca 55%, #0284c7 100%)',
    surface: 'linear-gradient(135deg, #ffffff 0%, #f5f3ff 55%, #eff6ff 100%)', accent: '#a5b4fc',
  },
}

const categoryNames = {
  nature_travel: 'প্রকৃতি, ভ্রমণ ও দর্শনীয় স্থান', science_tech: 'বিজ্ঞান ও প্রযুক্তি',
  mystery_exploration: 'রহস্য ও অনুসন্ধান', economy_business: 'অর্থনীতি ও ব্যবসা',
  earth_geography: 'পৃথিবী ও ভূগোল', health_medicine: 'স্বাস্থ্য ও চিকিৎসাবিজ্ঞান',
  bangladesh_current: 'বাংলাদেশের সাম্প্রতিক পরিস্থিতি', international_world: 'আন্তর্জাতিক আলোচিত বিষয়',
  history_heritage: 'ইতিহাস ও ঐতিহ্য', canaan_to_gaza: 'কানআন থেকে গাজা', uncategorized: 'বিষয় নির্ধারিত নয়',
}

export function resolveContentCategorySlug(itemOrSlug) {
  if (typeof itemOrSlug === 'string' && themes[itemOrSlug]) return itemOrSlug
  const item = typeof itemOrSlug === 'object' && itemOrSlug ? itemOrSlug : {}
  const direct = item.categorySlug || item.category_slug
  if (direct && themes[direct]) return direct
  const text = [item.slug, item.title, item.categoryTitle, item.category_title, item.frontImage?.localPath, item.front_image?.local_path]
    .filter(Boolean).join(' ').toLowerCase()
  if (/gaza|palestin|canaan|ফিলিস্তিন|গাজা|কানআন/.test(text)) return 'canaan_to_gaza'
  if (/akbar|mughal|nasiruddin|heritage|history|আকবর|নাসিরউদ্দীন|ঐতিহ্য|ইতিহাস/.test(text)) return 'history_heritage'
  if (/cbam|carbon|emission|inflation|business|econom|trade|কার্বন|বাণিজ্য|অর্থনীতি/.test(text)) return 'economy_business'
  if (/greenland|earth|geograph|climate|ocean|গ্রিনল্যান্ড|ভূগোল|জলবায়ু/.test(text)) return 'earth_geography'
  if (/white.?house|trump|geopolitic|international|বিশ্ব|আন্তর্জাতিক|হোয়াইট হাউস|ভূরাজনীতি/.test(text)) return 'international_world'
  if (/bacteriophage|synthetic.?virus|artificial.?intelligence|technology|science|ভাইরাস|বিজ্ঞান|প্রযুক্তি|এআই/.test(text)) return 'science_tech'
  if (/bangladesh|passport|security.?force|ssf|বাংলাদেশ|পাসপোর্ট|নিরাপত্তা বাহিনী|এসএসএফ/.test(text)) return 'bangladesh_current'
  if (/health|medical|medicine|disease|স্বাস্থ্য|চিকিৎসা/.test(text)) return 'health_medicine'
  if (/mystery|archaeolog|exploration|রহস্য|প্রত্নতত্ত্ব|অনুসন্ধান/.test(text)) return 'mystery_exploration'
  if (/nature|travel|forest|park|প্রকৃতি|ভ্রমণ|সুন্দরবন/.test(text)) return 'nature_travel'
  return 'uncategorized'
}

export function getContentCategoryTitle(itemOrSlug) {
  const slug = resolveContentCategorySlug(itemOrSlug)
  const item = typeof itemOrSlug === 'object' && itemOrSlug ? itemOrSlug : {}
  return item.categoryTitle || item.category_title || categoryNames[slug]
}

export function getContentCategoryTheme(itemOrSlug) {
  return themes[resolveContentCategorySlug(itemOrSlug)] || themes.uncategorized
}
