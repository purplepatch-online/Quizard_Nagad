export function normalizePhone(value = '') {
  return String(value).replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit))).replace(/[\s()-]/g, '');
}

export function referralLink(code, origin) {
  if (!code) return '';
  const url = new URL('/redeem', origin);
  url.searchParams.set('refer_code', code);
  return url.toString();
}

export function referralOutcome(status) {
  switch (status) {
    case 'applied': return { title: 'স্বাগতম! আপনার বোনাস যুক্ত হয়েছে', message: 'আপনি ও আপনার বন্ধু দুজনেই ৫০ XP পেয়েছেন। এখন ইভেন্ট কেনায় আপনার জন্য ৫০% রেফারেল ছাড়।', awarded: true };
    case 'existing_account': return { title: 'আবার স্বাগতম!', message: 'এই নম্বরে আগে থেকেই অ্যাকাউন্ট আছে। তাই নতুন ব্যবহারকারীর রেফারেল অফার প্রযোজ্য নয়। আপনার আগের অ্যাকাউন্টেই লগইন হয়েছে।', awarded: false };
    case 'invalid_code': return { title: 'লগইন সফল হয়েছে', message: 'রেফারেল কোডটি গ্রহণ করা যায়নি, তাই রেফারেল বোনাস বা ছাড় যুক্ত হয়নি। আপনি স্বাভাবিকভাবে খেলা চালিয়ে যেতে পারেন।', awarded: false };
    default: return null;
  }
}
