"use client";

import { useContext, useEffect } from "react";
import {usePathname} from "next/navigation";
import { dataContext } from "../../context/DataContext";
import activityLogSubmission from "../../helper/activitylog";

export default function LandingActivityLogger() {
  const { playerData } = useContext(dataContext);
  const pathname=usePathname();

  useEffect(() => {
    if(pathname.startsWith("/admin")||pathname.startsWith("/campaign"))return;
    const isLandingLogged = sessionStorage.getItem("landing_logged");
    if (isLandingLogged) return;

    activityLogSubmission("landing", playerData?.msisdn || null);
    sessionStorage.setItem("landing_logged", "true");
  }, [pathname]);

  return null;
}
