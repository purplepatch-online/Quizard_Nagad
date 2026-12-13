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
import analyticEvent from "../../helper/gaEvent";

const LoginDivOnlyWithCamp = ({
  activeBottom,
  setShowTCModalTournament,
  setPlayerDataInLogin,
  setShowLoginModalCampaign,
  setShowQuizDetailsModalCamp
}) => {
  const { token, setToken, playerData, setPlayerData } =
    useContext(dataContext);
  // Login now needs the SMS code: the main login window handles that step.
  const { setShowLoginModal: openMainLogin } = useContext(dataContext);
  const [mobileNumber, setMobileNumber] = useState("");
  const [showErrorOutline, setShowErrorOutline] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const searchParams = useSearchParams();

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
          if (activeBottom === "campaign") {
              setPlayerDataInLogin(response.data);
              setIsLoading(false);
              setShowLoginModalCampaign(false);
              setShowQuizDetailsModalCamp(true);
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
style={{width: "84%"}}
      >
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
              "লগ ইন"
            )}
          </button>
          </div>
          <span style={{textDecoration: "underline", cursor: "pointer", fontSize: "12px"}} onClick={() => {setShowTCModalTournament(true)}}>Terms & Conditions</span>
        </Modal.Footer>
      </div>
    </>
  );
};

export default LoginDivOnlyWithCamp;
