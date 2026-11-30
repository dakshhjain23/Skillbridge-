import type { Metadata } from "next";
import { Suspense } from "react";
import AuthCard from "../AuthCard";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <AuthCard title="Welcome back" subtitle="Log in to your SkillBridge account.">
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
