import { useContext, useEffect, useState } from 'react';
import { baseUrl, dataContext } from '../../../context/DataContext.js';
import handleImageError from '../../../helper/defaultImage';
import CurrentUserCard from './CurrentUserCard';
import styles from './NewLeaderboardContainer.module.css';
import { getDefaultAvatarSrc, getUserAvatarSrc } from '../../../utils/avatar';
export default function NewLeaderboardContainer({ setActiveLeaderboardName, activeLeaderboardName, leaderBoardData, rankOneData, rankTwoData, rankThreeData, currentUserData }) {
  // const 
  const { playerData } = useContext(dataContext);
  const [currentUserMsisdn, setCurrentUserMsisdn] = useState(null);
  useEffect(() => {
    if (playerData) {
      setCurrentUserMsisdn(playerData?.msisdn);
    } else {
      setCurrentUserMsisdn(null);
    }
  }, [playerData])
  let leaderboardNavigationName = { topName: '', subName: [] };
  const isTournamentWinnerlist = (['winner_y_tournament', 'winner_t_tournament', 'winner_tournament']).includes(activeLeaderboardName);
  switch (activeLeaderboardName) {
    case 'leaderboard_daily':
      leaderboardNavigationName = { topName: 'ইসলামিক কুইজ চ্যালেঞ্জ', subName: [{ leaderboard_daily: 'ডেইলি স্কোর' }] };
      break;
    case 'leaderboard_w_daily':
      leaderboardNavigationName = { topName: 'ইসলামিক কুইজ চ্যালেঞ্জ', subName: [{ leaderboard_daily: 'ডেইলি স্কোর' }, { leaderboard_w_daily: 'উইকলি স্কোর' }] };
      break;
    case 'leaderboard_weekly':
      leaderboardNavigationName = { topName: 'স্পোর্টস কুইজ অ্যারেনা', subName: [{ leaderboard_weekly: 'ডেইলি স্কোর' }, { leaderboard_w_weekly: 'উইকলি স্কোর' }] };
      break;
    case 'leaderboard_w_weekly':
      leaderboardNavigationName = { topName: 'স্পোর্টস কুইজ অ্যারেনা', subName: [{ leaderboard_weekly: 'ডেইলি স্কোর' }, { leaderboard_w_weekly: 'উইকলি স্কোর' }] };
      break;
    case 'leaderboard_tournament':
      leaderboardNavigationName = { topName: 'কুইজ টুর্নামেন্ট', subName: [{ leaderboard_tournament: 'ডেইলি স্কোর' }, { leaderboard_w_tournament: 'উইকলি স্কোর' }] };
      break;
    case 'leaderboard_w_tournament':
      leaderboardNavigationName = { topName: 'কুইজ টুর্নামেন্ট', subName: [{ leaderboard_tournament: 'ডেইলি স্কোর' }, { leaderboard_w_tournament: 'উইকলি স্কোর' }] };
      break;
    case 'leaderboard_bcs':
      leaderboardNavigationName = { topName: 'মাইন্ড মাস্টার্স কুইজ', subName: [{ leaderboard_bcs: 'ডেইলি স্কোর' }, { leaderboard_w_bcs: 'উইকলি স্কোর' }] };
      break;
    case 'leaderboard_w_bcs':
      leaderboardNavigationName = { topName: 'মাইন্ড মাস্টার্স কুইজ', subName: [{ leaderboard_bcs: 'ডেইলি স্কোর' }, { leaderboard_w_bcs: 'উইকলি স্কোর' }] };
      break;
    // for winner list
    case 'winner_t_daily':
      leaderboardNavigationName = { topName: 'ইসলামিক কুইজ চ্যালেঞ্জ', subName: [{ winner_y_daily: 'গতদিনের উইনার' }] };
      break;
    case 'winner_y_daily':
      leaderboardNavigationName = { topName: 'ইসলামিক কুইজ চ্যালেঞ্জ', subName: [{ winner_y_daily: 'গতদিনের উইনার' }] };
      break;
    case 'winner_weekly':
      leaderboardNavigationName = { topName: 'স্পোর্টস কুইজ অ্যারেনা', subName: [{ winner_y_weekly: 'গতদিনের উইনার' }, { winner_weekly: 'গতসপ্তাহের উইনার' }] };
      break;
    case 'winner_y_weekly':
      leaderboardNavigationName = { topName: 'স্পোর্টস কুইজ অ্যারেনা', subName: [{ winner_y_weekly: 'গতদিনের উইনার' }, { winner_weekly: 'গতসপ্তাহের উইনার' }] };
      break;
    case 'winner_tournament':
      leaderboardNavigationName = { topName: 'কুইজ টুর্নামেন্ট', subName: [{ winner_y_tournament: 'গতদিনের উইনার' }, { winner_tournament: 'গতসপ্তাহের উইনার' }, { winner_t_tournament: 'টুর্নামেন্ট টপ স্কোরার' }] };
      break;
    case 'winner_t_tournament':
      leaderboardNavigationName = { topName: 'কুইজ টুর্নামেন্ট', subName: [{ winner_y_tournament: 'গতদিনের উইনার' }, { winner_tournament: 'গতসপ্তাহের উইনার' }, { winner_t_tournament: 'টুর্নামেন্ট টপ স্কোরার' }] };
      break;
    case 'winner_y_tournament':
      leaderboardNavigationName = { topName: 'কুইজ টুর্নামেন্ট', subName: [{ winner_y_tournament: 'গতদিনের উইনার' }, { winner_tournament: 'গতসপ্তাহের উইনার' }, { winner_t_tournament: 'টুর্নামেন্ট টপ স্কোরার' }] };
      break;
    case 'winner_bcs':
      leaderboardNavigationName = { topName: 'মাইন্ড মাস্টার্স কুইজ', subName: [{ winner_y_bcs: 'গতদিনের উইনার' }, { winner_bcs: 'গতসপ্তাহের উইনার' }] };
      break;
    case 'winner_y_bcs':
      leaderboardNavigationName = { topName: 'মাইন্ড মাস্টার্স কুইজ', subName: [{ winner_y_bcs: 'গতদিনের উইনার' }, { winner_bcs: 'গতসপ্তাহের উইনার' }] };
      break;
    // Add more cases for other leaderboard types as needed
    default:
      leaderboardNavigationName = { topName: '', subName: [] }
  }
  let isLeaderboardContainer = ['leaderboard_daily', 'leaderboard_weekly', 'leaderboard_tournament', 'leaderboard_bcs'].includes(activeLeaderboardName);
  function getBadge(score) {
    if (score >= 48) return 1;
    if (score >= 42) return 2;
    if (score >= 36) return 3;
    return null;
  }
  return (
    <>
      <div className={styles.container}>
        {/* Top Section - Navigation and Top 3 */}
        <div className={styles.topSection}>
          {/* Main Navigation */}
          <div className={styles.mainNav}>
            <button
              className={`${styles.mainNavButton} ${styles.mainNavActive}`}
            >
              {leaderboardNavigationName.topName}
            </button>
          </div>

          {/* Sub Navigation */}

          <div className={styles.subNav}>
            {
              (isTournamentWinnerlist) ? leaderboardNavigationName.subName.map((subItem, index) => {
                // Create a select dropdown instead of buttons
                if (index === 0) {
                  // Only render the select once, at the first index
                  return (
                    <select
                      key="memory-match-select"
                      className={styles.subNavSelect}
                      value={activeLeaderboardName}
                      onChange={e => setActiveLeaderboardName(e.target.value)}
                    >
                      {leaderboardNavigationName.subName.map((optionItem, optionIdx) => {
                        const optionKey = Object.keys(optionItem)[0];
                        return (
                          <option key={optionKey} value={optionKey}>
                            {optionItem[optionKey]}
                          </option>
                        );
                      })}
                    </select>
                  );
                }
                return null;
              }) : leaderboardNavigationName.subName.map((subItem, index) => {
                const key = Object.keys(subItem)[0];
                return (
                  <button
                    key={index}
                    className={`${styles.subNavButton} ${activeLeaderboardName === key ? styles.subNavActive : ''}`}
                    onClick={() => setActiveLeaderboardName(key)}
                  >
                    {subItem[key]}
                  </button>
                );
              })
            }

          </div>



          <div className={styles.topPlayers}>
            {/* Second Place */}
            <div className={styles.playerCard2}>
              <div className={styles.avatarWrapper}>
                {isLeaderboardContainer ? getBadge(rankTwoData.score) ? <img src={`/badge/${getBadge(rankTwoData.score)}.png`} alt="" className={styles.badge2} /> : null : null}
                <img
                  src={getUserAvatarSrc(rankTwoData, baseUrl)}
                  alt="Second"
                  className={styles.avatar2}
                  onError={handleImageError}
                />
                <div className={styles.crownNumber2}></div>
              </div>
              <div className={styles.dataWrapper}>
                <div className={styles.msisdn}>
                  {rankTwoData?.name?.trim() || 'কুইজার্ড প্লেয়ার'}
                </div>
                {rankTwoData?.msisdn && <div className={styles.scoreInfo}>
                  <span className={styles.scoreValue}>Score: {rankTwoData?.score}</span>
                  <span className={styles.timeValue}>{rankTwoData?.time_taken}s</span>
                </div>}
              </div>
            </div>

            {/* First Place */}
            <div className={styles.playerCard1}>
              <div className={styles.avatarWrapper}>
                {isLeaderboardContainer ? getBadge(rankOneData.score) ? <img src={`/badge/${getBadge(rankOneData.score)}.png`} alt="" className={styles.badge2} /> : <img src="/crown.png" alt="Crown" className={styles.crown} /> : <img src="/crown.png" alt="Crown" className={styles.crown} />}
                <img
                  src={getUserAvatarSrc(rankOneData, baseUrl)}
                  alt="First"
                  className={styles.avatar1}
                  onError={handleImageError}
                />
                <div className={styles.crownNumber}></div>
              </div>
              <div className={styles.dataWrapper} style={{ bottom: '24px' }}>
                <div className={styles.msisdn} style={{ fontSize: '14px', fontWeight: '500' }}>
                  {rankOneData?.name?.trim() || 'কুইজার্ড প্লেয়ার'}
                </div>
                {rankOneData?.msisdn && <div className={styles.scoreInfo}>
                  <span className={styles.scoreValue} style={{ fontSize: '16px', fontWeight: '700' }}>Score: {rankOneData?.score}</span>
                  <span className={styles.timeValue} style={{ fontSize: '12px', fontWeight: '500' }}>{rankOneData?.time_taken}s</span>
                </div>}
              </div>
            </div>

            {/* Third Place */}
            <div className={styles.playerCard3}>
              <div className={styles.avatarWrapper}>
                {isLeaderboardContainer ? getBadge(rankThreeData.score) ? <img src={`/badge/${getBadge(rankThreeData.score)}.png`} alt="" className={styles.badge2} /> : null : null}
                <img
                  src={getUserAvatarSrc(rankThreeData, baseUrl)}
                  alt="Third"
                  className={styles.avatar3}
                  onError={handleImageError}
                />
                <div className={styles.crownNumber3}></div>
              </div>
              <div className={styles.dataWrapper}>
                <div className={styles.msisdn}>
                  {rankThreeData?.name?.trim() || 'কুইজার্ড প্লেয়ার'}
                </div>
                {rankThreeData?.msisdn && <div className={styles.scoreInfo}>
                  <span className={styles.scoreValue}>Score: {rankThreeData?.score}</span>
                  <span className={styles.timeValue}>{rankThreeData?.time_taken}s</span>
                </div>}
              </div>
            </div>
          </div>
        </div>

        {/* Replace the current user section with the new component */}
        <CurrentUserCard
          currentUserData={currentUserData}
          isLeaderboardContainer={isLeaderboardContainer}
          getBadge={getBadge}
        />

        {/* Bottom Section - Other Users */}
        <div className={styles.otherUsersSection}>
          {leaderBoardData.map((player, index) => (
            <div key={index} className={styles.userRow} style={{ padding: (isLeaderboardContainer && leaderBoardData[0].score >= 36) ? '10px 12px 10px 6px' : '10px 12px', backgroundColor: (player.msisdn === currentUserMsisdn) ? '#c3aeff' : 'transparent' }}>
              {(isLeaderboardContainer && leaderBoardData[0].score >= 36) ? <div className={styles.badgeRank}>
                <div className={styles.badge}>{getBadge(player.score) ? <img src={`/badge/${getBadge(player.score)}.png`} alt="" /> : null}</div>
                <div className={styles.rank}>{player.User_Rank}</div>
              </div> :
                <div className={styles.rank}>{player.User_Rank}</div>}
              <img
                src={getUserAvatarSrc(player, baseUrl)}
                alt="Avatar"
                className={styles.userAvatar}
                onError={handleImageError}
              />
              <div className={styles.userInfo}>
                <div className={styles.userMsisdn}>
                  {player?.name?.trim() || 'কুইজার্ড প্লেয়ার'}
                </div>
                <div className={styles.timeAndScore} style={{ width: isLeaderboardContainer ? '77px' : '102px' }}>
                  <span>{player.time_taken}s</span>
                  <span>{player.score}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
