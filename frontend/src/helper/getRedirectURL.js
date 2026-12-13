import { baseUrl, portal } from '../context/DataContext.js';
import clientFetch from '@/lib/clientFetch';

export default function getRedirectURL(token, cid = null) {
  const config = {
    headers: { Authorization: `Token ${token}` },
  };
  var searchParamsQuizard = new URLSearchParams(window.location.search);
  var paramsObjectQuizard = Object.fromEntries(searchParamsQuizard);
  console.log(paramsObjectQuizard)
  clientFetch
    .post(
      `${baseUrl}/subscription/create/`,
      { portal: portal,  qcid: sessionStorage.getItem("cid"), ...paramsObjectQuizard },
      config
    )
    .then((response) => {
      let data = response.data;
      console.log(data);
      if (data?.redirectURL) {
        // analyticEvent('redirect', 'redirect-bkash-payment')
        console.log(`${data?.redirectURL}`);
        // window.location.replace(`${data?.redirectURL}`);
        return data?.redirectURL
      } else { return null; }
    });
};