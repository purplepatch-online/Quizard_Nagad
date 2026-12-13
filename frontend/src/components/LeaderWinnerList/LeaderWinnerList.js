import React, { useContext, useEffect, useState } from "react";
import "./LeaderWinnerList.css";
import crown from "../../assets/img/v4/crown.png";
import { baseUrl, dataContext, portal } from '../../context/DataContext.js';
import clientFetch from '@/lib/clientFetch';
import activityLogSubmission from "../../helper/activitylog";
import { getBandTextColor } from "../../config/quizConfig";
import analyticEvent from "../../helper/gaEvent";
import { pushCleverTapEvent } from "../../helper/clevertapFunction";
import { getUserAvatarSrc } from "../../utils/avatar";

// const baseUrl = `https://quizcms.purplepatch.online`;

const LeaderWinnerList = ({ showLoginModal, setShowLoginModal, toggleToUpdate, setToggleToUpdate }) => {
  const { token, setToken, playerData, setPlayerData, events, setEvents } =
    useContext(dataContext);
  const [activeBoard, setActiveBoard] = useState('weekly');
  const [leaderBoardData, setLeaderBoardData] = useState([]);

  const [rankOneData, setRankOneData] = useState({});
  const [rankTwoData, setRankTwoData] = useState({});
  const [rankThreeData, setRankThreeData] = useState({});
  const handleImageError = (event) => {
    event.target.src = "/avatar1.png";
  };
  useEffect(() => {
    setToggleToUpdate(!toggleToUpdate)
  }, [])
  useEffect(() => {
    if (events.length) {
      if (!activeBoard) setActiveBoard('weekly');
      let setUrl = `${baseUrl}/api/winnerlist/?portal=${portal}`;
      if (activeBoard == 'monthly') { setUrl = `${baseUrl}/api/winnerlist/?portal=${portal}` }
      clientFetch
        .get(setUrl)
        .then((response) => {
          let totalData = response.data;
          if (totalData.length > 3) {
            setRankOneData(totalData[0]);
            setRankTwoData(totalData[1]);
            setRankThreeData(totalData[2]);
            setLeaderBoardData(totalData.slice(3));
          } else {
            setLeaderBoardData([]);
            if (totalData.length === 0) {
              setRankOneData({});
              setRankTwoData({});
              setRankThreeData({});
            } else if (totalData.length === 1) {
              setRankOneData(totalData[0]);
              setRankTwoData({});
              setRankThreeData({});
            } else if (totalData.length === 2) {
              setRankOneData(totalData[0]);
              setRankTwoData(totalData[1]);
              setRankThreeData({});
            } else if (totalData.length === 3) {
              setRankOneData(totalData[0]);
              setRankTwoData(totalData[1]);
              setRankThreeData(totalData[2]);
            }
          }
          // console.log(response.data);
        });
    }
  }, [activeBoard]);

  useEffect(() => {
    let msisdn = null;

    if (playerData?.id) {
      msisdn = playerData?.msisdn;
    }
    activityLogSubmission("winner-list", msisdn);
    analyticEvent('leaderboard', 'winnerlist-view')
    // pushCleverTapEvent('View-Winnerlist')
  }, [])

  // playerLeaderboardData
  let userLeaderBoard = {};
  if (playerData?.id) {
    userLeaderBoard = {};
    userLeaderBoard = playerData.winner[0];
  } else {
    userLeaderBoard = {};
  }
  // console.log(leaderBoardData)
  return (
    <>
      <div className="leaderBoardSelection">
        <div className={`leaderboardBtn ${activeBoard === 'weekly' ? "activeLeader" : ""}`} onClick={() => { setActiveBoard('weekly'); }}>
          Winner List
        </div>
        {/* <div className={`leaderboardBtn ${activeBoard === 'monthly' ? "activeLeader" : ""}`} onClick={() => { setActiveBoard('monthly'); }}>
          Monthly
        </div> */}
        {/* {events.map((singleEvent) => {
          return (
            <div
              key={singleEvent.id}
              className={`leaderboardBtn ${activeBoard === singleEvent?.id ? "activeLeader" : ""
                }`}
              onClick={() => {
                setActiveBoard(singleEvent?.id);
              }}
            >
              {singleEvent?.events}
            </div>
          );
        })} */}
      </div>

      <div className="leaderBoardWrapper">
        <div className="hallOfFame" style={{ color: "#4501a3", fontSize: "2vh", fontWeight: '600' }}>
          <div className="insideBorder"></div>
          <div
            className={`rank2 ${rankTwoData?.User_Rank ? "" : "inactive"}`}
            style={{
              width: "30%",
              height: "100%",
              display: "flex",
              justifyContent: "center",
              alignItems: "end",
            }}
          >
            <div
              className=""
              style={{
                width: "90%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "end",
              }}
            >
              <div className="">2nd&nbsp;</div>
              <img
                className="rankTwoImg"
                src={getUserAvatarSrc(rankTwoData, baseUrl)}
                onError={handleImageError}
                alt=""
                srcSet=""
              />
              <div
                className=""
                style={{
                  color: getBandTextColor(
                    rankTwoData?.rating_band || rankTwoData?.rating || rankTwoData?.score,
                    false
                  ),
                  fontWeight: "700",
                }}
              >
                {rankTwoData?.name?.trim() ||
                  (rankTwoData?.msisdn
                    ? `0${(rankTwoData.msisdn).toString().slice(0, 3)}****${(rankTwoData.msisdn).toString().slice(-3)}`
                    : "")}&nbsp;
              </div>
              <div className="">Score: {rankTwoData?.score || "-"} &nbsp;</div>
            </div>
          </div>
          <div
            className={`rank1 ${rankOneData?.User_Rank ? "" : "inactive"}`}
            style={{
              width: "37%",
              height: "100%",
              display: "flex",
              justifyContent: "center",
              alignItems: "end",
            }}
          >
            <div
              className=""
              style={{
                width: "92%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "end",
                position: "relative",
              }}
            >
              <img src={crown} className="crownImg" alt="" srcSet="" />
              <img
                src={getUserAvatarSrc(rankOneData, baseUrl)}
                className="rankOneImg"
                onError={handleImageError}
                alt=""
                srcSet=""
              />
              <div
                className=""
                style={{
                  color: getBandTextColor(
                    rankOneData?.rating_band || rankOneData?.rating || rankOneData?.score,
                    false
                  ),
                  fontWeight: "700",
                }}
              >
                {rankOneData?.name?.trim() ||
                  (rankOneData?.msisdn
                    ? `0${(rankOneData.msisdn).toString().slice(0, 3)}****${(rankOneData.msisdn).toString().slice(-3)}`
                    : "")}&nbsp;
              </div>
              <div className="">Score: {rankOneData?.score || "-"} &nbsp;</div>
            </div>
          </div>
          <div
            className={`rank3 ${rankThreeData?.User_Rank ? "" : "inactive"}`}
            style={{
              width: "30%",
              height: "100%",
              display: "flex",
              justifyContent: "center",
              alignItems: "end",
            }}
          >
            <div
              className=""
              style={{
                width: "90%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "end",
              }}
            >
              <div className="">&nbsp;3rd</div>
              <img
                src={getUserAvatarSrc(rankThreeData, baseUrl)}
                className="rankThreeImg"
                onError={handleImageError}
                alt=""
                srcSet=""
              />
              <div
                className=""
                style={{
                  color: getBandTextColor(
                    rankThreeData?.rating_band || rankThreeData?.rating || rankThreeData?.score,
                    false
                  ),
                  fontWeight: "700",
                }}
              >
                {rankThreeData?.name?.trim() ||
                  (rankThreeData?.msisdn
                    ? `0${(rankThreeData.msisdn).toString().slice(0, 3)}****${(rankThreeData.msisdn).toString().slice(-3)}`
                    : "")}&nbsp;
              </div>
              <div className="">
                Score: {rankThreeData?.score || "-"} &nbsp;
              </div>
            </div>
          </div>
        </div>

        <div className="rankTable mt-1" style={{ color: "white" }}>
          {leaderBoardData.map((singleData, index) => {
            return (
              <React.Fragment key={index}>
                <div className="perRow mt-3 mx-1" key={singleData.User_Rank}>
                  <div className="tdRank">{singleData.User_Rank}</div>
                  <div className="tdSmallAvatar">
                    <img
                      src={getUserAvatarSrc(singleData, baseUrl)}
                      className="tdSmallAvatarImg"
                      onError={handleImageError}
                      alt=""
                      srcSet=""
                    />
                  </div>
                  <div
                    className="tdMobileNumber"
                    style={{
                      color: getBandTextColor(
                        singleData?.rating_band || singleData?.rating || singleData?.score,
                        true
                      ),
                      fontWeight: "700",
                    }}
                  >
                    {singleData?.name?.trim() ||
                      `0${(singleData?.msisdn).toString().slice(0, 3)}****${(singleData?.msisdn).toString().slice(-3)}`}
                  </div>
                  <div className="tdTime">{singleData.time_taken}s</div>
                  <div className="tdScore">{singleData.score}</div>
                </div>
              </React.Fragment>
            );
          })}
        </div>

        <div className="userRow" style={{ color: "white" }}>
          {playerData?.id ? (
            <>
              <div className="perRow mt-2 mx-1">
                <div className="tdRank" style={{ fontWeight: 500 }}>
                  {userLeaderBoard?.User_Rank
                    ? `${userLeaderBoard.User_Rank}`
                    : "-"}
                </div>
                <div className="tdSmallAvatar">
                  <img
                    src={getUserAvatarSrc(playerData, baseUrl)}
                    className="tdSmallAvatarImg"
                    alt=""
                    srcSet=""
                    onError={handleImageError}
                  />
                </div>
                <div
                  className="tdMobileNumber"
                  style={{
                    color: getBandTextColor(
                      playerData?.rating_band || playerData?.rating || userLeaderBoard?.score,
                      true
                    ),
                    fontWeight: "700",
                  }}
                >
                  {playerData?.name || `0${playerData.msisdn.toString().slice(-10)}`}
                </div>
                <div className="tdTime">
                  {(playerData?.id) ? userLeaderBoard?.time_taken : "0"}s
                </div>
                <div className="tdScore"> {`${(userLeaderBoard?.score != undefined) ? userLeaderBoard?.score : '-'}`}</div>
              </div>
            </>
          ) : (
            <div className="perRow mt-2 mx-1">
              <div className="tdRank">-</div>
              <div className="tdSmallAvatar">
                <img
                  src={require(`../../assets/avatar/avatar1.png`)}
                  className="tdSmallAvatarImg"
                  alt=""
                  srcSet=""
                />
              </div>
              <div className="tdMobileNumber">***</div>
              <div className="tdTime">0s</div>
              <div className="tdScore"> - </div>
            </div>
          )}
        </div>
        {/* end wrapper */}
      </div>
    </>
  );
};

export default LeaderWinnerList;
