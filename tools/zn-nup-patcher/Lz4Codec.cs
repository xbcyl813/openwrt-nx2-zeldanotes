// Pure-managed LZ4 raw block + Switch 2 LZ4B container codec, ported from zn_nup_patch.py.
// No native library dependency; uses the same hash-chain greedy matcher as the Python fallback.
using System;
using System.Collections.Generic;
using System.IO;

namespace ZnNupPatcher;

public static class Lz4Codec
{
    private const int MinMatch = 4;
    private const int MfLimit = 12;
    private const int HashLog = 16;
    private const int MaxDist = 0xFFFF;
    private const int Lz4bBlock = 65536;

    public static byte[] RawDecompress(byte[] src, int outSize)
    {
        var outBuf = new byte[outSize];
        int op = 0, ip = 0, n = src.Length;
        while (ip < n && op < outSize)
        {
            byte tok = src[ip++];
            int lit = tok >> 4;
            if (lit == 15)
            {
                while (true)
                {
                    if (ip >= n) throw new InvalidDataException("corrupt LZ4 literal length");
                    byte b = src[ip++];
                    lit += b;
                    if (b != 255) break;
                }
            }
            if (ip + lit > n || op + lit > outSize) throw new InvalidDataException("LZ4 literal overflow");
            Buffer.BlockCopy(src, ip, outBuf, op, lit);
            ip += lit;
            op += lit;
            if (ip + 1 >= n || op >= outSize) break;
            int off = src[ip] | (src[ip + 1] << 8);
            ip += 2;
            if (off == 0 || off > op) throw new InvalidDataException("corrupt LZ4 match offset");
            int ml = tok & 15;
            if (ml == 15)
            {
                while (true)
                {
                    if (ip >= n) throw new InvalidDataException("corrupt LZ4 match length");
                    byte b = src[ip++];
                    ml += b;
                    if (b != 255) break;
                }
            }
            ml += 4;
            if (op + ml > outSize) throw new InvalidDataException("LZ4 match overflow");
            int s = op - off;
            for (int k = 0; k < ml; k++) outBuf[op + k] = outBuf[s + k];
            op += ml;
        }
        if (op != outSize) throw new InvalidDataException($"LZ4 decoded {op} / {outSize} bytes");
        return outBuf;
    }

    public static byte[] RawCompress(byte[] src, int depth = 6)
    {
        int n = src.Length;
        var outBuf = new List<byte>(n / 2 + 64);
        var table = new Dictionary<uint, List<int>>();
        int anchor = 0, i = 0;
        int mfLimit = n - MfLimit;
        while (i < mfLimit)
        {
            uint v = (uint)(src[i] | (src[i + 1] << 8) | (src[i + 2] << 16) | (src[i + 3] << 24));
            uint h = (uint)(((ulong)v * 2654435761UL) >> (32 - HashLog));
            int bestLen = 0, bestPos = 0;
            if (table.TryGetValue(h, out var chain))
            {
                int tries = 0;
                for (int ci = chain.Count - 1; ci >= 0; ci--)
                {
                    int cand = chain[ci];
                    if (i - cand > MaxDist) break;
                    if ((uint)(src[cand] | (src[cand + 1] << 8) | (src[cand + 2] << 16) | (src[cand + 3] << 24)) != v)
                        continue;
                    int ln = 4;
                    while (ln < 0x1000 && i + ln < n && src[cand + ln] == src[i + ln]) ln++;
                    if (ln > bestLen)
                    {
                        bestLen = ln;
                        bestPos = cand;
                        if (ln >= 0x1000) break;
                    }
                    if (++tries >= depth) break;
                }
                chain.Add(i);
                if (chain.Count > depth * 2) chain.RemoveAt(0);
            }
            else
            {
                table[h] = new List<int> { i };
            }
            if (bestLen >= MinMatch)
            {
                int lit = i - anchor;
                int ml = bestLen - MinMatch;
                outBuf.Add((byte)((lit >= 15 ? 15 : lit) << 4 | (ml >= 15 ? 15 : ml)));
                if (lit >= 15) EmitLength(outBuf, lit - 15);
                for (int k = 0; k < lit; k++) outBuf.Add(src[anchor + k]);
                int off = i - bestPos;
                outBuf.Add((byte)off);
                outBuf.Add((byte)(off >> 8));
                if (ml >= 15) EmitLength(outBuf, ml - 15);
                i += bestLen;
                anchor = i;
            }
            else i++;
        }
        int lastLit = n - anchor;
        outBuf.Add((byte)((lastLit >= 15 ? 15 : lastLit) << 4));
        if (lastLit >= 15) EmitLength(outBuf, lastLit - 15);
        for (int k = 0; k < lastLit; k++) outBuf.Add(src[anchor + k]);
        return outBuf.ToArray();
    }

    private static void EmitLength(List<byte> outBuf, int rem)
    {
        while (rem >= 255) { outBuf.Add(255); rem -= 255; }
        outBuf.Add((byte)rem);
    }

    public static byte[] RecordDecode(byte[] blob, int outSize)
    {
        if (blob.Length >= 16 && blob[0] == 'L' && blob[1] == 'Z' && blob[2] == '4' && blob[3] == 'B')
        {
            ulong count = BitConverter.ToUInt64(blob, 8);
            if (count == 0 || 0x10 + 8 * (count + 1) > (ulong)blob.Length)
                throw new InvalidDataException("bad LZ4B header");
            var offs = new ulong[count + 1];
            for (ulong i = 0; i <= count; i++) offs[i] = BitConverter.ToUInt64(blob, 0x10 + (int)(8 * i));
            var outBuf = new byte[outSize];
            int op = 0;
            for (ulong i = 0; i < count; i++)
            {
                int want = Math.Min(Lz4bBlock, outSize - op);
                if (want <= 0) break;
                if (offs[i + 1] < offs[i] || offs[i + 1] > (ulong)blob.Length)
                    throw new InvalidDataException("bad LZ4B block offsets");
                int start = (int)offs[i], end = (int)offs[i + 1];
                byte[] block = new byte[end - start];
                Buffer.BlockCopy(blob, start, block, 0, block.Length);
                if (block.Length >= want)
                    Buffer.BlockCopy(block, 0, outBuf, op, want);
                else
                    Buffer.BlockCopy(RawDecompress(block, want), 0, outBuf, op, want);
                op += want;
            }
            if (op != outSize) throw new InvalidDataException($"LZ4B decoded {op} of {outSize}");
            return outBuf;
        }
        return RawDecompress(blob, outSize);
    }

    public static byte[] RecordEncode(byte[] payload, int depth = 6)
    {
        var blocks = new List<byte[]>();
        for (int i = 0; i < payload.Length; i += Lz4bBlock)
        {
            int len = Math.Min(Lz4bBlock, payload.Length - i);
            byte[] chunk = new byte[len];
            Buffer.BlockCopy(payload, i, chunk, 0, len);
            byte[] c = RawCompress(chunk, depth);
            blocks.Add(c.Length < len ? c : chunk);
        }
        var offs = new ulong[blocks.Count + 1];
        ulong off = (ulong)(0x10 + 8 * (blocks.Count + 1));
        offs[0] = off;
        foreach (var b in blocks) { off += (ulong)b.Length; }
        // Second pass: prefix sums
        off = (ulong)(0x10 + 8 * (blocks.Count + 1));
        for (int i = 0; i <= blocks.Count; i++) { offs[i] = off; if (i < blocks.Count) off += (ulong)blocks[i].Length; }
        var result = new List<byte>((int)off);
        result.AddRange(new byte[] { (byte)'L', (byte)'Z', (byte)'4', (byte)'B' });
        result.AddRange(BitConverter.GetBytes(0x10u));
        result.AddRange(BitConverter.GetBytes((ulong)blocks.Count));
        foreach (ulong o in offs) result.AddRange(BitConverter.GetBytes(o));
        foreach (var b in blocks) result.AddRange(b);
        return result.ToArray();
    }
}
