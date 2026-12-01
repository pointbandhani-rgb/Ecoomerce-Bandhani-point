// Verification code modal.
import React, { useState } from "react";

function VerifyModal({
  title,
  email,
  confirmText,
  initialInfo = "",
  getSuccessMessage,
  onConfirm,
  onResend,
  onCancel,
}) {
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState(initialInfo);
  const [busy, setBusy] = useState(false); // true = request chal rahi hai

  // OTP sirf numbers hone chahiye
  function handleChange(e) {
    setOtp(e.target.value.replace(/[^0-9]/g, ""));
  }

  async function handleConfirm(e) {
    e.preventDefault();
    setError("");
    setInfo("");

    if (otp.length !== 6) {
      setError("Please enter the 6 digit OTP");
      return;
    }

    setBusy(true);
    try {
      await onConfirm(otp);
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong. Please try again.");
    }
    setBusy(false);
  }

  async function handleResend() {
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const response = await onResend();
      setInfo(
        getSuccessMessage
          ? getSuccessMessage(response)
          : response.data?.message || "A new OTP has been sent to your email"
      );
    } catch (err) {
      setError(err.response?.data?.message || "Could not send OTP");
    }
    setBusy(false);
  }

  return (
    <div className="modal-backdrop">
      <form className="modal-box" onSubmit={handleConfirm}>
        <h2>{title}</h2>
        <p>
          Enter the 6 digit OTP sent to <b>{email}</b>
        </p>

        <input
          value={otp}
          onChange={handleChange}
          maxLength="6"
          placeholder="------"
          autoFocus
          inputMode="numeric"
        />

        {error && <div className="modal-error">{error}</div>}
        {info && <div className="modal-info">{info}</div>}

        <div className="modal-actions">
          <button type="button" className="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button className="yellow" disabled={busy}>
            {busy ? "Please wait..." : confirmText}
          </button>
        </div>

        <div className="modal-links">
          <button type="button" className="linkbtn" onClick={handleResend} disabled={busy}>
            Resend OTP
          </button>
        </div>
      </form>
    </div>
  );
}

export default VerifyModal;
