import MarkdownInstructions from './MarkdownInstructions';

function formatCampaignDate(value) {
  if (!value) return '';
  const date = String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day, 6));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return '';
  return new Intl.DateTimeFormat('bn-BD', {
    timeZone: 'Asia/Dhaka', day: 'numeric', month: 'long', year: 'numeric',
  }).format(parsed);
}

function interpolateRuleMarkdown(value, tokens) {
  const markdown = String(value ?? '')
    .replace(/\{\{(\w+)\}\}/g, (match, key) => tokens[key] ?? match)
    .replace(/((?:প্রতি|প্রতিটি)\s*রাউন্ডে[^\n।]*?)([০-৯\d,]+)(\s*টি\s*প্রশ্ন)/g, (_match, before, _count, after) => `${before}${tokens.questionCount}${after}`)
    .replace(/((?:প্রতি|প্রতিটি)\s*রাউন্ডে\s*)([০-৯\d,]+)(\s*XP)/gi, (_match, before, _xp, unit) => `${before}${tokens.xpPerRound}${unit}`)
    .replace(/((?:প্রতি|প্রতিটি)\s*রাউন্ডের?\s*(?:সময়|সময়)[^\n০-৯\d]*)([০-৯\d,]+)(\s*(?:সেকেন্ড|seconds?))/gi, (_match, before, _duration, unit) => `${before}${tokens.duration} ${unit.trim()}`);
  // Calendar dates are inserted only through explicit Markdown placeholders.
  // Preserve authored campaign schedules, including the weekly cadence.
  return markdown;
}

export default function RuleInformation({ rule }) {
  const price=rule?.subscription_price ?? rule?.subscriptionPrice;
  const currency=rule?.subscription_currency || rule?.subscriptionCurrency || 'BDT';
  const frequency=rule?.subscription_frequency || rule?.subscriptionFrequency;
  const campaignStartDate = formatCampaignDate(rule?.sdate || rule?.sDate);
  const campaignEndDate = formatCampaignDate(rule?.edate || rule?.eDate);
  const tokens = {
    subscriptionPrice: price == null || price === '' ? 'বিনামূল্যে' : new Intl.NumberFormat('bn-BD', {style:'currency',currency:/^[A-Z]{3}$/.test(currency)?currency:'BDT'}).format(Number(price)),
    subscriptionFrequency: ({WEEKLY:'সাপ্তাহিক',MONTHLY:'মাসিক',DAILY:'দৈনিক',YEARLY:'বার্ষিক'})[frequency] || frequency || '',
    passingScore: new Intl.NumberFormat('bn-BD').format(Number(rule?.passing_score ?? rule?.passingScore ?? 0)),
    questionCount: new Intl.NumberFormat('bn-BD').format(Number(rule?.question_set || rule?.questionSet || 0)),
    roundsPerDay: new Intl.NumberFormat('bn-BD').format(Number(rule?.round || 0)),
    duration: new Intl.NumberFormat('bn-BD').format(Number(rule?.allocated_time || rule?.allocatedTime || 0)),
    xpPerRound: new Intl.NumberFormat('bn-BD').format(Number(rule?.round_xp ?? rule?.roundXp ?? 10)),
    campaignStartDate: campaignStartDate || 'নির্ধারিত নয়',
    campaignEndDate: campaignEndDate || 'নির্ধারিত নয়',
    campaignPeriod: campaignStartDate && campaignEndDate ? `${campaignStartDate} থেকে ${campaignEndDate} পর্যন্ত` : '',
  };
  const terms = interpolateRuleMarkdown(String(rule?.termsConditions || '').trim(), tokens);
  const kanaanEventId = Number(process.env.NEXT_PUBLIC_KANAAN_FROM_GAZA_EVENT_ID || 157);
  const isKanaanFromGaza = Number(rule?.id ?? rule?.event_id ?? rule?.eventId) === kanaanEventId;
  const prizes = [
    { label: 'দৈনিক পুরস্কার', value: rule?.prize1 },
    { label: 'সাপ্তাহিক পুরস্কার', value: rule?.prize2 },
    { label: 'মেগা পুরস্কার', value: rule?.prize3 },
  ].filter(({ value }) => typeof value === 'string' && value.trim());
  return <div className="space-y-5 text-slate-700">
    {terms && terms !== 'tc' && <MarkdownInstructions content={terms} />}
    {isKanaanFromGaza && <section className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-violet-50 p-4 sm:p-5">
      <h3 className="text-base font-extrabold text-slate-900">কানান থেকে গাজা — পুরস্কার</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white bg-white/90 p-3 shadow-sm">
          <p className="text-sm font-bold text-violet-800">দৈনিক পুরস্কার</p>
          <p className="mt-1 text-sm text-slate-700">যোগ্যতার শর্ত পূরণকারী দৈনিক সেরা ৫০ জন প্রত্যেকে ৳১০ পাবেন।</p>
          <p className="mt-1 text-xs text-slate-500">সর্বোচ্চ দৈনিক পুরস্কার ৳৫০০।</p>
        </div>
        <div className="rounded-xl border border-white bg-white/90 p-3 shadow-sm">
          <p className="text-sm font-bold text-violet-800">সাপ্তাহিক পুরস্কার · বৃহস্পতিবার–বুধবার</p>
          <ul className="mt-1 space-y-1 text-sm text-slate-700">
            <li>সেরা ৩ জন: প্রত্যেকে ৳৩০</li>
            <li>সেরা ৩ জন নতুন বিজয়ী: প্রত্যেকে ৳৩০</li>
            <li>যোগ্য খেলোয়াড়দের মধ্য থেকে লটারিতে ৪ জন: প্রত্যেকে ৳৩০</li>
          </ul>
          <p className="mt-2 text-xs font-semibold text-slate-600">সর্বোচ্চ সাপ্তাহিক পুরস্কার ৳৩০০।</p>
        </div>
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-600">সাপ্তাহিক পুরস্কারের জন্য বিদ্যমান পাসিং স্কোর, সেরা পারফরম্যান্স এবং নির্বাচিত সময়সীমায় সফল সাবস্ক্রিপশন পেমেন্টের শর্ত প্রযোজ্য।</p>
    </section>}
    {prizes.map(({ label, value }) => <section key={label}>
      <h3 className="mb-2 text-sm font-bold text-indigo-700">{label}</h3>
      <MarkdownInstructions content={interpolateRuleMarkdown(value, tokens)} />
    </section>)}
    {(!terms || terms === 'tc') && !prizes.length && <p className="text-sm text-slate-500">এই কুইজের নিয়মাবলী এখনও যোগ করা হয়নি।</p>}
  </div>;
}
