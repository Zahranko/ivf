namespace IVF.Application.Common;

// 8+ characters with at least one letter and one digit: the same rule as the
// WhatsApp platform. Identity is configured to the same length in Program.cs;
// the letter+digit part is checked here so the message can be in Arabic.
public static class PasswordRules
{
    public static bool IsAcceptable(string? password) =>
        password is { Length: >= 8 } && password.Any(char.IsLetter) && password.Any(char.IsDigit);
}
