import clientFetch from '@/lib/clientFetch';
import { baseUrl, portal } from '../context/DataContext.js';

export default async function submitRedeemCode(code) {

  const config = {
    headers: { Authorization: `Token ${localStorage.getItem("AuthToken")}` },
  };

  try {
    const response = await clientFetch.put(
      `${baseUrl}/api/referral/code`,
      { code: code, portal: portal },
      config
    );
    return response;
  } catch (error) {
    sessionStorage.removeItem('refer_code');
    throw error; // Re-throw the error so the caller can handle it
  }
}