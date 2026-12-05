# Email setup

Supabase's built-in email service is only meant for testing. Real users need
your own SMTP provider. Menu names can differ slightly between Supabase
versions.

## 1. Site address

In Supabase: **Authentication > URL Configuration**

- **Site URL**: your live address, such as `https://example.com`, with no slash
  at the end. The templates build their links from it.
- **Redirect URLs**: add `https://example.com/auth/callback`, and
  `http://localhost:3000/auth/callback` for development.

Deploy the version of the app that contains `/auth/confirm` **before** pasting
the templates, or the links in new emails will not work.

## 2. SMTP

1. Create an account with an email provider, such as Resend, Brevo, Postmark or
   Amazon SES. You need a domain you own.
2. In the provider, add your domain and create the DNS records it shows (SPF and
   DKIM). Add a DMARC record too, for example a TXT record for `_dmarc` with
   `v=DMARC1; p=none`.
3. Wait until the provider shows the domain as verified.
4. In Supabase: **Authentication > Emails > SMTP Settings**, turn on custom SMTP.

| Field | Value |
| --- | --- |
| Sender email | `no-reply@example.com`, on your verified domain |
| Sender name | `FitAI Coach` |
| Host, port, username | From your provider. For Resend: `smtp.resend.com`, `465`, `resend` |
| Password | The provider's SMTP password or API key |

Never put the SMTP password in this repository, in `.env.example` or in chat.

5. In **Authentication > Rate Limits**, set an hourly email limit that fits your
   expected sign-ups.

## 3. Templates

In **Authentication > Emails > Templates**, set the subject and paste the whole
file as the message body.

| Supabase template | Subject | File |
| --- | --- | --- |
| Confirm sign up | Confirm your FitAI Coach email | `templates/confirm-signup.html` |
| Reset password | Reset your FitAI Coach password | `templates/reset-password.html` |
| Magic link | Your FitAI Coach sign-in link | `templates/magic-link.html` |
| Invite user | You're invited to FitAI Coach | `templates/invite.html` |
| Change email address | Confirm your new FitAI Coach email | `templates/change-email.html` |
| Reauthentication | Your FitAI Coach verification code | `templates/reauthentication.html` |

Keep `{{ ... }}` exactly as written: Supabase replaces those parts. The app uses
the first two today; the others are ready if you need them.

### Security alerts

In the same place, open the **Security** (notifications) section, turn on each
alert, set the subject and paste the file. They are sent after the change has
happened, so they contain no link that changes anything.

| Supabase notification | Subject | File |
| --- | --- | --- |
| Password changed | Your FitAI Coach password was changed | `templates/password-changed.html` |
| Email address changed | Your FitAI Coach email address was changed | `templates/email-changed.html` |
| Verification method added (MFA) | Two-step verification was turned on | `templates/mfa-added.html` |
| Verification method removed (MFA) | Two-step verification was turned off | `templates/mfa-removed.html` |
| Identity linked | A sign-in method was linked to your FitAI Coach account | `templates/identity-linked.html` |
| Identity unlinked | A sign-in method was removed from your FitAI Coach account | `templates/identity-unlinked.html` |

The phone number alert is not needed: the app has no phone sign-in.

## 4. Test

1. Sign up with an address you can read and open the link **on a different
   device**. The app should open signed in.
2. Request a password reset and choose a new password.
3. Check that the emails arrive in the inbox, not spam, in Gmail and Outlook.
4. Open a link a second time. It should show a clear error on the login page.
