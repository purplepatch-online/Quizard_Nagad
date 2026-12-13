import React from "react";
import NewWinnerList from "../../../components/NewWinnerList/NewWinnerList.jsx";
import { getWinnerList } from "../../../lib/quiz.js";

export default async function WinnerPage() {
  const initialWinners = await getWinnerList(15);
  return <NewWinnerList initialWinners={initialWinners} />;
}
