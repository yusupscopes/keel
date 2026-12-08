import { Suspense } from "react";
import type { Metadata } from "next";
import { enabledSocialProviders } from "@/auth/server";
import { SignInForm } from "@/components/auth/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm providers={enabledSocialProviders} />
    </Suspense>
  );
}
