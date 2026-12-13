import React from 'react'
import { carouselBanners } from '../../assets/fakeData/carouselBanner';
const Category = () => {
  return (
    <div className="px-4 pb-10 pt-6">
      <div className="mb-5 text-center font-ador text-xl font-bold text-slate-900">অন্যান্য সার্ভিস</div>
      <div className="grid grid-cols-1 gap-4">
        {carouselBanners.map((banner) => (
          <div key={banner.id} className="group overflow-hidden rounded-3xl border border-violet-100 bg-white shadow-[0_10px_25px_-15px_rgba(72,30,120,0.35),inset_0_1px_2px_#fff] transition-transform hover:-translate-y-1">
            <a href={banner.landing_url} target="_blank" rel="noopener noreferrer" className="flex h-full flex-col">
              <img src={banner.image_src} alt={banner.card_name} className="aspect-[800/404] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
              <p className="border-t border-violet-100 bg-white px-3 py-3.5 text-center text-sm font-semibold text-slate-700 transition-colors group-hover:text-violet-700">{banner.card_name}</p>
            </a>
          </div>
        ))}
      </div>
    </div>
  )
}

export default Category