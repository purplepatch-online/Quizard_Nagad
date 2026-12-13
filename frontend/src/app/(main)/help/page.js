"use client";
import React, { useState } from "react";
import ContactModal from "../../../components/Modal/ContactModal/ContactModal.js";

export default function HelpPage() {
  const [showContactModal, setShowContactModal] = useState(true);
  return (
    <ContactModal
      showContactModal={showContactModal}
      setShowContactModal={setShowContactModal}
      setShowRefundModal={() => {}}
    />
  );
}
