// NUP v1 read-only container view + safe in-place record patching into a NEW file.
// Ported from zn_nup_patch.py. The source .nup is never opened for writing.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using ZstdSharp;

namespace ZnNupPatcher;

public sealed class PkgRec
{
    public ulong TitleId;
    public uint Root, Exefs, Romfs, Version;
    public byte Kind;
    public int Rec;
}

public sealed class FileRec
{
    public uint NameOff, NameLen;
    public ulong Size, Offset, Stored;
    public byte[] Sha;
    public byte Codec;
    public int Rec;
}

public sealed class NupContainer : IDisposable
{
    public const int SuperblockSize = 0x80;
    private const int Align = 16;
    private const int CopyChunk = 8 * 1024 * 1024;

    private readonly FileStream _fs;
    public string Path { get; }
    public long Size { get; }
    public byte[] Sb { get; }
    public byte[] Toc { get; }
    public ulong TocOff, TocSize, FileSize;
    public uint PkgCount, NDirs;
    public ulong NFiles;
    private readonly ulong _poolOff, _poolSize;
    private readonly byte[] _pool;
    private readonly int _pkgAt, _dirAt, _fileAt, _childAt, _nchild;

    public NupContainer(string path)
    {
        Path = System.IO.Path.GetFullPath(path);
        _fs = new FileStream(Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, CopyChunk, FileOptions.RandomAccess);
        Size = _fs.Length;
        Sb = ReadExact(0, SuperblockSize);
        if (Sb[0] != (byte)'N' || Sb[1] != (byte)'U' || Sb[2] != (byte)'P' || Sb[3] != 1)
            throw new InvalidDataException($"{Path} is not a NUP v1 file");
        TocOff = BitConverter.ToUInt64(Sb, 0x08);
        TocSize = BitConverter.ToUInt64(Sb, 0x10);
        FileSize = BitConverter.ToUInt64(Sb, 0x40);
        PkgCount = BitConverter.ToUInt32(Sb, 0x48);
        if (TocOff + TocSize > (ulong)Size) throw new InvalidDataException("TOC outside file");
        Toc = ReadExact((long)TocOff, (int)TocSize);
        NDirs = BitConverter.ToUInt32(Toc, 0x08);
        NFiles = BitConverter.ToUInt64(Toc, 0x10);
        _poolOff = BitConverter.ToUInt64(Toc, 0x18);
        _poolSize = BitConverter.ToUInt64(Toc, 0x20);
        if (_poolOff + _poolSize > (ulong)Toc.Length) throw new InvalidDataException("name pool outside TOC");
        _pool = new byte[(int)_poolSize];
        Buffer.BlockCopy(Toc, (int)_poolOff, _pool, 0, _pool.Length);
        _pkgAt = 0x30;
        _dirAt = _pkgAt + (int)(0x40 * PkgCount);
        _fileAt = _dirAt + (int)(0x18 * NDirs);
        _childAt = _fileAt + checked((int)(0x50 * NFiles));
        _nchild = (int)Math.Max(0, (long)(_poolOff - (ulong)_childAt) / 4);
    }

    public void Dispose() => _fs.Dispose();

    private byte[] ReadExact(long off, int len)
    {
        _fs.Position = off;
        var buf = new byte[len];
        int got = 0;
        while (got < len)
        {
            int r = _fs.Read(buf, got, len - got);
            if (r <= 0) throw new InvalidDataException($"short read at 0x{off:X} ({got} of {len} bytes)");
            got += r;
        }
        return buf;
    }

    public bool TocShaOk() =>
        SHA256.HashData(Toc).AsSpan().SequenceEqual(Sb.AsSpan(0x18, 0x20));

    public PkgRec Pkg(int i)
    {
        int r = _pkgAt + 0x40 * i;
        return new PkgRec
        {
            TitleId = BitConverter.ToUInt64(Toc, r),
            Root = BitConverter.ToUInt32(Toc, r + 0x08),
            Exefs = BitConverter.ToUInt32(Toc, r + 0x0C),
            Romfs = BitConverter.ToUInt32(Toc, r + 0x10),
            Version = BitConverter.ToUInt32(Toc, r + 0x14),
            Kind = Toc[r + 0x18],
            Rec = r,
        };
    }

    private (uint NameOff, uint NameLen, uint First, uint Count) FDir(int i)
    {
        int r = _dirAt + 0x18 * i;
        return (BitConverter.ToUInt32(Toc, r), BitConverter.ToUInt32(Toc, r + 4),
                BitConverter.ToUInt32(Toc, r + 8), BitConverter.ToUInt32(Toc, r + 0x0C));
    }

    public FileRec Frec(int i)
    {
        int r = _fileAt + 0x50 * i;
        var sha = new byte[0x20];
        Buffer.BlockCopy(Toc, r + 0x20, sha, 0, 0x20);
        return new FileRec
        {
            NameOff = BitConverter.ToUInt32(Toc, r),
            NameLen = BitConverter.ToUInt32(Toc, r + 4),
            Size = BitConverter.ToUInt64(Toc, r + 8),
            Offset = BitConverter.ToUInt64(Toc, r + 0x10),
            Stored = BitConverter.ToUInt64(Toc, r + 0x18),
            Sha = sha,
            Codec = Toc[r + 0x40],
            Rec = r,
        };
    }

    private string NameAt(uint off, uint len) =>
        Encoding.UTF8.GetString(_pool, (int)off, (int)len);

    private uint Child(int i) => BitConverter.ToUInt32(Toc, _childAt + 4 * i);

    public List<(string Path, int Fi)> Walk(int pkgIndex)
    {
        var outList = new List<(string, int)>();
        void Recurse(uint node, string prefix, int depth)
        {
            if (node >= NDirs || depth > 64) return;
            var (_, _, first, count) = FDir((int)node);
            for (uint k = first; k < first + count; k++)
            {
                if (k >= (uint)_nchild) return;
                uint c = Child((int)k);
                if (c < NDirs)
                {
                    var (no, nl, _, _) = FDir((int)c);
                    Recurse(c, prefix + NameAt(no, nl) + "/", depth + 1);
                }
                else
                {
                    int fi = (int)(c - NDirs);
                    if (fi < (int)NFiles)
                    {
                        var fr = Frec(fi);
                        outList.Add((prefix + NameAt(fr.NameOff, fr.NameLen), fi));
                    }
                }
            }
        }
        Recurse(Pkg(pkgIndex).Root, "", 0);
        return outList;
    }

    public byte[] ReadRecord(FileRec fr) => ReadExact((long)fr.Offset, checked((int)fr.Stored));

    public byte[] DecodeRecord(FileRec fr, string path, byte[] rawOverride = null)
    {
        byte[] blob = rawOverride ?? ReadRecord(fr);
        byte[] raw;
        switch (fr.Codec)
        {
            case 0:
                if ((ulong)blob.Length != fr.Size) throw new InvalidDataException($"codec0 record size mismatch on {path}");
                raw = blob;
                break;
            case 1:
                using (var dec = new Decompressor())
                    raw = dec.Unwrap(blob).ToArray();
                break;
            case 2:
                raw = Lz4Codec.RecordDecode(blob, checked((int)fr.Size));
                break;
            default:
                throw new InvalidDataException($"unsupported NUP codec {fr.Codec} on {path}");
        }
        if ((ulong)raw.Length != fr.Size) throw new InvalidDataException($"decoded size mismatch on {path}");
        return raw;
    }

    public static byte[] PadStored(byte[] stored, byte codec, int target, string path)
    {
        int slack = target - stored.Length;
        if (slack < 0) return stored;
        if (slack == 0) return stored;
        if (codec == 0)
        {
            var padded = new byte[target];
            Buffer.BlockCopy(stored, 0, padded, 0, stored.Length);
            return padded;
        }
        if (codec == 1)
        {
            if (slack < 8) throw new InvalidDataException($"zstd record {path}: slack {slack} B too small for skippable frame");
            var padded = new byte[target];
            Buffer.BlockCopy(stored, 0, padded, 0, stored.Length);
            padded[stored.Length] = 0x50; padded[stored.Length + 1] = 0x2A;
            padded[stored.Length + 2] = 0x4D; padded[stored.Length + 3] = 0x18;
            BitConverter.GetBytes(slack - 8).CopyTo(padded, stored.Length + 4);
            return padded;
        }
        throw new InvalidDataException($"codec {codec} record {path}: cannot pad {slack} B slack");
    }

    /// <summary>Stream-copy source to a NEW file and rewrite only the intended record regions and digests.</summary>
    public void WritePatched(string outPath, Dictionary<int, byte[]> replacements, bool fullVerify,
                             Action<string> log, Func<int, byte[]> expectedPayload)
    {
        if (replacements.Count == 0) { log("no changes to apply; output file not created"); return; }
        byte[] sb = (byte[])Sb.Clone();
        byte[] toc = (byte[])Toc.Clone();
        var placed = new Dictionary<int, (ulong Offset, byte[] Stored, string Mode)>();
        var appends = new List<(ulong Offset, byte[] Stored)>();
        ulong appendAt = ((ulong)FileSize + (ulong)Align - 1) / (ulong)Align * (ulong)Align;
        ulong newFileSize = FileSize;

        foreach (var kv in replacements)
        {
            var fr = Frec(kv.Key);
            if ((ulong)kv.Value.Length <= fr.Stored)
                placed[kv.Key] = (fr.Offset, kv.Value, "inplace");
            else
            {
                placed[kv.Key] = (appendAt, kv.Value, "append");
                appends.Add((appendAt, kv.Value));
                BitConverter.GetBytes(appendAt).CopyTo(toc, fr.Rec + 0x10);
                BitConverter.GetBytes((ulong)kv.Value.Length).CopyTo(toc, fr.Rec + 0x18);
                appendAt += ((ulong)kv.Value.Length + (ulong)Align - 1) / (ulong)Align * (ulong)Align;
                newFileSize = appendAt;
            }
        }
        foreach (var kv in placed)
        {
            byte[] sha = SHA256.HashData(kv.Value.Stored);
            Buffer.BlockCopy(sha, 0, toc, Frec(kv.Key).Rec + 0x20, 0x20);
        }
        Buffer.BlockCopy(SHA256.HashData(toc), 0, sb, 0x18, 0x20);
        BitConverter.GetBytes(newFileSize).CopyTo(sb, 0x40);

        log($"writing NEW file {outPath} (source {Path} stays untouched)");
        using (var src = new FileStream(Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, CopyChunk, FileOptions.RandomAccess))
        using (var dst = new FileStream(outPath, FileMode.Create, FileAccess.ReadWrite, FileShare.None, CopyChunk, FileOptions.RandomAccess))
        {
            var buf = new byte[CopyChunk];
            int r;
            while ((r = src.Read(buf, 0, buf.Length)) > 0) dst.Write(buf, 0, r);
            foreach (var kv in placed)
            {
                log($"  record {kv.Key}: {kv.Value.Mode} @0x{kv.Value.Offset:X} ({kv.Value.Stored.Length} B)");
                dst.Position = (long)kv.Value.Offset;
                dst.Write(kv.Value.Stored, 0, kv.Value.Stored.Length);
            }
            foreach (var (off, data) in appends)
            {
                dst.Position = (long)off;
                dst.Write(data, 0, data.Length);
            }
            if (newFileSize > FileSize)
            {
                dst.Position = (long)newFileSize - 1;
                dst.WriteByte(0);
            }
            dst.Position = (long)TocOff;
            dst.Write(toc, 0, toc.Length);
            dst.Position = 0;
            dst.Write(sb, 0, sb.Length);
            dst.Flush(true);
        }

        // verify digests and decoded NSO segments
        using (var f = new FileStream(outPath, FileMode.Open, FileAccess.Read, FileShare.Read, CopyChunk, FileOptions.RandomAccess))
        {
            byte[] vsb = new byte[SuperblockSize];
            f.Position = 0;
            f.ReadExactly(vsb, 0, vsb.Length);
            if (vsb[0] != (byte)'N' || vsb[1] != (byte)'U' || vsb[2] != (byte)'P' || vsb[3] != 1 ||
                !SHA256.HashData(toc).AsSpan().SequenceEqual(vsb.AsSpan(0x18, 0x20)))
                throw new InvalidDataException("verify FAILED: superblock / TOC sha mismatch");
            ulong outLen = (ulong)new FileInfo(outPath).Length;
            if (BitConverter.ToUInt64(vsb, 0x40) != outLen)
                throw new InvalidDataException("verify FAILED: file_size mismatch");
            foreach (var kv in placed)
            {
                var fr = Frec(kv.Key);
                f.Position = (long)kv.Value.Offset;
                var got = new byte[kv.Value.Stored.Length];
                f.ReadExactly(got, 0, got.Length);
                if (!got.AsSpan().SequenceEqual(kv.Value.Stored) ||
                    !SHA256.HashData(got).AsSpan().SequenceEqual(toc.AsSpan(fr.Rec + 0x20, 0x20)))
                    throw new InvalidDataException($"verify FAILED: record {kv.Key} digest mismatch");
                byte[] decoded = DecodeRecord(new FileRec
                {
                    Codec = fr.Codec,
                    Size = fr.Size,
                }, "", got);
                var wantNso = new Nso(expectedPayload(kv.Key));
                var gotNso = new Nso(decoded);
                for (int k = 0; k < 3; k++)
                {
                    if (!gotNso.Raw[k].AsSpan().SequenceEqual(wantNso.Raw[k]))
                        throw new InvalidDataException($"verify FAILED: record {kv.Key} NSO segment {Nso.Segments[k]} changed");
                }
            }
        }

        if (fullVerify)
        {
            log("full-verify: hashing all bytes outside modified ranges in source and output...");
            var ranges = new List<(ulong A, ulong B)>
            {
                (0, SuperblockSize), (TocOff, TocOff + TocSize)
            };
            foreach (var kv in placed) ranges.Add((kv.Value.Offset, kv.Value.Offset + (ulong)kv.Value.Stored.Length));
            if (newFileSize > FileSize) ranges.Add((FileSize, newFileSize));
            ranges.Sort((x, y) => x.A.CompareTo(y.A));
            var merged = new List<(ulong A, ulong B)>();
            foreach (var (a, b) in ranges)
            {
                if (merged.Count > 0 && a <= merged[^1].B)
                    merged[^1] = (merged[^1].A, Math.Max(merged[^1].B, b));
                else merged.Add((a, b));
            }
            if (!HashOutside(Path, merged).AsSpan().SequenceEqual(HashOutside(outPath, merged)))
                throw new InvalidDataException("full-verify FAILED: bytes outside intended ranges differ");
            log("full-verify OK: every byte outside the intended ranges is identical");
        }
        log("VERIFY OK: TOC SHA-256, superblock, record SHA-256 and NSO segments all match");
    }

    private static byte[] HashOutside(string path, List<(ulong A, ulong B)> skip)
    {
        ulong total = (ulong)new FileInfo(path).Length;
        using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        using var f = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, CopyChunk, FileOptions.RandomAccess);
        var buf = new byte[CopyChunk];
        ulong pos = 0;
        foreach (var (a, b) in skip.Concat(new[] { (total, total) }))
        {
            if (a > pos)
            {
                f.Position = (long)pos;
                ulong rem = a - pos;
                while (rem > 0)
                {
                    int want = (int)Math.Min((ulong)buf.Length, rem);
                    int r = f.Read(buf, 0, want);
                    if (r <= 0) throw new InvalidDataException("short read during full-verify");
                    sha.AppendData(buf, 0, r);
                    rem -= (ulong)r;
                }
            }
            pos = Math.Max(pos, b);
        }
        return sha.GetHashAndReset();
    }
}
