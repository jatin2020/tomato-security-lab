"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import type { LoginChallengeResponse } from "@/lib/types";

function formatSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const { login, verifyLoginOtp, resendLoginOtp } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [challenge, setChallenge] = useState<LoginChallengeResponse | null>(null);
  const [expiresRemaining, setExpiresRemaining] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!challenge) return;
    const timer = window.setInterval(() => {
      setExpiresRemaining((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const nextChallenge = await login(email, password);
      setChallenge(nextChallenge);
      setOtp("");
      setExpiresRemaining(nextChallenge.expires_in_seconds);
      setResendCooldown(nextChallenge.resend_cooldown_seconds);
      setInfoMessage(nextChallenge.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    if (otp.length !== 6) {
      setError("Please enter the 6-digit verification code.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await verifyLoginOtp(challenge.challenge_token, otp, email);
      router.push(nextPath);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "OTP verification failed");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!challenge || resendCooldown > 0) return;
    setError(null);
    setInfoMessage(null);
    setResending(true);
    try {
      const refreshed = await resendLoginOtp(challenge.challenge_token);
      setChallenge(refreshed);
      setOtp("");
      setExpiresRemaining(refreshed.expires_in_seconds);
      setResendCooldown(refreshed.resend_cooldown_seconds);
      setInfoMessage(refreshed.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not resend OTP");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-7">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-tomato-500 text-white font-black italic text-2xl flex items-center justify-center mx-auto mb-3 shadow">
            {challenge ? <ShieldCheck className="w-6 h-6 not-italic" /> : "t"}
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {challenge ? "Verify your email" : "Welcome back"}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {challenge
              ? `Enter the 6-digit verification code sent to ${challenge.email_masked}`
              : "Sign in to order your favorite meals and track deliveries"}
          </p>
          {challenge && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Email Verification</span>
            </div>
          )}
        </div>

        {infoMessage && !error && (
          <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-700 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{infoMessage}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 font-semibold">
            {error}
          </div>
        )}

        {!challenge ? (
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Email Address
              </label>
              <div className="flex items-center border border-slate-200 rounded-xl px-3.5 py-2.5 focus-within:border-tomato-500">
                <Mail className="w-4 h-4 text-slate-400 mr-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full text-sm focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Password
              </label>
              <div className="flex items-center border border-slate-200 rounded-xl px-3.5 py-2.5 focus-within:border-tomato-500">
                <Lock className="w-4 h-4 text-slate-400 mr-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full text-sm focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-tomato-500 hover:bg-tomato-600 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Continue & Send OTP
            </button>
          </form>
        ) : (
          <form onSubmit={handleOtpSubmit} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  6-Digit Email OTP
                </label>
                <span
                  className={`text-xs font-bold ${
                    expiresRemaining === 0 ? "text-red-600" : "text-slate-500"
                  }`}
                >
                  {expiresRemaining === 0
                    ? "Code expired"
                    : `Expires in ${formatSeconds(expiresRemaining)}`}
                </span>
              </div>
              <div className="flex items-center border border-slate-200 rounded-xl px-3.5 py-2.5 focus-within:border-tomato-500">
                <KeyRound className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="w-full text-lg font-extrabold tracking-[0.4em] text-slate-900 font-mono focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || otp.length !== 6 || expiresRemaining === 0}
              className="w-full py-3 rounded-xl bg-tomato-500 hover:bg-tomato-600 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Verify OTP & Log in
            </button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setChallenge(null);
                  setOtp("");
                  setError(null);
                  setInfoMessage(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to password
              </button>

              <button
                type="button"
                disabled={resendCooldown > 0 || resending}
                onClick={handleResendOtp}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-tomato-600 hover:text-tomato-700 disabled:text-slate-400"
              >
                {resending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
              </button>
            </div>

            <p className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-500 leading-relaxed">
              Check your email inbox (or spam folder) for your 6-digit verification code.
            </p>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-slate-500">
          New to Tomato?{" "}
          <Link
            href={`/signup${nextPath !== "/" ? `?next=${encodeURIComponent(nextPath)}` : ""}`}
            className="font-bold text-tomato-500 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="max-w-md mx-auto px-4 py-14" />}>
      <LoginFormContent />
    </Suspense>
  );
}
