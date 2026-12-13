import { Hono } from 'hono'
import {
  login,
  adminLogin,
  loginPlatform,
  customLogin,
  verifyOtp,
  resendOtp,
  logout,
  me,
  loginWithPasskey,
  setPasskey,
  forgotPasskey,
  resetPasskey,
} from '../controllers/authControllers'

const route = new Hono()

route.post('/login', login)
route.post('/admin/login', adminLogin)
route.post('/login_platform', loginPlatform)
route.post('/customlogin', customLogin)
route.post('/otpverify_api', verifyOtp)
route.post('/otp/verify', verifyOtp)
route.post('/otp/resend', resendOtp)
route.get('/me', me)
route.post('/logout', logout)

// Passkey authentication and recovery endpoints
route.post('/passkey/login', loginWithPasskey)
route.post('/passkey/set', setPasskey)
route.post('/passkey/forgot', forgotPasskey)
route.post('/passkey/reset', resetPasskey)

export default route
