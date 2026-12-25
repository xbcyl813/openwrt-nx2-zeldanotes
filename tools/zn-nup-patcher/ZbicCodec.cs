// ZBIC <-> standard zstd frame converter (pure managed C#).
// ZBIC is the Nintendo Switch 22.0.0+ NSO segment compression: it is a zstd frame
// with magic "ZBIC" (0x4349425A) whose FSE normalized-count (NCount) tables are
// serialized with binary interpolative coding (BIC) instead of the standard FSE
// nibble stream. Everything else in the frame (blocks, sequences, Huffman payload)
// is identical, so only the NCount tables and the magic number need conversion.
//
// BIC index table and algorithms ported from Atmosphere-NX / kinnay/zbic (GPLv2);
// zstd frame layout per RFC 8878. Actual (de)compression is delegated to ZstdSharp.Port.
using System;
using System.Collections.Generic;
using System.IO;

namespace ZnNupPatcher;

public static class ZbicCodec
{
    public const uint ZbicMagic = 0x4349425A; // "ZBIC"
    public const uint ZstdMagic = 0xFD2FB528;

    public static bool IsZbic(byte[] data) =>
        data != null && data.Length >= 4 && BitConverter.ToUInt32(data, 0) == ZbicMagic;

    public static bool IsZstd(byte[] data) =>
        data != null && data.Length >= 4 && BitConverter.ToUInt32(data, 0) == ZstdMagic;

    /// <summary>Convert a ZBIC frame into a standard zstd frame (decodable by ZstdSharp).</summary>
    public static byte[] ToZstd(byte[] zbic) => ConvertFrame(zbic, false);

    /// <summary>Convert a standard zstd frame into a ZBIC frame (loadable by Switch 2).</summary>
    public static byte[] ToZbic(byte[] zstd) => ConvertFrame(zstd, true);

    // ------------------------------------------------------------------ frame walk

    private static byte[] ConvertFrame(byte[] src, bool toZbic)
    {
        if (src == null || src.Length < 7)
            throw new InvalidDataException("zstd/ZBIC frame too short");
        uint magic = BitConverter.ToUInt32(src, 0);
        uint wantMagic = toZbic ? ZstdMagic : ZbicMagic;
        if (magic != wantMagic)
            throw new InvalidDataException($"unexpected frame magic 0x{magic:X8}, expected 0x{wantMagic:X8}");

        using var ms = new MemoryStream(src.Length + 64);
        ms.Write(toZbic ? BitConverter.GetBytes(ZbicMagic) : BitConverter.GetBytes(ZstdMagic), 0, 4);
        int p = 4;

        // Frame_Header_Descriptor
        if (p + 1 > src.Length) throw new InvalidDataException("truncated frame header");
        byte desc = src[p];
        ms.WriteByte(desc);
        p++;
        int fcsFlag = (desc >> 6) & 3;
        bool singleSegment = ((desc >> 5) & 1) != 0;
        bool contentChecksum = ((desc >> 2) & 1) != 0;
        int dictFlag = desc & 3;

        if (!singleSegment) { Copy(src, ms, ref p, 1); } // Window_Descriptor
        int dictLen = dictFlag == 0 ? 0 : dictFlag == 1 ? 1 : dictFlag == 2 ? 2 : 4;
        Copy(src, ms, ref p, dictLen);

        int fcsLen;
        if (singleSegment)
            fcsLen = fcsFlag == 0 ? 1 : fcsFlag == 1 ? 2 : fcsFlag == 2 ? 4 : 8;
        else
            fcsLen = fcsFlag == 0 ? 0 : fcsFlag == 1 ? 2 : fcsFlag == 2 ? 4 : 8;
        Copy(src, ms, ref p, fcsLen);

        while (true)
        {
            if (p + 3 > src.Length) throw new InvalidDataException("truncated block header");
            uint bh = (uint)src[p] | ((uint)src[p + 1] << 8) | ((uint)src[p + 2] << 16);
            bool last = (bh & 1) != 0;
            int btype = (int)((bh >> 1) & 3);
            int bsize = (int)(bh >> 3);
            long blockHdrPos = ms.Position;
            ms.Write(src, p, 3);
            p += 3;
            int payloadLen = btype == 1 ? 1 : bsize; // RLE block stores a single byte, bsize is regenerated size
            if (p + payloadLen > src.Length) throw new InvalidDataException("truncated block payload");
            int blockEnd = p + payloadLen;

            if (btype == 0) // Raw
                ms.Write(src, p, bsize);
            else if (btype == 1) // RLE
                ms.WriteByte(src[p]);
            else if (btype == 2) // Compressed
            {
                long bodyStart = ms.Position;
                        ConvertCompressedBlock(src, p, blockEnd, ms, toZbic);
                int actual = (int)(ms.Position - bodyStart);
                if (actual != bsize)
                {
                    uint newBh = (bh & 7u) | ((uint)actual << 3);
                    byte[] hdr = { (byte)newBh, (byte)(newBh >> 8), (byte)(newBh >> 16) };
                    long after = ms.Position;
                    ms.Position = blockHdrPos;
                    ms.Write(hdr, 0, 3);
                    ms.Position = after;
                }
            }
            else
                throw new InvalidDataException("reserved block type 3");

            p = blockEnd;
            if (last) break;
        }
        if (contentChecksum && p + 4 <= src.Length)
            ms.Write(src, p, 4);
        return ms.ToArray();
    }

    private static void Copy(byte[] src, MemoryStream ms, ref int p, int n)
    {
        if (p + n > src.Length) throw new InvalidDataException("truncated frame header field");
        ms.Write(src, p, n);
        p += n;
    }

    private static void ConvertCompressedBlock(byte[] src, int start, int end, MemoryStream ms, bool toZbic)
    {
        int p = start;
        if (p >= end) throw new InvalidDataException("empty compressed block");
        byte h0 = src[p];
        int litType = h0 & 3;
        int litHeaderLen;

        if (litType == 0 || litType == 1) // Raw / RLE: lhlCode = (h0 >> 2) & 3 -> 1, 2 or 3 byte header
        {
            int lhlCode = (h0 >> 2) & 3;
            litHeaderLen = lhlCode == 1 ? 2 : lhlCode == 3 ? 3 : 1;
            if (p + litHeaderLen > end) throw new InvalidDataException("truncated literals header");
            int regen = lhlCode == 1 ? ((src[p] | (src[p + 1] << 8)) >> 4)
                      : lhlCode == 3 ? ((src[p] | (src[p + 1] << 8) | (src[p + 2] << 16)) >> 4)
                      : (src[p] >> 3);
            int litDataLen = litType == 0 ? regen : 1;
            int litDataStart = p + litHeaderLen;
            if (litDataStart + litDataLen > end) throw new InvalidDataException("literals exceed block");
            ms.Write(src, p, litHeaderLen);
            ms.Write(src, litDataStart, litDataLen);
            p = litDataStart + litDataLen;
        }
        else // Compressed (2) / Treeless (3): Size_Format is 2 bits (bits 2-3)
        {
            int sizeFormat = (h0 >> 2) & 3;
            litHeaderLen = sizeFormat <= 1 ? 3 : sizeFormat == 2 ? 4 : 5;
            if (p + litHeaderLen > end) throw new InvalidDataException("truncated compressed literals header");
            uint lhc = (uint)src[p] | ((uint)src[p + 1] << 8) | ((uint)src[p + 2] << 16);
            if (litHeaderLen >= 4) lhc |= (uint)src[p + 3] << 24;
            int regen, comp;
            if (litHeaderLen == 3)
            {
                regen = (int)((lhc >> 4) & 0x3FF);
                comp = (int)((lhc >> 14) & 0x3FF);
            }
            else if (litHeaderLen == 4)
            {
                regen = (int)((lhc >> 4) & 0x3FFF);
                comp = (int)((lhc >> 18) & 0x3FFF);
            }
            else
            {
                regen = (int)((lhc >> 4) & 0x3FFFF);
                comp = (int)(((lhc >> 22) & 0x3FF) | ((uint)src[p + 4] << 10));
            }
            byte[] litHdr = new byte[litHeaderLen];
            Array.Copy(src, p, litHdr, 0, litHeaderLen);
            p += litHeaderLen;
            int litEnd = p + comp;
            if (litEnd > end) throw new InvalidDataException("compressed literals exceed block");

            long hdrPos = ms.Position;
            ms.Write(litHdr, 0, litHeaderLen);
            int hufDescLen = 0;

            if (litType == 2) // Huffman_Tree_Description with optional FSE NCount
            {
                if (p >= litEnd) throw new InvalidDataException("missing Huffman tree description");
                byte ht = src[p];
                long htPos = ms.Position;
                ms.WriteByte(ht);
                p++;
                hufDescLen = 1;
                if (ht < 128) // FSE-compressed Huffman weights: ht bytes = NCount + weight bitstream
                {
                    int segStart = p;
                    int segLen = ht;
                    if (segStart + segLen > litEnd) throw new InvalidDataException("truncated Huffman tree description");
                    int ncountLen;
                    try { ncountLen = toZbic ? StdNCountLength(src, segStart, segLen, 12)
                                           : 1 + (src[segStart] & 0x7F); }
                    catch (Exception e) { throw new InvalidDataException($"Huffman StdNCountLength at {segStart} seg={segLen} ht=0x{ht:X2}: {e.Message}", e); }
                    if (ncountLen > segLen) throw new InvalidDataException($"truncated Huffman NCount at {segStart}: len={ncountLen}, seg={segLen}");
                    byte[] ncount;
                    try { ncount = ConvertNCountSlice(src, segStart, ncountLen, toZbic, 12); }
                    catch (Exception e) { throw new InvalidDataException($"Huffman NCount at {segStart} len={ncountLen}: {e.Message}", e); }
                    ms.Write(ncount, 0, ncount.Length);
                    ms.Write(src, segStart + ncountLen, segLen - ncountLen);
                    p = segStart + segLen;
                    int newSegLen = segLen + (ncount.Length - ncountLen);
                    hufDescLen += newSegLen;
                    if (newSegLen != ht && newSegLen < 128)
                    {
                        long after = ms.Position;
                        ms.Position = htPos;
                        ms.WriteByte((byte)newSegLen);
                        ms.Position = after;
                    }
                }
                else
                {
                    int htLen = 1 + ((ht - 127 + 1) / 2);
                    if (p + htLen - 1 > litEnd) throw new InvalidDataException("truncated Huffman RLE weights");
                    ms.Write(src, p, htLen - 1);
                    p += htLen - 1;
                    hufDescLen += htLen - 1;
                }
            }

            int newCompLit = hufDescLen + (litEnd - p);
            RewriteLitCompSize(litHdr, litHeaderLen, newCompLit);
            long endPos = ms.Position;
            ms.Position = hdrPos;
            ms.Write(litHdr, 0, litHeaderLen);
            ms.Position = endPos;
            ms.Write(src, p, litEnd - p);
            p = litEnd;
        }

        // Sequences_Section
        if (p < end)
        {
            byte n0 = src[p];
            int nbSeqLen = n0 < 128 ? 1 : n0 == 255 ? 3 : 2;
            if (p + nbSeqLen > end) throw new InvalidDataException("truncated sequences header");
            int nbSeq = n0 < 128 ? n0 : n0 == 255
                ? 0x10000 | src[p + 1] | (src[p + 2] << 8)
                : ((n0 - 128) << 8) | src[p + 1];
            ms.Write(src, p, nbSeqLen);
            p += nbSeqLen;
            if (nbSeq > 0)
            {
                if (p >= end) throw new InvalidDataException("missing symbol compression modes");
                byte modes = src[p];
                ms.WriteByte(modes);
                p++;
                // Order per RFC 8878: Literal Lengths, Offsets, Match Lengths.
                int[] maxSym = { 35, 28, 52 };
                for (int i = 0; i < 3; i++)
                {
                    int type = (modes >> (6 - 2 * i)) & 3;
                    if (type != 2) continue; // 2 = FSE_compressed
                    // BIC NCount length is self-describing; standard NCount length is decoded from the bit stream.
                    int ncountLen = toZbic
                        ? StdNCountLength(src, p, end, maxSym[i])
                        : 1 + (src[p] & 0x7F);
                    if (p + ncountLen > end) throw new InvalidDataException("truncated sequence FSE NCount");
                    byte[] ncount;
                    try { ncount = ConvertNCountSlice(src, p, ncountLen, toZbic, maxSym[i]); }
                    catch (Exception e) { throw new InvalidDataException($"Sequence NCount {i} at {p} len={ncountLen}: {e.Message}", e); }
                    ms.Write(ncount, 0, ncount.Length);
                    p += ncountLen;
                }
            }
        }
        // Remaining sequence bitstream is byte-identical in both variants.
        if (p < end) ms.Write(src, p, end - p);
    }

    private static void RewriteLitCompSize(byte[] hdr, int litHeaderLen, int comp)
    {
        uint v = (uint)hdr[0] | ((uint)hdr[1] << 8) | ((uint)hdr[2] << 16);
        if (litHeaderLen == 3)
        {
            v &= ~(0x3FFu << 14);
            v |= (uint)(comp & 0x3FF) << 14;
            hdr[0] = (byte)v; hdr[1] = (byte)(v >> 8); hdr[2] = (byte)(v >> 16);
        }
        else if (litHeaderLen == 4)
        {
            v |= (uint)hdr[3] << 24;
            v &= ~(0x3FFFu << 18);
            v |= (uint)(comp & 0x3FFF) << 18;
            hdr[0] = (byte)v; hdr[1] = (byte)(v >> 8); hdr[2] = (byte)(v >> 16); hdr[3] = (byte)(v >> 24);
        }
        else
        {
            v |= (uint)hdr[3] << 24;
            v &= ~(0x3FFu << 22);
            v |= (uint)(comp & 0x3FF) << 22;
            hdr[0] = (byte)v; hdr[1] = (byte)(v >> 8); hdr[2] = (byte)(v >> 16); hdr[3] = (byte)(v >> 24);
            hdr[4] = (byte)((comp >> 10) & 0xFF);
        }
    }

    // ------------------------------------------------------------------ NCount conversion

    private static byte[] ConvertNCountSlice(byte[] src, int off, int len, bool toZbic, int maxSymLimit)
    {
        if (len < 1) throw new InvalidDataException("empty NCount");
        if (!toZbic)
        {
            var d = BicDecode(src, off, len, maxSymLimit);
            return StdEncode(d.Norm, d.MaxSymbolValue, d.TableLog);
        }
        else
        {
            var d = StdDecode(src, off, len, maxSymLimit);
            byte[] enc = BicEncode(d.Norm, d.MaxSymbolValue, d.TableLog, d.UseLowProbCount);
            NCount check;
            try { check = BicDecode(enc, 0, enc.Length, maxSymLimit); }
            catch (Exception e) { throw new InvalidDataException($"BIC NCount encode round-trip decode failed (maxSym={d.MaxSymbolValue}, log={d.TableLog}, ulp={d.UseLowProbCount}): {e.Message}", e); }
            int n = d.MaxSymbolValue + 1;
            if (check.MaxSymbolValue != d.MaxSymbolValue || check.TableLog != d.TableLog ||
                check.UseLowProbCount != d.UseLowProbCount ||
                !check.Norm.AsSpan(0, n).SequenceEqual(d.Norm.AsSpan(0, n)))
                throw new InvalidDataException($"BIC NCount encode round-trip mismatch (maxSym={d.MaxSymbolValue}, log={d.TableLog}, ulp={d.UseLowProbCount}, len={enc.Length})");
            return enc;
        }
    }

    private static int StdNCountLength(byte[] src, int off, int end, int maxSymLimit)
    {
        var d = StdDecode(src, off, end, maxSymLimit);
        return d.Consumed;
    }

    public sealed class NCount
    {
        public short[] Norm;
        public int MaxSymbolValue;
        public int TableLog;
        public int UseLowProbCount;
        public int Consumed;
    }

    public static NCount BicDecode(byte[] src, int off, int len, int maxSymLimit)
    {
        byte hdr = src[off];
        int rawDataSize = hdr & 0x7F;
        int useLowProbCount = hdr >> 7;
        if (rawDataSize + 1 > len) throw new InvalidDataException("BIC NCount size mismatch");
        uint[] bic = new uint[257];
        int dataSize = rawDataSize + 1;
        int ip = off + rawDataSize;
        ulong i = 0, l = 0;
        // C semantics: for (init; rawDataSize; update) { if (high32(v) >= 0x100) break; }
        // The check runs BEFORE each update (including on the initial value).
        while (rawDataSize > 0)
        {
            if (((i >> 32) & 0xFFFFFFFF) >= 0x100) break;
            i = (uint)src[ip] | (i << 8);
            ip = off + --rawDataSize;
        }
        ulong encodedCharTable = i / 0x34;
        int j = (int)(i % 0x34);
        while (rawDataSize > 0)
        {
            if (((encodedCharTable >> 32) & 0xFFFFFFFF) >= 0x100) break;
            encodedCharTable = (uint)src[ip] | (encodedCharTable << 8);
            ip = off + --rawDataSize;
        }
        int charNum = j + 1;
        if (charNum > 255) throw new InvalidDataException("BIC charNum exceeds limit");
        ulong charTable = encodedCharTable >> 3;
        int k = (int)(encodedCharTable & 7);
        while (rawDataSize > 0)
        {
            if (((charTable >> 32) & 0xFFFFFFFF) >= 0x100) break;
            charTable = (uint)src[ip] | (charTable << 8);
            ip = off + --rawDataSize;
        }
        int tableLog = k + 5;
        int remaining = 1 << tableLog;
        for (l = charTable / (ulong)remaining; rawDataSize > 0; )
        {
            if (((l >> 32) & 0xFFFFFFFF) >= 0x100) break;
            l = (uint)src[ip] | (l << 8);
            ip = off + --rawDataSize;
        }
        int charLast = (int)(charTable % (ulong)remaining) + 1;
        if (useLowProbCount != 0) charLast = charNum + (int)(charTable % (ulong)remaining) + 2;

        int charNumNextPow2 = charNum;
        charNumNextPow2 |= charNumNextPow2 >> 1;
        charNumNextPow2 |= charNumNextPow2 >> 2;
        charNumNextPow2 |= charNumNextPow2 >> 4;
        charNumNextPow2 |= charNumNextPow2 >> 8;
        charNumNextPow2 |= charNumNextPow2 >> 16;
        charNumNextPow2++;
        if (charNumNextPow2 > 0xFF) throw new InvalidDataException("BIC table size invalid");
        bic[charNumNextPow2] = (uint)charLast;

        int bicCount = 0;
        if (charNumNextPow2 != 0xFF)
        {
            do
            {
                int bicTableOffset = 3 * (bicCount - charNumNextPow2 + 0x100);
                int btMiddle = (int)BicTableData.Table[bicTableOffset + 0];
                int btFirst = (int)BicTableData.Table[bicTableOffset + 1];
                int btLast = (int)BicTableData.Table[bicTableOffset + 2];
                uint bcFirst = bic[btFirst];
                uint bcLast = bic[btLast];
                if (bcFirst == bcLast)
                {
                    for (int idx = btFirst + 1; idx < btLast; idx++) bic[idx] = bcFirst;
                }
                else
                {
                    ulong span = bcLast - bcFirst + 1UL;
                    ulong lNext = l / span;
                    ulong lEntry = l % span;
                    for (l = lNext; rawDataSize > 0; )
                    {
                        if (((l >> 32) & 0xFFFFFFFF) >= 0x100) break;
                        l = (uint)src[ip] | (l << 8);
                        ip = off + --rawDataSize;
                    }
                    bic[btMiddle] = (uint)lEntry + bcFirst;
                }
                bicCount++;
            } while (bicCount < charNumNextPow2);
        }

        short[] norm = new short[charNum + 1];
        if (charNum != 0xFF)
        {
            int accCount = 0;
            int charNumLeft = charNum + 1;
            for (int s = 0; s < charNumLeft; s++)
            {
                int bcCount = (int)bic[s + 1];
                int countDist = bcCount - accCount;
                int count = countDist - useLowProbCount;
                accCount += countDist;
                norm[s] = (short)count;
                remaining -= Math.Abs(count);
            }
        }
        if (remaining != 0 || rawDataSize != 0)
            throw new InvalidDataException($"BIC NCount decode failed (rem={remaining}, rawLeft={rawDataSize}, charNum={charNum}, tableLog={tableLog}, ulp={useLowProbCount})");
        return new NCount { Norm = norm, MaxSymbolValue = charNum, TableLog = tableLog,
                            UseLowProbCount = useLowProbCount, Consumed = dataSize };
    }

    public static byte[] BicEncode(short[] norm, int maxSymbolValue, int tableLog, int useLowProbCount)
    {
        uint[] bic = new uint[260];
        byte[] raw = new byte[0x80];
        int rawSize = 0;
        uint remaining = 1u << tableLog;
        uint countDist = 0;
        int accCount = 0;

        int bcIdx = 1;
        for (int s = 0; s <= maxSymbolValue; s++)
        {
            int count = norm[s];
            countDist += (uint)(count + useLowProbCount);
            bic[bcIdx++] = countDist;
            accCount += Math.Abs(count);
        }
        if ((uint)accCount != remaining) throw new InvalidDataException("BIC encode count mismatch");

        int maxSymbolValueNextPow2 = maxSymbolValue;
        maxSymbolValueNextPow2 |= maxSymbolValueNextPow2 >> 1;
        maxSymbolValueNextPow2 |= maxSymbolValueNextPow2 >> 2;
        maxSymbolValueNextPow2 |= maxSymbolValueNextPow2 >> 4;
        maxSymbolValueNextPow2 |= maxSymbolValueNextPow2 >> 8;
        maxSymbolValueNextPow2 |= maxSymbolValueNextPow2 >> 16;
        maxSymbolValueNextPow2++;

        if (maxSymbolValue + 1 < maxSymbolValueNextPow2)
        {
            int dist = maxSymbolValueNextPow2 - 1 - maxSymbolValue;
            bcIdx = maxSymbolValue + 2;
            while (dist > 0) { bic[bcIdx++] = countDist; dist--; }
        }
        bic[0] = 0;
        int charNumNextPow2 = 0x100 - maxSymbolValueNextPow2;
        ulong l = 0;
        int bicCount = 0xFF;
        long bicTableOffset = 0x300 - 1;
        if (charNumNextPow2 <= 0xFF)
        {
            do
            {
                int btLast = (int)BicTableData.Table[bicTableOffset - 0];
                int btFirst = (int)BicTableData.Table[bicTableOffset - 1];
                int btMiddle = (int)BicTableData.Table[bicTableOffset - 2];
                uint bcFirst = bic[btFirst];
                uint bcLast = bic[btLast];
                if (bcFirst != bcLast)
                {
                    ulong lNext = l;
                    ulong lSize = bcLast - bcFirst + 1UL;
                    ulong lEntry = bic[btMiddle] - bcFirst;
                    for (l = lEntry + lSize * lNext; ((l >> 32) & 0xFFFFFFFF) > 0x10000; l = lEntry + lSize * lNext)
                    {
                        if (rawSize >= 0x80) throw new InvalidDataException("BIC raw data overflow");
                        raw[rawSize++] = (byte)lNext;
                        lNext >>= 8;
                    }
                }
                bicCount--;
                bicTableOffset -= 3;
            } while (bicCount >= charNumNextPow2);
        }

        if (useLowProbCount != 0) countDist += (uint)(-1 - maxSymbolValue);
        if (countDist > remaining) throw new InvalidDataException("BIC countDist out of range");

        ulong charTable = countDist - 1;
        ulong i;
        for (i = charTable + l * remaining; ((i >> 32) & 0xFFFFFFFF) > 0x10000; i = charTable + l * remaining)
        {
            if (rawSize >= 0x80) throw new InvalidDataException("BIC raw data overflow");
            raw[rawSize++] = (byte)l;
            l >>= 8;
        }

        ulong encodedCharTable = (ulong)(tableLog - 5);
        if (encodedCharTable >= 8) throw new InvalidDataException("BIC tableLog out of range");
        ulong j;
        for (j = encodedCharTable + 8 * i; ((j >> 32) & 0xFFFFFFFF) > 0x10000; j = encodedCharTable + 8 * i)
        {
            if (rawSize >= 0x80) throw new InvalidDataException("BIC raw data overflow");
            raw[rawSize++] = (byte)i;
            i >>= 8;
        }

        int charNum = maxSymbolValue - 1;
        if (charNum >= 0x34) throw new InvalidDataException("BIC maxSymbolValue out of range");
        ulong k;
        for (k = (ulong)charNum + 0x34 * j; ((k >> 32) & 0xFFFFFFFF) > 0x10000; k = (ulong)charNum + 0x34 * j)
        {
            if (rawSize >= 0x80) throw new InvalidDataException("BIC raw data overflow");
            raw[rawSize++] = (byte)j;
            j >>= 8;
        }
        while (k != 0)
        {
            if (rawSize >= 0x80) throw new InvalidDataException("BIC raw data overflow");
            raw[rawSize++] = (byte)k;
            k >>= 8;
        }
        byte[] result = new byte[1 + rawSize];
        result[0] = (byte)((useLowProbCount << 7) | (rawSize & 0x7F));
        Array.Copy(raw, 0, result, 1, rawSize);
        return result;
    }

    private static ulong ReadBits(byte[] src, int bitPos, int n)
    {
        ulong v = 0;
        for (int i = 0; i < n; i++)
        {
            int pos = bitPos + i;
            int byteIdx = pos >> 3;
            if (byteIdx >= src.Length)
                throw new InvalidDataException("truncated standard FSE NCount");
            v |= (ulong)((src[byteIdx] >> (pos & 7)) & 1) << i;
        }
        return v;
    }

    public static NCount StdDecode(byte[] src, int off, int avail, int maxSymLimit)
    {
        int end = src.Length;
        int bitPos = off * 8 + 4;
        int tableLog = (src[off] & 0xF) + 5;
        int remaining = (1 << tableLog) + 1;
        int threshold = 1 << tableLog;
        int nbBits = tableLog + 1;
        int maxSV1 = 256;
        short[] norm = new short[maxSV1];
        int charnum = 0;
        bool previous0 = false;

        while (charnum < maxSV1 && remaining > 1)
        {
            if (previous0)
            {
                int repeats = 0;
                while (ReadBits(src, bitPos, 2) == 3) { repeats++; bitPos += 2; }
                charnum += 3 * repeats + (int)ReadBits(src, bitPos, 2);
                bitPos += 2;
                if (charnum > maxSV1) throw new InvalidDataException("FSE NCount repeat overflow");
            }
            int max = (2 * threshold - 1) - remaining;
            int raw = (int)ReadBits(src, bitPos, nbBits - 1);
            int count;
            if (raw < max)
            {
                count = raw;
                bitPos += nbBits - 1;
            }
            else
            {
                count = (int)ReadBits(src, bitPos, nbBits);
                if (count >= threshold) count -= max;
                bitPos += nbBits;
            }
            count--;
            if (count >= 0) remaining -= count; else remaining += count; // count == -1
            norm[charnum++] = (short)count;
            previous0 = count == 0;
            while (remaining < threshold && remaining > 1) { nbBits--; threshold >>= 1; }
        }
        if (remaining != 1) throw new InvalidDataException("standard FSE NCount decode failed");
        int consumed = ((bitPos + 7) >> 3) - off;
        if (consumed > avail) throw new InvalidDataException("standard FSE NCount exceeds block");
        return new NCount { Norm = norm, MaxSymbolValue = charnum - 1,
                            TableLog = tableLog, Consumed = consumed, UseLowProbCount = 1 };
    }

    public static byte[] StdEncode(short[] norm, int maxSymbolValue, int tableLog)
    {
        int tableSize = 1 << tableLog;
        int remaining = tableSize + 1;
        int threshold = tableSize;
        int nbBits = tableLog + 1;
        ulong bitStream = 0;
        int bitCount = 0;
        var outBytes = new List<byte>(64);
        bool previousIs0 = false;

        void Flush()
        {
            while (bitCount >= 8)
            {
                outBytes.Add((byte)(bitStream & 0xFF));
                bitStream >>= 8;
                bitCount -= 8;
            }
        }

        bitStream += (ulong)(tableLog - 5);
        bitCount += 4;
        Flush();

        int alphabetSize = maxSymbolValue + 1;
        int symbol = 0;
        while (symbol < alphabetSize && remaining > 1)
        {
            if (previousIs0)
            {
                int start = symbol;
                while (symbol < alphabetSize && norm[symbol] == 0) symbol++;
                if (symbol == alphabetSize) break;
                while (symbol >= start + 24)
                {
                    start += 24;
                    bitStream += 0xFFFFUL << bitCount;
                    bitCount += 16;
                    Flush();
                }
                while (symbol >= start + 3)
                {
                    start += 3;
                    bitStream += 3UL << bitCount;
                    bitCount += 2;
                    Flush();
                }
                bitStream += (ulong)(symbol - start) << bitCount;
                bitCount += 2;
                Flush();
            }
            int count = norm[symbol++];
            int max = (2 * threshold - 1) - remaining;
            remaining -= count < 0 ? -count : count;
            count++;
            if (count >= threshold) count += max;
            bitStream += (ulong)(uint)count << bitCount;
            bitCount += nbBits;
            if (count < max) bitCount--;
            previousIs0 = count == 1;
            if (remaining < 1) throw new InvalidDataException("standard FSE NCount encode failed");
            while (remaining < threshold) { nbBits--; threshold >>= 1; }
            Flush();
        }
        if (remaining != 1) throw new InvalidDataException("standard FSE NCount encode distribution invalid");
        if (bitCount > 0) outBytes.Add((byte)(bitStream & 0xFF));
        return outBytes.ToArray();
    }
}
