import { Suspense } from "react";
import type { Metadata } from "next";
import { enabledSocialProviders } from "@/auth/server";
import { SignUpForm } from "@/components/auth/sign-up-form";

export const metadata: Metadata = { title: "Sign up" };

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpForm providers={enabledSocialProviders} />
    </Suspense>
  );
}
