import React, { useContext, useEffect } from 'react';
import leaderDailyImg from './cards/leader_ramadan.png';
import leaderWeeklyImg from './cards/leader_sports.png';
import leaderTournamentImg from './cards/leader_eid.png';
import leaderBcsImg from './cards/leader_brain.png';
import { dataContext } from '../../context/DataContext.js';
import activityLogSubmission from '../../helper/activitylog';
import analyticEvent from '../../helper/gaEvent';
import { handlePushNotification } from '../../helper/notificationHandler';
import { AiOutlineInfoCircle } from 'react-icons/ai';

const infoButtonStyle = {
  position: 'absolute',
  bottom: '22%',
  right: '6px',
  background: '#e2136edd',
  color: 'white',
  border: '1.5px solid #e2136e',
  borderRadius: '20px',
  padding: '3px 5px',
  fontSize: '12px',
  fontWeight: '500',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  zIndex: 1,
};

const cards = [
  { img: null, leaderboardName: 'leaderboard_daily',      serviceType: 'leaderboard_daily' },
  { img: null, leaderboardName: 'leaderboard_weekly',     serviceType: 'leaderboard_sports' },
  { img: null, leaderboardName: 'leaderboard_tournament', serviceType: 'leaderboard_tournament' },
  { img: null, leaderboardName: 'leaderboard_bcs',        serviceType: 'leaderboard_bcs' },
];

export default function NewLeaderboard() {
  const { setActiveLeaderboardName, setShowNewLeaderboardModal, setShowTournamentInfoModal, setActiveInfoService } = useContext(dataContext);

  const getImgSrc = (img) => {
    if (typeof img === 'object') return img.src || img.default || img;
    return img;
  };

  useEffect(() => {
    activityLogSubmission("leaderboard");
    analyticEvent('leaderboard', 'leaderboard-view')
  }, [])

  const images = [leaderDailyImg, leaderWeeklyImg, leaderTournamentImg, leaderBcsImg];

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px', padding: '16px' }}>
        {cards.map((card, i) => (
          <div key={card.leaderboardName} style={{ position: 'relative' }}>
            <img
              src={getImgSrc(images[i])}
              onClick={() => { setShowNewLeaderboardModal(true); setActiveLeaderboardName(card.leaderboardName); }}
              alt=""
              style={{ width: '100%', maxWidth: '100%', borderRadius: '6px', cursor: 'pointer', display: 'block' }}
            />
            <button
              style={infoButtonStyle}
              onClick={(e) => { e.stopPropagation(); setShowTournamentInfoModal(true); setActiveInfoService(card.serviceType); }}
            >
              <AiOutlineInfoCircle size={14} />
              ইনফো
            </button>
          </div>
        ))}
      </div>
    </>
  );
};
