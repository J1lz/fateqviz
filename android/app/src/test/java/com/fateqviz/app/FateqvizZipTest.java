package com.fateqviz.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.zip.CRC32;
import java.util.zip.Deflater;
import org.junit.Test;

public class FateqvizZipTest {

    @Test
    public void roundTripsUtf8FilenamesBinaryPngEmptyFileAndCompressibleText() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 200; i++) {
            sb.append("Fateqviz flashcard line ").append(i).append('\n');
        }
        byte[] compressible = sb.toString().getBytes(StandardCharsets.UTF_8);
        byte[] png = new byte[] {
            (byte) 0x89,
            0x50,
            0x4E,
            0x47,
            0x0D,
            0x0A,
            0x1A,
            0x0A,
            0x00,
            (byte) 0xFF,
            0x7F,
            0x42
        };
        byte[] empty = new byte[0];

        List<FateqvizZip.ZipEntryData> input = Arrays.asList(
            new FateqvizZip.ZipEntryData("data.json", compressible),
            new FateqvizZip.ZipEntryData("media/картинка-1.png", png),
            new FateqvizZip.ZipEntryData("media/nested/empty.bin", empty)
        );

        byte[] zip = FateqvizZip.createZip(input, 1_700_000_000_000L);
        assertTrue("Deflated zip should be smaller than raw payload", zip.length < compressible.length);

        List<FateqvizZip.ZipEntryData> out = FateqvizZip.readZip(zip);
        assertEquals(3, out.size());
        assertEquals("data.json", out.get(0).name);
        assertArrayEquals(compressible, out.get(0).data);
        assertEquals("media/картинка-1.png", out.get(1).name);
        assertArrayEquals(png, out.get(1).data);
        assertEquals("media/nested/empty.bin", out.get(2).name);
        assertEquals(0, out.get(2).data.length);
    }

    @Test
    public void rejectsCrc32CorruptionAndTruncatedArchives() {
        byte[] zip = FateqvizZip.createZip(
            Collections.singletonList(
                new FateqvizZip.ZipEntryData("data.json", "{\"hello\":\"world\"}".getBytes(StandardCharsets.UTF_8))
            )
        );

        expectInvalidZip(() -> FateqvizZip.readZip(Arrays.copyOf(zip, 10)), "truncated");
        expectInvalidZip(() -> FateqvizZip.readZip(Arrays.copyOf(zip, zip.length - 5)), "missing end of central");

        // Corrupt expected CRC-32 in the central directory header.
        byte[] corrupted = Arrays.copyOf(zip, zip.length);
        int cdSigPos = findSignature(corrupted, 0x02014B50);
        assertTrue(cdSigPos >= 0);
        corrupted[cdSigPos + 16] ^= 0x01;
        expectInvalidZip(() -> FateqvizZip.readZip(corrupted), "CRC-32");
    }

    @Test
    public void rejectsPathTraversalDriveLettersColonsNullBytesAndReservedWindowsNames() {
        String[] badPaths = new String[] {
            "",
            "../evil.txt",
            "..\\evil.txt",
            "media/../evil.txt",
            "media/./file.png",
            "/etc/passwd",
            "\\win.ini",
            "C:/evil.txt",
            "C:\\evil.txt",
            "a\0b.txt",
            "media/foo:bar.png",
            "media/bad*.png",
            "media/trailing-dot.",
            "media/trailing-space ",
            "media/CON.png",
            "media/nul",
            "media/COM1.txt",
            "media/lpt9.png"
        };

        for (String bad : badPaths) {
            expectInvalidZip(
                () -> FateqvizZip.createZip(
                    Collections.singletonList(new FateqvizZip.ZipEntryData(bad, new byte[] { 1 }))
                ),
                "Invalid ZIP archive:"
            );
        }

        // Tamper entry name inside a valid zip buffer to verify readZip also rejects traversal.
        byte[] zip = FateqvizZip.createZip(
            Collections.singletonList(
                new FateqvizZip.ZipEntryData("aaaa/bb.txt", "hello".getBytes(StandardCharsets.UTF_8))
            )
        );
        byte[] tampered = Arrays.copyOf(zip, zip.length);
        byte[] from = "aaaa/bb.txt".getBytes(StandardCharsets.UTF_8);
        byte[] to = "../evil.txt".getBytes(StandardCharsets.UTF_8);
        int replaced = replaceAllBytes(tampered, from, to);
        assertEquals(2, replaced);
        expectInvalidZip(() -> FateqvizZip.readZip(tampered), "illegal path segment");
    }

    @Test
    public void rejectsDuplicateEntriesOnWriteAndRead() {
        expectInvalidZip(
            () -> FateqvizZip.createZip(
                Arrays.asList(
                    new FateqvizZip.ZipEntryData("data.json", new byte[] { 1 }),
                    new FateqvizZip.ZipEntryData("data.json", new byte[] { 2 })
                )
            ),
            "duplicate entry"
        );

        byte[] zip = FateqvizZip.createZip(
            Arrays.asList(
                new FateqvizZip.ZipEntryData("media/aa.bin", new byte[] { 1 }),
                new FateqvizZip.ZipEntryData("media/bb.bin", new byte[] { 2 })
            )
        );
        byte[] tampered = Arrays.copyOf(zip, zip.length);
        replaceAllBytes(
            tampered,
            "media/bb.bin".getBytes(StandardCharsets.UTF_8),
            "media/aa.bin".getBytes(StandardCharsets.UTF_8)
        );
        expectInvalidZip(() -> FateqvizZip.readZip(tampered), "duplicate entry");
    }

    @Test
    public void rejectsZipBombExceeding50MbDuringInflation() {
        // Compress 51 MB of zeros into a tiny ~52 KB deflate stream, but lie about uncompSize = 1024 in headers.
        int bombSize = 51 * 1024 * 1024;
        byte[] rawDeflated = deflateRepeatedZeros(bombSize);
        assertTrue("Compressed stream should be small", rawDeflated.length < 256 * 1024);

        byte[] bombZip = buildRawSingleEntryZip("data.json", 0, 8, 0L, rawDeflated, 1024L, 0, 1);
        expectInvalidZip(() -> FateqvizZip.readZip(bombZip), "uncompressed size");

        // Also test honest > 50 MB uncompSize rejected immediately before allocation.
        byte[] declaredTooBig = buildRawSingleEntryZip("data.json", 0, 8, 0L, rawDeflated, bombSize, 0, 1);
        expectInvalidZip(() -> FateqvizZip.readZip(declaredTooBig), "uncompressed size exceeds limit");
    }

    @Test
    public void rejectsEncryptedFlagAndZip64Archives() {
        byte[] payload = "secret".getBytes(StandardCharsets.UTF_8);
        CRC32 crc = new CRC32();
        crc.update(payload);

        byte[] encrypted = buildRawSingleEntryZip("data.json", 0x0001, 0, crc.getValue(), payload, payload.length, 0, 1);
        expectInvalidZip(() -> FateqvizZip.readZip(encrypted), "encrypted entries are not supported");

        // ZIP64 sentinel (totalEntries = 0xFFFF) in EOCD.
        byte[] zip64 = buildRawSingleEntryZip("data.json", 0, 0, crc.getValue(), payload, payload.length, 0, 0xFFFF);
        expectInvalidZip(() -> FateqvizZip.readZip(zip64), "ZIP64 archives are not supported");
    }

    private static void expectInvalidZip(Runnable action, String expectedSubstring) {
        try {
            action.run();
            fail("Expected InvalidZipException containing: " + expectedSubstring);
        } catch (FateqvizZip.InvalidZipException e) {
            String msg = e.getMessage() != null ? e.getMessage() : "";
            assertTrue("Error must start with 'Invalid ZIP archive:', got: " + msg, msg.startsWith("Invalid ZIP archive:"));
            assertTrue("Expected '" + expectedSubstring + "' in '" + msg + "'", msg.contains(expectedSubstring));
        }
    }

    private static byte[] deflateRepeatedZeros(int totalBytes) {
        Deflater deflater = new Deflater(Deflater.BEST_COMPRESSION, true);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] zeros = new byte[64 * 1024];
            byte[] comp = new byte[16 * 1024];
            int remaining = totalBytes;
            while (remaining > 0) {
                int chunk = Math.min(remaining, zeros.length);
                deflater.setInput(zeros, 0, chunk);
                remaining -= chunk;
                while (!deflater.needsInput()) {
                    int n = deflater.deflate(comp);
                    if (n > 0) out.write(comp, 0, n);
                }
            }
            deflater.finish();
            while (!deflater.finished()) {
                int n = deflater.deflate(comp);
                if (n > 0) out.write(comp, 0, n);
            }
            return out.toByteArray();
        } finally {
            deflater.end();
        }
    }

    private static byte[] buildRawSingleEntryZip(
        String name,
        int flags,
        int method,
        long crc,
        byte[] compData,
        long uncompSize,
        int diskNum,
        int eocdTotalEntries
    ) {
        byte[] nameBytes = name.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        // Local file header (30 bytes + name + compData)
        writeU32(out, 0x04034B50L);
        writeU16(out, 20);
        writeU16(out, flags);
        writeU16(out, method);
        writeU16(out, 0);
        writeU16(out, 0);
        writeU32(out, crc);
        writeU32(out, compData.length);
        writeU32(out, uncompSize);
        writeU16(out, nameBytes.length);
        writeU16(out, 0);
        out.write(nameBytes, 0, nameBytes.length);
        out.write(compData, 0, compData.length);

        int cdOffset = out.size();
        // Central directory header (46 bytes + name)
        writeU32(out, 0x02014B50L);
        writeU16(out, 20);
        writeU16(out, 20);
        writeU16(out, flags);
        writeU16(out, method);
        writeU16(out, 0);
        writeU16(out, 0);
        writeU32(out, crc);
        writeU32(out, compData.length);
        writeU32(out, uncompSize);
        writeU16(out, nameBytes.length);
        writeU16(out, 0);
        writeU16(out, 0);
        writeU16(out, 0);
        writeU16(out, 0);
        writeU32(out, 0);
        writeU32(out, 0);
        out.write(nameBytes, 0, nameBytes.length);

        int cdSize = out.size() - cdOffset;
        // EOCD (22 bytes)
        writeU32(out, 0x06054B50L);
        writeU16(out, diskNum);
        writeU16(out, diskNum);
        writeU16(out, eocdTotalEntries);
        writeU16(out, eocdTotalEntries);
        writeU32(out, cdSize);
        writeU32(out, cdOffset);
        writeU16(out, 0);

        return out.toByteArray();
    }

    private static void writeU16(ByteArrayOutputStream out, int v) {
        out.write(v & 0xFF);
        out.write((v >> 8) & 0xFF);
    }

    private static void writeU32(ByteArrayOutputStream out, long v) {
        out.write((int) (v & 0xFF));
        out.write((int) ((v >> 8) & 0xFF));
        out.write((int) ((v >> 16) & 0xFF));
        out.write((int) ((v >> 24) & 0xFF));
    }

    private static int findSignature(byte[] buf, int sig) {
        for (int i = 0; i <= buf.length - 4; i++) {
            int val =
                (buf[i] & 0xFF)
                    | ((buf[i + 1] & 0xFF) << 8)
                    | ((buf[i + 2] & 0xFF) << 16)
                    | ((buf[i + 3] & 0xFF) << 24);
            if (val == sig) {
                return i;
            }
        }
        return -1;
    }

    private static int replaceAllBytes(byte[] buf, byte[] from, byte[] to) {
        int count = 0;
        for (int i = 0; i <= buf.length - from.length; i++) {
            boolean match = true;
            for (int j = 0; j < from.length; j++) {
                if (buf[i + j] != from[j]) {
                    match = false;
                    break;
                }
            }
            if (match) {
                System.arraycopy(to, 0, buf, i, to.length);
                count++;
                i += from.length - 1;
            }
        }
        return count;
    }
}
