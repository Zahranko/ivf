namespace IVF.Domain.Constants;

// Keys of the AppSettings table: the website's general settings that the
// admin edits. More land here as they are agreed.
public static class AppSettingKeys
{
    // JSON of StoredFileRef: the blank consent PDF patients download in step 4.
    public const string ConsentForm = "consent_form";
    public const string ClinicName = "clinic_name";
    public const string ClinicPhone = "clinic_phone";
    public const string ReplyBusinessDays = "reply_business_days";
}
