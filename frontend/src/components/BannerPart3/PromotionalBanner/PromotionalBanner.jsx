import React from 'react'
import styles from './PromotionalBanner.module.css'
const PromotionalBanner = ({ bannerSrc, handleClick, getImgSrc }) => {
  const resolveImg = (img) => {
    if (getImgSrc) return getImgSrc(img);
    return img;
  };

  return (
    <div className={styles.promotionalBanner}>
      <img
        src={resolveImg(bannerSrc)}
        alt="promotional banner"
        style={{ width: '100%', borderRadius: '16px' }}
        onClick={handleClick}
        fetchPriority="high"
      />
    </div>
  )
}

export default PromotionalBanner