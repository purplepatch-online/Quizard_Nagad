'use client';
import styles from './TrialPage.module.css';
import { useContext, useEffect, useState } from 'react';
import { dataContext } from '../../context/DataContext.js';
import giftBox from './giftBox.png'
import fireworks from './fireworks.png'
import trophy from './trophy.png'
import { fetchSubscriptionUrlByEventId } from '../../services';
import { Spinner } from '@/components/ui/spinner';
import gsap from 'gsap';
import activityLogSubmission from '../../helper/activitylog';
import analyticEvent from '../../helper/gaEvent';

const getImgSrc = (image) => {
  if (typeof image === 'string') return image;
  if (image && typeof image === 'object') {
    if (image.src) return image.src;
    if (image.default) return typeof image.default === 'string' ? image.default : image.default.src;
  }
  return image;
};

const TrialPage = () => {
  const {playerData,token} = useContext(dataContext);
  const [isLoading, setIsLoading] = useState(false);
  const [rightAnswer, setRightAnswer] = useState(0);
  const [eventId, setEventId] = useState(null);
  let isPassed = true;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const storedScore = parseInt(sessionStorage.getItem('quizPlay_totalRightScore')) || 0;
      const storedEventId = sessionStorage.getItem('trial_eventId');
      setRightAnswer(storedScore);
      setEventId(storedEventId);
    }
    
    activityLogSubmission("trial");
    analyticEvent('trial', 'trial-view')
    return () => {
      sessionStorage.removeItem('quizPlay_totalRightScore');
      sessionStorage.removeItem('trial_eventId');
      sessionStorage.removeItem('played_eventId');
    }
  }, [])

  useEffect(() => {
    if (isPassed) {
      gsap.timeline({ delay: 1 })
        .fromTo(`.${styles.fireworks}`, {
        y: '-100%',
        scale: .6,
        duration: 2,
        ease: 'power1.inOut',
        display: 'none'
      }, {
        y: '0%',
        scale: 1.1,
        duration: 2,
        ease: 'power1.inOut',
        display: 'block'
      })
      .to(`.${styles.fireworks}`, {
        opacity: 0,
        duration: .5,
        ease: 'power1.inOut',
        display: 'none'
      });
    }
    const headerStyle = isPassed ? {
      background: 'radial-gradient(112.5% 111.22% at 104.39% 0%, #a788fd 0%, #250878 100%)'
    } : {
      background: 'linear-gradient(161.15deg, #757575 12.73%, #050505 72.95%)'
    };

    gsap.set(`.${styles.header}`, headerStyle);
  }, [isPassed]);


  function handleSubscribeButtonClick() {
    setIsLoading(true);
    fetchSubscriptionUrlByEventId(token, eventId).then(res => {
      activityLogSubmission('trial_page_subsBtn_clicked', playerData?.msisdn);
      
      // Check if user is already subscribed
      if (res?.isSubscribe) {
        console.log('User already subscribed, refreshing page');
        setIsLoading(false);
        // Reload to update subscription status
        window.location.reload();
        return;
      }
      
      // Not subscribed, redirect to payment
      const redirectUrl = res?.redirectURL || res?.bkashURL;
      if (redirectUrl) {
        window.location.replace(redirectUrl);
      } else {
        console.error("Subscription URL missing:", res);
        setIsLoading(false);
      }
    }).catch(err => {
      console.error("Error fetching subscription URL:", err);
      setIsLoading(false);
    });
  }
  return (
    <div className={styles.container}>
      <div className={styles.giftBox}>
      <div className={styles.header}>
        <img src={getImgSrc(fireworks)} className={styles.fireworks} alt="result-page-header" />
        <img src={getImgSrc(trophy)} className={styles.trophy} alt="result-page-header" />
        <div>
          <div className={styles.congratsTitle}>অভিনন্দন</div>
          <div className={styles.congratsText}>আপনি কুইজটি সম্পূর্ণভাবে শেষ করেছেন।</div>
        </div>
        <div className={styles.score}>আপনার স্কোর: {rightAnswer}</div>
      </div>


        
        {/* <div className={styles.giftIcon}>
          <img src={giftBox} alt="Gift Box" className={styles.giftImage} />
        </div>
        <h1 className={styles.title}>সাবস্ক্রাইব করে চালিয়ে যান</h1> */}
        <p className={styles.subtitle}>
        ফুল এক্সেস পেতে, র‍্যাঙ্কিংস দেখতে এবং প্রাইজ জিততে এখনই সাবস্ক্রাইব করুন
        </p>
        <button 
          className={styles.button}
          onClick={handleSubscribeButtonClick}
        >
          {isLoading ? <Spinner animation="border" variant="light" size="sm" /> : "প্রাইজ জিততে এখনই সাবস্ক্রাইব করুন"}
        </button>
      </div>
    </div>
  );
}

export default TrialPage;