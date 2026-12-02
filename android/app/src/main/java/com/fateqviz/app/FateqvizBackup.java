package com.fateqviz.app;

import android.content.Context;
import android.content.pm.PackageInfo;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

/**
 * Full .zip backup export, inspection, validation, pending restore tokens, and atomic restore.
 * Mirrors src/main/backup.ts and docs/FORMAT.md ("fateqviz-backup" v1).
 */
public final class FateqvizBackup {

    public static final int MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024;
    public static final int MAX_PENDING_RESTORES = 8;
    public static final Pattern TOKEN_RE = Pattern.compile("^[a-f0-9]{48}$");

    private static final int LIMIT_FOLDER_NAME = 100;
    private static final int LIMIT_TITLE = 200;
    private static final int LIMIT_DESCRIPTION = 2000;
    private static final int LIMIT_TEXT = 5000;
    private static final int MAX_SHORT_TEXT = 200;
    private static final int MAX_MEDIA_PATH = 500;
    private static final int MAX_SETTING_VALUE = 10_000;
    private static final long MAX_SAFE_INTEGER = 9_007_199_254_740_991L;

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    public static final class BackupValidationException extends RuntimeException {

        public BackupValidationException(String message) {
            super(message);
        }
    }

    public static final class FolderRow {

        public final long id;
        public final String name;
        public final long createdAt;

        public FolderRow(long id, String name, long createdAt) {
            this.id = id;
            this.name = name;
            this.createdAt = createdAt;
        }
    }

    public static final class SetRow {

        public final long id;
        public final Long folderId;
        public final String title;
        public final String description;
        public final long createdAt;
        public final long updatedAt;

        public SetRow(long id, Long folderId, String title, String description, long createdAt, long updatedAt) {
            this.id = id;
            this.folderId = folderId;
            this.title = title;
            this.description = description;
            this.createdAt = createdAt;
            this.updatedAt = updatedAt;
        }
    }

    public static final class CardRow {

        public final long id;
        public final long setId;
        public final long position;
        public final String term;
        public final String definition;
        public final String imagePath;
        public final int starred;

        public CardRow(long id, long setId, long position, String term, String definition, String imagePath, int starred) {
            this.id = id;
            this.setId = setId;
            this.position = position;
            this.term = term;
            this.definition = definition;
            this.imagePath = imagePath;
            this.starred = starred;
        }
    }

    public static final class CardStateRow {

        public final long cardId;
        public final long due;
        public final double stability;
        public final double difficulty;
        public final long reps;
        public final long lapses;
        public final long state;
        public final Long lastReview;

        public CardStateRow(
            long cardId,
            long due,
            double stability,
            double difficulty,
            long reps,
            long lapses,
            long state,
            Long lastReview
        ) {
            this.cardId = cardId;
            this.due = due;
            this.stability = stability;
            this.difficulty = difficulty;
            this.reps = reps;
            this.lapses = lapses;
            this.state = state;
            this.lastReview = lastReview;
        }
    }

    public static final class ReviewLogRow {

        public final long id;
        public final long cardId;
        public final String mode;
        public final Long rating;
        public final int correct;
        public final long reviewedAt;

        public ReviewLogRow(long id, long cardId, String mode, Long rating, int correct, long reviewedAt) {
            this.id = id;
            this.cardId = cardId;
            this.mode = mode;
            this.rating = rating;
            this.correct = correct;
            this.reviewedAt = reviewedAt;
        }
    }

    public static final class SessionRow {

        public final long id;
        public final long setId;
        public final String mode;
        public final long startedAt;
        public final Long finishedAt;
        public final Double score;

        public SessionRow(long id, long setId, String mode, long startedAt, Long finishedAt, Double score) {
            this.id = id;
            this.setId = setId;
            this.mode = mode;
            this.startedAt = startedAt;
            this.finishedAt = finishedAt;
            this.score = score;
        }
    }

    public static final class SettingRow {

        public final String key;
        public final String value;

        public SettingRow(String key, String value) {
            this.key = key;
            this.value = value;
        }
    }

    public static final class ValidatedBackupData {

        public final int schemaVersion;
        public final String appVersion;
        public final String exportedAt;
        public final List<FolderRow> folders;
        public final List<SetRow> sets;
        public final List<CardRow> cards;
        public final List<CardStateRow> cardStates;
        public final List<ReviewLogRow> reviewLogs;
        public final List<SessionRow> sessions;
        public final List<SettingRow> settings;

        public ValidatedBackupData(
            int schemaVersion,
            String appVersion,
            String exportedAt,
            List<FolderRow> folders,
            List<SetRow> sets,
            List<CardRow> cards,
            List<CardStateRow> cardStates,
            List<ReviewLogRow> reviewLogs,
            List<SessionRow> sessions,
            List<SettingRow> settings
        ) {
            this.schemaVersion = schemaVersion;
            this.appVersion = appVersion;
            this.exportedAt = exportedAt;
            this.folders = folders;
            this.sets = sets;
            this.cards = cards;
            this.cardStates = cardStates;
            this.reviewLogs = reviewLogs;
            this.sessions = sessions;
            this.settings = settings;
        }
    }

    public static final class MediaEntry {

        public final String relPath;
        public final byte[] data;

        public MediaEntry(String relPath, byte[] data) {
            this.relPath = relPath;
            this.data = data;
        }
    }

    public static final class BackupCounts {

        public final int folders;
        public final int sets;
        public final int cards;
        public final int mediaFiles;

        public BackupCounts(int folders, int sets, int cards, int mediaFiles) {
            this.folders = folders;
            this.sets = sets;
            this.cards = cards;
            this.mediaFiles = mediaFiles;
        }
    }

    public static final class BackupSummaryData {

        public final int folders;
        public final int sets;
        public final int cards;
        public final int mediaFiles;
        public final String exportedAt;
        public final int schemaVersion;

        public BackupSummaryData(int folders, int sets, int cards, int mediaFiles, String exportedAt, int schemaVersion) {
            this.folders = folders;
            this.sets = sets;
            this.cards = cards;
            this.mediaFiles = mediaFiles;
            this.exportedAt = exportedAt;
            this.schemaVersion = schemaVersion;
        }
    }

    public static final class InspectedBackup {

        public final ValidatedBackupData data;
        public final List<MediaEntry> mediaEntries;
        public final BackupSummaryData summary;

        public InspectedBackup(ValidatedBackupData data, List<MediaEntry> mediaEntries, BackupSummaryData summary) {
            this.data = data;
            this.mediaEntries = mediaEntries;
            this.summary = summary;
        }
    }

    public static final class CreateBackupPackageResult {

        public final byte[] zipBytes;
        public final BackupCounts summary;

        public CreateBackupPackageResult(byte[] zipBytes, BackupCounts summary) {
            this.zipBytes = zipBytes;
            this.summary = summary;
        }
    }

    /**
     * Thread-safe bounded store of pending restore backup files in cacheDir keyed by 48-hex tokens.
     */
    public static final class PendingRestoreStore {

        private final LinkedHashMap<String, File> pending = new LinkedHashMap<>();

        public synchronized String store(File cacheDir, byte[] zipBytes) throws IOException {
            while (pending.size() >= MAX_PENDING_RESTORES) {
                Iterator<Map.Entry<String, File>> it = pending.entrySet().iterator();
                if (!it.hasNext()) {
                    break;
                }
                Map.Entry<String, File> oldest = it.next();
                it.remove();
                deleteQuietly(oldest.getValue());
            }
            if (!cacheDir.exists() && !cacheDir.mkdirs()) {
                throw new IOException("Could not create cache directory");
            }
            String token = randomHex(24);
            File temp = new File(cacheDir, "fateqviz-pending-" + token + ".zip");
            try (FileOutputStream out = new FileOutputStream(temp)) {
                out.write(zipBytes);
                out.getFD().sync();
            }
            pending.put(token, temp);
            return token;
        }

        public synchronized File consume(String token) {
            if (token == null) {
                return null;
            }
            return pending.remove(token);
        }

        public synchronized void cancel(String token) {
            if (token == null) {
                return;
            }
            File f = pending.remove(token);
            deleteQuietly(f);
        }

        public synchronized void clearAll() {
            for (File f : pending.values()) {
                deleteQuietly(f);
            }
            pending.clear();
        }
    }

    private FateqvizBackup() {}

    public static String defaultBackupFileName() {
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        return "fateqviz-backup-" + fmt.format(new Date()) + ".zip";
    }

    public static String formatIsoUtcNow() {
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        return fmt.format(new Date());
    }

    public static String resolveAppVersion(Context context) {
        try {
            PackageInfo pi = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            if (pi != null && pi.versionName != null && !pi.versionName.trim().isEmpty()) {
                return pi.versionName.trim();
            }
        } catch (Exception ignored) {
            // Fall back to default app version.
        }
        return "1.0.0";
    }

    public static byte[] readBoundedZip(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16 * 1024];
        int total = 0;
        int read;
        while ((read = in.read(buf)) != -1) {
            total += read;
            if (total > MAX_BACKUP_FILE_BYTES) {
                throw new BackupValidationException("Backup file is too large (maximum 50 MB)");
            }
            out.write(buf, 0, read);
        }
        return out.toByteArray();
    }

    public static byte[] readFileBounded(File file) throws IOException {
        if (file == null || !file.isFile()) {
            throw new BackupValidationException("Restore session expired or invalid");
        }
        if (file.length() > MAX_BACKUP_FILE_BYTES) {
            throw new BackupValidationException("Backup file is too large (maximum 50 MB)");
        }
        try (FileInputStream in = new FileInputStream(file)) {
            return readBoundedZip(in);
        }
    }

    public static CreateBackupPackageResult createBackupPackage(FateqvizDb db, Context context)
        throws IOException, JSONException {
        JSONObject tables = db.exportAllTables();
        JSONObject root = new JSONObject();
        root.put("format", "fateqviz-backup");
        root.put("formatVersion", 1);
        root.put("schemaVersion", db.getSchemaVersion());
        root.put("appVersion", resolveAppVersion(context));
        root.put("exportedAt", formatIsoUtcNow());
        root.put("data", tables);

        byte[] dataJsonBytes = (root.toString(2) + "\n").getBytes(StandardCharsets.UTF_8);
        List<FateqvizZip.ZipEntryData> entries = new ArrayList<>();
        entries.add(new FateqvizZip.ZipEntryData("data.json", dataJsonBytes));

        List<FateqvizZip.ZipEntryData> mediaEntries = collectMediaEntries(context.getFilesDir());
        entries.addAll(mediaEntries);

        byte[] zipBytes = FateqvizZip.createZip(entries);
        BackupCounts counts = new BackupCounts(
            tables.getJSONArray("folders").length(),
            tables.getJSONArray("sets").length(),
            tables.getJSONArray("cards").length(),
            mediaEntries.size()
        );
        return new CreateBackupPackageResult(zipBytes, counts);
    }

    public static InspectedBackup inspectBackupZip(byte[] zipBytes, int maxSchemaVersion) {
        List<FateqvizZip.ZipEntryData> entries = FateqvizZip.readZip(zipBytes);
        FateqvizZip.ZipEntryData dataJsonEntry = null;
        List<MediaEntry> mediaEntries = new ArrayList<>();

        for (FateqvizZip.ZipEntryData entry : entries) {
            if ("data.json".equals(entry.name)) {
                dataJsonEntry = entry;
                continue;
            }
            if (!entry.name.startsWith("media/")) {
                throw new BackupValidationException("Unexpected entry in backup archive: " + entry.name);
            }
            String relPath = validateSafeRelPath(entry.name.substring("media/".length()), "media entry " + entry.name);
            mediaEntries.add(new MediaEntry(relPath, entry.data));
        }

        if (dataJsonEntry == null) {
            throw new BackupValidationException("Backup archive is missing data.json");
        }

        String rawText = new String(dataJsonEntry.data, StandardCharsets.UTF_8);
        String cleanText = rawText.startsWith("\uFEFF") ? rawText.substring(1) : rawText;

        Object parsed;
        try {
            JSONTokener tokener = new JSONTokener(cleanText);
            parsed = tokener.nextValue();
            if (tokener.nextClean() != 0) {
                throw new BackupValidationException("Backup data.json contains invalid JSON");
            }
        } catch (BackupValidationException e) {
            throw e;
        } catch (JSONException e) {
            throw new BackupValidationException("Backup data.json contains invalid JSON");
        }

        ValidatedBackupData data = validateBackupData(parsed, maxSchemaVersion);
        BackupSummaryData summary = new BackupSummaryData(
            data.folders.size(),
            data.sets.size(),
            data.cards.size(),
            mediaEntries.size(),
            data.exportedAt,
            data.schemaVersion
        );
        return new InspectedBackup(data, mediaEntries, summary);
    }

    public static BackupCounts restoreBackupZip(FateqvizDb db, Context context, byte[] zipBytes) throws IOException {
        InspectedBackup inspected = inspectBackupZip(zipBytes, FateqvizDb.SCHEMA_VERSION);
        File filesDir = context.getFilesDir();

        // 1. WAL checkpoint and pre-restore safety copy in filesDir/backups/.
        db.createPreRestoreBackup(filesDir);

        // 2. Atomic SQLite transaction with foreign_keys = ON.
        db.restoreAllTables(inspected.data);

        // 3. Staged media swap only after DB commit succeeds.
        restoreMediaDir(filesDir, inspected.mediaEntries);

        return new BackupCounts(
            inspected.data.folders.size(),
            inspected.data.sets.size(),
            inspected.data.cards.size(),
            inspected.mediaEntries.size()
        );
    }

    private static List<FateqvizZip.ZipEntryData> collectMediaEntries(File filesDir) throws IOException {
        File mediaRoot = new File(filesDir, FateqvizMedia.MEDIA_DIR_NAME);
        if (!mediaRoot.exists() || !mediaRoot.isDirectory() || Files.isSymbolicLink(mediaRoot.toPath())) {
            return Collections.emptyList();
        }
        List<String> relPaths = new ArrayList<>();
        walkMediaDir(mediaRoot, "", relPaths);
        Collections.sort(relPaths);

        List<FateqvizZip.ZipEntryData> out = new ArrayList<>(relPaths.size());
        for (String rel : relPaths) {
            File f = resolveRelSegments(mediaRoot, rel);
            byte[] data = readAllBytes(f);
            out.add(new FateqvizZip.ZipEntryData("media/" + rel, data));
        }
        return out;
    }

    private static void walkMediaDir(File dir, String prefix, List<String> out) {
        String[] names = dir.list();
        if (names == null) {
            return;
        }
        List<String> sorted = new ArrayList<>();
        Collections.addAll(sorted, names);
        Collections.sort(sorted);
        for (String name : sorted) {
            File child = new File(dir, name);
            if (Files.isSymbolicLink(child.toPath())) {
                continue;
            }
            String rel = prefix.isEmpty() ? name : prefix + "/" + name;
            if (child.isDirectory()) {
                walkMediaDir(child, rel, out);
            } else if (child.isFile()) {
                out.add(rel);
            }
        }
    }

    private static void restoreMediaDir(File filesDir, List<MediaEntry> mediaEntries) throws IOException {
        File mediaDir = new File(filesDir, FateqvizMedia.MEDIA_DIR_NAME);
        String suffix = randomHex(6);
        File stageDir = new File(filesDir, ".media-stage-" + suffix);
        File oldDir = new File(filesDir, ".media-old-" + suffix);

        if (mediaEntries.isEmpty()) {
            if (mediaDir.exists()) {
                if (mediaDir.renameTo(oldDir)) {
                    deleteRecursive(oldDir);
                } else {
                    deleteRecursive(mediaDir);
                }
            }
            return;
        }

        if (!stageDir.mkdirs()) {
            throw new IOException("Failed to create media staging directory");
        }

        try {
            File canonicalStage = stageDir.getCanonicalFile();
            for (MediaEntry entry : mediaEntries) {
                File dest = resolveRelSegments(stageDir, entry.relPath);
                File canonicalDest = dest.getCanonicalFile();
                if (!isInsideDir(canonicalStage, canonicalDest)) {
                    throw new BackupValidationException("Unsafe media target path: " + entry.relPath);
                }
                File parent = canonicalDest.getParentFile();
                if (parent != null && !parent.exists() && !parent.mkdirs()) {
                    throw new IOException("Failed to create media subdirectory");
                }
                try (FileOutputStream out = new FileOutputStream(canonicalDest)) {
                    out.write(entry.data);
                    out.getFD().sync();
                }
            }

            boolean hadOld = mediaDir.exists();
            if (hadOld && !mediaDir.renameTo(oldDir)) {
                throw new IOException("Failed to move previous media directory");
            }
            if (!stageDir.renameTo(mediaDir)) {
                if (hadOld && oldDir.exists() && !mediaDir.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    oldDir.renameTo(mediaDir);
                }
                throw new IOException("Failed to swap restored media directory");
            }
            if (hadOld) {
                deleteRecursive(oldDir);
            }
        } catch (IOException | RuntimeException e) {
            if (stageDir.exists()) {
                deleteRecursive(stageDir);
            }
            throw e;
        }
    }

    private static ValidatedBackupData validateBackupData(Object raw, int maxSchemaVersion) {
        JSONObject root = asObj(raw, "Backup data");
        Object fmt = root.opt("format");
        if (!"fateqviz-backup".equals(fmt)) {
            throw new BackupValidationException("Invalid backup format (expected fateqviz-backup)");
        }
        Object fmtVer = root.opt("formatVersion");
        if (!isExactLong(fmtVer) || toLong(fmtVer) != 1L) {
            throw new BackupValidationException("Unsupported backup formatVersion");
        }
        long schemaVersionLong = asPosLong(root.opt("schemaVersion"), "schemaVersion");
        if (schemaVersionLong > maxSchemaVersion) {
            throw new BackupValidationException(
                "Backup schemaVersion " + schemaVersionLong + " is newer than this app supports (" + maxSchemaVersion + ")"
            );
        }
        String appVersion = asString(root.opt("appVersion"), MAX_SHORT_TEXT, "appVersion", false);
        String exportedAt = asString(root.opt("exportedAt"), MAX_SHORT_TEXT, "exportedAt", false);
        JSONObject tables = asObj(root.opt("data"), "data");

        Set<Long> folderIds = new HashSet<>();
        JSONArray foldersArr = asArray(tables.opt("folders"), "data.folders");
        List<FolderRow> folders = new ArrayList<>(foldersArr.length());
        for (int i = 0; i < foldersArr.length(); i++) {
            JSONObject o = asObj(foldersArr.opt(i), "folders[" + i + "]");
            long id = asPosLong(o.opt("id"), "folders[" + i + "].id");
            if (!folderIds.add(id)) {
                throw new BackupValidationException("Duplicate folder id " + id);
            }
            String name = asString(o.opt("name"), LIMIT_FOLDER_NAME, "folders[" + i + "].name", false);
            long createdAt = asSafeLong(o.opt("created_at"), "folders[" + i + "].created_at");
            folders.add(new FolderRow(id, name, createdAt));
        }

        Set<Long> setIds = new HashSet<>();
        JSONArray setsArr = asArray(tables.opt("sets"), "data.sets");
        List<SetRow> sets = new ArrayList<>(setsArr.length());
        for (int i = 0; i < setsArr.length(); i++) {
            JSONObject o = asObj(setsArr.opt(i), "sets[" + i + "]");
            long id = asPosLong(o.opt("id"), "sets[" + i + "].id");
            if (!setIds.add(id)) {
                throw new BackupValidationException("Duplicate set id " + id);
            }
            Long folderId = isExplicitNull(o, "folder_id")
                ? null
                : asPosLong(o.opt("folder_id"), "sets[" + i + "].folder_id");
            if (folderId != null && !folderIds.contains(folderId)) {
                throw new BackupValidationException("sets[" + i + "].folder_id references missing folder " + folderId);
            }
            String title = asString(o.opt("title"), LIMIT_TITLE, "sets[" + i + "].title", false);
            String description = asString(o.opt("description"), LIMIT_DESCRIPTION, "sets[" + i + "].description", true);
            long createdAt = asSafeLong(o.opt("created_at"), "sets[" + i + "].created_at");
            long updatedAt = asSafeLong(o.opt("updated_at"), "sets[" + i + "].updated_at");
            sets.add(new SetRow(id, folderId, title, description, createdAt, updatedAt));
        }

        Set<Long> cardIds = new HashSet<>();
        JSONArray cardsArr = asArray(tables.opt("cards"), "data.cards");
        List<CardRow> cards = new ArrayList<>(cardsArr.length());
        for (int i = 0; i < cardsArr.length(); i++) {
            JSONObject o = asObj(cardsArr.opt(i), "cards[" + i + "]");
            long id = asPosLong(o.opt("id"), "cards[" + i + "].id");
            if (!cardIds.add(id)) {
                throw new BackupValidationException("Duplicate card id " + id);
            }
            long setId = asPosLong(o.opt("set_id"), "cards[" + i + "].set_id");
            if (!setIds.contains(setId)) {
                throw new BackupValidationException("cards[" + i + "].set_id references missing set " + setId);
            }
            String imagePath = isExplicitNull(o, "image_path")
                ? null
                : validateSafeRelPath(
                    asString(o.opt("image_path"), MAX_MEDIA_PATH, "cards[" + i + "].image_path", false),
                    "cards[" + i + "].image_path"
                );
            long position = asNonNegLong(o.opt("position"), "cards[" + i + "].position");
            String term = asString(o.opt("term"), LIMIT_TEXT, "cards[" + i + "].term", false);
            String definition = asString(o.opt("definition"), LIMIT_TEXT, "cards[" + i + "].definition", false);
            int starred = asBit(o.opt("starred"), "cards[" + i + "].starred");
            cards.add(new CardRow(id, setId, position, term, definition, imagePath, starred));
        }

        Set<Long> stateCardIds = new HashSet<>();
        JSONArray stateArr = asArray(tables.opt("card_state"), "data.card_state");
        List<CardStateRow> cardStates = new ArrayList<>(stateArr.length());
        for (int i = 0; i < stateArr.length(); i++) {
            JSONObject o = asObj(stateArr.opt(i), "card_state[" + i + "]");
            long cardId = asPosLong(o.opt("card_id"), "card_state[" + i + "].card_id");
            if (!stateCardIds.add(cardId)) {
                throw new BackupValidationException("Duplicate card_state card_id " + cardId);
            }
            if (!cardIds.contains(cardId)) {
                throw new BackupValidationException("card_state[" + i + "].card_id references missing card " + cardId);
            }
            long due = asSafeLong(o.opt("due"), "card_state[" + i + "].due");
            double stability = asFiniteDouble(o.opt("stability"), "card_state[" + i + "].stability");
            double difficulty = asFiniteDouble(o.opt("difficulty"), "card_state[" + i + "].difficulty");
            long reps = asNonNegLong(o.opt("reps"), "card_state[" + i + "].reps");
            long lapses = asNonNegLong(o.opt("lapses"), "card_state[" + i + "].lapses");
            long state = asNonNegLong(o.opt("state"), "card_state[" + i + "].state");
            Long lastReview = isExplicitNull(o, "last_review")
                ? null
                : asSafeLong(o.opt("last_review"), "card_state[" + i + "].last_review");
            cardStates.add(new CardStateRow(cardId, due, stability, difficulty, reps, lapses, state, lastReview));
        }

        Set<Long> reviewIds = new HashSet<>();
        JSONArray reviewArr = asArray(tables.opt("review_log"), "data.review_log");
        List<ReviewLogRow> reviewLogs = new ArrayList<>(reviewArr.length());
        for (int i = 0; i < reviewArr.length(); i++) {
            JSONObject o = asObj(reviewArr.opt(i), "review_log[" + i + "]");
            long id = asPosLong(o.opt("id"), "review_log[" + i + "].id");
            if (!reviewIds.add(id)) {
                throw new BackupValidationException("Duplicate review_log id " + id);
            }
            long cardId = asPosLong(o.opt("card_id"), "review_log[" + i + "].card_id");
            if (!cardIds.contains(cardId)) {
                throw new BackupValidationException("review_log[" + i + "].card_id references missing card " + cardId);
            }
            String mode = asString(o.opt("mode"), MAX_SHORT_TEXT, "review_log[" + i + "].mode", false);
            Long rating = isExplicitNull(o, "rating")
                ? null
                : asSafeLong(o.opt("rating"), "review_log[" + i + "].rating");
            int correct = asBit(o.opt("correct"), "review_log[" + i + "].correct");
            long reviewedAt = asSafeLong(o.opt("reviewed_at"), "review_log[" + i + "].reviewed_at");
            reviewLogs.add(new ReviewLogRow(id, cardId, mode, rating, correct, reviewedAt));
        }

        Set<Long> sessionIds = new HashSet<>();
        JSONArray sessArr = asArray(tables.opt("sessions"), "data.sessions");
        List<SessionRow> sessions = new ArrayList<>(sessArr.length());
        for (int i = 0; i < sessArr.length(); i++) {
            JSONObject o = asObj(sessArr.opt(i), "sessions[" + i + "]");
            long id = asPosLong(o.opt("id"), "sessions[" + i + "].id");
            if (!sessionIds.add(id)) {
                throw new BackupValidationException("Duplicate sessions id " + id);
            }
            long setId = asPosLong(o.opt("set_id"), "sessions[" + i + "].set_id");
            if (!setIds.contains(setId)) {
                throw new BackupValidationException("sessions[" + i + "].set_id references missing set " + setId);
            }
            String mode = asString(o.opt("mode"), MAX_SHORT_TEXT, "sessions[" + i + "].mode", false);
            long startedAt = asSafeLong(o.opt("started_at"), "sessions[" + i + "].started_at");
            Long finishedAt = isExplicitNull(o, "finished_at")
                ? null
                : asSafeLong(o.opt("finished_at"), "sessions[" + i + "].finished_at");
            Double score = isExplicitNull(o, "score")
                ? null
                : asFiniteDouble(o.opt("score"), "sessions[" + i + "].score");
            sessions.add(new SessionRow(id, setId, mode, startedAt, finishedAt, score));
        }

        Set<String> settingKeys = new HashSet<>();
        JSONArray settingsArr = asArray(tables.opt("settings"), "data.settings");
        List<SettingRow> settings = new ArrayList<>(settingsArr.length());
        for (int i = 0; i < settingsArr.length(); i++) {
            JSONObject o = asObj(settingsArr.opt(i), "settings[" + i + "]");
            String key = asString(o.opt("key"), MAX_SHORT_TEXT, "settings[" + i + "].key", false);
            if (!settingKeys.add(key)) {
                throw new BackupValidationException("Duplicate setting key " + key);
            }
            String value = asString(o.opt("value"), MAX_SETTING_VALUE, "settings[" + i + "].value", true);
            settings.add(new SettingRow(key, value));
        }

        return new ValidatedBackupData(
            (int) schemaVersionLong,
            appVersion,
            exportedAt,
            folders,
            sets,
            cards,
            cardStates,
            reviewLogs,
            sessions,
            settings
        );
    }

    private static String validateSafeRelPath(String relPath, String what) {
        if (relPath.length() > MAX_MEDIA_PATH) {
            throw new BackupValidationException(what + " exceeds maximum length (" + MAX_MEDIA_PATH + ")");
        }
        try {
            return FateqvizZip.normalizeZipPath(relPath, false).name;
        } catch (FateqvizZip.InvalidZipException e) {
            throw new BackupValidationException(e.getMessage());
        }
    }

    private static boolean isExplicitNull(JSONObject obj, String key) {
        return obj.has(key) && obj.opt(key) == JSONObject.NULL;
    }

    private static JSONObject asObj(Object v, String what) {
        if (!(v instanceof JSONObject)) {
            throw new BackupValidationException(what + " must be an object");
        }
        return (JSONObject) v;
    }

    private static JSONArray asArray(Object v, String what) {
        if (!(v instanceof JSONArray)) {
            throw new BackupValidationException(what + " must be an array");
        }
        return (JSONArray) v;
    }

    private static boolean isExactLong(Object v) {
        if (v instanceof Integer || v instanceof Long || v instanceof Short || v instanceof Byte) {
            long val = ((Number) v).longValue();
            return val >= -MAX_SAFE_INTEGER && val <= MAX_SAFE_INTEGER;
        }
        if (v instanceof Double || v instanceof Float) {
            double d = ((Number) v).doubleValue();
            return Double.isFinite(d) && Math.floor(d) == d && d >= -MAX_SAFE_INTEGER && d <= MAX_SAFE_INTEGER;
        }
        return false;
    }

    private static long toLong(Object v) {
        if (v instanceof Integer || v instanceof Long || v instanceof Short || v instanceof Byte) {
            return ((Number) v).longValue();
        }
        return (long) ((Number) v).doubleValue();
    }

    private static long asPosLong(Object v, String what) {
        if (!isExactLong(v)) {
            throw new BackupValidationException(what + " must be a positive integer");
        }
        long n = toLong(v);
        if (n <= 0L) {
            throw new BackupValidationException(what + " must be a positive integer");
        }
        return n;
    }

    private static long asNonNegLong(Object v, String what) {
        if (!isExactLong(v)) {
            throw new BackupValidationException(what + " must be a non-negative integer");
        }
        long n = toLong(v);
        if (n < 0L) {
            throw new BackupValidationException(what + " must be a non-negative integer");
        }
        return n;
    }

    private static long asSafeLong(Object v, String what) {
        if (!isExactLong(v)) {
            throw new BackupValidationException(what + " must be an integer");
        }
        return toLong(v);
    }

    private static double asFiniteDouble(Object v, String what) {
        if (!(v instanceof Number)) {
            throw new BackupValidationException(what + " must be a finite number");
        }
        double d = ((Number) v).doubleValue();
        if (!Double.isFinite(d)) {
            throw new BackupValidationException(what + " must be a finite number");
        }
        return d;
    }

    private static int asBit(Object v, String what) {
        if (!isExactLong(v)) {
            throw new BackupValidationException(what + " must be 0 or 1");
        }
        long n = toLong(v);
        if (n != 0L && n != 1L) {
            throw new BackupValidationException(what + " must be 0 or 1");
        }
        return (int) n;
    }

    private static String asString(Object v, int max, String what, boolean allowEmpty) {
        if (!(v instanceof String)) {
            throw new BackupValidationException(what + " must be a string");
        }
        String s = (String) v;
        if (!allowEmpty && s.trim().isEmpty()) {
            throw new BackupValidationException(what + " must not be empty");
        }
        if (s.length() > max) {
            throw new BackupValidationException(what + " exceeds maximum length (" + max + ")");
        }
        return s;
    }

    private static File resolveRelSegments(File root, String relPath) {
        File cur = root;
        for (String seg : relPath.split("/")) {
            cur = new File(cur, seg);
        }
        return cur;
    }

    private static boolean isInsideDir(File canonicalBase, File canonicalTarget) {
        String basePath = canonicalBase.getPath();
        String targetPath = canonicalTarget.getPath();
        if (targetPath.equals(basePath)) {
            return false;
        }
        String prefix = basePath.endsWith(File.separator) ? basePath : basePath + File.separator;
        return targetPath.startsWith(prefix);
    }

    private static byte[] readAllBytes(File file) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream((int) Math.min(file.length(), 64 * 1024L));
        byte[] buf = new byte[16 * 1024];
        try (FileInputStream in = new FileInputStream(file)) {
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
        }
        return out.toByteArray();
    }

    private static void deleteRecursive(File target) {
        if (target == null || !target.exists()) {
            return;
        }
        if (target.isDirectory() && !Files.isSymbolicLink(target.toPath())) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursive(child);
                }
            }
        }
        //noinspection ResultOfMethodCallIgnored
        target.delete();
    }

    private static void deleteQuietly(File target) {
        if (target == null) {
            return;
        }
        try {
            //noinspection ResultOfMethodCallIgnored
            target.delete();
        } catch (Exception ignored) {
            // Ignore cleanup failure.
        }
    }

    private static String randomHex(int byteCount) {
        byte[] bytes = new byte[byteCount];
        SECURE_RANDOM.nextBytes(bytes);
        StringBuilder sb = new StringBuilder(byteCount * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }
}
