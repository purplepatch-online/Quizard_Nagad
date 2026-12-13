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

const LoginDivOnlyDaily = ({
  activeBottom,
  setActiveBottom,
  setShowOtpModal,
  showOtpModal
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

  const router = useRouter();
  useEffect(() => {
    analyticEvent('login', 'login-view')
  }, [])
  if (activeBottom === "campaign") {
    localStorage.setItem("AuthToken", "");
  }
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
          if (activeBottom === "campaign") {
            if(response.data?.isSubscribe){
              router.push("../");
            }else{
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
                { portal: portal, qcid: sessionStorage.getItem("cid"), "service_type": "Daily", ...paramsObject },
                config
              )
              .then((response) => {
                logEvent("GA_begin_checkout",{
                  service_type: "Daily",
                  currency: "BDT",
                });
                let data = response.data;
                setIsLoading(false);
                console.log(data);
                if (data?.redirectURL) {
                  console.log(`${data?.redirectURL}`);
                  window.location.replace(`${data?.redirectURL}`);
                  localStorage.setItem("subscription_checkout", JSON.stringify({ serviceType: "Daily", time: Date.now() }));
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

  return (
    <>
      <div
className="fixedDivLogin"
      >
        <Modal.Header>
          <Modal.Title>আপনার মোবাইল নম্বর দিন</Modal.Title>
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
              placeholder="মোবাইল নম্বর"
              className="inputFieldMobile"
            />{" "}
          </span>
        </Modal.Body>
        <Modal.Footer>
          <button
            type="button"
            className="btn numberSubmit"
            onClick={loginOperation}
          >
            {isLoading ? (
              <Spinner animation="border" variant="light" size="sm" />
            ) : (
              "প্রবেশ করুন"
            )}
          </button>
        </Modal.Footer>
      </div>
    </>
  );
};

export default LoginDivOnlyDaily;
