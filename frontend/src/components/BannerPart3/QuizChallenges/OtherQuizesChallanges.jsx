import styles from './OtherQuiz.module.css'
import { Swiper, SwiperSlide } from 'swiper/react';
import { Pagination, Autoplay } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/autoplay';
import activityLogSubmission from '../../../helper/activitylog';
import { carouselBanners } from '../../../assets/fakeData/carouselBanner';

const OtherQuizesChallanges = ({ donotShowSwiper }) => {
  return (
    <div className={donotShowSwiper ? styles.quizChallengesCategory : styles.quizChallenges}>
      <div className={styles.header} style={{padding: donotShowSwiper ? '0px 0px' : '0px 16px',marginBottom: donotShowSwiper ? '0px' : '16px'}}>
        <h2 className={styles.title}>অন্যান্য সার্ভিস সমূহ</h2>
      </div>
      {!donotShowSwiper && carouselBanners?.length > 0 && (<>
      <Swiper
        modules={[Pagination, Autoplay]}
        spaceBetween={20}
        slidesPerView={1.2}
        speed={2000}
        loop={carouselBanners?.length > 1}
        autoplay={carouselBanners?.length > 1 ? {
          delay: 1000,
          disableOnInteraction: false,
        } : false}
        pagination={{
          clickable: true,
          el: `.${styles.pagination}`,
        }}
        breakpoints={{
          320: {
            slidesPerView: 1.2,
            spaceBetween: 16,
          }
        }}
      >
        {carouselBanners?.map((event) => (
          <SwiperSlide key={event.id}>
            <div className={styles.quizCard} onClick={() => {window.open(event.landing_url);activityLogSubmission(`quizard-carousel-clicked-${event.id}`)}}>
              <img
                src={event.image_src}
                alt={event.events}
                className={styles.bannerImage}
              />
            </div>
          </SwiperSlide>
        ))}
      </Swiper>
        <div className={styles.pagination} />
      </>)}
    </div>
  )
}

export default OtherQuizesChallanges