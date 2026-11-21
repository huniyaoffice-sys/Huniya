"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  createRegistrationSession,
  getRegistrationCookieOptions,
  REGISTRATION_COOKIE_NAME,
  verifyRegistrationSession,
} from "../../lib/auth/registration-session";
import { createRegistrationAdminClient } from "../../lib/supabase/registration-admin";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INELIGIBLE_MESSAGE =
  "Pendaftaran belum tersedia. Beli membership HUNIYA melalui Lynk.id dan hubungi admin untuk aktivasi.";

async function releaseRegistrationClaim(supabase, session) {
  try {
    const { data, error } = await supabase.rpc(
      "release_customer_password_setup",
      {
        p_user_id: session.userId,
        p_claim_id: session.claimId,
        p_email: session.email,
      },
    );

    if (error) {
      console.error("Customer registration claim release failed.", error);
      return false;
    }

    return data === true;
  } catch (error) {
    console.error("Customer registration claim release failed.", error);
    return false;
  }
}

export async function startCustomerRegistrationAction(_previousState, formData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return {
      status: "error",
      message: "Masukkan alamat email yang valid.",
    };
  }

  const cookieStore = await cookies();
  const existingSession = verifyRegistrationSession(
    cookieStore.get(REGISTRATION_COOKIE_NAME)?.value,
  );

  let hasValidSession = false;
  let supabase;
  try {
    supabase = await createRegistrationAdminClient();
    if (existingSession) {
      const { data: sessionValid, error: validationError } = await supabase.rpc(
        "validate_customer_registration",
        {
          p_user_id: existingSession.userId,
          p_claim_id: existingSession.claimId,
          p_email: existingSession.email,
        },
      );

      if (validationError) {
        console.error("Existing customer registration session check failed.", validationError);
        return {
          status: "error",
          message: "Pendaftaran belum dapat diproses. Silakan coba lagi.",
        };
      }

      if (sessionValid === true) {
        hasValidSession = true;
      } else {
        cookieStore.set(REGISTRATION_COOKIE_NAME, "", {
          ...getRegistrationCookieOptions(new Date(0)),
          maxAge: 0,
        });
      }
    }
  } catch (error) {
    console.error("Customer registration request failed.", error);
    return {
      status: "error",
      message: "Pendaftaran belum dapat diproses. Silakan coba lagi.",
    };
  }

  if (hasValidSession) redirect("/register/password");

  try {
    const claimId = randomUUID();
    const { data, error } = await supabase.rpc("begin_customer_registration", {
      p_email: email,
      p_claim_id: claimId,
    });

    if (error) {
      console.error("Customer registration eligibility check failed.", error);
      return { status: "error", message: INELIGIBLE_MESSAGE };
    }

    const registration = data?.[0];
    if (!registration?.user_id || !registration?.expires_at) {
      return { status: "error", message: INELIGIBLE_MESSAGE };
    }

    const session = createRegistrationSession(
      registration.user_id,
      claimId,
      registration.normalized_email,
      registration.expires_at,
    );
    cookieStore.set(
      REGISTRATION_COOKIE_NAME,
      session,
      getRegistrationCookieOptions(registration.expires_at),
    );
  } catch (error) {
    console.error("Customer registration session creation failed.", error);
    return {
      status: "error",
      message: "Pendaftaran belum dapat diproses. Silakan coba lagi.",
    };
  }

  redirect("/register/password");
}

export async function setCustomerPasswordAction(_previousState, formData) {
  const password = String(formData.get("password") || "");
  const confirmation = String(formData.get("confirmation") || "");

  if (password.length < 12 || password.length > 128) {
    return {
      status: "error",
      message: "Password harus terdiri dari 12 hingga 128 karakter.",
    };
  }

  if (password !== confirmation) {
    return { status: "error", message: "Konfirmasi password tidak cocok." };
  }

  const cookieStore = await cookies();
  const session = verifyRegistrationSession(
    cookieStore.get(REGISTRATION_COOKIE_NAME)?.value,
  );

  if (!session) redirect("/register");

  let supabase;
  let claimAcquired = false;
  try {
    supabase = await createRegistrationAdminClient();
    const { data: claimValid, error: claimError } = await supabase.rpc(
      "claim_customer_password_setup",
      {
        p_user_id: session.userId,
        p_claim_id: session.claimId,
        p_email: session.email,
      },
    );

    if (claimError || claimValid !== true) {
      if (claimError) {
        console.error("Customer registration session validation failed.", claimError);
      }
      return {
        status: "error",
        message:
          "Sesi pendaftaran tidak valid atau membership tidak lagi aktif. Mulai kembali pendaftaran.",
      };
    }
    claimAcquired = true;

    const { error: passwordError } =
      await supabase.auth.admin.updateUserById(session.userId, {
        password,
        email_confirm: true,
      });

    if (passwordError) {
      console.error("Customer password update failed.", passwordError);
      claimAcquired = !(await releaseRegistrationClaim(supabase, session));
      return {
        status: "error",
        message:
          "Password belum dapat disimpan. Silakan coba kembali atau mulai ulang pendaftaran.",
      };
    }

    let { data: completed, error: completionError } = await supabase.rpc(
      "complete_customer_password_setup",
      {
        p_user_id: session.userId,
        p_claim_id: session.claimId,
        p_email: session.email,
      },
    );

    if (completionError || completed !== true) {
      console.error(
        "Customer password setup completion could not be recorded.",
        completionError,
      );
      const retryResult = await supabase.rpc(
        "complete_customer_password_setup",
        {
          p_user_id: session.userId,
          p_claim_id: session.claimId,
          p_email: session.email,
        },
      );
      completed = retryResult.data;
      completionError = retryResult.error;
      if (completionError || completed !== true) {
        console.error(
          "Customer password setup completion retry failed.",
          completionError,
        );
        claimAcquired = !(await releaseRegistrationClaim(supabase, session));
        return {
          status: "error",
          message:
            "Password tersimpan, tetapi status pendaftaran belum dapat dipastikan. Coba login; jika gagal, mulai ulang pendaftaran atau hubungi admin.",
        };
      }
    }
    claimAcquired = false;
  } catch (error) {
    console.error("Customer password setup request failed.", error);
    if (claimAcquired && supabase) {
      await releaseRegistrationClaim(supabase, session);
    }
    return {
      status: "error",
      message: "Password belum dapat disimpan. Silakan coba lagi.",
    };
  }

  cookieStore.set(REGISTRATION_COOKIE_NAME, "", {
    ...getRegistrationCookieOptions(new Date(0)),
    maxAge: 0,
  });
  return {
    status: "success",
    message: "Password berhasil dibuat. Mengalihkan ke halaman login…",
  };
}
