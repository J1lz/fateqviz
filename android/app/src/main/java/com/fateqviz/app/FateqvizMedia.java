package com.fateqviz.app;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.SecureRandom;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Local card image validation, private storage, orphan cleanup, and same-origin WebView serving.
 * Mirrors src/main/media.ts and src/main/mediaIpc.ts using built-in Android SDK APIs only.
 */
public final class FateqvizMedia {

    public static final String MEDIA_DIR_NAME = "media";
    public static final String ANDROID_MEDIA_PREFIX = "/__fateqviz_media__/";
    public static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;

    private static final Pattern SAFE_MEDIA_FILENAME_RE = Pattern.compile("^[a-zA-Z0-9._-]+$");
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final byte[] PNG_MAGIC = new byte[] {
        (byte) 0x89,
        0x50,
        0x4E,
        0x47,
        0x0D,
        0x0A,
        0x1A,
        0x0A
    };

    public static final class MediaValidationException extends RuntimeException {

        public MediaValidationException(String message) {
            super(message);
        }
    }

    public static final class DetectedImage {

        public final String ext;
        public final String mime;

        public DetectedImage(String ext, String mime) {
            this.ext = ext;
            this.mime = mime;
        }
    }

    private FateqvizMedia() {}

    public static boolean isValidMediaFilename(String filename) {
        if (filename == null || filename.isEmpty() || filename.length() > 200) {
            return false;
        }
        if (
            filename.contains("..")
                || filename.startsWith(".")
                || filename.endsWith(".")
                || filename.contains("/")
                || filename.contains("\\")
        ) {
            return false;
        }
        if (!SAFE_MEDIA_FILENAME_RE.matcher(filename).matches()) {
            return false;
        }
        return normalizeExtensionFromName(filename) != null;
    }

    public static String mimeForMediaFilename(String filename) {
        if (!isValidMediaFilename(filename)) {
            return null;
        }
        String ext = normalizeExtensionFromName(filename);
        if ("png".equals(ext)) return "image/png";
        if ("jpg".equals(ext)) return "image/jpeg";
        if ("webp".equals(ext)) return "image/webp";
        if ("gif".equals(ext)) return "image/gif";
        return null;
    }

    public static DetectedImage detectImageType(byte[] data) {
        if (data == null || data.length == 0) {
            return null;
        }

        if (data.length >= 8 && matchesPrefix(data, PNG_MAGIC)) {
            return new DetectedImage("png", "image/png");
        }
        if (
            data.length >= 4
                && (data[0] & 0xFF) == 0xFF
                && (data[1] & 0xFF) == 0xD8
                && (data[2] & 0xFF) == 0xFF
        ) {
            return new DetectedImage("jpg", "image/jpeg");
        }
        if (data.length >= 6) {
            String hdr = new String(data, 0, 6, StandardCharsets.US_ASCII);
            if ("GIF87a".equals(hdr) || "GIF89a".equals(hdr)) {
                return new DetectedImage("gif", "image/gif");
            }
        }
        if (data.length >= 12) {
            String riff = new String(data, 0, 4, StandardCharsets.US_ASCII);
            String webp = new String(data, 8, 4, StandardCharsets.US_ASCII);
            if ("RIFF".equals(riff) && "WEBP".equals(webp)) {
                return new DetectedImage("webp", "image/webp");
            }
        }
        return null;
    }

    public static String copyUriToMediaDir(Context context, Uri uri) throws IOException {
        if (uri == null) {
            throw new MediaValidationException("Selected image file was not found");
        }
        ContentResolver resolver = context.getContentResolver();
        String expectedExt = inspectOptionalDisplayNameExtension(resolver, uri);

        byte[] bytes;
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) {
                throw new MediaValidationException("Selected image file was not found");
            }
            bytes = readBounded(in, MAX_IMAGE_BYTES);
        }

        if (bytes.length == 0) {
            throw new MediaValidationException("Image file is empty");
        }
        DetectedImage detected = detectImageType(bytes);
        if (detected == null) {
            throw new MediaValidationException("File is not a valid PNG, JPEG, WebP, or GIF image");
        }
        if (expectedExt != null && !expectedExt.equals(detected.ext)) {
            throw new MediaValidationException("Image file content does not match its extension");
        }

        File mediaDir = new File(context.getFilesDir(), MEDIA_DIR_NAME);
        if (!mediaDir.exists() && !mediaDir.mkdirs()) {
            throw new IOException("Could not create media directory");
        }

        String filename = generateMediaFilename(detected.ext);
        File target = resolveMediaFile(context, filename);
        if (target == null) {
            throw new MediaValidationException("Could not resolve safe media filename");
        }

        try (FileOutputStream out = new FileOutputStream(target)) {
            out.write(bytes);
            out.getFD().sync();
        }
        return filename;
    }

    public static File resolveMediaFile(Context context, String filename) {
        if (!isValidMediaFilename(filename)) {
            return null;
        }
        try {
            File mediaDir = new File(context.getFilesDir(), MEDIA_DIR_NAME);
            File canonicalDir = mediaDir.getCanonicalFile();
            File target = new File(mediaDir, filename);
            if (Files.isSymbolicLink(target.toPath())) {
                return null;
            }
            File canonicalTarget = target.getCanonicalFile();
            File parent = canonicalTarget.getParentFile();
            if (parent == null || !parent.equals(canonicalDir)) {
                return null;
            }
            if (!canonicalTarget.getName().equals(filename)) {
                return null;
            }
            return canonicalTarget;
        } catch (IOException e) {
            return null;
        }
    }

    public static void deleteMediaFileIfExists(Context context, String filename) {
        File target = resolveMediaFile(context, filename);
        if (target == null || !target.exists()) {
            return;
        }
        try {
            if (!target.isFile() || Files.isSymbolicLink(target.toPath())) {
                return;
            }
            //noinspection ResultOfMethodCallIgnored
            target.delete();
        } catch (Exception ignored) {
            // Ignore rollback or cleanup race.
        }
    }

    public static void cleanupOrphanMedia(FateqvizDb db, Context context, Collection<String> paths) {
        if (paths == null || paths.isEmpty()) {
            return;
        }
        Set<String> seen = new HashSet<>();
        for (String raw : paths) {
            if (raw == null || raw.isEmpty() || !seen.add(raw)) {
                continue;
            }
            if (db.countCardsByImagePath(raw) > 0L) {
                continue;
            }
            deleteMediaFileIfExists(context, raw);
        }
    }

    public static WebResourceResponse serveMediaRequest(Context context, Uri uri) {
        if (uri == null) {
            return notFoundResponse();
        }
        String encodedPath = uri.getEncodedPath();
        if (encodedPath == null || !encodedPath.startsWith(ANDROID_MEDIA_PREFIX)) {
            return notFoundResponse();
        }
        String rawSegment = encodedPath.substring(ANDROID_MEDIA_PREFIX.length());
        if (rawSegment.isEmpty() || rawSegment.contains("/") || rawSegment.contains("\\")) {
            return notFoundResponse();
        }

        String filename = Uri.decode(rawSegment);
        if (filename == null || filename.contains("/") || filename.contains("\\") || !isValidMediaFilename(filename)) {
            return notFoundResponse();
        }

        String mime = mimeForMediaFilename(filename);
        File file = resolveMediaFile(context, filename);
        if (mime == null || file == null || !file.exists() || !file.isFile() || Files.isSymbolicLink(file.toPath())) {
            return notFoundResponse();
        }

        try {
            FileInputStream stream = new FileInputStream(file);
            return new WebResourceResponse(mime, null, 200, "OK", securityHeaders(), stream);
        } catch (IOException e) {
            return notFoundResponse();
        }
    }

    private static Map<String, String> securityHeaders() {
        Map<String, String> headers = new HashMap<>();
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Cache-Control", "no-store");
        return headers;
    }

    private static WebResourceResponse notFoundResponse() {
        return new WebResourceResponse(
            "text/plain",
            "utf-8",
            404,
            "Not Found",
            securityHeaders(),
            new ByteArrayInputStream(new byte[0])
        );
    }

    private static String inspectOptionalDisplayNameExtension(ContentResolver resolver, Uri uri) {
        String displayName = null;
        try (Cursor c = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) {
                displayName = c.getString(0);
            }
        } catch (Exception ignored) {
            // Content provider may not expose DISPLAY_NAME; fall back to magic bytes.
        }
        if (displayName == null) {
            return null;
        }
        String trimmed = displayName.trim();
        int slash = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
        String base = slash >= 0 ? trimmed.substring(slash + 1) : trimmed;
        int dot = base.lastIndexOf('.');
        if (dot <= 0 || dot == base.length() - 1) {
            return null;
        }
        String ext = normalizeExtensionFromName(base);
        if (ext == null) {
            throw new MediaValidationException("Unsupported image format (allowed: PNG, JPEG, WebP, GIF)");
        }
        return ext;
    }

    private static String normalizeExtensionFromName(String name) {
        int dot = name.lastIndexOf('.');
        if (dot < 0 || dot == name.length() - 1) {
            return null;
        }
        String raw = name.substring(dot + 1).toLowerCase(Locale.US);
        if ("png".equals(raw)) return "png";
        if ("jpg".equals(raw) || "jpeg".equals(raw)) return "jpg";
        if ("webp".equals(raw)) return "webp";
        if ("gif".equals(raw)) return "gif";
        return null;
    }

    private static byte[] readBounded(InputStream in, int maxBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16 * 1024];
        int total = 0;
        int read;
        while ((read = in.read(buf)) != -1) {
            total += read;
            if (total > maxBytes) {
                throw new MediaValidationException("Image file is too large (maximum 5 MB)");
            }
            out.write(buf, 0, read);
        }
        return out.toByteArray();
    }

    private static boolean matchesPrefix(byte[] data, byte[] prefix) {
        if (data.length < prefix.length) {
            return false;
        }
        for (int i = 0; i < prefix.length; i++) {
            if (data[i] != prefix[i]) {
                return false;
            }
        }
        return true;
    }

    private static String generateMediaFilename(String canonicalExt) {
        byte[] bytes = new byte[12];
        SECURE_RANDOM.nextBytes(bytes);
        StringBuilder sb = new StringBuilder(4 + 24 + 1 + canonicalExt.length());
        sb.append("img-");
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        sb.append('.').append(canonicalExt);
        return sb.toString();
    }
}
