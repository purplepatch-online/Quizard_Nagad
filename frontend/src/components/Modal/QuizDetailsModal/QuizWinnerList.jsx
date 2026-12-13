import React, { useEffect, useState } from 'react';
import styles from './QuizWinnerList.module.css';
import handleImageError from '../../../helper/defaultImage';
import { baseUrl } from '../../../context/DataContext.js';
import { fetchTodyLeaderboard } from '../../../services';
import { getBandTextColor } from '../../../config/quizConfig';
import { getUserAvatarSrc } from '../../../utils/avatar';

const QuizWinnerList = ({ eventId, limit }) => {
  const [winnerList, setWinnerList] = useState([]);

  useEffect(() => {
    fetchTodyLeaderboard(eventId)
    .then((res) => {
      setWinnerList(res);
    });
  }, [eventId]);

  return (<>
    {winnerList.length > 0 && <div className={styles.container}>
      <h2 className={styles.title}>লিডারবোর্ড</h2>
      <div className={styles.list}>
        {(limit ? winnerList.slice(0, limit) : winnerList).map((player) => (
          <div key={player.User_Rank} className={styles.userRow}>
            <div className={styles.rank}>{player.User_Rank}</div>
            <img
              src={getUserAvatarSrc(player, baseUrl)}
              alt="Avatar"
              className={styles.userAvatar}
              onError={handleImageError}
            />
            <div className={styles.userInfo}>
              <div
                className={styles.userMsisdn}
                style={{
                  color: getBandTextColor(
                    player.rating_band || player.rating || player.score,
                    false
                  ),
                  fontWeight: "700",
                }}
              >
                {player.name && player.name.trim() !== ""
                  ? player.name.trim()
                  : player.msisdn
                  ? `0${(player.msisdn).toString().slice(0, 3)}****${(player.msisdn).toString().slice(-3)}`
                  : `কুইজার্ড প্লেয়ার`}
              </div>
              <div className={styles.timeAndScore}>
                <span>{player.time_taken}s</span>
                <span>{player.score}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>}
    </>);
}

export default QuizWinnerList;