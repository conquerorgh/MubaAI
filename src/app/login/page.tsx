
"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });

        if (error) throw error;

        setMessage(
          data.session
            ? "Account created successfully!"
            : "Account created! Check your email to confirm your account."
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        window.location.href = "/";
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setLoading(true);
    setMessage("");

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      setMessage(error.message);
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#080b14] text-white flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">

        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold tracking-tight">
            Muba<span className="text-blue-500">AI</span>
          </h1>
          <p className="text-gray-400 text-sm mt-2">
            INTELLIGENCE WITHOUT LIMITS
          </p>
        </div>

        <div className="bg-[#111827] border border-gray-800 rounded-2xl p-7 shadow-2xl">

          <h2 className="text-2xl font-semibold text-center">
            {isSignUp ? "Create your account" : "Welcome back"}
          </h2>

          <p className="text-gray-400 text-sm text-center mt-2 mb-7">
            {isSignUp
              ? "Join MubaAI and experience intelligence without limits."
              : "Sign in to continue your MubaAI experience."}
          </p>

          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 bg-white text-gray-900 font-medium py-3 rounded-lg hover:bg-gray-200 transition disabled:opacity-50"
          >
            <span className="font-bold text-lg">G</span>
            Continue with Google
          </button>

          <div className="flex items-center gap-4 my-6">
            <div className="h-px bg-gray-700 flex-1" />
            <span className="text-gray-500 text-xs">OR CONTINUE WITH EMAIL</span>
            <div className="h-px bg-gray-700 flex-1" />
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">

            <div>
              <label className="block text-sm text-gray-300 mb-2">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-[#080b14] border border-gray-700 rounded-lg px-4 py-3 outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm text-gray-300 mb-2">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full bg-[#080b14] border border-gray-700 rounded-lg px-4 py-3 outline-none focus:border-blue-500"
              />
            </div>

            {!isSignUp && (
              <div className="text-right">
                <a
                  href="/forgot-password"
                  className="text-sm text-blue-400 hover:text-blue-300"
                >
                  Forgot password?
                </a>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 py-3 rounded-lg font-semibold transition disabled:opacity-50"
            >
              {loading
                ? "Please wait..."
                : isSignUp
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>

          {message && (
            <p className="text-sm text-center mt-5 text-blue-300 break-words">
              {message}
            </p>
          )}

          <p className="text-center text-sm text-gray-400 mt-7">
            {isSignUp
              ? "Already have an account?"
              : "Don't have an account?"}{" "}
            <button
              onClick={() => {
                setIsSignUp(!isSignUp);
                setMessage("");
              }}
              className="text-blue-400 font-semibold hover:text-blue-300"
            >
              {isSignUp ? "Sign in" : "Create account"}
            </button>
          </p>
        </div>

        <p className="text-center text-xs text-gray-600 mt-6">
          © 2026 MubaAI. All rights reserved.
        </p>

      </div>
    </main>
  );
}
