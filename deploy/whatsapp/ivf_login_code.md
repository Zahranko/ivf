# WhatsApp template: `ivf_login_code`

The sign-in code patients receive on WhatsApp. IVF sign-in is passwordless: the patient types their
number and this message brings the 6-digit code. Until Meta approves this template and the WhatsApp
platform has synced it, patients can't sign in.

## Submit it in WhatsApp Manager

Meta Business Suite → WhatsApp Manager → **Message templates** → **Create template**

| Field | Value |
|---|---|
| Category | **Authentication** |
| Name | `ivf_login_code` (exactly this; IVF asks for it by name) |
| Language | **Arabic** |
| Code delivery setup | **Copy code** |
| Add security recommendation | ✅ on |
| Add expiry time for the code | ✅ on, **5** minutes (IVF's codes expire after 5 minutes) |
| Copy code button text | `نسخ الرمز` |
| Message validity period | ✅ custom, **5 minutes** (a code that arrives later is useless) |

The text is written by Meta for authentication templates; there's nothing to type. The preview will
read roughly:

> ‏**123456** هو رمز التحقق الخاص بك. للحفاظ على أمانك، لا تشارك هذا الرمز.
> _تنتهي صلاحية هذا الرمز خلال 5 دقائق._
>
> [ نسخ الرمز ]

Submit it. Authentication templates are usually reviewed within minutes.

## Or submit it through the Graph API

The same template as JSON is in [`ivf_login_code.json`](ivf_login_code.json):

```bash
curl -X POST "https://graph.facebook.com/v21.0/<WHATSAPP_BUSINESS_ACCOUNT_ID>/message_templates" \
  -H "Authorization: Bearer <SYSTEM_USER_TOKEN>" \
  -H "Content-Type: application/json" \
  --data-binary @ivf_login_code.json
```

## After approval

1. **WhatsApp platform → Templates → Sync.** `ivf_login_code` (ar) must show as approved there.
2. **WhatsApp platform → API keys → New key**, e.g. "IVF portal". Put it in GitHub as `IVF_WHATSAPP_API_KEY`, then deploy the API.

## How IVF sends it (for reference)

`POST https://whatsappapi.alamalhospitaljo.com/api/v1/messages`, header `X-Api-Key`:

```json
{ "phone": "9627XXXXXXXX", "template": "ivf_login_code", "language": "ar", "body": ["123456"], "buttons": ["123456"] }
```

The code goes in twice: body variable `{{1}}`, and the copy-code button, which Meta requires to carry
the same code.
