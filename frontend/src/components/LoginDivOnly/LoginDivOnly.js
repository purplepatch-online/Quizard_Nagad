"use client";
import React, { useContext, useEffect, useState } from "react";
import { Modal } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import "../../assets/css/modal.css";
import "./LoginDivOnly.css";
import clientFetch from '@/lib/clientFetch';
import { baseUrl, portal, dataContext } from '../../context/DataContext.js';
import activityLogSubmission from "../../helper/activitylog";
import { useRouter, useSearchParams } from 'next/navigation';
import analyticEvent, { logEvent } from "../../helper/gaEvent";
import { trackGAdsEvent } from "@/helper/gadsEvent";
import { getItemByName } from "@/helper/itemsHelper";
import { pushAxonEvent } from "@/helper/axonTracking";
import trackFBEvent from "@/helper/metaPixelEvent";
import trackTikTokEvent from "@/helper/tiktokPixelEvent";
import { IoCall } from "react-icons/io5";

const LoginDivOnly = ({
  activeBottom,
  setShowTCModalTournament,
  setActiveBottom,
  setShowOtpModal,
  showOtpModal,
  subscriptionType="Daily",
  campaignPageNumber="1",
  placement="center"
}) => {
  const { token, setToken, playerData, setPlayerData } =
    useContext(dataContext);
  // Login now needs the SMS code: the main login window handles that step.
  const { setShowLoginModal: openMainLogin } = useContext(dataContext);
  const [mobileNumber, setMobileNumber] = useState("");
  const [showErrorOutline, setShowErrorOutline] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showLoginModalCampaign, setShowLoginModalCampaign] = useState(true);
  const searchParams = useSearchParams();

  const fixedStyles = {
    phoneIcon: {
      color: "#5E3E8D",
      fontSize: "20px",
      marginRight: "10px",
      flexShrink: 0,
    }
  }

  const router = useRouter();
  useEffect(() => {
    analyticEvent('login', 'login-view')
    if (activeBottom === "campaign") {
      localStorage.setItem("AuthToken", "");
    }
  }, [])
  function checkMobileNumber() {
    var mobilePattern = /^(?:\+88|88)?(01[3-9]\d{8})$/;
    if (mobileNumber.match(mobilePattern)) {
      return true;
    } else {
      return false;
    }
  }
  function loginOperation() {
    if (checkMobileNumber()) {
      setIsLoading(true);
      clientFetch
        .post(`${baseUrl}/api/login/`, {
          msisdn: mobileNumber.toString().slice(-10),
          portal: portal,
          qcid: sessionStorage.getItem("cid")
        })
        .then((response) => {
          if (response.data?.requires_otp) {
            setIsLoading?.(false);
            openMainLogin?.(true);
            return;
          }
          // console.log(response.data.token);
          let newToken = response.data.token;
          localStorage.setItem("AuthToken", newToken);
          localStorage.setItem("user_msisdn", mobileNumber.toString().slice(-10));
          setToken(newToken);
          analyticEvent('login', 'login-success')
          trackGAdsEvent("login", { method: "msisdn" });
          trackFBEvent('Lead');
          trackTikTokEvent('Lead');
          pushAxonEvent('login', {
            method: 'mobile',
            user_id: mobileNumber.toString().slice(-10),
          });
          if (activeBottom === "campaign") {
            if( subscriptionType === "Tournament" && response.data?.isSubscribeTournament){router.push("../");}
            else if( subscriptionType === "Daily" && response.data?.isSubscribe){router.push("../");}
            else if( subscriptionType === "Sports" && response.data?.isSubscribeSports){router.push("../");}
            else if( subscriptionType === "BCS" && response.data?.isSubscribeBcs){router.push("../");}
            else{
              activityLogSubmission(
                "login_submit",
                mobileNumber.toString().slice(-10)
              );
              {
              // router.push("../");
              const paramsObject = {};

              for (const [key, value] of searchParams) {
                paramsObject[key] = value;
              }
              
              console.log(paramsObject);
              const config = {
                headers: { Authorization: `Token ${newToken}` },
              };
              clientFetch
              .post(
                `${baseUrl}/subscription/create/`,
                { portal: portal, qcid: sessionStorage.getItem("cid"), "service_type": subscriptionType, ...paramsObject },
                config
              )
              .then((response) => {
                let item = getItemByName(subscriptionType)
                pushAxonEvent('begin_checkout', {
                  items: [{
                    item_id: item?.item_id,
                    item_name: item?.item_name,
                    price: item?.price,
                    currency: 'BDT',
                    quantity: 1,
                    image_url: item?.image_url,
                    item_category_id: item?.item_category_id,
                    item_variant_id: item?.item_variant_id,
                  }],
                  value: item?.price,
                  currency: 'BDT'
                });
                let data = response.data;
                setIsLoading(false);
                console.log(data);
                if (data?.redirectURL) {
                  console.log(`${data?.redirectURL}`);
                  window.location.replace(`${data?.redirectURL}`);
                  localStorage.setItem("subscription_checkout", JSON.stringify({ serviceType: subscriptionType, time: Date.now() }));
                }
              });}
            }
          }else{
            setIsLoading(false);
          }
        });
    } else {
      console.log("error");
      setShowErrorOutline(true);
      analyticEvent('login', 'login-error')
    }
  }

  if (placement === "bottom") {
    return (
      <div className="fixedDivLoginBottom">
        <div className="bottomLoginInput">
          <span className={`inputSpan ${showErrorOutline && "errorOutline"}`}>
            <IoCall style={fixedStyles.phoneIcon} />
            +88{" "}
            <input
              type="tel"
              maxLength={11}
              onKeyUp={(e) => { setMobileNumber(e.target.value); setShowErrorOutline(false); }}
              onKeyDown={(e) => e.key === 'Enter' && loginOperation()}
              id="mobileNumber"
              name="mobileNumber"
              placeholder="01XXXXXXXXX"
              className="inputFieldMobile"
              suppressHydrationWarning
            />
          </span>
        </div>
        <div className="bottomLoginAction">
          <button type="button" className="btn numberSubmit bottomSubmit" onClick={loginOperation}>
            {isLoading ? <Spinner animation="border" variant="light" size="sm" /> : "লগইন"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="fixedDivLogin">
        <Modal.Header>
          <Modal.Title><div style={{width: "100%", display: "flex", justifyContent: "center"}}>
          <div style={{width: "75%"}}>কুইজ খেলতে রেজিস্টার/লগইন করুন</div>
          </div></Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <span className={`inputSpan ${showErrorOutline && "errorOutline"}`}>
            +88{" "}
            <input
              type="tel"
              maxLength={11}
              onKeyUp={(e) => {
                setMobileNumber(e.target.value);
                setShowErrorOutline(false);
              }}
              onKeyDown={(e) => e.key === 'Enter' && loginOperation()}
              id="mobileNumber"
              name="mobileNumber"
              placeholder="01XXXXXXXXX"
              className="inputFieldMobile"
            />{" "}
          </span>
        </Modal.Body>
        <Modal.Footer>
        <div style={{display: "flex", justifyContent: "center", width: "100%"}}>
          <button
            type="button"
            className="btn numberSubmit"
            onClick={loginOperation}
          >
            {isLoading ? (
              <Spinner animation="border" variant="light" size="sm" />
            ) : (
              "লগইন"
            )}
          </button>
          </div>
            <span style={{textDecoration: "underline", cursor: "pointer", fontSize: "12px"}} onClick={() => {setShowTCModalTournament(true)}}>Terms & Conditions</span>
        </Modal.Footer>
      </div>
    </>
  );
};

export default LoginDivOnly;
