"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import {
  BrainCircuit,
  FileCheck2,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  UserRoundCheck,
} from "lucide-react";
import { TaxRocketLogo } from "@/components/tax/taxrocket-logo";
import { GoogleIcon } from "@/components/icons/google-icon";

const features = [
  {
    icon: ShieldCheck,
    title: "A guided filing workspace",
    description: "Keep your tax documents and filing steps together.",
  },
  {
    icon: BrainCircuit,
    title: "AI-assisted document processing",
    description: "Review extracted information before moving forward.",
  },
  // Local AI: add the heading and description in the empty strings below.
  {
    icon: LockKeyhole,
    title: "Locally run AI",
    description:
      "Your data is processed using locally run AI and is not shared with third-party AI services or apps.",
  },
  {
    icon: FileCheck2,
    title: "Filing, step by step",
    description:
      "Prepare and review your information before connecting to FBR.",
  },
];

export default function SignupPage() {
  const handleGoogleSignUp = () => {
    signIn("google", { callbackUrl: "/tax/dashboard" });
  };

  return (
    <div className="relative left-1/2 -ml-[50vw] -my-6 w-screen min-h-screen">
      <div className="flex min-h-screen w-full flex-col lg:flex-row">
        <div className="relative hidden overflow-hidden bg-gradient-to-br from-[#073b26] via-[#094b30] to-[#24402f] px-10 py-12 text-white lg:flex lg:w-[42%] lg:flex-col lg:justify-between xl:w-[38%]">
          <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-28 -right-16 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
          <div className="relative">
            <div className="inline-flex brightness-0 invert">
              <TaxRocketLogo />
            </div>
            <h2 className="mt-8 text-3xl font-bold leading-tight xl:text-4xl">
              Tax preparation,
              <br />
              made simpler.
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/80">
              Organize your financial documents, review your information, and
              prepare your tax filing in one workspace.
            </p>
            <ul className="mt-7 space-y-4">
              {features.map(({ icon: Icon, title, description }) => (
                <li
                  key={title || "local-ai"}
                  className="flex items-start gap-3 text-white/90"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold">{title}</h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-white/75">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex max-w-sm items-center gap-3 rounded-xl border border-white/15 bg-white/5 p-3 text-xs leading-relaxed text-white/80">
              <LockKeyhole className="h-5 w-5 shrink-0" aria-hidden="true" />
              <p>
                <span className="font-semibold text-white">
                  Data hosted in Pakistan
                </span>
                <br />
                Your data is kept locally in Pakistan.
              </p>
            </div>
          </div>
          <p className="relative text-xs text-white/55">
            Every OTP, CAPTCHA, and PIN stays in your hands — TaxRocket never
            sees or stores them.
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center bg-[#F7FAF8] px-4 py-10 sm:px-6 lg:bg-white lg:px-10">
          <div
            className="w-full max-w-md rounded-3xl border border-gray-200 bg-white p-8 lg:border-0 sm:p-10"
            style={{ boxShadow: "rgba(0, 0, 0, 0.1) 0px 10px 50px" }}
          >
            <h1 className="text-2xl font-bold text-gray-800 lg:text-left lg:text-3xl text-center">
              Create your Tax Rocket account
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-center text-sm text-gray-500 lg:mx-0 lg:max-w-none lg:text-left">
              Use Google to start your FBR filing workspace.
            </p>
            <button
              type="button"
              onClick={handleGoogleSignUp}
              className="mt-7 flex w-full items-center justify-center gap-2.5 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-700 shadow-sm transition-all hover:border-gray-300 hover:shadow-md active:scale-[0.99]"
            >
              <GoogleIcon />
              Continue with Google
            </button>
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#094b30]/15 bg-[#094b30]/5 p-3.5 text-xs leading-relaxed text-gray-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#094b30]" />
              <span>Continue using your Google account.</span>
            </div>
            <div className="mt-7 grid grid-cols-3 divide-x divide-gray-200 text-center text-xs text-gray-600">
              <div className="flex flex-col items-center gap-2 px-2">
                <ShieldCheck
                  className="h-5 w-5 text-[#094b30]"
                  aria-hidden="true"
                />
                <span>
                  Google
                  <br />
                  sign-in
                </span>
              </div>
              <div className="flex flex-col items-center gap-2 px-2">
                <UserRoundCheck
                  className="h-5 w-5 text-[#094b30]"
                  aria-hidden="true"
                />
                <span>
                  Your
                  <br />
                  workspace
                </span>
              </div>
              <div className="flex flex-col items-center gap-2 px-2">
                <KeyRound
                  className="h-5 w-5 text-[#094b30]"
                  aria-hidden="true"
                />
                <span>
                  No separate
                  <br />
                  password
                </span>
              </div>
            </div>
            <p className="mt-7 text-center text-sm text-gray-500 lg:text-left">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-medium text-[#094b30] underline underline-offset-2 hover:text-[#073b26]"
              >
                Log in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
