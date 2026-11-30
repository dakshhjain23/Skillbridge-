import type { Metadata } from "next";
import { Suspense } from "react";
import AuthCard from "../AuthCard";
import SignupForm from "./SignupForm";

export const metadata: Metadata = { title: "Sign up" };

export default function SignupPage() {
  return (
    <AuthCard title="Create your account" subtitle="Join SkillBridge as a client or a freelancer.">
      {/* The form reads ?role= from the web address, so it waits in Suspense. */}
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <SignupForm />
      </Suspense>
    </AuthCard>
  );
}
