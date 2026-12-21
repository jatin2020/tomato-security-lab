from email.message import EmailMessage
import html
import logging
import smtplib

from app.config import settings

logger = logging.getLogger("tomato.email")


class EmailDeliveryError(Exception):
    """Raised when sending an email through the configured SMTP server fails."""


def _build_otp_message(to_email: str, full_name: str, otp_code: str, expires_minutes: int) -> EmailMessage:
    msg = EmailMessage()
    msg["Subject"] = f"{otp_code} is your Tomato login verification code"
    msg["From"] = f"{settings.smtp_from_name} <{settings.smtp_from_email}>"
    msg["To"] = to_email

    safe_name = html.escape(full_name or "there")
    text_body = (
        f"Hi {full_name or 'there'},\n\n"
        f"Your one-time verification code to sign in to Tomato is: {otp_code}\n\n"
        f"This code expires in {expires_minutes} minute(s) and can only be used once.\n"
        f"If you did not request this sign-in, please ignore this email and secure your password.\n\n"
        f"- Tomato Security"
    )

    html_body = f"""\
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;">
        <span style="display:inline-block;width:34px;height:34px;line-height:34px;text-align:center;border-radius:10px;background:#E23744;color:#ffffff;font-weight:900;font-style:italic;font-size:20px;">t</span>
        <span style="font-size:20px;font-weight:900;font-style:italic;color:#0f172a;">tomato</span>
      </div>
      <h2 style="margin:0 0 8px;font-size:18px;color:#0f172a;">Login Verification Code</h2>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#475569;">
        Hi {safe_name}, enter the 6-digit code below to complete your sign-in to Tomato:
      </p>
      <div style="margin:20px 0;padding:16px;border-radius:12px;background:#fef2f2;border:1px solid #fecaca;text-align:center;">
        <span style="font-size:30px;font-weight:800;letter-spacing:8px;color:#e11d48;font-family:monospace;">{otp_code}</span>
      </div>
      <p style="margin:0 0 10px;font-size:13px;color:#64748b;">
        This code expires in <strong>{expires_minutes} minute(s)</strong> and can only be used once.
      </p>
      <p style="margin:0;font-size:12px;color:#94a3b8;">
        If you didn&apos;t try to sign in, you can safely ignore this email.
      </p>
    </div>
  </body>
</html>
"""
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")
    return msg


def send_otp_email(to_email: str, full_name: str, otp_code: str, expires_minutes: int) -> str:
    """Send an OTP email via SMTP if configured, or log it locally when SMTP_HOST is unset."""
    host = settings.smtp_host.strip()
    if not host:
        logger.info("SMTP_HOST not configured; OTP for %s is %s", to_email, otp_code)
        return "console"

    msg = _build_otp_message(to_email, full_name, otp_code, expires_minutes)
    try:
        smtp_cls = smtplib.SMTP_SSL if settings.smtp_use_ssl else smtplib.SMTP
        with smtp_cls(host, settings.smtp_port, timeout=10) as client:
            if settings.smtp_use_tls and not settings.smtp_use_ssl:
                client.starttls()
            if settings.smtp_username:
                client.login(settings.smtp_username, settings.smtp_password)
            client.send_message(msg)
    except (OSError, smtplib.SMTPException) as exc:
        logger.exception("Failed to send OTP email to %s via %s:%s", to_email, host, settings.smtp_port)
        raise EmailDeliveryError("Unable to send verification email right now.") from exc

    return "smtp"
