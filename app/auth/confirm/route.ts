import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectToResult(request: NextRequest, result: string, response?: NextResponse) {
  const destination = new URL("/", request.url);
  destination.searchParams.set("auth", result);
  const target = response || NextResponse.redirect(destination, { status: 303 });
  target.headers.set("Location", destination.toString());
  return target;
}

/**
 * Public, cross-device email confirmation endpoint.
 * Supabase's Confirm Signup email template must link to:
 * {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
 */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash") || "";
  const type = request.nextUrl.searchParams.get("type") || "";

  if (!tokenHash || tokenHash.length > 512 || type !== "email") {
    return redirectToResult(request, "invalid-link");
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return redirectToResult(request, "verification-error");
  }

  const response = NextResponse.redirect(new URL("/", request.url), { status: 303 });
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      }
    }
  });

  try {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType
    });

    const destination = new URL("/", request.url);
    destination.searchParams.set("auth", error ? "verification-failed" : "verified");
    response.headers.set("Location", destination.toString());
    return response;
  } catch {
    return redirectToResult(request, "verification-error", response);
  }
}
