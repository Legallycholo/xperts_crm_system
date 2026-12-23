# Auth email templates

Supabase sends these through Resend (`updates.tanygrowth.com`). They are pasted into the
Supabase dashboard, not deployed from here: Authentication → Emails → Templates.

| Dashboard template | File | Subject |
| --- | --- | --- |
| Confirm sign up | `confirm-signup.html` | Confirm your email for Xperts CRM |
| Reset password | `reset-password.html` | Reset your Xperts CRM password |

- `{{ .SiteURL }}`, `{{ .TokenHash }}` and `{{ .Email }}` are filled in by Supabase. Keep them. The links go to
  `/auth/confirm`, which works on any device. The Site URL (Authentication, URL Configuration) must be the live app address, with no trailing slash.
- The logo loads from `https://xpertscrmsystem.vercel.app/brand/pwx-logo.png`, so that file must stay public.
- The copy says links expire in 1 hour. That matches Supabase's Email OTP Expiration of 3600 seconds
  (Authentication → Providers → Email). Change both together.
