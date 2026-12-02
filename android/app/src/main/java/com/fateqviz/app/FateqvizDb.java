package com.fateqviz.app;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Local SQLite storage engine for Android.
 * Mirrors src/main/db/migrations.ts and src/main/db/repo.ts using built-in Android SQLiteDatabase.
 * All queries are parameterized; raw SQL from JavaScript is never accepted.
 */
public final class FateqvizDb {

    public static final int SCHEMA_VERSION = 1;
    public static final String DB_FILE_NAME = "fateqviz.db";

    public static final class NotFoundException extends RuntimeException {

        public NotFoundException(String message) {
            super(message);
        }
    }

    public static final class CardDraft {

        public final String term;
        public final String definition;
        public final int starred;

        public CardDraft(String term, String definition, int starred) {
            this.term = term;
            this.definition = definition;
            this.starred = starred == 1 ? 1 : 0;
        }
    }

    public static final class StudyLogInput {

        public final long cardId;
        public final String mode;
        public final int correct;
        public final Long reviewedAt;

        public StudyLogInput(long cardId, String mode, int correct, Long reviewedAt) {
            this.cardId = cardId;
            this.mode = mode;
            this.correct = correct == 1 ? 1 : 0;
            this.reviewedAt = reviewedAt;
        }
    }

    private final SQLiteDatabase db;
    private final File dbFile;

    public FateqvizDb(Context context) {
        File dbFile = new File(context.getFilesDir(), DB_FILE_NAME);
        SQLiteDatabase opened = SQLiteDatabase.openOrCreateDatabase(dbFile, null);
        try {
            opened.enableWriteAheadLogging();
            queryStringPragma(opened, "PRAGMA journal_mode = WAL");
            opened.setForeignKeyConstraintsEnabled(true);
            opened.execSQL("PRAGMA foreign_keys = ON;");
            if (queryLongPragma(opened, "PRAGMA foreign_keys") != 1L) {
                throw new IllegalStateException("Failed to enable SQLite foreign keys");
            }
            migrate(opened, dbFile);
            this.db = opened;
            this.dbFile = dbFile;
        } catch (RuntimeException e) {
            if (opened.isOpen()) {
                opened.close();
            }
            throw e;
        }
    }

    public void close() {
        if (db != null && db.isOpen()) {
            db.close();
        }
    }

    private static void migrate(SQLiteDatabase db, File dbFile) {
        long current = queryLongPragma(db, "PRAGMA user_version");
        if (current > SCHEMA_VERSION) {
            throw new IllegalStateException(
                "Database version " + current + " is newer than this app supports (" + SCHEMA_VERSION + ")"
            );
        }
        if (current == SCHEMA_VERSION) {
            return;
        }

        if (current > 0 && current < SCHEMA_VERSION) {
            queryStringPragma(db, "PRAGMA wal_checkpoint(TRUNCATE)");
            backupBeforeMigration(dbFile, current);
        }

        for (int v = (int) current; v < SCHEMA_VERSION; v++) {
            int nextVersion = v + 1;
            db.beginTransaction();
            try {
                applyMigration(db, nextVersion);
                db.execSQL("PRAGMA user_version = " + nextVersion);
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
        }
    }

    private static void applyMigration(SQLiteDatabase db, int version) {
        if (version == 1) {
            db.execSQL(
                "CREATE TABLE folders ("
                    + "id INTEGER PRIMARY KEY, "
                    + "name TEXT NOT NULL, "
                    + "created_at INTEGER NOT NULL"
                    + ")"
            );
            db.execSQL(
                "CREATE TABLE sets ("
                    + "id INTEGER PRIMARY KEY, "
                    + "folder_id INTEGER REFERENCES folders(id) ON DELETE SET NULL, "
                    + "title TEXT NOT NULL, "
                    + "description TEXT NOT NULL DEFAULT '', "
                    + "created_at INTEGER NOT NULL, "
                    + "updated_at INTEGER NOT NULL"
                    + ")"
            );
            db.execSQL(
                "CREATE TABLE cards ("
                    + "id INTEGER PRIMARY KEY, "
                    + "set_id INTEGER NOT NULL REFERENCES sets(id) ON DELETE CASCADE, "
                    + "position INTEGER NOT NULL, "
                    + "term TEXT NOT NULL, "
                    + "definition TEXT NOT NULL, "
                    + "image_path TEXT, "
                    + "starred INTEGER NOT NULL DEFAULT 0 CHECK (starred IN (0, 1))"
                    + ")"
            );
            db.execSQL(
                "CREATE TABLE card_state ("
                    + "card_id INTEGER PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE, "
                    + "due INTEGER NOT NULL, "
                    + "stability REAL NOT NULL DEFAULT 0, "
                    + "difficulty REAL NOT NULL DEFAULT 0, "
                    + "reps INTEGER NOT NULL DEFAULT 0, "
                    + "lapses INTEGER NOT NULL DEFAULT 0, "
                    + "state INTEGER NOT NULL DEFAULT 0, "
                    + "last_review INTEGER"
                    + ")"
            );
            db.execSQL(
                "CREATE TABLE review_log ("
                    + "id INTEGER PRIMARY KEY, "
                    + "card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE, "
                    + "mode TEXT NOT NULL, "
                    + "rating INTEGER, "
                    + "correct INTEGER NOT NULL CHECK (correct IN (0, 1)), "
                    + "reviewed_at INTEGER NOT NULL"
                    + ")"
            );
            db.execSQL(
                "CREATE TABLE sessions ("
                    + "id INTEGER PRIMARY KEY, "
                    + "set_id INTEGER NOT NULL REFERENCES sets(id) ON DELETE CASCADE, "
                    + "mode TEXT NOT NULL, "
                    + "started_at INTEGER NOT NULL, "
                    + "finished_at INTEGER, "
                    + "score REAL"
                    + ")"
            );
            db.execSQL(
                "CREATE TABLE settings ("
                    + "key TEXT PRIMARY KEY, "
                    + "value TEXT NOT NULL"
                    + ")"
            );
            db.execSQL("CREATE INDEX idx_cards_set_position ON cards(set_id, position)");
            db.execSQL("CREATE INDEX idx_sets_folder ON sets(folder_id)");
            return;
        }
        throw new IllegalStateException("Unsupported migration version: " + version);
    }

    private static void backupBeforeMigration(File dbFile, long currentVersion) {
        File parent = dbFile.getParentFile();
        if (parent == null) {
            throw new IllegalStateException("Database parent directory is unavailable");
        }
        File backupsDir = new File(parent, "backups");
        if (!backupsDir.exists() && !backupsDir.mkdirs()) {
            throw new IllegalStateException("Failed to create backups directory");
        }
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH-mm-ss-SSS'Z'", Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        String stamp = fmt.format(new Date());
        File target = new File(backupsDir, DB_FILE_NAME + ".v" + currentVersion + "." + stamp + ".bak");
        try {
            copyFile(dbFile, target);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to back up database before migration", e);
        }
    }

    private static void copyFile(File src, File dst) throws IOException {
        byte[] buffer = new byte[16 * 1024];
        try (FileInputStream in = new FileInputStream(src); FileOutputStream out = new FileOutputStream(dst)) {
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }
            out.getFD().sync();
        }
    }

    private static long queryLongPragma(SQLiteDatabase db, String pragma) {
        try (Cursor c = db.rawQuery(pragma, null)) {
            if (!c.moveToFirst()) {
                return 0L;
            }
            return c.getLong(0);
        }
    }

    private static String queryStringPragma(SQLiteDatabase db, String pragma) {
        try (Cursor c = db.rawQuery(pragma, null)) {
            if (!c.moveToFirst() || c.isNull(0)) {
                return "";
            }
            return c.getString(0);
        }
    }

    private static long now() {
        return System.currentTimeMillis();
    }

    private static String[] arg(long v) {
        return new String[] { String.valueOf(v) };
    }

    private static void putNullableLong(JSObject obj, String key, Cursor c, int idx) {
        if (c.isNull(idx)) {
            obj.put(key, JSONObject.NULL);
        } else {
            obj.put(key, c.getLong(idx));
        }
    }

    private static void putNullableString(JSObject obj, String key, Cursor c, int idx) {
        if (c.isNull(idx)) {
            obj.put(key, JSONObject.NULL);
        } else {
            obj.put(key, c.getString(idx));
        }
    }

    private static void putNullableDouble(JSObject obj, String key, Double value) {
        if (value == null) {
            obj.put(key, JSONObject.NULL);
        } else {
            obj.put(key, value.doubleValue());
        }
    }

    private void touchSet(long setId) {
        ContentValues cv = new ContentValues();
        cv.put("updated_at", now());
        db.update("sets", cv, "id = ?", arg(setId));
    }

    private void requireSetExists(long setId) {
        try (Cursor c = db.rawQuery("SELECT id FROM sets WHERE id = ?", arg(setId))) {
            if (!c.moveToFirst()) {
                throw new NotFoundException("Set not found");
            }
        }
    }

    private void requireCardExists(long cardId) {
        try (Cursor c = db.rawQuery("SELECT id FROM cards WHERE id = ?", arg(cardId))) {
            if (!c.moveToFirst()) {
                throw new NotFoundException("Card not found");
            }
        }
    }

    // ---- folders

    public JSArray listFolders() {
        JSArray out = new JSArray();
        try (Cursor c = db.rawQuery("SELECT id, name, created_at FROM folders ORDER BY name COLLATE NOCASE, id", null)) {
            while (c.moveToNext()) {
                out.put(readFolder(c));
            }
        }
        return out;
    }

    private JSObject getFolder(long id) {
        try (Cursor c = db.rawQuery("SELECT id, name, created_at FROM folders WHERE id = ?", arg(id))) {
            if (!c.moveToFirst()) {
                throw new NotFoundException("Folder not found");
            }
            return readFolder(c);
        }
    }

    private static JSObject readFolder(Cursor c) {
        JSObject obj = new JSObject();
        obj.put("id", c.getLong(0));
        obj.put("name", c.getString(1));
        obj.put("created_at", c.getLong(2));
        return obj;
    }

    public JSObject createFolder(String name) {
        ContentValues cv = new ContentValues();
        cv.put("name", name);
        cv.put("created_at", now());
        long id = db.insertOrThrow("folders", null, cv);
        return getFolder(id);
    }

    public JSObject renameFolder(long id, String name) {
        ContentValues cv = new ContentValues();
        cv.put("name", name);
        int rows = db.update("folders", cv, "id = ?", arg(id));
        if (rows == 0) {
            throw new NotFoundException("Folder not found");
        }
        return getFolder(id);
    }

    public void deleteFolder(long id) {
        int rows = db.delete("folders", "id = ?", arg(id));
        if (rows == 0) {
            throw new NotFoundException("Folder not found");
        }
    }

    // ---- sets

    private static final String SELECT_SET_WITH_COUNT =
        "SELECT s.id, s.folder_id, s.title, s.description, s.created_at, s.updated_at, "
            + "(SELECT COUNT(*) FROM cards c WHERE c.set_id = s.id) AS card_count "
            + "FROM sets s";

    private static JSObject readSetWithCount(Cursor c) {
        JSObject obj = new JSObject();
        obj.put("id", c.getLong(0));
        putNullableLong(obj, "folder_id", c, 1);
        obj.put("title", c.getString(2));
        obj.put("description", c.getString(3));
        obj.put("created_at", c.getLong(4));
        obj.put("updated_at", c.getLong(5));
        obj.put("card_count", c.getLong(6));
        return obj;
    }

    public JSArray listSets() {
        JSArray out = new JSArray();
        try (Cursor c = db.rawQuery(SELECT_SET_WITH_COUNT + " ORDER BY s.created_at DESC, s.id DESC", null)) {
            while (c.moveToNext()) {
                out.put(readSetWithCount(c));
            }
        }
        return out;
    }

    public JSObject getSet(long id) {
        try (Cursor c = db.rawQuery(SELECT_SET_WITH_COUNT + " WHERE s.id = ?", arg(id))) {
            if (!c.moveToFirst()) {
                throw new NotFoundException("Set not found");
            }
            return readSetWithCount(c);
        }
    }

    public JSObject createSet(Long folderId, String title, String description, List<CardDraft> cards) {
        db.beginTransaction();
        try {
            long t = now();
            ContentValues cv = new ContentValues();
            if (folderId == null) {
                cv.putNull("folder_id");
            } else {
                cv.put("folder_id", folderId.longValue());
            }
            cv.put("title", title);
            cv.put("description", description != null ? description : "");
            cv.put("created_at", t);
            cv.put("updated_at", t);
            long setId = db.insertOrThrow("sets", null, cv);

            if (cards != null) {
                for (CardDraft draft : cards) {
                    addCardInTransaction(setId, draft.term, draft.definition, draft.starred);
                }
            }
            JSObject created = getSet(setId);
            db.setTransactionSuccessful();
            return created;
        } finally {
            db.endTransaction();
        }
    }

    public JSObject updateSet(long id, String title, String description) {
        ContentValues cv = new ContentValues();
        cv.put("title", title);
        cv.put("description", description);
        cv.put("updated_at", now());
        int rows = db.update("sets", cv, "id = ?", arg(id));
        if (rows == 0) {
            throw new NotFoundException("Set not found");
        }
        return getSet(id);
    }

    public void deleteSet(long id) {
        int rows = db.delete("sets", "id = ?", arg(id));
        if (rows == 0) {
            throw new NotFoundException("Set not found");
        }
    }

    public JSObject moveSet(long id, Long folderId) {
        ContentValues cv = new ContentValues();
        if (folderId == null) {
            cv.putNull("folder_id");
        } else {
            cv.put("folder_id", folderId.longValue());
        }
        cv.put("updated_at", now());
        int rows = db.update("sets", cv, "id = ?", arg(id));
        if (rows == 0) {
            throw new NotFoundException("Set not found");
        }
        return getSet(id);
    }

    // ---- cards

    private static JSObject readCard(Cursor c) {
        JSObject obj = new JSObject();
        obj.put("id", c.getLong(0));
        obj.put("set_id", c.getLong(1));
        obj.put("position", c.getLong(2));
        obj.put("term", c.getString(3));
        obj.put("definition", c.getString(4));
        putNullableString(obj, "image_path", c, 5);
        obj.put("starred", c.getInt(6) == 1 ? 1 : 0);
        return obj;
    }

    public JSArray listCards(long setId) {
        JSArray out = new JSArray();
        try (
            Cursor c = db.rawQuery(
                "SELECT id, set_id, position, term, definition, image_path, starred FROM cards WHERE set_id = ? ORDER BY position",
                arg(setId)
            )
        ) {
            while (c.moveToNext()) {
                out.put(readCard(c));
            }
        }
        return out;
    }

    private List<Long> listCardIds(long setId) {
        List<Long> ids = new ArrayList<>();
        try (Cursor c = db.rawQuery("SELECT id FROM cards WHERE set_id = ? ORDER BY position", arg(setId))) {
            while (c.moveToNext()) {
                ids.add(c.getLong(0));
            }
        }
        return ids;
    }

    public static final class SetCardImageResult {

        public final JSObject card;
        public final String previousImagePath;

        public SetCardImageResult(JSObject card, String previousImagePath) {
            this.card = card;
            this.previousImagePath = previousImagePath;
        }
    }

    public JSObject getCard(long id) {
        try (
            Cursor c = db.rawQuery(
                "SELECT id, set_id, position, term, definition, image_path, starred FROM cards WHERE id = ?",
                arg(id)
            )
        ) {
            if (!c.moveToFirst()) {
                throw new NotFoundException("Card not found");
            }
            return readCard(c);
        }
    }

    public SetCardImageResult setCardImage(long cardId, String imagePath) {
        db.beginTransaction();
        try {
            JSObject prev = getCard(cardId);
            long setId = prev.getLong("set_id");
            String previousImagePath = prev.isNull("image_path") ? null : prev.getString("image_path");
            ContentValues cv = new ContentValues();
            if (imagePath == null) {
                cv.putNull("image_path");
            } else {
                cv.put("image_path", imagePath);
            }
            db.update("cards", cv, "id = ?", arg(cardId));
            touchSet(setId);
            JSObject updated = getCard(cardId);
            db.setTransactionSuccessful();
            return new SetCardImageResult(updated, previousImagePath);
        } catch (JSONException e) {
            throw new IllegalStateException("Failed to read card fields", e);
        } finally {
            db.endTransaction();
        }
    }

    public String getCardImagePath(long cardId) {
        try (Cursor c = db.rawQuery("SELECT image_path FROM cards WHERE id = ?", arg(cardId))) {
            if (!c.moveToFirst() || c.isNull(0)) {
                return null;
            }
            return c.getString(0);
        }
    }

    public List<String> listSetImagePaths(long setId) {
        List<String> paths = new ArrayList<>();
        try (
            Cursor c = db.rawQuery(
                "SELECT DISTINCT image_path FROM cards WHERE set_id = ? AND image_path IS NOT NULL",
                arg(setId)
            )
        ) {
            while (c.moveToNext()) {
                if (!c.isNull(0)) {
                    paths.add(c.getString(0));
                }
            }
        }
        return paths;
    }

    public long countCardsByImagePath(String imagePath) {
        if (imagePath == null || imagePath.isEmpty()) {
            return 0L;
        }
        try (Cursor c = db.rawQuery("SELECT COUNT(*) FROM cards WHERE image_path = ?", new String[] { imagePath })) {
            if (!c.moveToFirst()) {
                return 0L;
            }
            return c.getLong(0);
        }
    }

    private JSObject addCardInTransaction(long setId, String term, String definition, int starred) {
        requireSetExists(setId);
        long nextPos = 0L;
        try (Cursor c = db.rawQuery("SELECT COALESCE(MAX(position) + 1, 0) FROM cards WHERE set_id = ?", arg(setId))) {
            if (c.moveToFirst()) {
                nextPos = c.getLong(0);
            }
        }
        ContentValues cv = new ContentValues();
        cv.put("set_id", setId);
        cv.put("position", nextPos);
        cv.put("term", term);
        cv.put("definition", definition);
        cv.put("starred", starred == 1 ? 1 : 0);
        long newId = db.insertOrThrow("cards", null, cv);
        touchSet(setId);
        return getCard(newId);
    }

    public JSObject addCard(long setId, String term, String definition, int starred) {
        db.beginTransaction();
        try {
            JSObject created = addCardInTransaction(setId, term, definition, starred);
            db.setTransactionSuccessful();
            return created;
        } finally {
            db.endTransaction();
        }
    }

    public JSObject updateCard(long id, String term, String definition) {
        db.beginTransaction();
        try {
            JSObject card = getCard(id);
            long setId = card.getLong("set_id");
            ContentValues cv = new ContentValues();
            cv.put("term", term);
            cv.put("definition", definition);
            db.update("cards", cv, "id = ?", arg(id));
            touchSet(setId);
            JSObject updated = getCard(id);
            db.setTransactionSuccessful();
            return updated;
        } catch (JSONException e) {
            throw new IllegalStateException("Failed to read card set_id", e);
        } finally {
            db.endTransaction();
        }
    }

    public void deleteCard(long id) {
        db.beginTransaction();
        try {
            JSObject card = getCard(id);
            long setId = card.getLong("set_id");
            long position = card.getLong("position");
            db.delete("cards", "id = ?", arg(id));
            db.execSQL(
                "UPDATE cards SET position = position - 1 WHERE set_id = ? AND position > ?",
                new Object[] { setId, position }
            );
            touchSet(setId);
            db.setTransactionSuccessful();
        } catch (JSONException e) {
            throw new IllegalStateException("Failed to read card fields", e);
        } finally {
            db.endTransaction();
        }
    }

    private JSArray reorderCardsInTransaction(long setId, List<Long> orderedIds) {
        requireSetExists(setId);
        List<Long> existing = listCardIds(setId);
        Set<Long> existingSet = new HashSet<>(existing);
        Set<Long> uniqueOrdered = new HashSet<>(orderedIds);
        if (
            orderedIds.size() != existing.size()
                || uniqueOrdered.size() != existing.size()
                || !existingSet.containsAll(uniqueOrdered)
        ) {
            throw new NotFoundException("Order must list every card of the set exactly once");
        }
        SQLiteStatement upd = db.compileStatement("UPDATE cards SET position = ? WHERE id = ? AND set_id = ?");
        try {
            for (int i = 0; i < orderedIds.size(); i++) {
                upd.bindLong(1, i);
                upd.bindLong(2, orderedIds.get(i));
                upd.bindLong(3, setId);
                upd.executeUpdateDelete();
            }
        } finally {
            upd.close();
        }
        touchSet(setId);
        return listCards(setId);
    }

    public JSArray reorderCards(long setId, List<Long> orderedIds) {
        db.beginTransaction();
        try {
            JSArray out = reorderCardsInTransaction(setId, orderedIds);
            db.setTransactionSuccessful();
            return out;
        } finally {
            db.endTransaction();
        }
    }

    public JSArray moveCard(long id, String direction) {
        db.beginTransaction();
        try {
            JSObject card = getCard(id);
            long setId = card.getLong("set_id");
            List<Long> ids = listCardIds(setId);
            int i = ids.indexOf(id);
            int j = "up".equals(direction) ? i - 1 : i + 1;
            if (i < 0 || j < 0 || j >= ids.size()) {
                JSArray unchanged = listCards(setId);
                db.setTransactionSuccessful();
                return unchanged;
            }
            Collections.swap(ids, i, j);
            JSArray out = reorderCardsInTransaction(setId, ids);
            db.setTransactionSuccessful();
            return out;
        } catch (JSONException e) {
            throw new IllegalStateException("Failed to read card set_id", e);
        } finally {
            db.endTransaction();
        }
    }

    public JSObject toggleStar(long id) {
        SQLiteStatement stmt = db.compileStatement("UPDATE cards SET starred = 1 - starred WHERE id = ?");
        int changed;
        try {
            stmt.bindLong(1, id);
            changed = stmt.executeUpdateDelete();
        } finally {
            stmt.close();
        }
        if (changed == 0) {
            throw new NotFoundException("Card not found");
        }
        return getCard(id);
    }

    // ---- spaced repetition (FSRS)

    public JSObject getDueSummary(long at) {
        long totalDue = 0L;
        long totalCards = 0L;
        JSObject bySet = new JSObject();
        String sql =
            "SELECT c.set_id, "
                + "COUNT(*) AS total, "
                + "SUM(CASE WHEN cs.card_id IS NULL OR cs.due <= CAST(? AS INTEGER) THEN 1 ELSE 0 END) AS due "
                + "FROM cards c "
                + "LEFT JOIN card_state cs ON cs.card_id = c.id "
                + "GROUP BY c.set_id";
        try (Cursor c = db.rawQuery(sql, arg(at))) {
            while (c.moveToNext()) {
                long setId = c.getLong(0);
                long total = c.getLong(1);
                long due = c.getLong(2);
                totalCards += total;
                totalDue += due;
                bySet.put(String.valueOf(setId), due);
            }
        }
        JSObject out = new JSObject();
        out.put("totalDue", totalDue);
        out.put("totalCards", totalCards);
        out.put("bySet", bySet);
        return out;
    }

    public JSArray listDueCards(Long setId, long at, boolean includeNotDue) {
        StringBuilder sql = new StringBuilder();
        sql.append(
            "SELECT c.id, c.set_id, c.position, c.term, c.definition, c.image_path, c.starred, "
                + "s.title AS set_title, "
                + "cs.card_id AS cs_card_id, cs.due AS cs_due, cs.stability AS cs_stability, "
                + "cs.difficulty AS cs_difficulty, cs.reps AS cs_reps, cs.lapses AS cs_lapses, "
                + "cs.state AS cs_state, cs.last_review AS cs_last_review "
                + "FROM cards c "
                + "JOIN sets s ON s.id = c.set_id "
                + "LEFT JOIN card_state cs ON cs.card_id = c.id"
        );
        List<String> where = new ArrayList<>();
        List<String> params = new ArrayList<>();
        if (setId != null) {
            where.add("c.set_id = CAST(? AS INTEGER)");
            params.add(String.valueOf(setId.longValue()));
        }
        if (!includeNotDue) {
            where.add("(cs.card_id IS NULL OR cs.due <= CAST(? AS INTEGER))");
            params.add(String.valueOf(at));
        }
        if (!where.isEmpty()) {
            sql.append(" WHERE ");
            for (int i = 0; i < where.size(); i++) {
                if (i > 0) sql.append(" AND ");
                sql.append(where.get(i));
            }
        }
        if (includeNotDue) {
            sql.append(" ORDER BY CASE WHEN cs.card_id IS NULL THEN 0 ELSE 1 END, cs.due ASC, c.set_id ASC, c.position ASC");
        } else {
            sql.append(" ORDER BY CASE WHEN cs.card_id IS NOT NULL THEN 0 ELSE 1 END, cs.due ASC, c.set_id ASC, c.position ASC");
        }

        JSArray out = new JSArray();
        try (Cursor c = db.rawQuery(sql.toString(), params.toArray(new String[0]))) {
            while (c.moveToNext()) {
                JSObject row = new JSObject();
                row.put("id", c.getLong(0));
                row.put("set_id", c.getLong(1));
                row.put("position", c.getLong(2));
                row.put("term", c.getString(3));
                row.put("definition", c.getString(4));
                putNullableString(row, "image_path", c, 5);
                row.put("starred", c.getInt(6) == 1 ? 1 : 0);
                row.put("set_title", c.getString(7));
                if (c.isNull(8)) {
                    row.put("card_state", JSONObject.NULL);
                } else {
                    JSObject cs = new JSObject();
                    cs.put("card_id", c.getLong(8));
                    cs.put("due", c.getLong(9));
                    cs.put("stability", c.getDouble(10));
                    cs.put("difficulty", c.getDouble(11));
                    cs.put("reps", c.getLong(12));
                    cs.put("lapses", c.getLong(13));
                    cs.put("state", c.getInt(14));
                    putNullableLong(cs, "last_review", c, 15);
                    row.put("card_state", cs);
                }
                out.put(row);
            }
        }
        return out;
    }

    public JSObject getCardStateForReview(long cardId) {
        requireCardExists(cardId);
        try (
            Cursor c = db.rawQuery(
                "SELECT card_id, due, stability, difficulty, reps, lapses, state, last_review FROM card_state WHERE card_id = ?",
                arg(cardId)
            )
        ) {
            if (!c.moveToFirst()) {
                return null;
            }
            JSObject cs = new JSObject();
            cs.put("card_id", c.getLong(0));
            cs.put("due", c.getLong(1));
            cs.put("stability", c.getDouble(2));
            cs.put("difficulty", c.getDouble(3));
            cs.put("reps", c.getLong(4));
            cs.put("lapses", c.getLong(5));
            cs.put("state", c.getInt(6));
            putNullableLong(cs, "last_review", c, 7);
            return cs;
        }
    }

    public JSObject saveCardReview(long cardId, JSONObject stateObj, int rating, int correct, long at) {
        db.beginTransaction();
        try {
            requireCardExists(cardId);
            ContentValues cv = new ContentValues();
            cv.put("due", stateObj.getLong("due"));
            cv.put("stability", stateObj.getDouble("stability"));
            cv.put("difficulty", stateObj.getDouble("difficulty"));
            cv.put("reps", stateObj.getLong("reps"));
            cv.put("lapses", stateObj.getLong("lapses"));
            cv.put("state", stateObj.getInt("state"));
            if (stateObj.isNull("last_review")) {
                cv.putNull("last_review");
            } else {
                cv.put("last_review", stateObj.getLong("last_review"));
            }
            int updated = db.update("card_state", cv, "card_id = ?", arg(cardId));
            if (updated == 0) {
                cv.put("card_id", cardId);
                db.insertOrThrow("card_state", null, cv);
            }

            ContentValues logCv = new ContentValues();
            logCv.put("card_id", cardId);
            logCv.put("mode", "review");
            logCv.put("rating", rating);
            logCv.put("correct", correct == 1 ? 1 : 0);
            logCv.put("reviewed_at", at);
            long reviewLogId = db.insertOrThrow("review_log", null, logCv);

            db.setTransactionSuccessful();
            JSObject out = new JSObject();
            out.put("reviewLogId", reviewLogId);
            return out;
        } catch (JSONException e) {
            throw new IllegalArgumentException("Invalid card_state payload", e);
        } finally {
            db.endTransaction();
        }
    }

    // ---- match game sessions

    private Double queryMatchBestRaw(long setId) {
        try (
            Cursor c = db.rawQuery(
                "SELECT MIN(score) AS best FROM sessions WHERE set_id = ? AND mode = 'match' AND score IS NOT NULL",
                arg(setId)
            )
        ) {
            if (!c.moveToFirst() || c.isNull(0)) {
                return null;
            }
            return c.getDouble(0);
        }
    }

    public Double getMatchBest(long setId) {
        requireSetExists(setId);
        return queryMatchBestRaw(setId);
    }

    public JSObject recordMatchSession(long setId, long elapsedMs, long startedAt, long finishedAt) {
        db.beginTransaction();
        try {
            requireSetExists(setId);
            Double previousBestMs = queryMatchBestRaw(setId);

            ContentValues cv = new ContentValues();
            cv.put("set_id", setId);
            cv.put("mode", "match");
            cv.put("started_at", startedAt);
            cv.put("finished_at", finishedAt);
            cv.put("score", (double) elapsedMs);
            long sessionId = db.insertOrThrow("sessions", null, cv);

            db.setTransactionSuccessful();
            JSObject out = new JSObject();
            out.put("sessionId", sessionId);
            putNullableDouble(out, "previousBestMs", previousBestMs);
            return out;
        } finally {
            db.endTransaction();
        }
    }

    // ---- stats and study logging

    public JSObject logStudyAnswers(List<StudyLogInput> entries, long fallbackNow) {
        db.beginTransaction();
        try {
            for (StudyLogInput entry : entries) {
                requireCardExists(entry.cardId);
                ContentValues cv = new ContentValues();
                cv.put("card_id", entry.cardId);
                cv.put("mode", entry.mode);
                cv.putNull("rating");
                cv.put("correct", entry.correct);
                cv.put("reviewed_at", entry.reviewedAt != null ? entry.reviewedAt.longValue() : fallbackNow);
                db.insertOrThrow("review_log", null, cv);
            }
            db.setTransactionSuccessful();
            JSObject out = new JSObject();
            out.put("logged", entries.size());
            return out;
        } finally {
            db.endTransaction();
        }
    }

    public JSObject getStatsRaw(long minWindowMs, long maxWindowMs) {
        JSArray setStateRows = new JSArray();
        String setStateSql =
            "SELECT s.id AS set_id, "
                + "s.title AS title, "
                + "COUNT(c.id) AS card_count, "
                + "COALESCE(SUM(CASE WHEN c.id IS NOT NULL AND (cs.card_id IS NULL OR cs.state NOT IN (1, 2, 3)) THEN 1 ELSE 0 END), 0) AS state_new, "
                + "COALESCE(SUM(CASE WHEN c.id IS NOT NULL AND cs.state = 1 THEN 1 ELSE 0 END), 0) AS state_learning, "
                + "COALESCE(SUM(CASE WHEN c.id IS NOT NULL AND cs.state = 2 THEN 1 ELSE 0 END), 0) AS state_review, "
                + "COALESCE(SUM(CASE WHEN c.id IS NOT NULL AND cs.state = 3 THEN 1 ELSE 0 END), 0) AS state_relearning "
                + "FROM sets s "
                + "LEFT JOIN cards c ON c.set_id = s.id "
                + "LEFT JOIN card_state cs ON cs.card_id = c.id "
                + "GROUP BY s.id "
                + "ORDER BY s.updated_at DESC, s.id DESC";
        try (Cursor c = db.rawQuery(setStateSql, null)) {
            while (c.moveToNext()) {
                JSObject row = new JSObject();
                row.put("set_id", c.getLong(0));
                row.put("title", c.getString(1));
                row.put("card_count", c.getLong(2));
                row.put("state_new", c.getLong(3));
                row.put("state_learning", c.getLong(4));
                row.put("state_review", c.getLong(5));
                row.put("state_relearning", c.getLong(6));
                setStateRows.put(row);
            }
        }

        JSArray setReviewRows = new JSArray();
        String setReviewSql =
            "SELECT c.set_id AS set_id, "
                + "COUNT(rl.id) AS review_count, "
                + "COALESCE(SUM(CASE WHEN rl.correct = 1 THEN 1 ELSE 0 END), 0) AS correct_count, "
                + "MAX(rl.reviewed_at) AS last_reviewed_at "
                + "FROM review_log rl "
                + "JOIN cards c ON c.id = rl.card_id "
                + "GROUP BY c.set_id";
        try (Cursor c = db.rawQuery(setReviewSql, null)) {
            while (c.moveToNext()) {
                JSObject row = new JSObject();
                row.put("set_id", c.getLong(0));
                row.put("review_count", c.getLong(1));
                row.put("correct_count", c.getLong(2));
                putNullableLong(row, "last_reviewed_at", c, 3);
                setReviewRows.put(row);
            }
        }

        JSArray logRows = new JSArray();
        String logSql =
            "SELECT reviewed_at, correct "
                + "FROM review_log "
                + "WHERE reviewed_at >= CAST(? AS INTEGER) AND reviewed_at <= CAST(? AS INTEGER) "
                + "ORDER BY reviewed_at ASC";
        String[] logArgs = new String[] { String.valueOf(minWindowMs), String.valueOf(maxWindowMs) };
        try (Cursor c = db.rawQuery(logSql, logArgs)) {
            while (c.moveToNext()) {
                JSObject row = new JSObject();
                row.put("reviewed_at", c.getLong(0));
                row.put("correct", c.getInt(1) == 1 ? 1 : 0);
                logRows.put(row);
            }
        }

        JSObject out = new JSObject();
        out.put("setStateRows", setStateRows);
        out.put("setReviewRows", setReviewRows);
        out.put("logRows", logRows);
        return out;
    }

    public JSArray getSetCardHistoryRaw(long setId) {
        requireSetExists(setId);
        JSArray out = new JSArray();
        String sql =
            "SELECT c.id AS card_id, "
                + "c.term AS term, "
                + "c.position AS position, "
                + "cs.state AS cs_state, "
                + "COALESCE(cs.reps, 0) AS reps, "
                + "COALESCE(cs.lapses, 0) AS lapses, "
                + "cs.due AS due, "
                + "cs.last_review AS cs_last_review, "
                + "COALESCE(rl.review_count, 0) AS review_count, "
                + "COALESCE(rl.correct_count, 0) AS correct_count, "
                + "rl.last_log_at AS last_log_at "
                + "FROM cards c "
                + "LEFT JOIN card_state cs ON cs.card_id = c.id "
                + "LEFT JOIN ("
                + "  SELECT card_id, "
                + "         COUNT(*) AS review_count, "
                + "         SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END) AS correct_count, "
                + "         MAX(reviewed_at) AS last_log_at "
                + "  FROM review_log "
                + "  GROUP BY card_id"
                + ") rl ON rl.card_id = c.id "
                + "WHERE c.set_id = ? "
                + "ORDER BY c.position ASC";
        try (Cursor c = db.rawQuery(sql, arg(setId))) {
            while (c.moveToNext()) {
                JSObject row = new JSObject();
                row.put("card_id", c.getLong(0));
                row.put("term", c.getString(1));
                row.put("position", c.getLong(2));
                putNullableLong(row, "cs_state", c, 3);
                row.put("reps", c.getLong(4));
                row.put("lapses", c.getLong(5));
                putNullableLong(row, "due", c, 6);
                putNullableLong(row, "cs_last_review", c, 7);
                row.put("review_count", c.getLong(8));
                row.put("correct_count", c.getLong(9));
                putNullableLong(row, "last_log_at", c, 10);
                out.put(row);
            }
        }
        return out;
    }

    // ---- settings

    public JSObject getSettings() {
        JSObject out = new JSObject();
        try (Cursor c = db.rawQuery("SELECT key, value FROM settings ORDER BY key ASC", null)) {
            while (c.moveToNext()) {
                out.put(c.getString(0), c.getString(1));
            }
        }
        return out;
    }

    public JSObject updateSettings(List<Map.Entry<String, String>> entries) {
        db.beginTransaction();
        try {
            for (Map.Entry<String, String> entry : entries) {
                ContentValues cv = new ContentValues();
                cv.put("value", entry.getValue());
                int updated = db.update("settings", cv, "key = ?", new String[] { entry.getKey() });
                if (updated == 0) {
                    cv.put("key", entry.getKey());
                    db.insertOrThrow("settings", null, cv);
                }
            }
            JSObject out = getSettings();
            db.setTransactionSuccessful();
            return out;
        } finally {
            db.endTransaction();
        }
    }

    // ---- backup export and atomic restore

    public int getSchemaVersion() {
        return (int) queryLongPragma(db, "PRAGMA user_version");
    }

    public JSONObject exportAllTables() throws JSONException {
        JSONArray folders = new JSONArray();
        try (Cursor c = db.rawQuery("SELECT id, name, created_at FROM folders ORDER BY id", null)) {
            while (c.moveToNext()) {
                JSONObject row = new JSONObject();
                row.put("id", c.getLong(0));
                row.put("name", c.getString(1));
                row.put("created_at", c.getLong(2));
                folders.put(row);
            }
        }

        JSONArray sets = new JSONArray();
        try (
            Cursor c = db.rawQuery(
                "SELECT id, folder_id, title, description, created_at, updated_at FROM sets ORDER BY id",
                null
            )
        ) {
            while (c.moveToNext()) {
                JSONObject row = new JSONObject();
                row.put("id", c.getLong(0));
                row.put("folder_id", c.isNull(1) ? JSONObject.NULL : c.getLong(1));
                row.put("title", c.getString(2));
                row.put("description", c.getString(3));
                row.put("created_at", c.getLong(4));
                row.put("updated_at", c.getLong(5));
                sets.put(row);
            }
        }

        JSONArray cards = new JSONArray();
        try (
            Cursor c = db.rawQuery(
                "SELECT id, set_id, position, term, definition, image_path, starred FROM cards ORDER BY id",
                null
            )
        ) {
            while (c.moveToNext()) {
                JSONObject row = new JSONObject();
                row.put("id", c.getLong(0));
                row.put("set_id", c.getLong(1));
                row.put("position", c.getLong(2));
                row.put("term", c.getString(3));
                row.put("definition", c.getString(4));
                row.put("image_path", c.isNull(5) ? JSONObject.NULL : c.getString(5));
                row.put("starred", c.getInt(6) == 1 ? 1 : 0);
                cards.put(row);
            }
        }

        JSONArray cardState = new JSONArray();
        try (
            Cursor c = db.rawQuery(
                "SELECT card_id, due, stability, difficulty, reps, lapses, state, last_review FROM card_state ORDER BY card_id",
                null
            )
        ) {
            while (c.moveToNext()) {
                JSONObject row = new JSONObject();
                row.put("card_id", c.getLong(0));
                row.put("due", c.getLong(1));
                row.put("stability", c.getDouble(2));
                row.put("difficulty", c.getDouble(3));
                row.put("reps", c.getLong(4));
                row.put("lapses", c.getLong(5));
                row.put("state", c.getInt(6));
                row.put("last_review", c.isNull(7) ? JSONObject.NULL : c.getLong(7));
                cardState.put(row);
            }
        }

        JSONArray reviewLog = new JSONArray();
        try (
            Cursor c = db.rawQuery(
                "SELECT id, card_id, mode, rating, correct, reviewed_at FROM review_log ORDER BY id",
                null
            )
        ) {
            while (c.moveToNext()) {
                JSONObject row = new JSONObject();
                row.put("id", c.getLong(0));
                row.put("card_id", c.getLong(1));
                row.put("mode", c.getString(2));
                row.put("rating", c.isNull(3) ? JSONObject.NULL : c.getLong(3));
                row.put("correct", c.getInt(4) == 1 ? 1 : 0);
                row.put("reviewed_at", c.getLong(5));
                reviewLog.put(row);
            }
        }

        JSONArray sessions = new JSONArray();
        try (
            Cursor c = db.rawQuery(
                "SELECT id, set_id, mode, started_at, finished_at, score FROM sessions ORDER BY id",
                null
            )
        ) {
            while (c.moveToNext()) {
                JSONObject row = new JSONObject();
                row.put("id", c.getLong(0));
                row.put("set_id", c.getLong(1));
                row.put("mode", c.getString(2));
                row.put("started_at", c.getLong(3));
                row.put("finished_at", c.isNull(4) ? JSONObject.NULL : c.getLong(4));
                row.put("score", c.isNull(5) ? JSONObject.NULL : c.getDouble(5));
                sessions.put(row);
            }
        }

        JSONArray settings = new JSONArray();
        try (Cursor c = db.rawQuery("SELECT key, value FROM settings ORDER BY key", null)) {
            while (c.moveToNext()) {
                JSONObject row = new JSONObject();
                row.put("key", c.getString(0));
                row.put("value", c.getString(1));
                settings.put(row);
            }
        }

        JSONObject data = new JSONObject();
        data.put("folders", folders);
        data.put("sets", sets);
        data.put("cards", cards);
        data.put("card_state", cardState);
        data.put("review_log", reviewLog);
        data.put("sessions", sessions);
        data.put("settings", settings);
        return data;
    }

    public void createPreRestoreBackup(File dataDir) throws IOException {
        if (dbFile == null || !dbFile.exists()) {
            return;
        }
        queryStringPragma(db, "PRAGMA wal_checkpoint(TRUNCATE)");
        File backupsDir = new File(dataDir, "backups");
        if (!backupsDir.exists() && !backupsDir.mkdirs()) {
            throw new IOException("Failed to create backups directory");
        }
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH-mm-ss-SSS'Z'", Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        String stamp = fmt.format(new Date());
        File target = new File(backupsDir, DB_FILE_NAME + ".pre-restore." + stamp + ".bak");
        copyFile(dbFile, target);
    }

    public void restoreAllTables(FateqvizBackup.ValidatedBackupData data) {
        db.beginTransaction();
        SQLiteStatement insFolder = null;
        SQLiteStatement insSet = null;
        SQLiteStatement insCard = null;
        SQLiteStatement insState = null;
        SQLiteStatement insReview = null;
        SQLiteStatement insSession = null;
        SQLiteStatement insSetting = null;
        try {
            db.execSQL("DELETE FROM review_log");
            db.execSQL("DELETE FROM card_state");
            db.execSQL("DELETE FROM sessions");
            db.execSQL("DELETE FROM cards");
            db.execSQL("DELETE FROM sets");
            db.execSQL("DELETE FROM folders");
            db.execSQL("DELETE FROM settings");

            insFolder = db.compileStatement("INSERT INTO folders (id, name, created_at) VALUES (?, ?, ?)");
            for (FateqvizBackup.FolderRow f : data.folders) {
                insFolder.clearBindings();
                insFolder.bindLong(1, f.id);
                insFolder.bindString(2, f.name);
                insFolder.bindLong(3, f.createdAt);
                insFolder.executeInsert();
            }

            insSet = db.compileStatement(
                "INSERT INTO sets (id, folder_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
            );
            for (FateqvizBackup.SetRow s : data.sets) {
                insSet.clearBindings();
                insSet.bindLong(1, s.id);
                if (s.folderId == null) {
                    insSet.bindNull(2);
                } else {
                    insSet.bindLong(2, s.folderId.longValue());
                }
                insSet.bindString(3, s.title);
                insSet.bindString(4, s.description);
                insSet.bindLong(5, s.createdAt);
                insSet.bindLong(6, s.updatedAt);
                insSet.executeInsert();
            }

            insCard = db.compileStatement(
                "INSERT INTO cards (id, set_id, position, term, definition, image_path, starred) VALUES (?, ?, ?, ?, ?, ?, ?)"
            );
            for (FateqvizBackup.CardRow c : data.cards) {
                insCard.clearBindings();
                insCard.bindLong(1, c.id);
                insCard.bindLong(2, c.setId);
                insCard.bindLong(3, c.position);
                insCard.bindString(4, c.term);
                insCard.bindString(5, c.definition);
                if (c.imagePath == null) {
                    insCard.bindNull(6);
                } else {
                    insCard.bindString(6, c.imagePath);
                }
                insCard.bindLong(7, c.starred);
                insCard.executeInsert();
            }

            insState = db.compileStatement(
                "INSERT INTO card_state (card_id, due, stability, difficulty, reps, lapses, state, last_review) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
            );
            for (FateqvizBackup.CardStateRow st : data.cardStates) {
                insState.clearBindings();
                insState.bindLong(1, st.cardId);
                insState.bindLong(2, st.due);
                insState.bindDouble(3, st.stability);
                insState.bindDouble(4, st.difficulty);
                insState.bindLong(5, st.reps);
                insState.bindLong(6, st.lapses);
                insState.bindLong(7, st.state);
                if (st.lastReview == null) {
                    insState.bindNull(8);
                } else {
                    insState.bindLong(8, st.lastReview.longValue());
                }
                insState.executeInsert();
            }

            insReview = db.compileStatement(
                "INSERT INTO review_log (id, card_id, mode, rating, correct, reviewed_at) VALUES (?, ?, ?, ?, ?, ?)"
            );
            for (FateqvizBackup.ReviewLogRow r : data.reviewLogs) {
                insReview.clearBindings();
                insReview.bindLong(1, r.id);
                insReview.bindLong(2, r.cardId);
                insReview.bindString(3, r.mode);
                if (r.rating == null) {
                    insReview.bindNull(4);
                } else {
                    insReview.bindLong(4, r.rating.longValue());
                }
                insReview.bindLong(5, r.correct);
                insReview.bindLong(6, r.reviewedAt);
                insReview.executeInsert();
            }

            insSession = db.compileStatement(
                "INSERT INTO sessions (id, set_id, mode, started_at, finished_at, score) VALUES (?, ?, ?, ?, ?, ?)"
            );
            for (FateqvizBackup.SessionRow ses : data.sessions) {
                insSession.clearBindings();
                insSession.bindLong(1, ses.id);
                insSession.bindLong(2, ses.setId);
                insSession.bindString(3, ses.mode);
                insSession.bindLong(4, ses.startedAt);
                if (ses.finishedAt == null) {
                    insSession.bindNull(5);
                } else {
                    insSession.bindLong(5, ses.finishedAt.longValue());
                }
                if (ses.score == null) {
                    insSession.bindNull(6);
                } else {
                    insSession.bindDouble(6, ses.score.doubleValue());
                }
                insSession.executeInsert();
            }

            insSetting = db.compileStatement("INSERT INTO settings (key, value) VALUES (?, ?)");
            for (FateqvizBackup.SettingRow kv : data.settings) {
                insSetting.clearBindings();
                insSetting.bindString(1, kv.key);
                insSetting.bindString(2, kv.value);
                insSetting.executeInsert();
            }

            db.setTransactionSuccessful();
        } finally {
            closeQuietly(insFolder);
            closeQuietly(insSet);
            closeQuietly(insCard);
            closeQuietly(insState);
            closeQuietly(insReview);
            closeQuietly(insSession);
            closeQuietly(insSetting);
            db.endTransaction();
        }
    }

    private static void closeQuietly(SQLiteStatement stmt) {
        if (stmt != null) {
            try {
                stmt.close();
            } catch (Exception ignored) {
                // Ignore statement close failure.
            }
        }
    }
}
