using System.Net.Http.Json;
using IVF.Application.Services.Interface;

namespace IVF.Api.WhatsApp;

// Sends sign-in codes through the hospital's own WhatsApp platform
// (C:\AlAmalSourceCodes\whatsapp-platform, https://whatsappapi.alamalhospitaljo.com),
// not Meta directly: that system holds the Meta token, the approved templates
// and the send queue, and its /api/v1 exists for other hospital systems.
//
// Needs an approved AUTHENTICATION template on the platform (Meta's category
// for one-time codes), named WhatsApp:OtpTemplate: the code is its body
// variable {{1}} and its copy-code button's value. The API key is created by
// an admin there (WhatsApp -> API keys) and lives in WhatsApp:ApiKey (an
// environment variable in production, never in git). Blank = disabled.
public sealed class WhatsAppOtpSender : IOtpSender
{
    private readonly HttpClient _http;
    private readonly ILogger<WhatsAppOtpSender> _logger;
    private readonly string _template;
    private readonly string _language;
    private readonly bool _codeButton;

    public WhatsAppOtpSender(HttpClient http, IConfiguration config, ILogger<WhatsAppOtpSender> logger)
    {
        _http = http;
        _logger = logger;
        _template = config["WhatsApp:OtpTemplate"] ?? "ivf_login_code";
        _language = config["WhatsApp:OtpLanguage"] ?? "ar";
        _codeButton = config.GetValue("WhatsApp:OtpCodeButton", true);
        // Trimmed: a secret pasted with a trailing newline is an invalid header.
        var key = config["WhatsApp:ApiKey"]?.Trim();
        IsEnabled = !string.IsNullOrEmpty(key) && _http.BaseAddress != null;
        if (IsEnabled) _http.DefaultRequestHeaders.TryAddWithoutValidation("X-Api-Key", key);
    }

    public bool IsEnabled { get; }

    public async Task<(bool Sent, string? Error)> SendCodeAsync(string phone, string code, CancellationToken ct = default)
    {
        if (!IsEnabled) return (false, "WhatsApp is not configured.");
        try
        {
            using var response = await _http.PostAsJsonAsync("api/v1/messages", new
            {
                phone,
                template = _template,
                language = _language,
                body = new[] { code },
                buttons = _codeButton ? new[] { code } : null
            }, ct);
            if (response.IsSuccessStatusCode) return (true, null);

            var text = await response.Content.ReadAsStringAsync(ct);
            if ((int)response.StatusCode is 401 or 403)
                _logger.LogError("WhatsApp platform rejected the API key ({Status}).", (int)response.StatusCode);
            return (false, $"{(int)response.StatusCode}: {text[..Math.Min(text.Length, 300)]}");
        }
        catch (HttpRequestException ex)
        {
            return (false, $"WhatsApp platform unreachable: {ex.Message}");
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            // It may still have been queued; the patient can ask for a resend.
            return (false, "No answer from the WhatsApp platform.");
        }
    }
}
