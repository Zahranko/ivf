# IVF

The IVF unit's request portal. Staff create a patient account. The patient then
signs in on their phone and works through a guided three-step request, in Arabic.
The team reviews it and replies on WhatsApp.

- **`backend/`**: ASP.NET Core 10 API with clean architecture: Api → Application / Infrastructure → Domain.
  It uses SQL Server, ASP.NET Identity and JWT. It follows the same patterns as `AlAmalBusiness`.
- **`web/`**: Next.js 16 app with both front ends:
  - `/login` and `/journey` are the patient side (Arabic, RTL, mobile first).
  - `/staff/login`, `/dashboard`, `/patients/[id]`, `/settings/*` and `/account` are the staff console (English).

## Roles

| Role | Can |
|---|---|
| Admin | Everything: staff users, the managed lists (procedures, request types), general settings, the consent PDF |
| Manager | Create patients, review requests, manage patient accounts (move to a new device, disable) |
| Employee | View patients and review requests |
| Patient | Their own journey only |

## Patient journey

Staff create the account with the patient's number and details: first and last name, partner name, birth date, procedure and request type (the last two come from the admin's lists). Managers can correct the details later on the patient's file. The patient never sees a details step.

1. **Sign-in (passwordless)**: the patient enters their phone number and a 6-digit code sent to it on WhatsApp, at every sign-in. The sign-in page answers the same way for any number, so it never reveals who is a patient (unregistered numbers get a decoy code step that never succeeds). Template: [deploy/whatsapp/ivf_login_code.md](deploy/whatsapp/ivf_login_code.md).
2. **Video**: an identity video of at most 30 seconds, recorded live in the browser. Where live recording isn't available, it falls back to the phone's camera app.
3. **Documents**: an ID card photo, plus proof of residence or the marriage contract.
4. **Consent**: the patient downloads the admin's PDF, prints and signs it, and uploads it (photos of the pages are merged into one PDF, or they upload a PDF), then submits.
5. **Done**: "The team will reply on WhatsApp within N business days." N is set in General settings.

Staff set the status to *Under review*, *Needs changes*, *Approved* or *Rejected*. *Needs changes* shows the
staff's Arabic message on the patient's journey and reopens the consent step. Decisions are **not**
sent automatically. Staff message the patient themselves; the "Open WhatsApp chat" button on the patient's file opens the
WhatsApp platform inbox.

### One device per patient

The patient's first successful sign-in links that browser. After that, a sign-in from any other device is
refused, even with the right code (the refusal is shown only after the code, so only to whoever holds that phone). The device is identified by a random id in an HttpOnly cookie
(`ivf_device`); the API stores only its hash.

- **Changing phone, clearing the browser's data, or switching browser all count as a new device.** Staff then use
  *Move to a new device* on the patient's file. The patient is signed out, and their next sign-in links whichever phone they use.
- Private or incognito tabs lose the cookie when closed, so tell patients to use a normal tab.

## Running locally

Requirements: .NET SDK 10.0.404 (pinned in `backend/global.json`), Node 20+, and SQL Server (the default connection is
`localhost\MSSQLSERVER01`, database `IVF`; change it in `appsettings.Development.json`).

```bash
# API: http://localhost:5205
cd backend
dotnet tool restore
dotnet user-secrets --project IVF.Api set "JwtSettings:Key" "<64+ random chars>"
dotnet user-secrets --project IVF.Api set "ForwardedHeaders:ProxySecret" "<random>"
dotnet run --project IVF.Api -- migrate                                    # in Development the API also migrates on start
IVF_ADMIN_PASSWORD='<password>' dotnet run --project IVF.Api -- create-admin --username admin --name "IVF Admin"
dotnet run --project IVF.Api --launch-profile http

# Web: http://localhost:3000
cd web
npm install
npm run dev
```

`web/.env.local`:

```
API_BASE_URL=http://localhost:5205
API_PROXY_SECRET=<same as ForwardedHeaders:ProxySecret>
WHATSAPP_INBOX_URL=https://whatsapp.alamalhospitaljo.com/inbox
```

Once you're signed in as admin, upload the consent PDF under **Settings → General**. Until a PDF is uploaded, patients can't finish the consent step.

### WhatsApp sign-in codes

Codes are sent through the WhatsApp platform (`POST {WhatsApp:BaseUrl}/api/v1/messages`, header `X-Api-Key`).
It needs two things:

- An API key for this app, in `WhatsApp:ApiKey` (put it in user-secrets or an environment variable, never in `appsettings.json`).
- An approved **authentication** template named `otp` (submitted from `deploy/whatsapp/ivf_login_code.md`; the name is `WhatsApp:OtpTemplate`) (language `ar`), with the code as body variable 1 and
  a copy-code button. You can change the name and language with `WhatsApp:OtpTemplate` and `WhatsApp:OtpLanguage`.

**In Development without an API key**, the code is shown on the sign-in screen and written to the API log.
Outside Development, a missing key makes sign-in fail rather than skip the code.

Code rules: valid for 5 minutes and 5 attempts. A new code can be requested after 60 seconds, at most 3 per sign-in and 6 per hour.

## Files

Uploads are stored under `Storage:Root` (default `backend/IVF.Api/App_Data/uploads`, git-ignored) with random names.
The type of each file is checked from its content, not its name.

| File | Limit |
|---|---|
| Identity video | 60 MB |
| ID card, residence or marriage proof | 15 MB |
| Signed consent | 20 MB |

Files are only served through the API, to staff or to the patient who owns them. **Back up this folder together with the database.**

## Production

Deployed to the hospital VPS by GitHub Actions: see [deploy/vps/README.md](deploy/vps/README.md).


- Run the web app behind a reverse proxy, and set `API_PROXY_SECRET`/`ForwardedHeaders:ProxySecret` so the API trusts only the web app's forwarded client IP.
- The web app must be served over HTTPS: camera access and the `Secure` cookies require it.
- Set `Database:MigrateOnStartup` to false and run `migrate` as a deploy step.
