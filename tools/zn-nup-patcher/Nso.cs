// NSO0 decompressed segment view + safe rebuild (ZBIC / LZ4 / raw).
// Ported from zn_nup_patch.py. Uses ZstdSharp.Port + ZbicCodec for ZBIC frames.
using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using ZstdSharp;

namespace ZnNupPatcher;

public sealed class Nso
{
    public static readonly string[] Segments = { "text", "ro", "data" };
    private static readonly int[] OffOff = { 0x10, 0x20, 0x30 };
    private static readonly int[] ShaOff = { 0xA0, 0xC0, 0xE0 };
    private static readonly int[] CompOff = { 0x60, 0x64, 0x68 };

    public byte[] Data { get; }
    public uint Flags { get; }
    public uint[] Off { get; } = new uint[3];
    public uint[] Mem { get; } = new uint[3];
    public uint[] Size { get; } = new uint[3];
    public uint[] Comp { get; } = new uint[3];
    public byte[][] Sha { get; } = new byte[3][];
    public string[] Codec { get; } = new string[3];
    public byte[][] Raw { get; } = new byte[3][];

    public int Index(string name) => Array.IndexOf(Segments, name);

    public Nso(byte[] data)
    {
        Data = data ?? throw new ArgumentNullException(nameof(data));
        if (data.Length < 0x100 || data[0] != (byte)'N' || data[1] != (byte)'S' ||
            data[2] != (byte)'O' || data[3] != (byte)'0')
            throw new InvalidDataException("not an NSO0 file");
        Flags = BitConverter.ToUInt32(data, 0x0C);
        for (int k = 0; k < 3; k++)
        {
            Off[k] = BitConverter.ToUInt32(data, OffOff[k]);
            Mem[k] = BitConverter.ToUInt32(data, OffOff[k] + 4);
            Size[k] = BitConverter.ToUInt32(data, OffOff[k] + 8);
            Comp[k] = BitConverter.ToUInt32(data, CompOff[k]);
            Sha[k] = new byte[0x20];
            Buffer.BlockCopy(data, ShaOff[k], Sha[k], 0, 0x20);

            if (Off[k] + Comp[k] > (ulong)data.Length)
                throw new InvalidDataException($"{Segments[k]} segment outside NSO0");
            var blob = new byte[Comp[k]];
            Buffer.BlockCopy(data, (int)Off[k], blob, 0, blob.Length);
            byte[] raw;
            if (ZbicCodec.IsZbic(blob) || (Flags & 0x80) != 0)
            {
                byte[] std = ZbicCodec.ToZstd(blob);
                using var dec = new Decompressor();
                raw = dec.Unwrap(std).ToArray();
                Codec[k] = "ZBIC";
            }
            else if (Comp[k] == Size[k])
            {
                raw = blob;
                Codec[k] = "raw";
            }
            else
            {
                raw = Lz4Codec.RawDecompress(blob, (int)Size[k]);
                Codec[k] = "LZ4";
            }
            if (raw.Length != Size[k])
                throw new InvalidDataException($"{Segments[k]} decompressed {raw.Length} != header {Size[k]}");
            if (!SHA256.HashData(raw).AsSpan().SequenceEqual(Sha[k]))
                throw new InvalidDataException($"{Segments[k]} segment header sha256 mismatch");
            Raw[k] = raw;
        }
    }

    public string Summary()
    {
        var parts = new string[3];
        for (int k = 0; k < 3; k++)
            parts[k] = $"{Segments[k]}:{Codec[k]} {Comp[k]}->{Size[k]}";
        return string.Join(", ", parts);
    }

    /// <summary>Rebuild the NSO0 with only changed segments recompressed; unchanged ones stay byte-identical.</summary>
    public byte[] Rebuild(HashSet<string> changed, Action<string> log)
    {
        var comps = new byte[3][];
        for (int k = 0; k < 3; k++)
        {
            if (!changed.Contains(Segments[k]))
            {
                comps[k] = new byte[Comp[k]];
                Buffer.BlockCopy(Data, (int)Off[k], comps[k], 0, comps[k].Length);
                continue;
            }
            byte[] raw = Raw[k];
            byte[] chosen = null;
            string levelTag = "";
            switch (Codec[k])
            {
                case "raw":
                    if (raw.Length > Comp[k])
                        throw new InvalidOperationException($"{Segments[k]}: raw segment grew beyond slot");
                    chosen = raw;
                    break;
                case "ZBIC":
                    foreach (int level in new[] { 3, 6, 9, 12, 15, 19, 22 })
                    {
                        byte[] zstd;
                        using (var enc = new Compressor(level))
                            zstd = enc.Wrap(raw).ToArray();
                        byte[] cand;
                        try { cand = ZbicCodec.ToZbic(zstd); }
                        catch { continue; }
                        if (cand.Length > Comp[k]) continue;
                        try
                        {
                            byte[] back;
                            using (var dec = new Decompressor())
                                back = dec.Unwrap(ZbicCodec.ToZstd(cand)).ToArray();
                            if (back.AsSpan().SequenceEqual(raw))
                            {
                                chosen = cand;
                                levelTag = $" L{level}";
                                break;
                            }
                        }
                        catch { /* try next level */ }
                    }
                    if (chosen is null)
                        throw new InvalidOperationException($"{Segments[k]}: no ZBIC level fits original slot {Comp[k]}");
                    break;
                default:
                    foreach (int depth in new[] { 4, 6, 9, 12 })
                    {
                        byte[] cand = Lz4Codec.RawCompress(raw, depth);
                        if (cand.Length <= Comp[k] && Lz4Codec.RawDecompress(cand, raw.Length).AsSpan().SequenceEqual(raw))
                        {
                            chosen = cand;
                            levelTag = $" L{depth}";
                            break;
                        }
                    }
                    if (chosen is null)
                        throw new InvalidOperationException($"{Segments[k]}: no LZ4 level fits original slot {Comp[k]}");
                    break;
            }
            comps[k] = chosen;
            log($"    {Segments[k],-4} recompressed ({Codec[k]}{levelTag}): {chosen.Length} / {Comp[k]} B");
        }

        int baseOff = (int)Off[0];
        var outBuf = new byte[baseOff];
        Buffer.BlockCopy(Data, 0, outBuf, 0, baseOff);
        for (int k = 0; k < 3; k++)
        {
            int newOff = outBuf.Length;
            Array.Resize(ref outBuf, newOff + comps[k].Length);
            Buffer.BlockCopy(comps[k], 0, outBuf, newOff, comps[k].Length);
            BitConverter.GetBytes((uint)newOff).CopyTo(outBuf, OffOff[k]);
            BitConverter.GetBytes((uint)comps[k].Length).CopyTo(outBuf, CompOff[k]);
            Buffer.BlockCopy(SHA256.HashData(Raw[k]), 0, outBuf, ShaOff[k], 0x20);
        }
        // Verify by re-parsing the rebuilt NSO0 (checks every segment SHA).
        var check = new Nso(outBuf);
        for (int k = 0; k < 3; k++)
            if (!check.Raw[k].AsSpan().SequenceEqual(Raw[k]))
                throw new InvalidDataException("NSO rebuild verification failed on " + Segments[k]);
        return outBuf;
    }
}
