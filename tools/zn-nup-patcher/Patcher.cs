// High-level plan / apply orchestration. Ported from zn_nup_patch.py.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using ZstdSharp;

namespace ZnNupPatcher;

public sealed class PatchPlan
{
    public int Pkg;
    public int Fi;
    public string Path;
    public FileRec Fr;
    public Nso Nso;
    public HashSet<string> Changed;
    public List<RuleAction> Actions;
    public string State; // patch | already | partial
    public byte[] PatchedNso;
}

public static class Patcher
{
    private const int Align = 16;

    public static List<PatchPlan> Scan(NupContainer nup, RuleSet rules, string host, Action<string> log)
    {
        var re = new Regex("^" + Regex.Escape(rules.TargetGlob).Replace("\\*", ".*").Replace("\\?", ".") + "$");
        var plans = new List<PatchPlan>();
        var seenFi = new Dictionary<int, int>();
        for (int pi = 0; pi < nup.PkgCount; pi++)
        {
            var pk = nup.Pkg(pi);
            log($"pkg {pi}  title={pk.TitleId:X16}  version={pk.Version}  kind={pk.Kind}");
            foreach (var (path, fi) in nup.Walk(pi))
            {
                if (!re.IsMatch(path)) continue;
                if (seenFi.TryGetValue(fi, out int prev))
                {
                    log($"  {path} idx={fi} (same record as pkg {prev}, already planned)");
                    continue;
                }
                seenFi[fi] = pi;
                var fr = nup.Frec(fi);
                byte[] payload = nup.DecodeRecord(fr, path);
                if (payload.Length < 4 || payload[0] != (byte)'N' || payload[1] != (byte)'S' ||
                    payload[2] != (byte)'O' || payload[3] != (byte)'0')
                {
                    log($"  {path} idx={fi}: not NSO0 (skipped)");
                    continue;
                }
                var nso = new Nso(payload);
                var (changed, actions, _) = RuleEngine.Apply(nso, rules.Rules, host, log);
                string state = changed.Count > 0
                    ? "patch"
                    : (actions.Count > 0 && actions.All(a => a.State == "already") ? "already" : "partial");
                log($"  {path} idx={fi}  codec={fr.Codec}  {nso.Summary()}");
                foreach (var a in actions) log("    " + a);
                plans.Add(new PatchPlan
                {
                    Pkg = pi, Fi = fi, Path = path, Fr = fr, Nso = nso,
                    Changed = changed, Actions = actions, State = state,
                    PatchedNso = nso.Data,
                });
            }
        }
        return plans;
    }

    public static byte[] MakeNewRecord(NupContainer nup, PatchPlan plan, Action<string> log)
    {
        if (plan.Changed.Count == 0) return null;
        byte[] newNso = plan.Nso.Rebuild(plan.Changed, log);
        plan.PatchedNso = newNso;
        var fr = plan.Fr;
        if ((ulong)newNso.Length > fr.Size)
            throw new InvalidOperationException($"NSO grew ({fr.Size} -> {newNso.Length}); cannot fit original record slot");
        byte[] stored;
        switch (fr.Codec)
        {
            case 0:
                stored = newNso;
                break;
            case 1:
                using (var enc = new Compressor())
                    stored = enc.Wrap(newNso).ToArray();
                break;
            case 2:
                stored = Lz4Codec.RecordEncode(newNso);
                break;
            default:
                throw new InvalidOperationException($"unsupported codec {fr.Codec}");
        }
        if ((ulong)stored.Length <= fr.Stored)
            stored = NupContainer.PadStored(stored, fr.Codec, (int)fr.Stored, plan.Path);
        return stored;
    }

    public static bool Apply(NupContainer nup, List<PatchPlan> plans, string outPath,
                             bool fullVerify, Action<string> log)
    {
        var replacements = new Dictionary<int, byte[]>();
        var expected = new Dictionary<int, byte[]>();
        foreach (var p in plans)
        {
            byte[] stored = MakeNewRecord(nup, p, log);
            if (stored is not null)
            {
                replacements[p.Fi] = stored;
                expected[p.Fi] = p.PatchedNso;
            }
        }
        if (replacements.Count == 0)
        {
            log("no changes to apply; output file not created");
            return false;
        }
        nup.WritePatched(outPath, replacements, fullVerify, log, fi => expected[fi]);
        return true;
    }

    public static string DefaultOutput(string source) =>
        Path.Combine(Path.GetDirectoryName(Path.GetFullPath(source)) ?? "",
                     Path.GetFileNameWithoutExtension(source) + "_zn.nup");
}
