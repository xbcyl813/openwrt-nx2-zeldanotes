// NUP endpoint ("domain:port") parsing and validation shared by CLI and WinForms UI.
using System;
using System.Text;
using System.Text.RegularExpressions;

namespace ZnNupPatcher;

public static class Endpoint
{
    public const string DefaultDomain = "porter.local";
    public const int DefaultPort = 6677;

    // Length of the NUL-terminated string slot in the OoT Switch 2 NUP ro segment
    // that holds "%s.%s%s.t.npln.srv.nintendo.net:443". The replacement must fit.
    public const int MaxHostBytes = 35;

    private static readonly Regex LabelRe = new(
        @"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$", RegexOptions.Compiled);

    public static string Normalize(string domain, int port)
    {
        domain = (domain ?? "").Trim().ToLowerInvariant();
        if (domain.Length == 0 || domain.Length > 253)
            throw new FormatException("端点域名长度须为 1-253 字符");
        foreach (string label in domain.Split('.'))
            if (!LabelRe.IsMatch(label))
                throw new FormatException("端点域名不合法：" + domain +
                    "（仅允许字母、数字、连字符与点，每个标签首尾不能是连字符）");
        if (port < 1 || port > 65535)
            throw new FormatException("端点端口须为 1-65535");
        string host = domain + ":" + port;
        int bytes = Encoding.UTF8.GetByteCount(host);
        if (bytes > MaxHostBytes)
            throw new FormatException($"端点 {host} 占 {bytes} 字节，超过 NUP 字符串槽上限 {MaxHostBytes} 字节；请缩短域名");
        return host;
    }

    public static string Validate(string host)
    {
        host = (host ?? "").Trim();
        int colon = host.LastIndexOf(':');
        if (colon <= 0 || colon == host.Length - 1)
            throw new FormatException("端点格式须为 域名:端口（例如 porter.local:6677）");
        string domain = host.Substring(0, colon);
        if (!int.TryParse(host.Substring(colon + 1), out int port))
            throw new FormatException("端点端口须为数字（1-65535）");
        return Normalize(domain, port);
    }

    public static void Split(string host, out string domain, out int port)
    {
        string valid = Validate(host);
        int colon = valid.LastIndexOf(':');
        domain = valid.Substring(0, colon);
        port = int.Parse(valid.Substring(colon + 1));
    }
}
