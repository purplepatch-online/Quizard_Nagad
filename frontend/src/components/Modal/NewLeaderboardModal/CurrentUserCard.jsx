import React, { useContext } from 'react';
import styles from './NewLeaderboardContainer.module.css';
import handleImageError from '../../../helper/defaultImage';
import { baseUrl, dataContext } from '../../../context/DataContext.js';
import { getBandTextColor } from '../../../config/quizConfig';
import { getUserAvatarSrc } from '../../../utils/avatar';

const CurrentUserCard = ({ currentUserData, isLeaderboardContainer, getBadge }) => {
  const { playerData } = useContext(dataContext);
  if (!currentUserData?.User_Rank || currentUserData?.User_Rank === "0") {
    return null;
  }

  return (
    <div className={styles.currentUserSection}>
      <div className={styles.userRow} style={{ boxShadow: 'none', padding: (isLeaderboardContainer && currentUserData.score >= 36) ? '10px 12px 10px 6px' : '10px 12px' }}>

        {(isLeaderboardContainer && currentUserData.score >= 36) ? <div className={styles.badgeRank}>
          <div className={styles.badge}>{getBadge(currentUserData.score) ? <img src={`/badge/${getBadge(currentUserData.score)}.png`} alt="" /> : null}</div>
          <div className={styles.rank}>{currentUserData.User_Rank}</div>
        </div> :
          <div className={styles.rank}>{currentUserData?.User_Rank ?? '-'}</div>}

        <img
          src={getUserAvatarSrc(playerData, baseUrl)}
          alt="User"
          className={styles.userAvatar}
          onError={handleImageError}
        />
        <div className={styles.userInfo}>
          <div
            className={styles.userMsisdn}
            style={{
              color: getBandTextColor(playerData?.rating_band || playerData?.rating, false),
              fontWeight: '700',
            }}
          >
            {playerData?.name || 'আপনার স্কোর'}
          </div>
          <div className={styles.timeAndScore} style={{width: isLeaderboardContainer? '77px' : '102px'}}>
            <span>{currentUserData?.time_taken ?? '-'}s</span>
            <span>{currentUserData?.score ?? '-'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CurrentUserCard; 