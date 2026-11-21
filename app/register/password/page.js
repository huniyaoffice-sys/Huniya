import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import {
  REGISTRATION_COOKIE_NAME,
  verifyRegistrationSession,
} from "../../../lib/auth/registration-session";
import { createRegistrationAdminClient } from "../../../lib/supabase/registration-admin";
import SetCustomerPasswordForm from "./set-password-form";

function PasswordSetupLoading() {
  return (
    <main
      aria-label="Memeriksa sesi pendaftaran"
      className="flex min-h-screen items-center justify-center bg-[#292923] px-5"
      role="status"
    >
      <p className="text-sm text-white">Memeriksa sesi pendaftaran…</p>
    </main>
  );
}

async function PasswordSetupGate() {
  await connection();

  const cookieStore = await cookies();
  const session = verifyRegistrationSession(
    cookieStore.get(REGISTRATION_COOKIE_NAME)?.value,
  );
  if (!session) redirect("/register");

  let sessionValid = false;
  try {
    const supabase = await createRegistrationAdminClient();
    const { data, error } = await supabase.rpc(
      "validate_customer_registration",
      {
        p_user_id: session.userId,
        p_claim_id: session.claimId,
        p_email: session.email,
      },
    );
    if (error) {
      console.error("Customer registration page validation failed.", error);
    } else {
      sessionValid = data === true;
    }
  } catch (error) {
    console.error("Customer registration page could not be validated.", error);
  }
  if (!sessionValid) redirect("/register");

  return <SetCustomerPasswordForm />;
}

export default function RegisterPasswordPage() {
  return (
    <Suspense fallback={<PasswordSetupLoading />}>
      <PasswordSetupGate />
    </Suspense>
  );
}
