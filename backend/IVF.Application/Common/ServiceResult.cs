namespace IVF.Application.Common;

// What every service returns: {Success, Message, Data} as in AlAmalBusiness,
// plus the kind of failure so the controller can pick the status code
// without parsing messages. Code is a stable machine string the frontend can
// branch on (e.g. "device_mismatch").
public enum ResultKind { Ok, Invalid, NotFound, Forbidden, Conflict, TooMany, Unavailable }

public class ServiceResult
{
    public bool Success => Kind == ResultKind.Ok;
    public ResultKind Kind { get; init; }
    public string? Message { get; init; }
    public string? Code { get; init; }
    public int? RetryAfterSeconds { get; init; }

    public static ServiceResult Ok(string? message = null) => new() { Kind = ResultKind.Ok, Message = message };
    public static ServiceResult Fail(ResultKind kind, string message, string? code = null, int? retryAfter = null) =>
        new() { Kind = kind, Message = message, Code = code, RetryAfterSeconds = retryAfter };
}

public class ServiceResult<T> : ServiceResult
{
    public T? Data { get; init; }

    public static ServiceResult<T> Ok(T data, string? message = null) => new() { Kind = ResultKind.Ok, Data = data, Message = message };
    public static new ServiceResult<T> Fail(ResultKind kind, string message, string? code = null, int? retryAfter = null) =>
        new() { Kind = kind, Message = message, Code = code, RetryAfterSeconds = retryAfter };
}
