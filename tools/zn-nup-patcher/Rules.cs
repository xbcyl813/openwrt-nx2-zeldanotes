// Version-agnostic AArch64 rule engine for NSO0 segments.
// Ported from zn_nup_patch.py (string / npln_tls_auto / pointer_flag / hex).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ZnNupPatcher;

public sealed class RuleSet
{
    public string Name { get; set; } = "zelda-notes-g2";
    public string TargetGlob { get; set; } = "exefs/main";
    public List<Rule> Rules { get; set; } = new();

    public static RuleSet Default => new()
    {
        Name = "zelda-notes-g2",
        TargetGlob = "exefs/main",
        Rules = new List<Rule>
        {
            new()
            {
                Id = "npln_endpoint", Type = "string", Segment = "ro", Required = true,
                Find = "%s.%s%s.t.npln.srv.nintendo.net:443",
                Replace = "{host}",
                Already = "{host}",
            },
            new()
            {
                Id = "npln_tls_flag", Type = "npln_tls_auto", Required = true,
                EndpointRule = "npln_endpoint", Lookback = 32,
                Expect = "0x01", Value = "0x00", AlreadyExpect = "0x00",
            },
        },
    };

    public static RuleSet Load(string path)
    {
        if (string.IsNullOrEmpty(path)) return Default;
        var json = File.ReadAllText(path, Encoding.UTF8);
        var set = JsonSerializer.Deserialize<RuleSet>(json, new JsonSerializerOptions
        {
            PropertyNameCaseInsensitive = true,
        }) ?? throw new InvalidDataException("empty rules file");
        if (set.Rules is null) set.Rules = new List<Rule>();
        if (string.IsNullOrEmpty(set.TargetGlob)) set.TargetGlob = "exefs/main";
        if (string.IsNullOrEmpty(set.Name)) set.Name = "(custom)";
        return set;
    }

    public string ToJson() => JsonSerializer.Serialize(this, new JsonSerializerOptions { WriteIndented = true });
}

public sealed class Rule
{
    public string Id { get; set; }
    public string Type { get; set; }
    public string Segment { get; set; }
    public string Find { get; set; }
    public string Replace { get; set; }
    public string Already { get; set; }
    public bool Required { get; set; }
    public string EndpointRule { get; set; }
    public int Lookback { get; set; } = 32;
    public string Expect { get; set; }
    public string Value { get; set; }
    public string AlreadyExpect { get; set; }
    public string TargetOffset { get; set; }
    public string Pattern { get; set; }
    public string Offset { get; set; }
}

public sealed class RuleAction
{
    public string State { get; set; }
    public string Id { get; set; }
    public string Segment { get; set; }
    public long Offset { get; set; }
    public string Detail { get; set; }

    public override string ToString() => $"[{State,-10}] {Id,-16} {Detail}";
}

public static class RuleEngine
{
    private static uint U32(byte[] b, int o)
    {
        if (o < 0 || o + 4 > b.Length) throw new InvalidDataException("u32 out of range");
        return BitConverter.ToUInt32(b, o);
    }

    private static ulong U64(byte[] b, int o)
    {
        if (o < 0 || o + 8 > b.Length) throw new InvalidDataException("u64 out of range");
        return BitConverter.ToUInt64(b, o);
    }

    private static long ParseInt(string s)
    {
        if (s is null) return 0;
        string t = s.Trim();
        bool hex = t.StartsWith("0x", StringComparison.OrdinalIgnoreCase);
        return long.Parse(hex ? t.Substring(2) : t,
            hex ? NumberStyles.HexNumber : NumberStyles.Integer, CultureInfo.InvariantCulture);
    }

    private static byte ParseVal(string s)
    {
        if (s is null) return 0;
        string t = s.Trim();
        bool hex = t.StartsWith("0x", StringComparison.OrdinalIgnoreCase) ||
                   (t.Length == 2 && t.All(Uri.IsHexDigit));
        long v = long.Parse(hex ? (t.StartsWith("0x", StringComparison.OrdinalIgnoreCase) ? t.Substring(2) : t) : t,
            hex ? NumberStyles.HexNumber : NumberStyles.Integer, CultureInfo.InvariantCulture);
        return (byte)(v & 0xFF);
    }

    private static List<int> FindAll(byte[] hay, byte[] needle)
    {
        var res = new List<int>();
        if (needle.Length == 0 || needle.Length > hay.Length) return res;
        for (int i = 0; i <= hay.Length - needle.Length; i++)
        {
            if (hay[i] != needle[0]) continue;
            int j = 1;
            while (j < needle.Length && hay[i + j] == needle[j]) j++;
            if (j == needle.Length) res.Add(i);
        }
        return res;
    }

    private static ulong? AdrpVa(uint word, ulong pc)
    {
        if ((word & 0x9F000000) != 0x90000000) return null;
        uint immlo = (word >> 29) & 3;
        uint immhi = (word >> 5) & 0x7FFFF;
        long imm = (long)((immhi << 2) | immlo);
        if ((imm & (1 << 20)) != 0) imm -= 1 << 21;
        return ((pc & ~0xFFFul) + ((ulong)imm << 12)) & 0xFFFFFFFFFFFFFFFFul;
    }

    private static List<ulong> FindEndpointRef(byte[] text, uint textMem, ulong va)
    {
        var hits = new List<ulong>();
        int n = text.Length - 24;
        for (int i = 0; i < n; i += 4)
        {
            uint w = U32(text, i);
            if ((w & 0x9F000000) != 0x90000000) continue;
            ulong pc = textMem + (uint)i;
            ulong? page = AdrpVa(w, pc);
            if (page is null || Math.Abs((long)(va >> 12) - (long)(page.Value >> 12)) > 4) continue;
            uint rd = w & 31;
            for (int j = 1; j <= 5; j++)
            {
                uint w2 = U32(text, i + 4 * j);
                if (((w2 >> 24) & 0xFF) != 0x91 || ((w2 >> 5) & 31) != rd) continue;
                uint imm12 = (w2 >> 10) & 0xFFF;
                ulong off = ((w2 >> 22) & 1) != 0 ? ((ulong)imm12 << 12) : imm12;
                if (page.Value + off == va)
                {
                    hits.Add(pc);
                    break;
                }
            }
        }
        return hits;
    }

    private static List<(ulong Pc, ulong SlotVa)> FindTlsPointerSlot(
        byte[] text, uint textMem, ulong refPc, uint dataMem, uint dataSize, int lookback)
    {
        int lo = (int)Math.Max(0, (long)refPc - textMem - lookback * 4);
        int hi = (int)Math.Min(text.Length - 8, (long)refPc - textMem);
        var cands = new List<(ulong, ulong)>();
        for (int i = lo; i < hi; i += 4)
        {
            uint w = U32(text, i);
            ulong pc = textMem + (uint)i;
            ulong? page = AdrpVa(w, pc);
            if (page is null) continue;
            uint rd = w & 31;
            for (int j = 1; j <= 4; j++)
            {
                if (i + 4 * j + 4 > text.Length) break;
                uint w2 = U32(text, i + 4 * j);
                // LDR (immediate, unsigned offset, 64-bit): 0xF9400000 | (imm12 << 10) | (Rn << 5) | Rt
                if ((w2 & 0xFFC00000) != 0xF9400000) continue;
                uint imm12 = (w2 >> 10) & 0xFFF;
                uint rn = (w2 >> 5) & 31;
                uint rt = w2 & 31;
                if (rn != rd || rt != rd) continue;
                ulong slotVa = page.Value + ((ulong)imm12 << 3);
                if (slotVa >= dataMem && slotVa < dataMem + dataSize - 8)
                    cands.Add((pc, slotVa));
            }
        }
        return cands;
    }

    public static (HashSet<string> Changed, List<RuleAction> Actions, Dictionary<string, ulong> EndpointVas)
        Apply(Nso nso, List<Rule> rules, string host, Action<string> log)
    {
        var seg = new byte[3][];
        for (int k = 0; k < 3; k++) seg[k] = (byte[])nso.Raw[k].Clone();
        var changed = new HashSet<string>();
        var actions = new List<RuleAction>();
        var endpointVas = new Dictionary<string, ulong>();

        for (int idx = 0; idx < rules.Count; idx++)
        {
            Rule rule = rules[idx];
            string rid = string.IsNullOrEmpty(rule.Id) ? $"rule{idx}" : rule.Id;
            string kind = rule.Type ?? "";
            int[] segs = Enumerable.Range(0, 3)
                .Where(k => rule.Segment is null || rule.Segment == "all" || rule.Segment == Nso.Segments[k])
                .ToArray();
            bool required = rule.Required;
            string FailState() => required ? "unresolved" : "skip";

            if (kind == "string")
            {
                byte[] find = Encoding.UTF8.GetBytes((rule.Find ?? "").Replace("{host}", host));
                byte[] repl = Encoding.UTF8.GetBytes((rule.Replace ?? "").Replace("{host}", host));
                byte[] already = string.IsNullOrEmpty(rule.Already)
                    ? Array.Empty<byte>()
                    : Encoding.UTF8.GetBytes(rule.Already.Replace("{host}", host));
                var patchHits = new List<(int K, int Pos)>();
                var alreadyHits = new List<(int K, int Pos)>();
                foreach (int k in segs)
                {
                    foreach (int pos in FindAll(seg[k], find)) patchHits.Add((k, pos));
                    if (already.Length > 0)
                        foreach (int pos in FindAll(seg[k], already)) alreadyHits.Add((k, pos));
                }
                if (patchHits.Count > 0)
                {
                    if (patchHits.Count > 1)
                        throw new InvalidOperationException($"rule {rid}: {patchHits.Count} matches for {rule.Find}; narrow the rule");
                    var (k, pos) = patchHits[0];
                    int nul = Array.IndexOf(seg[k], (byte)0, pos);
                    if (nul < 0)
                        throw new InvalidOperationException($"rule {rid}: string at {Nso.Segments[k]}+0x{pos:X} is not NUL-terminated");
                    int slot = nul - pos;
                    if (repl.Length > slot)
                        throw new InvalidOperationException($"rule {rid}: replacement {repl.Length} B exceeds slot {slot} B");
                    Buffer.BlockCopy(repl, 0, seg[k], pos, repl.Length);
                    Array.Clear(seg[k], pos + repl.Length, slot - repl.Length);
                    endpointVas[rid] = nso.Mem[k] + (uint)pos;
                    changed.Add(Nso.Segments[k]);
                    actions.Add(new RuleAction
                    {
                        State = "patch", Id = rid, Segment = Nso.Segments[k], Offset = pos,
                        Detail = $"{rule.Find} -> {rule.Replace.Replace("{host}", host)} (slot {slot})",
                    });
                }
                else if (alreadyHits.Count > 0)
                {
                    var (k, pos) = alreadyHits[0];
                    endpointVas[rid] = nso.Mem[k] + (uint)pos;
                    actions.Add(new RuleAction
                    {
                        State = "already", Id = rid, Segment = Nso.Segments[k], Offset = pos,
                        Detail = $"{rule.Already.Replace("{host}", host)} already present",
                    });
                }
                else
                {
                    actions.Add(new RuleAction { State = FailState(), Id = rid, Detail = $"pattern {rule.Find} not found" });
                }
            }
            else if (kind == "npln_tls_auto")
            {
                if (!endpointVas.TryGetValue(rule.EndpointRule ?? "", out ulong epVa))
                {
                    actions.Add(new RuleAction { State = FailState(), Id = rid, Detail = $"endpoint rule {rule.EndpointRule} did not match" });
                    continue;
                }
                var refs = FindEndpointRef(nso.Raw[0], nso.Mem[0], epVa);
                if (refs.Count != 1)
                {
                    actions.Add(new RuleAction
                    {
                        State = FailState(), Id = rid,
                        Detail = $"endpoint VA 0x{epVa:X} has {refs.Count} ADRP+ADD references in text (expected 1)",
                    });
                    continue;
                }
                byte[] data = seg[2];
                uint dmem = nso.Mem[2];
                uint dsize = (uint)data.Length;
                byte expect = ParseVal(rule.Expect);
                byte value = ParseVal(rule.Value);
                byte already = ParseVal(rule.AlreadyExpect ?? rule.Value);
                var found = new List<(int Soff, int Toff, byte Cur)>();
                foreach (var (_, slotVa) in FindTlsPointerSlot(nso.Raw[0], nso.Mem[0], refs[0], dmem, dsize, rule.Lookback))
                {
                    int soff = (int)(slotVa - dmem);
                    ulong ptr = U64(data, soff);
                    if (ptr < dmem || ptr >= dmem + dsize) continue;
                    int toff = (int)(ptr - dmem);
                    if (toff + 8 > data.Length) continue;
                    byte cur = data[toff];
                    if ((cur == expect || cur == already) &&
                        FindAll(data, BitConverter.GetBytes(ptr)).Count == 1)
                        found.Add((soff, toff, cur));
                }
                if (found.Count != 1)
                {
                    actions.Add(new RuleAction
                    {
                        State = FailState(), Id = rid,
                        Detail = $"TLS pointer chain from text+0x{refs[0]:X} yielded {found.Count} candidates; run discover or supply --rules",
                    });
                    continue;
                }
                var (slotOff, flagOff, curVal) = found[0];
                if (curVal == expect)
                {
                    seg[2][flagOff] = value;
                    changed.Add("data");
                    actions.Add(new RuleAction
                    {
                        State = "patch", Id = rid, Segment = "data", Offset = flagOff,
                        Detail = $"text@0x{refs[0]:X} -> ptr_slot data+0x{slotOff:X} -> flag 0x{curVal:X2} -> 0x{value:X2}",
                    });
                }
                else
                {
                    actions.Add(new RuleAction
                    {
                        State = "already", Id = rid, Segment = "data", Offset = flagOff,
                        Detail = $"text@0x{refs[0]:X} -> ptr_slot data+0x{slotOff:X} -> flag already 0x{curVal:X2}",
                    });
                }
            }
            else if (kind == "pointer_flag")
            {
                int k = nso.Index(rule.Segment ?? "data");
                if (k < 0) throw new InvalidOperationException($"rule {rid}: bad segment {rule.Segment}");
                int targetOff = (int)ParseInt(rule.TargetOffset ?? "0");
                byte expect = ParseVal(rule.Expect);
                byte value = ParseVal(rule.Value);
                byte already = ParseVal(rule.AlreadyExpect ?? rule.Value);
                ulong targetVa = nso.Mem[k] + (uint)targetOff;
                if (targetOff >= seg[k].Length)
                {
                    actions.Add(new RuleAction { State = FailState(), Id = rid, Detail = $"target_offset 0x{targetOff:X} outside {Nso.Segments[k]}" });
                    continue;
                }
                byte cur = seg[k][targetOff];
                var ptrHits = targetOff + 8 <= seg[k].Length
                    ? FindAll(seg[k], BitConverter.GetBytes(targetVa))
                    : new List<int>();
                if (ptrHits.Count != 1)
                {
                    actions.Add(new RuleAction
                    {
                        State = FailState(), Id = rid,
                        Detail = $"pointer to VA 0x{targetVa:X} found {ptrHits.Count} times in {Nso.Segments[k]} (expected 1); run discover for this build",
                    });
                    continue;
                }
                int ptrPos = ptrHits[0];
                if (cur == expect)
                {
                    seg[k][targetOff] = value;
                    changed.Add(Nso.Segments[k]);
                    actions.Add(new RuleAction
                    {
                        State = "patch", Id = rid, Segment = Nso.Segments[k], Offset = targetOff,
                        Detail = $"pointer@0x{ptrPos:X} -> flag 0x{cur:X2} -> 0x{value:X2}",
                    });
                }
                else if (cur == already)
                {
                    actions.Add(new RuleAction
                    {
                        State = "already", Id = rid, Segment = Nso.Segments[k], Offset = targetOff,
                        Detail = $"pointer@0x{ptrPos:X} -> flag already 0x{cur:X2}",
                    });
                }
                else
                {
                    actions.Add(new RuleAction
                    {
                        State = FailState(), Id = rid,
                        Detail = $"pointer@0x{ptrPos:X} -> flag is 0x{cur:X2}, expected 0x{expect:X2}",
                    });
                }
            }
            else if (kind == "hex")
            {
                string[] pat = (rule.Pattern ?? "").Split((char[])null, StringSplitOptions.RemoveEmptyEntries);
                if (pat.Length == 0 || pat.Length % 2 != 0 || pat.Any(x => x.Length > 2))
                    throw new InvalidOperationException($"rule {rid}: bad hex pattern");
                var mask = new byte[pat.Length];
                var want = new byte[pat.Length];
                for (int j = 0; j < pat.Length; j++)
                {
                    if (pat[j] == "??") continue;
                    mask[j] = 1;
                    want[j] = byte.Parse(pat[j], NumberStyles.HexNumber, CultureInfo.InvariantCulture);
                }
                var hits = new List<(int K, int Pos)>();
                foreach (int k in segs)
                {
                    byte[] b = seg[k];
                    for (int i = 0; i + want.Length <= b.Length; i++)
                    {
                        bool ok = true;
                        for (int j = 0; j < want.Length; j++)
                            if ((b[i + j] & mask[j]) != want[j]) { ok = false; break; }
                        if (ok) hits.Add((k, i));
                    }
                }
                if (hits.Count != 1)
                {
                    actions.Add(new RuleAction { State = FailState(), Id = rid, Detail = $"hex pattern matched {hits.Count} places" });
                    continue;
                }
                var (hk, hpos) = hits[0];
                int off = (int)ParseInt(rule.Offset);
                if (hpos + off < 0 || hpos + off >= seg[hk].Length)
                {
                    actions.Add(new RuleAction { State = FailState(), Id = rid, Detail = "hex offset outside segment" });
                    continue;
                }
                byte curB = seg[hk][hpos + off];
                if (!string.IsNullOrEmpty(rule.Expect) && curB != ParseVal(rule.Expect))
                {
                    actions.Add(new RuleAction
                    {
                        State = FailState(), Id = rid,
                        Detail = $"{Nso.Segments[hk]}+0x{hpos + off:X} is 0x{curB:X2}, expected 0x{ParseVal(rule.Expect):X2}",
                    });
                    continue;
                }
                byte valB = ParseVal(rule.Value);
                seg[hk][hpos + off] = valB;
                changed.Add(Nso.Segments[hk]);
                actions.Add(new RuleAction
                {
                    State = "patch", Id = rid, Segment = Nso.Segments[hk], Offset = hpos + off,
                    Detail = $"hex@{Nso.Segments[hk]}+0x{hpos:X} -> 0x{curB:X2} -> 0x{valB:X2}",
                });
            }
            else
            {
                throw new InvalidOperationException($"rule {rid}: unknown type {kind}");
            }
        }
        for (int k = 0; k < 3; k++)
            if (changed.Contains(Nso.Segments[k])) nso.Raw[k] = seg[k];
        return (changed, actions, endpointVas);
    }

    public static void Discover(NupContainer nup, int pkgIndex, string glob, Action<string> log)
    {
        var pk = nup.Pkg(pkgIndex);
        log($"discover: pkg {pkgIndex} ({pk.TitleId:X16}) files matching {glob}");
        var re = new Regex("^" + Regex.Escape(glob).Replace("\\*", ".*").Replace("\\?", ".") + "$");
        foreach (var (path, fi) in nup.Walk(pkgIndex))
        {
            if (!re.IsMatch(path)) continue;
            var fr = nup.Frec(fi);
            byte[] payload = nup.DecodeRecord(fr, path);
            if (payload.Length < 4 || payload[0] != (byte)'N' || payload[1] != (byte)'S' ||
                payload[2] != (byte)'O' || payload[3] != (byte)'0') continue;
            var nso = new Nso(payload);
            byte[] data = nso.Raw[2];
            uint baseVa = nso.Mem[2];
            log($"  {path} idx={fi} {nso.Summary()}");
            log("  candidates (ptr_slot_off -> target_off, byte value):");
            int count = 0;
            for (int i = 0; i + 8 <= data.Length; i++)
            {
                ulong ptr = BitConverter.ToUInt64(data, i);
                if (ptr < baseVa || ptr >= baseVa + (ulong)data.Length - 8) continue;
                int toff = (int)(ptr - baseVa);
                if (toff + 8 > data.Length) continue;
                byte val = data[toff];
                if ((val == 0 || val == 1) && data.Skip(toff + 1).Take(7).All(x => x == 0))
                {
                    log($"    0x{i:X6} -> 0x{toff:X6} = 0x{val:X2}");
                    if (++count >= 40) { log("    ... (truncated)"); return; }
                }
            }
        }
    }
}
