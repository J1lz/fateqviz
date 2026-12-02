package com.fateqviz.app;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import java.util.zip.DataFormatException;
import java.util.zip.Inflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Pure-Java PKZIP reader, writer, and entry path validator with zero Android or org.json
 * dependencies so it can be unit-tested directly on the JVM.
 * Matches src/main/zip.ts and docs/FORMAT.md.
 */
public final class FateqvizZip {

    public static final int MAX_ZIP_ENTRIES = 10_000;
    public static final int MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;

    private static final long LOCAL_HEADER_SIG = 0x04034B50L;
    private static final long CENTRAL_HEADER_SIG = 0x02014B50L;
    private static final long EOCD_SIG = 0x06054B50L;
    private static final long ZIP64_LOCATOR_SIG = 0x07064B50L;
    private static final int METHOD_STORED = 0;
    private static final int METHOD_DEFLATE = 8;
    private static final int FLAG_ENCRYPTED = 0x0001;

    private static final Pattern RESERVED_WIN_SEGMENT = Pattern.compile(
        "^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\\.|$)",
        Pattern.CASE_INSENSITIVE
    );

    public static final class InvalidZipException extends RuntimeException {

        public InvalidZipException(String message) {
            super(message);
        }

        public InvalidZipException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    public static final class ZipEntryData {

        public final String name;
        public final byte[] data;

        public ZipEntryData(String name, byte[] data) {
            this.name = name;
            this.data = data != null ? data : new byte[0];
        }
    }

    public static final class NormalizedPath {

        public final String name;
        public final boolean isDir;

        public NormalizedPath(String name, boolean isDir) {
            this.name = name;
            this.isDir = isDir;
        }
    }

    private FateqvizZip() {}

    /**
     * Validates and normalizes a ZIP entry path.
     * Rejects empty paths, null bytes, Windows drive letters, leading slashes, traversal segments,
     * colons, Windows-invalid filename characters, trailing dot/space, and reserved Windows names.
     */
    public static NormalizedPath normalizeZipPath(String rawName, boolean allowDirectory) {
        if (rawName == null || rawName.isEmpty()) {
            throw new InvalidZipException("Invalid ZIP archive: empty entry path");
        }
        if (rawName.indexOf('\0') >= 0) {
            throw new InvalidZipException("Invalid ZIP archive: entry name contains null byte");
        }
        if (rawName.length() >= 2 && isAsciiLetter(rawName.charAt(0)) && rawName.charAt(1) == ':') {
            throw new InvalidZipException("Invalid ZIP archive: drive letter not allowed (" + rawName + ")");
        }
        if (rawName.charAt(0) == '/' || rawName.charAt(0) == '\\') {
            throw new InvalidZipException("Invalid ZIP archive: absolute path not allowed (" + rawName + ")");
        }

        String normalized = rawName.replace('\\', '/');
        boolean isDir = normalized.endsWith("/");
        if (isDir && !allowDirectory) {
            throw new InvalidZipException("Invalid ZIP archive: directory path not allowed (" + rawName + ")");
        }

        String trimmed = isDir ? normalized.substring(0, normalized.length() - 1) : normalized;
        if (trimmed.isEmpty()) {
            throw new InvalidZipException("Invalid ZIP archive: empty entry path (" + rawName + ")");
        }

        String[] segments = trimmed.split("/", -1);
        for (String seg : segments) {
            if (seg.isEmpty() || ".".equals(seg) || "..".equals(seg)) {
                throw new InvalidZipException("Invalid ZIP archive: illegal path segment (" + rawName + ")");
            }
            if (seg.indexOf(':') >= 0) {
                throw new InvalidZipException("Invalid ZIP archive: colon not allowed (" + rawName + ")");
            }
            if (hasInvalidWindowsChars(seg) || seg.endsWith(".") || seg.endsWith(" ") || RESERVED_WIN_SEGMENT.matcher(seg).find()) {
                throw new InvalidZipException("Invalid ZIP archive: invalid path segment (" + seg + ")");
            }
        }

        return new NormalizedPath(trimmed, isDir);
    }

    public static byte[] createZip(List<ZipEntryData> entries) {
        return createZip(entries, System.currentTimeMillis());
    }

    public static byte[] createZip(List<ZipEntryData> entries, long timestampMs) {
        if (entries == null) {
            throw new InvalidZipException("Invalid ZIP archive: entries list is null");
        }
        if (entries.size() > MAX_ZIP_ENTRIES) {
            throw new InvalidZipException("Invalid ZIP archive: exceeds maximum entry limit (" + MAX_ZIP_ENTRIES + ")");
        }

        Set<String> seen = new HashSet<>();
        long totalUncompressed = 0L;
        ByteArrayOutputStream baos = new ByteArrayOutputStream();

        try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
            for (ZipEntryData entry : entries) {
                if (entry == null) {
                    throw new InvalidZipException("Invalid ZIP archive: null entry");
                }
                NormalizedPath normalized = normalizeZipPath(entry.name, false);
                String name = normalized.name;
                if (!seen.add(name)) {
                    throw new InvalidZipException("Invalid ZIP archive: duplicate entry " + name);
                }

                byte[] nameBytes = name.getBytes(StandardCharsets.UTF_8);
                if (nameBytes.length > 0xFFFF) {
                    throw new InvalidZipException("Invalid ZIP archive: entry name too long (" + name + ")");
                }

                byte[] data = entry.data != null ? entry.data : new byte[0];
                totalUncompressed += data.length;
                if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
                    throw new InvalidZipException(
                        "Invalid ZIP archive: uncompressed size exceeds limit (" + MAX_ZIP_UNCOMPRESSED_BYTES + " bytes)"
                    );
                }

                ZipEntry ze = new ZipEntry(name);
                ze.setTime(timestampMs);
                if (data.length == 0) {
                    ze.setMethod(ZipEntry.STORED);
                    ze.setSize(0L);
                    ze.setCompressedSize(0L);
                    ze.setCrc(0L);
                } else {
                    ze.setMethod(ZipEntry.DEFLATED);
                }
                zos.putNextEntry(ze);
                if (data.length > 0) {
                    zos.write(data);
                }
                zos.closeEntry();
            }
            zos.finish();
        } catch (InvalidZipException e) {
            throw e;
        } catch (IOException e) {
            throw new InvalidZipException("Invalid ZIP archive: failed to write archive", e);
        }

        return baos.toByteArray();
    }

    public static List<ZipEntryData> readZip(byte[] buf) {
        if (buf == null || buf.length < 22) {
            throw new InvalidZipException("Invalid ZIP archive: file is truncated or too small");
        }

        int eocdOffset = findEocd(buf);
        if (eocdOffset < 0) {
            throw new InvalidZipException("Invalid ZIP archive: missing end of central directory");
        }

        if (eocdOffset >= 20 && readU32(buf, eocdOffset - 20) == ZIP64_LOCATOR_SIG) {
            throw new InvalidZipException("Invalid ZIP archive: ZIP64 archives are not supported");
        }

        int diskNum = readU16(buf, eocdOffset + 4);
        int cdDisk = readU16(buf, eocdOffset + 6);
        int entriesOnDisk = readU16(buf, eocdOffset + 8);
        int totalEntries = readU16(buf, eocdOffset + 10);
        long cdSize = readU32(buf, eocdOffset + 12);
        long cdOffset = readU32(buf, eocdOffset + 16);

        if (diskNum != 0 || cdDisk != 0 || entriesOnDisk != totalEntries) {
            throw new InvalidZipException("Invalid ZIP archive: multi-disk archives are not supported");
        }
        if (totalEntries == 0xFFFF || cdSize == 0xFFFFFFFFL || cdOffset == 0xFFFFFFFFL) {
            throw new InvalidZipException("Invalid ZIP archive: ZIP64 archives are not supported");
        }
        if (totalEntries > MAX_ZIP_ENTRIES) {
            throw new InvalidZipException("Invalid ZIP archive: too many entries (maximum " + MAX_ZIP_ENTRIES + ")");
        }
        if (cdOffset + cdSize > (long) eocdOffset) {
            throw new InvalidZipException("Invalid ZIP archive: central directory exceeds archive bounds");
        }

        List<ZipEntryData> entries = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        long cdEnd = cdOffset + cdSize;
        long pos = cdOffset;
        long totalUncompressed = 0L;

        for (int idx = 0; idx < totalEntries; idx++) {
            if (pos + 46L > cdEnd) {
                throw new InvalidZipException("Invalid ZIP archive: truncated central directory entry");
            }
            int p = (int) pos;
            if (readU32(buf, p) != CENTRAL_HEADER_SIG) {
                throw new InvalidZipException("Invalid ZIP archive: bad central directory signature");
            }

            int flags = readU16(buf, p + 8);
            int method = readU16(buf, p + 10);
            long expectedCrc = readU32(buf, p + 16);
            long compSize = readU32(buf, p + 20);
            long uncompSize = readU32(buf, p + 24);
            int nameLen = readU16(buf, p + 28);
            int extraLen = readU16(buf, p + 30);
            int commentLen = readU16(buf, p + 32);
            long localOffset = readU32(buf, p + 42);

            if ((flags & FLAG_ENCRYPTED) != 0) {
                throw new InvalidZipException("Invalid ZIP archive: encrypted entries are not supported");
            }
            if (compSize == 0xFFFFFFFFL || uncompSize == 0xFFFFFFFFL || localOffset == 0xFFFFFFFFL) {
                throw new InvalidZipException("Invalid ZIP archive: ZIP64 archives are not supported");
            }
            if (method != METHOD_STORED && method != METHOD_DEFLATE) {
                throw new InvalidZipException("Invalid ZIP archive: unsupported compression method " + method);
            }
            if (pos + 46L + nameLen + extraLen + commentLen > cdEnd) {
                throw new InvalidZipException("Invalid ZIP archive: central directory entry exceeds bounds");
            }

            String rawName = new String(buf, p + 46, nameLen, StandardCharsets.UTF_8);
            NormalizedPath normalized = normalizeZipPath(rawName, true);
            String name = normalized.name;
            pos += 46L + nameLen + extraLen + commentLen;

            if (localOffset + 30L > cdOffset) {
                throw new InvalidZipException("Invalid ZIP archive: local header out of bounds for " + name);
            }
            int lOff = (int) localOffset;
            if (readU32(buf, lOff) != LOCAL_HEADER_SIG) {
                throw new InvalidZipException("Invalid ZIP archive: bad local header signature for " + name);
            }

            int localMethod = readU16(buf, lOff + 8);
            int localNameLen = readU16(buf, lOff + 26);
            int localExtraLen = readU16(buf, lOff + 28);
            if (localMethod != method) {
                throw new InvalidZipException("Invalid ZIP archive: compression method mismatch for " + name);
            }

            long dataStart = localOffset + 30L + localNameLen + localExtraLen;
            long dataEnd = dataStart + compSize;
            if (dataEnd > cdOffset) {
                throw new InvalidZipException("Invalid ZIP archive: compressed data exceeds bounds for " + name);
            }

            if (uncompSize > MAX_ZIP_UNCOMPRESSED_BYTES || totalUncompressed + uncompSize > MAX_ZIP_UNCOMPRESSED_BYTES) {
                throw new InvalidZipException(
                    "Invalid ZIP archive: uncompressed size exceeds limit (" + MAX_ZIP_UNCOMPRESSED_BYTES + " bytes)"
                );
            }

            byte[] data;
            if (method == METHOD_STORED) {
                if (compSize != uncompSize) {
                    throw new InvalidZipException("Invalid ZIP archive: stored size mismatch for " + name);
                }
                data = new byte[(int) compSize];
                if (compSize > 0) {
                    System.arraycopy(buf, (int) dataStart, data, 0, (int) compSize);
                }
            } else {
                long remainingBudget = MAX_ZIP_UNCOMPRESSED_BYTES - totalUncompressed;
                data = inflateBounded(buf, (int) dataStart, (int) compSize, uncompSize, remainingBudget, name);
            }

            totalUncompressed += data.length;
            if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
                throw new InvalidZipException(
                    "Invalid ZIP archive: uncompressed size exceeds limit (" + MAX_ZIP_UNCOMPRESSED_BYTES + " bytes)"
                );
            }

            CRC32 crc = new CRC32();
            crc.update(data);
            if (crc.getValue() != expectedCrc) {
                throw new InvalidZipException("Invalid ZIP archive: CRC-32 checksum mismatch for " + name);
            }

            if (normalized.isDir) {
                if (data.length != 0) {
                    throw new InvalidZipException("Invalid ZIP archive: directory entry has non-empty data (" + rawName + ")");
                }
                continue;
            }

            if (!seen.add(name)) {
                throw new InvalidZipException("Invalid ZIP archive: duplicate entry " + name);
            }
            entries.add(new ZipEntryData(name, data));
        }

        return entries;
    }

    private static byte[] inflateBounded(
        byte[] buf,
        int offset,
        int compLen,
        long expectedUncompSize,
        long remainingBudget,
        String name
    ) {
        Inflater inflater = new Inflater(true);
        try {
            inflater.setInput(buf, offset, compLen);
            ByteArrayOutputStream out = new ByteArrayOutputStream(
                (int) Math.min(expectedUncompSize, 64 * 1024L)
            );
            byte[] chunk = new byte[16 * 1024];
            long written = 0L;

            while (!inflater.finished()) {
                int n;
                try {
                    n = inflater.inflate(chunk);
                } catch (DataFormatException e) {
                    throw new InvalidZipException("Invalid ZIP archive: failed to decompress " + name, e);
                }

                if (n > 0) {
                    written += n;
                    if (written > remainingBudget) {
                        throw new InvalidZipException(
                            "Invalid ZIP archive: uncompressed size exceeds limit (" + MAX_ZIP_UNCOMPRESSED_BYTES + " bytes)"
                        );
                    }
                    if (written > expectedUncompSize) {
                        throw new InvalidZipException("Invalid ZIP archive: uncompressed size mismatch for " + name);
                    }
                    out.write(chunk, 0, n);
                } else if (inflater.needsDictionary()) {
                    throw new InvalidZipException("Invalid ZIP archive: failed to decompress " + name);
                } else if (inflater.needsInput()) {
                    if (inflater.finished()) {
                        break;
                    }
                    throw new InvalidZipException("Invalid ZIP archive: failed to decompress " + name);
                }
            }

            if (written != expectedUncompSize) {
                throw new InvalidZipException("Invalid ZIP archive: uncompressed size mismatch for " + name);
            }
            return out.toByteArray();
        } finally {
            inflater.end();
        }
    }

    private static int findEocd(byte[] buf) {
        int minPos = Math.max(0, buf.length - 22 - 0xFFFF);
        for (int i = buf.length - 22; i >= minPos; i--) {
            if (readU32(buf, i) == EOCD_SIG) {
                int commentLen = readU16(buf, i + 20);
                if (i + 22 + commentLen == buf.length) {
                    return i;
                }
            }
        }
        return -1;
    }

    private static int readU16(byte[] buf, int off) {
        return (buf[off] & 0xFF) | ((buf[off + 1] & 0xFF) << 8);
    }

    private static long readU32(byte[] buf, int off) {
        return (
            ((long) (buf[off] & 0xFF))
                | (((long) (buf[off + 1] & 0xFF)) << 8)
                | (((long) (buf[off + 2] & 0xFF)) << 16)
                | (((long) (buf[off + 3] & 0xFF)) << 24)
        );
    }

    private static boolean isAsciiLetter(char c) {
        return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
    }

    private static boolean hasInvalidWindowsChars(String seg) {
        for (int i = 0; i < seg.length(); i++) {
            char c = seg.charAt(i);
            if (c <= 0x1F || c == 0x7F) {
                return true;
            }
            if (
                c == '<'
                    || c == '>'
                    || c == ':'
                    || c == '"'
                    || c == '/'
                    || c == '\\'
                    || c == '|'
                    || c == '?'
                    || c == '*'
            ) {
                return true;
            }
        }
        return false;
    }
}
