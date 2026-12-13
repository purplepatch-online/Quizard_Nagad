"use client";

import React, { useContext, useEffect, useState, useActionState, useRef, useCallback } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { ArrowRight, Check, Edit3, Gift, KeyRound, Lock, Phone, RotateCcw, ShieldCheck, Sparkles, X } from 'lucide-react';
import { dataContext } from '@/context/DataContext';
import {
  login,
  verifyOtp,
  resendOtp,
  loginPasskey,
  setPasskeyAction,
  forgotPasskeyAction,
  resetPasskeyAction,
} from '@/lib/auth';
import { normalizePhone, referralOutcome } from '@/lib/referral';
import { useRouter } from 'next/navigation';
import { fetchSubscriptionUrl } from '@/services';
import activityLogSubmission from '@/helper/activitylog';
import analyticEvent from '@/helper/gaEvent';
import { trackGAdsEvent } from '@/helper/gadsEvent';
import { pushAxonEvent } from '@/helper/axonTracking';
import trackFBEvent from '@/helper/metaPixelEvent';
import trackTikTokEvent from '@/helper/tiktokPixelEvent';
import styles from './LoginModal.module.css';
import ArcadeCodeInput, { clock } from '../Arcade/ArcadeCodeInput';

export default function LoginModal({ showLoginModal, setShowLoginModal, activeBottom, setActiveBottom, setShowTCModalTournament, setShowLoadingModal }) {
  const { setToken, playerData, setPlayerData, loginRedirectPath, setLoginRedirectPath } = useContext(dataContext);
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [referCode, setReferCode] = useState('');
  const [campaign, setCampaign] = useState({ promo: '', qcid: '' });

  // Step state: 'phone' | 'otp' | 'passkey' | 'set-passkey' | 'forgot-passkey'
  const [step, setStep] = useState('phone');
  const [otp, setOtp] = useState('');
  const otpFormRef = useRef(null);
  const [countdown, setCountdown] = useState(60);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState('');

  // Passkey login input & state
  const [passkeyInput, setPasskeyInput] = useState('');
  const [passkeyError, setPasskeyError] = useState('');

  // Set passkey modal state (post-login prompt)
  const [newPasskey, setNewPasskey] = useState('');
  const [confirmPasskey, setConfirmPasskey] = useState('');
  const [setupPasskeyError, setSetupPasskeyError] = useState('');
  const [setupPasskeySuccess, setSetupPasskeySuccess] = useState('');
  const [settingPasskey, setSettingPasskey] = useState(false);
  const [pendingAuth, setPendingAuth] = useState(null);

  // Forgot passkey state
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPasskey, setForgotNewPasskey] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotNotice, setForgotNotice] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);

  const [state, formAction, pending] = useActionState(login, { success: false, message: '' });
  const [verifyState, verifyFormAction, verifyPending] = useActionState(verifyOtp, { success: false, message: '' });
  const [passkeyState, passkeyFormAction, passkeyPending] = useActionState(loginPasskey, { success: false, message: '' });
  const handled = useRef(false);

  const validPhone = /^(?:\+88|88)?01[3-9]\d{8}$/.test(normalizePhone(phone));

  // Determine active referral outcome card if bonus was awarded
  const outcome = verifyState.success
    ? referralOutcome(verifyState.referralStatus)
    : (state.success && !state.requiresOtp && !state.requiresPasskey ? referralOutcome(state.referralStatus) : null);

  useEffect(() => {
    if (!showLoginModal) {
      setStep('phone');
      setOtp('');
      setPasskeyInput('');
      setNewPasskey('');
      setConfirmPasskey('');
      setPasskeyError('');
      setSetupPasskeyError('');
      setSetupPasskeySuccess('');
      setResendNotice('');
      setForgotNotice('');
      setForgotError('');
      setPendingAuth(null);
      handled.current = false;
      return;
    }
    const params = new URLSearchParams(window.location.search);
    setReferCode((params.get('refer_code') || sessionStorage.getItem('refer_code') || '').slice(0, 12));
    setCampaign({ promo: sessionStorage.getItem('promo_code') || '', qcid: sessionStorage.getItem('cid') || '' });
    analyticEvent('login', 'login-view');
  }, [showLoginModal]);

  // When initial login specifies OTP is required, switch modal view to OTP step
  useEffect(() => {
    if (state.requiresOtp && !state.success) {
      setStep('otp');
      setCountdown(Number(state.resendAfter) || 30);
      setOtp('');
      setResendNotice('');
    }
  }, [state.requiresOtp, state.token, state.success]);

  // When initial login detects passkey exists on account, switch to passkey challenge step
  useEffect(() => {
    if (state.requiresPasskey && !state.success) {
      setStep('passkey');
      setPasskeyInput('');
      setPasskeyError('');
    }
  }, [state.requiresPasskey, state.success]);

  // Handle OTP resend cooldown timer
  useEffect(() => {
    if ((step !== 'otp' && step !== 'forgot-passkey') || countdown <= 0) return;
    const interval = setInterval(() => {
      setCountdown(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [step, countdown]);

  const handleResendOtp = async () => {
    if (resending || countdown > 0) return;
    setResending(true);
    setResendNotice('');
    try {
      const targetMsisdn = state.msisdn || phone;
      const res = await resendOtp({ msisdn: targetMsisdn, token: state.token });
      if (res.success) {
        setCountdown(Number(res.resendAfter) || 30);
        setOtp('');
        setResendNotice(res.message || 'নতুন OTP কোড সফলভাবে পাঠানো হয়েছে!');
      } else {
        setResendNotice(res.message || 'OTP পুনরায় পাঠানো যায়নি। আবার চেষ্টা করুন।');
        if (res.retryAfter) setCountdown(Number(res.retryAfter));
      }
    } catch {
      setResendNotice('OTP পাঠাতে সমস্যা হয়েছে। একটু পর চেষ্টা করুন।');
    } finally {
      setResending(false);
    }
  };

  const handleForgotPasskey = async () => {
    if (forgotSubmitting) return;
    setForgotSubmitting(true);
    setPasskeyError('');
    try {
      const targetMsisdn = state.msisdn || phone;
      const res = await forgotPasskeyAction(targetMsisdn);
      if (res.success) {
        setStep('forgot-passkey');
        setCountdown(60);
        setForgotOtp('');
        setForgotNewPasskey('');
        setForgotNotice(res.message || 'পাসকি রিসেট করার জন্য SMS OTP পাঠানো হয়েছে।');
      } else {
        setPasskeyError(res.message || 'OTP পাঠানো যায়নি। আবার চেষ্টা করুন।');
      }
    } catch {
      setPasskeyError('সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleResetPasskeySubmit = async (e) => {
    e.preventDefault();
    if (forgotSubmitting) return;
    setForgotError('');

    if (!/^\d{6}$/.test(forgotOtp)) {
      setForgotError('৬ সংখ্যার সঠিক OTP কোড দিন');
      return;
    }
    if (!/^\d{4,6}$/.test(forgotNewPasskey)) {
      setForgotError('নতুন পাসকি ৪ থেকে ৬ সংখ্যার (০-৯) হতে হবে');
      return;
    }

    setForgotSubmitting(true);
    try {
      const targetMsisdn = state.msisdn || phone;
      const res = await resetPasskeyAction(targetMsisdn, forgotOtp, forgotNewPasskey);
      if (res.success && res.token) {
        finishLogin(res);
      } else {
        setForgotError(res.message || 'পাসকি রিসেট করা যায়নি। কোড ঠিক আছে কিনা দেখুন।');
      }
    } catch {
      setForgotError('সার্ভারে সমস্যা হয়েছে। একটু পর চেষ্টা করুন।');
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleChangeNumber = () => {
    setStep('phone');
    setOtp('');
    setPasskeyInput('');
    setResendNotice('');
    setPasskeyError('');
  };

  const finishLogin = useCallback((finalState) => {
    const auth = finalState || (verifyState.success ? verifyState : (passkeyState.success ? passkeyState : state));
    if (!auth.success || !auth.token || handled.current) return;
    handled.current = true;
    localStorage.setItem('AuthToken', auth.token);
    localStorage.setItem('user_msisdn', auth.msisdn);
    sessionStorage.removeItem('refer_code');
    sessionStorage.removeItem('attempted_redeem');
    const url = new URL(window.location.href);
    if (url.searchParams.has('refer_code')) {
      url.searchParams.delete('refer_code');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
    setPlayerData(auth.playerData || {});
    setToken(auth.token);
    setShowLoginModal(false);
    activityLogSubmission('login_submit', auth.msisdn);
    analyticEvent('login', 'login-success');
    trackGAdsEvent('login', { method: 'msisdn' });
    trackFBEvent('Lead');
    trackTikTokEvent('Lead');
    if (auth.isNewUser) {
      trackFBEvent('CompleteRegistration', { method: 'msisdn' });
      trackTikTokEvent('CompleteRegistration');
    }
    pushAxonEvent('login', { method: 'mobile', user_id: auth.msisdn });

    const service = sessionStorage.getItem('login_ServiceType');
    const pendingEventId = sessionStorage.getItem('login_subscription_event_id');
    sessionStorage.removeItem('login_ServiceType');
    sessionStorage.removeItem('login_subscription_event_id');
    sessionStorage.removeItem('login_event_id');
    const redirectPath = loginRedirectPath;
    setLoginRedirectPath(null);
    if (redirectPath === '/profile') {
      router.push('/profile');
      return;
    }
    const subscriptionKey = { Daily: 'isSubscribe', Sports: 'isSubscribeSports', Tournament: 'isSubscribeTournament', BCS: 'isSubscribeBcs' }[service];
    if (subscriptionKey && auth.playerData?.[subscriptionKey] === false && setShowLoadingModal) {
      setShowLoadingModal(true);
      fetchSubscriptionUrl(auth.token, service, pendingEventId ? Number(pendingEventId) : undefined).then(res => {
        if (res?.redirectURL) window.location.replace(res.redirectURL);
        else setShowLoadingModal(false);
      }).catch(() => setShowLoadingModal(false));
    }
  }, [state, verifyState, passkeyState, setPlayerData, setToken, setShowLoginModal, setShowLoadingModal, loginRedirectPath, setLoginRedirectPath, router]);

  // Handle passkey login response
  useEffect(() => {
    if (passkeyState.success && !outcome) finishLogin(passkeyState);
  }, [passkeyState.success, outcome, finishLogin, passkeyState]);

  // Complete login after OTP verification succeeds
  // If account has no passkey, SHOW POPUP offering user to set passkey!
  useEffect(() => {
    if (verifyState.success && !outcome) {
      // [FEATURE PAUSED - COST OPTIMIZATION: Uncomment after approval]
      // const needsPasskey = verifyState.hasPasskey !== true || verifyState.promptSetPasskey === true;
      // if (needsPasskey && !handled.current) {
      //   setPendingAuth(verifyState);
      //   setStep('set-passkey');
      // } else {
      //   finishLogin(verifyState);
      // }
      finishLogin(verifyState);
    }
  }, [verifyState.success, outcome, finishLogin, verifyState]);

  // Direct login without OTP (e.g. OTP disabled or whitelisted test user)
  useEffect(() => {
    if (state.success && !state.requiresOtp && !state.requiresPasskey && !outcome) {
      // [FEATURE PAUSED - COST OPTIMIZATION: Uncomment after approval]
      // const needsPasskey = state.hasPasskey !== true || state.promptSetPasskey === true;
      // if (needsPasskey && !handled.current) {
      //   setPendingAuth(state);
      //   setStep('set-passkey');
      // } else {
      //   finishLogin(state);
      // }
      finishLogin(state);
    }
  }, [state.success, state.requiresOtp, state.requiresPasskey, outcome, finishLogin, state]);

  const handleSetPasskeySubmit = async (e) => {
    e.preventDefault();
    setSetupPasskeyError('');
    setSetupPasskeySuccess('');

    if (!/^\d{4,6}$/.test(newPasskey)) {
      setSetupPasskeyError('পাসকি অবশ্যই ৪ থেকে ৬ সংখ্যার (০-৯) হতে হবে');
      return;
    }

    if (newPasskey !== confirmPasskey) {
      setSetupPasskeyError('দুই ঘরের পাসকি মেলেনি। আবার লিখুন।');
      return;
    }

    setSettingPasskey(true);
    try {
      const token = pendingAuth?.token || verifyState?.token || state?.token;
      const res = await setPasskeyAction(newPasskey, confirmPasskey, token);
      if (res.success) {
        setSetupPasskeySuccess('পাসকি সফলভাবে সেট হয়েছে!');
        setTimeout(() => {
          finishLogin(pendingAuth || verifyState || state);
        }, 800);
      } else {
        setSetupPasskeyError(res.message || 'পাসকি সেট করা যায়নি। আবার চেষ্টা করুন।');
      }
    } catch {
      setSetupPasskeyError('সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSettingPasskey(false);
    }
  };

  const handleSkipSetPasskey = () => {
    finishLogin(pendingAuth || verifyState || state);
  };

  function close() {
    if (pending || verifyPending || passkeyPending || settingPasskey) return;
    if (step === 'set-passkey' && pendingAuth) {
      finishLogin(pendingAuth);
      return;
    }
    if (verifyState.success) { finishLogin(verifyState); return; }
    if (passkeyState.success) { finishLogin(passkeyState); return; }
    if (state.success && !state.requiresOtp && !state.requiresPasskey) { finishLogin(state); return; }
    const openedFromProfile = loginRedirectPath === '/profile';
    setLoginRedirectPath(null);
    sessionStorage.removeItem('login_ServiceType');
    sessionStorage.removeItem('login_subscription_event_id');
    sessionStorage.removeItem('login_event_id');
    setStep('phone');
    setOtp('');
    setPasskeyInput('');
    setResendNotice('');
    setShowLoginModal(false);
    if (!openedFromProfile && activeBottom === 'profile' && !playerData?.id) setActiveBottom?.('home');
    if (!openedFromProfile && activeBottom === 'campaign') router.push('/');
  }

  const isOtpStep = step === 'otp' && !outcome;
  const isPasskeyStep = step === 'passkey' && !outcome;
  const isSetPasskeyStep = step === 'set-passkey' && !outcome;
  const isForgotPasskeyStep = step === 'forgot-passkey' && !outcome;
  const isPending = pending || verifyPending || passkeyPending || settingPasskey || forgotSubmitting;

  return (
    <Dialog open={showLoginModal} onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className={styles.dialog} showCloseButton={false}
        onPointerDownOutside={event => event.preventDefault()}
        onEscapeKeyDown={event => { if (isPending) event.preventDefault(); }}>
        <button type="button" onClick={close} disabled={isPending} className={styles.close} aria-label="বন্ধ করুন"><X size={19} /></button>
        <div className={styles.header}>
          <div className={styles.emblem} aria-hidden="true">
            {outcome?.awarded ? (
              <Check size={32} />
            ) : isSetPasskeyStep ? (
              <ShieldCheck size={32} />
            ) : (isPasskeyStep || isForgotPasskeyStep) ? (
              <Lock size={32} />
            ) : isOtpStep ? (
              <KeyRound size={32} />
            ) : referCode ? (
              <Gift size={32} />
            ) : (
              <Sparkles size={32} />
            )}
          </div>
          <span className={styles.eyebrow}>
            {outcome
              ? 'আপনার অ্যাকাউন্ট প্রস্তুত'
              : isSetPasskeyStep
              ? 'পাসকি সুবিধা (Passkey)'
              : isPasskeyStep
              ? 'পাসকি লগইন'
              : isForgotPasskeyStep
              ? 'পাসকি রিসেট'
              : isOtpStep
              ? 'OTP যাচাইকরণ'
              : 'খেলুন · শিখুন · এগিয়ে যান'}
          </span>
          <DialogTitle className={styles.title}>
            {outcome?.title || (
              isSetPasskeyStep
                ? 'পাসকি (Passkey) সেট করুন'
                : isPasskeyStep
                ? 'পাসকি দিয়ে লগইন করুন'
                : isForgotPasskeyStep
                ? 'নতুন পাসকি সেট করুন'
                : isOtpStep
                ? 'OTP কোড লিখুন'
                : 'আপনার পরের জয়ের শুরু'
            )}
          </DialogTitle>
          <DialogDescription className={styles.description}>
            {outcome?.message || (
              isSetPasskeyStep ? (
                'পরের বার কোনো OTP ছাড়াই আপনার ৪-৬ সংখ্যার পাসকি দিয়ে সহজেই দ্রুত লগইন করতে পারবেন।'
              ) : isPasskeyStep ? (
                <>
                  আপনার অ্যাকাউন্টের ৪-৬ সংখ্যার পাসকি (০-৯) দিন।
                  <br />
                  <span className={styles.phoneTag}>
                    <span>{state.displayMsisdn || phone}</span>
                    <button type="button" onClick={handleChangeNumber} className={styles.changeNumberBtn}>
                      <Edit3 size={12} /> পরিবর্তন
                    </button>
                  </span>
                </>
              ) : isForgotPasskeyStep ? (
                <>
                  মোবাইলে পাঠানো ৬ সংখ্যার কোড ও নতুন পাসকি লিখুন।
                  <br />
                  <span className={styles.phoneTag}>
                    <span>{state.displayMsisdn || phone}</span>
                  </span>
                </>
              ) : isOtpStep ? (
                <>
                  আমরা আপনার নম্বরে ৬ সংখ্যার কোড পাঠিয়েছি।
                  <br />
                  <span className={styles.phoneTag}>
                    <span>{state.displayMsisdn || phone}</span>
                    <button type="button" onClick={handleChangeNumber} className={styles.changeNumberBtn}>
                      <Edit3 size={12} /> পরিবর্তন
                    </button>
                  </span>
                </>
              ) : (
                'মোবাইল নম্বর দিয়ে লগইন করুন। নতুন হলে আপনার অ্যাকাউন্ট তৈরি হয়ে যাবে।'
              )
            )}
          </DialogDescription>
        </div>

        {outcome ? (
          <div className={styles.form}>
            {outcome.awarded && (
              <div className={styles.benefits}>
                <span><strong>+৫০ XP</strong>দুজনের অ্যাকাউন্টে</span>
                <span><strong>৫০% ছাড়</strong>আপনার ইভেন্ট কেনায়</span>
              </div>
            )}
            <Button variant="clayPurple" className={styles.submit} onClick={() => finishLogin()}>
              এগিয়ে যান <ArrowRight size={18} />
            </Button>
          </div>
        ) : isSetPasskeyStep ? (
          /* STEP: POST-LOGIN PASSKEY PROMPT */
          <form onSubmit={handleSetPasskeySubmit} className={styles.form}>
            <div className={styles.passkeyField}>
              <Label htmlFor="set-new-passkey" className={styles.label}>নতুন পাসকি (৪-৬ সংখ্যা)</Label>
              <Input
                id="set-new-passkey"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                placeholder="••••"
                maxLength={6}
                value={newPasskey}
                autoFocus
                required
                disabled={settingPasskey}
                onChange={e => setNewPasskey(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={styles.passkeyInput}
              />
            </div>

            <div className={styles.passkeyField}>
              <Label htmlFor="set-confirm-passkey" className={styles.label}>পাসকি নিশ্চিত করুন</Label>
              <Input
                id="set-confirm-passkey"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                placeholder="••••"
                maxLength={6}
                value={confirmPasskey}
                required
                disabled={settingPasskey}
                onChange={e => setConfirmPasskey(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={styles.passkeyInput}
              />
            </div>

            <p className={styles.passkeyHelper}>
              পাসকি শুধু ০ থেকে ৯ পর্যন্ত ৪-৬ সংখ্যার হতে হবে। এটি মনে রাখুন।
            </p>

            <div id="set-passkey-error" role="status" className={styles.error}>
              {setupPasskeyError}
            </div>
            {setupPasskeySuccess && <div className={styles.notice}>{setupPasskeySuccess}</div>}

            <Button
              variant="clayPurple"
              type="submit"
              disabled={newPasskey.length < 4 || confirmPasskey.length < 4 || settingPasskey}
              className={styles.submit}
            >
              {settingPasskey ? <><Spinner size="sm" /> সংরক্ষণ হচ্ছে…</> : <>পাসকি সেট করুন <ArrowRight size={18} /></>}
            </Button>

            <button
              type="button"
              onClick={handleSkipSetPasskey}
              disabled={settingPasskey}
              className={styles.skipBtn}
            >
              এখন নয়, পরে করব
            </button>
          </form>
        ) : isPasskeyStep ? (
          /* STEP: PASSKEY LOGIN */
          <form action={passkeyFormAction} className={styles.form}>
            <input type="hidden" name="msisdn" value={state.msisdn || phone} />
            <div className={styles.passkeyField}>
              <Label htmlFor="login-passkey" className={styles.label}>আপনার পাসকি (Passkey)</Label>
              <Input
                id="login-passkey"
                name="passkey"
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                placeholder="••••"
                maxLength={6}
                value={passkeyInput}
                autoFocus
                required
                disabled={passkeyPending}
                onChange={e => setPasskeyInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={styles.passkeyInput}
              />
            </div>

            <div className={styles.forgotPasskeyRow}>
              <button
                type="button"
                onClick={handleForgotPasskey}
                disabled={forgotSubmitting || passkeyPending}
                className={styles.forgotPasskeyBtn}
              >
                {forgotSubmitting ? 'OTP পাঠানো হচ্ছে…' : 'পাসকি ভুলে গেছেন?'}
              </button>
            </div>

            <div id="passkey-error" role="status" className={styles.error}>
              {passkeyError || (!passkeyState.success ? passkeyState.message : '')}
            </div>

            <Button
              variant="clayPurple"
              type="submit"
              disabled={passkeyInput.length < 4 || passkeyPending}
              className={styles.submit}
            >
              {passkeyPending ? (
                <><Spinner size="sm" /> যাচাই করা হচ্ছে…</>
              ) : (
                <>লগইন করুন <ArrowRight size={18} /></>
              )}
            </Button>
          </form>
        ) : isForgotPasskeyStep ? (
          /* STEP: FORGOT PASSKEY RECOVERY */
          <form onSubmit={handleResetPasskeySubmit} className={styles.form}>
            <div className={styles.otpField}>
              <Label htmlFor="forgot-otp" className={styles.label}>৬ সংখ্যার OTP কোড</Label>
              <Input
                id="forgot-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="••••••"
                maxLength={6}
                value={forgotOtp}
                autoFocus
                required
                disabled={forgotSubmitting}
                onChange={e => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={styles.otpInput}
              />
            </div>

            <div className={styles.passkeyField} style={{ marginTop: '8px' }}>
              <Label htmlFor="forgot-new-passkey" className={styles.label}>নতুন পাসকি (৪-৬ সংখ্যা)</Label>
              <Input
                id="forgot-new-passkey"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                placeholder="••••"
                maxLength={6}
                value={forgotNewPasskey}
                required
                disabled={forgotSubmitting}
                onChange={e => setForgotNewPasskey(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={styles.passkeyInput}
              />
            </div>

            {forgotNotice && <div className={styles.notice}>{forgotNotice}</div>}
            <div id="forgot-error" role="status" className={styles.error}>
              {forgotError}
            </div>

            <Button
              variant="clayPurple"
              type="submit"
              disabled={forgotOtp.length !== 6 || forgotNewPasskey.length < 4 || forgotSubmitting}
              className={styles.submit}
            >
              {forgotSubmitting ? <><Spinner size="sm" /> রিসেট হচ্ছে…</> : <>রিসেট ও লগইন করুন <ArrowRight size={18} /></>}
            </Button>

            <div className={styles.resendArea}>
              {countdown > 0 ? (
                <span className={styles.countdownText}>
                  পুনরায় OTP পাঠান <strong>{countdown}</strong> সেকেন্ড পর
                </span>
              ) : (
                <button
                  type="button"
                  disabled={forgotSubmitting}
                  onClick={handleForgotPasskey}
                  className={styles.resendBtn}
                >
                  <RotateCcw size={13} /> পুনরায় OTP পাঠান
                </button>
              )}
            </div>
          </form>
        ) : isOtpStep ? (
          /* STEP: SMS CODE (arcade cabinet) */
          <form ref={otpFormRef} action={verifyFormAction} className={styles.form}>
            <input type="hidden" name="msisdn" value={state.msisdn || phone} />
            <div className="arc-cabinet">
              <p className="arc-eyebrow">PLAYER 1</p>
              <p className="arc-title">ENTER CODE</p>
              <p className="arc-text">কোড পাঠানো হয়েছে <strong>{state.displayMsisdn || phone}</strong> নম্বরে</p>
              <ArcadeCodeInput
                id="login-otp"
                value={otp}
                onChange={setOtp}
                onComplete={() => setTimeout(() => otpFormRef.current?.requestSubmit(), 0)}
                disabled={verifyPending}
                error={Boolean(verifyState.message && !verifyState.success)}
                describedBy="otp-error"
              />
              <div id="otp-error" role="status" className="arc-message">
                {!verifyState.success ? verifyState.message : ''}
              </div>
              {resendNotice && <div className="arc-notice">{resendNotice}</div>}
              <button type="submit" className="arc-btn" disabled={otp.length !== 6 || verifyPending}>
                {verifyPending ? 'Checking…' : '▶ Start game'}
              </button>
              <button
                type="button"
                className="arc-ghost"
                disabled={countdown > 0 || resending || verifyPending}
                onClick={handleResendOtp}
              >
                {resending ? 'Sending…' : countdown > 0 ? `Resend code ${clock(countdown)}` : 'Resend code'}
              </button>
            </div>
          </form>
        ) : (
          /* STEP: ENTER PHONE NUMBER */
          <form action={formAction} className={styles.form}>
            <input type="hidden" name="promo" value={campaign.promo} />
            <input type="hidden" name="qcid" value={campaign.qcid} />
            <Label htmlFor="login-phone" className={styles.label}>আপনার মোবাইল নম্বর</Label>
            <div className={styles.phoneField}>
              <Phone size={18} aria-hidden="true" />
              <Input
                id="login-phone"
                name="msisdn"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="01XXXXXXXXX"
                maxLength={17}
                value={phone}
                required
                disabled={pending}
                onChange={event => setPhone(normalizePhone(event.target.value))}
                aria-invalid={Boolean(state.message && !state.success)}
                aria-describedby="login-help login-error"
                className={styles.input}
              />
              {validPhone ? <Check size={18} className={styles.valid} aria-hidden="true" /> : null}
            </div>
            <p id="login-help" className={styles.help}>বাংলাদেশের ১১ সংখ্যার মোবাইল নম্বর দিন।</p>
            <details className={styles.referral} open={referCode ? true : undefined}>
              <summary><Gift size={16} /> রেফারেল কোড আছে?</summary>
              <Label htmlFor="login-referral" className="sr-only">রেফারেল কোড</Label>
              <Input id="login-referral" name="referCode" maxLength={12} value={referCode} disabled={pending}
                autoComplete="off" placeholder="বন্ধুর কোড লিখুন" className={styles.codeInput}
                onChange={event => setReferCode(event.target.value.trim())} />
              <p>শুধু নতুন অ্যাকাউন্টে: দুজনের জন্য ৫০ XP, আপনার ইভেন্ট কেনায় ৫০% ছাড়। পুরোনো অ্যাকাউন্টে এই নতুন অফার যুক্ত হবে না।</p>
            </details>
            <div id="login-error" role="status" className={styles.error}>{!state.success ? state.message : ''}</div>
            <Button variant="clayPurple" type="submit" disabled={!validPhone || pending} className={styles.submit}>
              {pending ? <><Spinner size="sm" /> লগইন হচ্ছে…</> : <>লগইন / শুরু করুন <ArrowRight size={18} /></>}
            </Button>
            <p className={styles.terms}>এগিয়ে গেলে আপনি আমাদের <a href="/terms">শর্তাবলি</a> ও <a href="/privacy-policy">গোপনীয়তা নীতি</a> মেনে নিচ্ছেন।</p>
            {campaign.qcid === '46' && <button type="button" className={styles.campaignTerms} onClick={() => setShowTCModalTournament?.(true)}>টুর্নামেন্টের শর্তাবলি</button>}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
