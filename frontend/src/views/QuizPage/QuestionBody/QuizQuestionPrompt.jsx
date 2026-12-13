'use client';

import React, { useState } from 'react';
import { getQuestionPresentation } from '@/utils/questionPresentation';

export default function QuizQuestionPrompt({ question }) {
  const { imageUrl, caption, text } = getQuestionPresentation(question);
  const [failedImage, setFailedImage] = useState('');
  return <>
    {imageUrl && failedImage !== imageUrl && (
      <figure className="my-1 w-full overflow-hidden rounded-xl border border-purple-100 bg-white">
        <img src={imageUrl} alt={caption || 'প্রশ্নের ছবি'} loading="eager" fetchPriority="high"
          className="max-h-40 w-full object-contain sm:max-h-48"
          onError={() => setFailedImage(imageUrl)} />
        {caption && <figcaption className="border-t border-purple-100 px-2 py-1 text-xs text-[#7046ab]">{caption}</figcaption>}
      </figure>
    )}
    {imageUrl && failedImage === imageUrl && <p role="status" className="text-xs text-[#7046ab]">প্রশ্নের ছবিটি লোড করা যায়নি।</p>}
    <h1 className="m-0 whitespace-pre-wrap text-center font-bengali text-[17px] font-bold leading-snug sm:text-[19px]">{text}</h1>
  </>;
}
