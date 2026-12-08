# CLAUDE.md

Guidance for working in this repo. See README.md for what the product does and how to run it.

## Layout

- `backend/IVF.Domain`: entities (`Models/`), enums and constants (`Constants/`), and repository interfaces (`IRepositories/`). No dependencies.
- `backend/IVF.Application`: services (`Services/Interface` + `Services/Imp`), DTOs and `Common/` helpers.
  Services return `ServiceResult` / `ServiceResult<T>`, and `ApiControllerBase.From` maps its `ResultKind` to an HTTP status.
- `backend/IVF.Infrastructure`: EF Core `AppDbContext`, repositories, `LocalFileStore`, seeding and migrations.
- `backend/IVF.Api`: controllers, `Program.cs` (the composition root, plus the `migrate` and `create-admin` commands) and the WhatsApp OTP sender.
- `web/src/app/(patient)`: the Arabic RTL root layout. `web/src/app/(staff)`: the English root layout. They are separate root layouts on purpose.
- `web/src/app/api/x/[...path]`: a streaming proxy to the API with an allowlist. Browser code only calls `/api/x/...` and never holds tokens.
- `web/src/proxy.ts`: session renewal and role routing. It does **not** run on `/api` (Next 16 buffers proxied bodies and truncates them at 10 MB).
  Route handlers check `Sec-Fetch-Site` themselves (`lib/same-origin.ts`).

## Conventions

- New feature: entity → repo interface (Domain) → repo (Infrastructure) → DTOs + service (Application) → controller (Api), registered in `Program.cs`.
- Times: `AppClock.Now` (Jordan time) for anything shown to people; `DateTime.UtcNow` for auth internals (tokens, OTP, lockout).
- Authorization: `[Authorize]` attributes on a class and its actions AND together. Staff endpoints put `AppRoles.StaffCsv` on the class and narrow it per action.
- JWT claims stay raw (`MapInboundClaims = false`): `sub`, `unique_name`, `name`, `role`, `patient_id`.
- Uploads: the raw request body plus an `X-File-Name` header; actions need `[DisableFormValueModelBinding]` and their own `[RequestSizeLimit]`.
- Patient-facing messages from the API are Arabic; staff-facing ones are English.
- Design: tokens in `web/src/styles/tokens.css` (OKLCH colours, a single easing `--ease`, durations `--t-fast/--t/--t-slow`). No side-stripe borders, no gradient text, no modals: confirmations are inline.

## Commands

```bash
cd backend && dotnet build && dotnet ef migrations add <Name> --project IVF.Infrastructure --startup-project IVF.Api
cd web && npx tsc --noEmit && npm run lint && npm run build
```
