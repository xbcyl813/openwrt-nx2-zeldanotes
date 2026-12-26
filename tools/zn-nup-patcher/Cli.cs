// Headless CLI shared with the WinForms application (same single exe).
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;

namespace ZnNupPatcher;

public static class Cli
{
    private const string Usage = """
        zn-nup-patcher - Switch 2 Zelda Notes NUP patcher (version-agnostic, source read-only)

        Usage:
          ZnNupPatcher.exe inspect <file.nup> [--rules rules.json] [--host porter.local:6677] [--log out.txt]
          ZnNupPatcher.exe discover <file.nup> [--pkg 0] [--log out.txt]
          ZnNupPatcher.exe patch <file.nup> [--host porter.local:6677] [--domain porter.local] [--port 6677]
                                  [--rules rules.json] [-o out.nup] [--apply] [--force] [--full-verify]
                                  [--allow-partial] [--tls-offset 0x...] [--log out.txt]

        Endpoint: --domain + --port or --host domain:port (max 35 bytes, e.g. porter.local:6677).
                  Must match the plugin's "NUP endpoint domain" and "gRPC h2c port" settings.
        Default mode is dry-run: nothing is written unless --apply is given.
        The source .nup is NEVER opened for writing; --apply always writes a NEW file.
        """;

    public static int Run(string[] args, Action<string> sink = null)
    {
        if (args.Length == 0 || args[0] is "-h" or "--help" or "/?")
        {
            Emit(Usage, sink);
            return 0;
        }
        string cmd = args[0].ToLowerInvariant();
        var opts = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var pos = new List<string>();
        for (int i = 1; i < args.Length; i++)
        {
            string a = args[i];
            if (a.StartsWith("-"))
            {
                string key = a.TrimStart('-');
                if (key == "o") key = "output";
                bool flag = key is "apply" or "force" or "full-verify" or "allow-partial";
                opts[key] = flag ? "1" : (i + 1 < args.Length ? args[++i] : "");
            }
            else pos.Add(a);
        }
        if (pos.Count == 0) { Emit("ERROR: missing <file.nup>", sink); return 2; }
        string nupPath = pos[0];
        string logPath = opts.GetValueOrDefault("log");
        using var fileLog = string.IsNullOrEmpty(logPath) ? null : new StreamWriter(logPath, false, new UTF8Encoding(false));
        void Log(string s)
        {
            Emit(s, sink);
            fileLog?.WriteLine(s);
            fileLog?.Flush();
        }

        if (!File.Exists(nupPath)) { Log($"ERROR: file not found: {nupPath}"); return 2; }
        string host;
        try
        {
            host = opts.GetValueOrDefault("host", Endpoint.DefaultDomain + ":" + Endpoint.DefaultPort);
            if (opts.ContainsKey("domain") || opts.ContainsKey("port"))
            {
                Endpoint.Split(host, out string dom, out int prt);
                if (opts.TryGetValue("domain", out string domOpt) && !string.IsNullOrEmpty(domOpt)) dom = domOpt;
                if (opts.TryGetValue("port", out string portOpt) && !string.IsNullOrEmpty(portOpt))
                {
                    if (!int.TryParse(portOpt, out prt))
                        throw new FormatException("端点端口须为数字（1-65535）");
                }
                host = Endpoint.Normalize(dom, prt);
            }
            host = Endpoint.Validate(host);
        }
        catch (FormatException ex)
        {
            Log("ERROR: invalid NUP endpoint: " + ex.Message);
            return 2;
        }
        RuleSet rules;
        try { rules = RuleSet.Load(opts.GetValueOrDefault("rules")); }
        catch (Exception ex) { Log("ERROR: rules: " + ex.Message); return 2; }

        if (opts.TryGetValue("tls-offset", out string tlsOff) && !string.IsNullOrEmpty(tlsOff))
        {
            foreach (var r in rules.Rules)
            {
                if (r.Type == "npln_tls_auto")
                {
                    r.Type = "pointer_flag";
                    r.Segment = "data";
                    r.TargetOffset = tlsOff;
                }
                else if (r.Type == "pointer_flag") r.TargetOffset = tlsOff;
            }
        }

        try
        {
            using var nup = new NupContainer(nupPath);
            if (cmd == "inspect")
            {
                Log($"file       : {nup.Path} ({nup.Size} bytes)");
                Log("TOC sha    : " + (nup.TocShaOk() ? "OK" : "MISMATCH"));
                Log("rules      : " + rules.Name);
                Log("endpoint   : " + host);
                var plans = Patcher.Scan(nup, rules, host, Log);
                int patch = plans.Count(p => p.State == "patch");
                int already = plans.Count(p => p.State == "already");
                Log($"summary    : {patch} to patch, {already} already patched, {plans.Count - patch - already} other");
                return 0;
            }
            if (cmd == "discover")
            {
                int pkg = int.TryParse(opts.GetValueOrDefault("pkg"), out int p) ? p : 0;
                RuleEngine.Discover(nup, pkg, "exefs/main", Log);
                return 0;
            }
            if (cmd == "patch")
            {
                var plans = Patcher.Scan(nup, rules, host, Log);
                var toPatch = plans.Where(p => p.State == "patch").ToList();
                var unresolved = plans.SelectMany(p => p.Actions).Where(a => a.State == "unresolved").ToList();
                if (toPatch.Count == 0)
                {
                    Log("nothing to patch (already applied or no matches); no file written");
                    return 0;
                }
                if (unresolved.Count > 0)
                {
                    Log($"WARNING: {unresolved.Count} required rule(s) unresolved in some packages:");
                    foreach (var a in unresolved) Log($"  {a.Id}: {a.Detail}");
                    if (!opts.ContainsKey("allow-partial"))
                    {
                        Log("refusing to write a partially patched NUP; fix rules with --rules / --tls-offset or pass --allow-partial");
                        return 3;
                    }
                }
                string outPath = opts.GetValueOrDefault("output") ?? Patcher.DefaultOutput(nupPath);
                if (string.Equals(Path.GetFullPath(outPath), nup.Path, StringComparison.OrdinalIgnoreCase))
                {
                    Log("output must differ from source; refusing to touch the original");
                    return 3;
                }
                if (File.Exists(outPath) && !opts.ContainsKey("force"))
                {
                    Log($"output already exists: {outPath} (pass --force to overwrite)");
                    return 3;
                }
                if (!opts.ContainsKey("apply"))
                {
                    Log($"dry-run: {toPatch.Count} record(s) would be written to {outPath}; pass --apply to create it");
                    return 0;
                }
                Patcher.Apply(nup, plans, outPath, opts.ContainsKey("full-verify"), Log);
                Log("done -> " + outPath);
                return 0;
            }
            Log($"ERROR: unknown command {cmd}");
            return 2;
        }
        catch (Exception ex)
        {
            Log("ERROR: " + ex.Message);
            return 1;
        }
    }

    private static void Emit(string s, Action<string> sink)
    {
        if (sink is not null) sink(s);
        else Console.WriteLine(s);
    }
}
