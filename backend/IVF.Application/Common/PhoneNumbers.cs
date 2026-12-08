namespace IVF.Application.Common;

// Phones are stored as international digits (962791234567), the same form
// the WhatsApp platform uses. A local Jordanian number (07xxxxxxxx) gets the
// country code; any other number must be typed with + or 00.
public static class PhoneNumbers
{
    public static string? Normalize(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return null;
        var s = input.Trim();
        // Arabic-Indic and Persian digits, as a phone keyboard may type them.
        s = new string(s.Select(c => c switch
        {
            >= '٠' and <= '٩' => (char)('0' + (c - '٠')),
            >= '۰' and <= '۹' => (char)('0' + (c - '۰')),
            _ => c
        }).ToArray());

        var plus = s.StartsWith('+');
        var digits = new string(s.Where(char.IsAsciiDigit).ToArray());
        if (digits.Length == 0) return null;

        if (!plus)
        {
            if (digits.StartsWith("00")) digits = digits[2..];
            else if (digits.StartsWith("07") && digits.Length == 10) digits = "962" + digits[1..];
            else if (digits.StartsWith('7') && digits.Length == 9) digits = "962" + digits;
        }

        if (digits.StartsWith("9620")) digits = "962" + digits[4..];
        if (digits.StartsWith("962") && digits.Length != 12) return null;
        return digits.Length is >= 10 and <= 15 ? digits : null;
    }

    // 962791234567 -> +962 79 ••• 4567, for "we sent a code to ..."
    public static string Mask(string phone) =>
        phone.StartsWith("962") && phone.Length == 12
            ? $"+962 {phone[3..5]} ••• {phone[^4..]}"
            : phone.Length < 8 ? phone : $"+{phone[..^6]}•• {phone[^4..]}";
}
