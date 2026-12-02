package com.fateqviz.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.AbstractMap;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Capacitor plugin exposing Fateqviz local SQLite, card media, offline TTS, SAF backup/export,
 * and native clipboard operations.
 * Database, media, and backup I/O operations execute sequentially on the DB executor; TTS runs on
 * a dedicated separate executor so speaking never blocks SQLite queries.
 */
@CapacitorPlugin(name = "Fateqviz")
public class FateqvizPlugin extends Plugin {

    private static final String TAG = "FateqvizPlugin";
    private static final int MAX_TTS_TEXT_LENGTH = 5000;
    private static final int MAX_COPY_TEXT_LENGTH = 20_000;
    private static final int MAX_EXPORT_TEXT_BYTES = 20 * 1024 * 1024;
    private static final int MAX_DEFAULT_NAME_LENGTH = 200;

    private ExecutorService executor;
    private ExecutorService ttsExecutor;
    private FateqvizDb db;
    private FateqvizTts tts;
    private final AtomicBoolean pickerInFlight = new AtomicBoolean(false);
    private final FateqvizBackup.PendingRestoreStore pendingRestores = new FateqvizBackup.PendingRestoreStore();

    private static final class UnknownOperationException extends RuntimeException {

        UnknownOperationException(String op) {
            super("Unknown operation: " + op);
        }
    }

    @Override
    public void load() {
        executor = Executors.newSingleThreadExecutor();
        ttsExecutor = Executors.newSingleThreadExecutor();
    }

    @Override
    protected void handleOnDestroy() {
        pickerInFlight.set(false);
        pendingRestores.clearAll();

        ExecutorService ttsExec = ttsExecutor;
        if (ttsExec != null) {
            try {
                ttsExec.execute(() -> {
                    if (tts != null) {
                        tts.shutdown();
                        tts = null;
                    }
                });
            } catch (RejectedExecutionException ignored) {
                if (tts != null) {
                    tts.shutdown();
                    tts = null;
                }
            }
            shutdownExecutor(ttsExec);
        } else if (tts != null) {
            tts.shutdown();
            tts = null;
        }

        ExecutorService exec = executor;
        if (exec != null) {
            try {
                exec.execute(() -> {
                    if (db != null) {
                        db.close();
                        db = null;
                    }
                });
            } catch (RejectedExecutionException ignored) {
                // Executor already shutting down.
            }
            shutdownExecutor(exec);
        }
    }

    private static void shutdownExecutor(ExecutorService exec) {
        exec.shutdown();
        try {
            if (!exec.awaitTermination(2, TimeUnit.SECONDS)) {
                exec.shutdownNow();
            }
        } catch (InterruptedException e) {
            exec.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }

    private FateqvizDb ensureDb() {
        if (db == null) {
            db = new FateqvizDb(getContext().getApplicationContext());
        }
        return db;
    }

    private FateqvizTts ensureTts() {
        if (tts == null) {
            tts = new FateqvizTts(getContext().getApplicationContext());
        }
        return tts;
    }

    @PluginMethod
    public void dbCall(PluginCall call) {
        String op = call.getString("op");
        if (op == null || op.isEmpty()) {
            resolveError(call, "Unknown method");
            return;
        }
        JSObject rawArgs = call.getObject("args", new JSObject());
        final JSObject args = rawArgs != null ? rawArgs : new JSObject();
        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Database error");
            return;
        }
        final Context appContext = getContext().getApplicationContext();
        try {
            exec.execute(() -> {
                try {
                    FateqvizDb database = ensureDb();
                    Object data = dispatch(database, appContext, op, args);
                    JSObject res = new JSObject();
                    res.put("ok", true);
                    res.put("data", data == null ? JSONObject.NULL : data);
                    call.resolve(res);
                } catch (FateqvizDb.NotFoundException e) {
                    String msg = e.getMessage();
                    resolveError(call, msg != null && !msg.isEmpty() ? msg : "Not found");
                } catch (UnknownOperationException e) {
                    resolveError(call, "Unknown method");
                } catch (Exception e) {
                    Log.e(TAG, "dbCall failed for op=" + op, e);
                    resolveError(call, "Database error");
                }
            });
        } catch (RejectedExecutionException e) {
            Log.e(TAG, "dbCall rejected for op=" + op, e);
            resolveError(call, "Database error");
        }
    }

    @PluginMethod
    public void mediaPickCardImage(PluginCall call) {
        Long cardId = readPositiveId(call.getData(), "cardId");
        if (cardId == null) {
            resolveError(call, "cardId must be a positive integer");
            return;
        }
        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Media error");
            return;
        }
        if (!pickerInFlight.compareAndSet(false, true)) {
            resolveError(call, "Media error");
            return;
        }
        try {
            exec.execute(() -> {
                try {
                    ensureDb().getCard(cardId);
                } catch (FateqvizDb.NotFoundException e) {
                    pickerInFlight.set(false);
                    String msg = e.getMessage();
                    resolveError(call, msg != null && !msg.isEmpty() ? msg : "Card not found");
                    return;
                } catch (Exception e) {
                    pickerInFlight.set(false);
                    Log.e(TAG, "mediaPickCardImage precheck failed", e);
                    resolveError(call, "Media error");
                    return;
                }

                getBridge().executeOnMainThread(() -> {
                    try {
                        PickVisualMediaRequest request = new PickVisualMediaRequest.Builder()
                            .setMediaType(ActivityResultContracts.PickVisualMedia.ImageOnly.INSTANCE)
                            .build();
                        Intent intent = new ActivityResultContracts.PickVisualMedia()
                            .createIntent(getContext(), request);
                        startActivityForResult(call, intent, "onPickCardImageResult");
                    } catch (Exception e) {
                        pickerInFlight.set(false);
                        Log.e(TAG, "Failed to launch photo picker", e);
                        resolveError(call, "Media error");
                    }
                });
            });
        } catch (RejectedExecutionException e) {
            pickerInFlight.set(false);
            Log.e(TAG, "mediaPickCardImage rejected", e);
            resolveError(call, "Media error");
        }
    }

    @ActivityCallback
    private void onPickCardImageResult(PluginCall call, ActivityResult result) {
        pickerInFlight.set(false);
        if (call == null) {
            return;
        }

        Uri pickedUri = null;
        try {
            if (result != null) {
                pickedUri = new ActivityResultContracts.PickVisualMedia()
                    .parseResult(result.getResultCode(), result.getData());
            }
        } catch (Exception e) {
            Log.e(TAG, "Failed to parse photo picker result", e);
            resolveError(call, "Media error");
            call.release(getBridge());
            return;
        }

        if (pickedUri == null) {
            JSObject data = new JSObject();
            data.put("canceled", true);
            resolveOk(call, data);
            call.release(getBridge());
            return;
        }

        Long cardId = readPositiveId(call.getData(), "cardId");
        if (cardId == null) {
            resolveError(call, "cardId must be a positive integer");
            call.release(getBridge());
            return;
        }

        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Media error");
            call.release(getBridge());
            return;
        }

        final Uri finalUri = pickedUri;
        final Context appContext = getContext().getApplicationContext();
        try {
            exec.execute(() -> {
                try {
                    FateqvizDb database = ensureDb();
                    database.getCard(cardId);
                    String copiedFilename = FateqvizMedia.copyUriToMediaDir(appContext, finalUri);
                    FateqvizDb.SetCardImageResult updated;
                    try {
                        updated = database.setCardImage(cardId, copiedFilename);
                    } catch (RuntimeException dbErr) {
                        FateqvizMedia.deleteMediaFileIfExists(appContext, copiedFilename);
                        throw dbErr;
                    }
                    if (
                        updated.previousImagePath != null
                            && !updated.previousImagePath.equals(copiedFilename)
                    ) {
                        FateqvizMedia.cleanupOrphanMedia(
                            database,
                            appContext,
                            Collections.singletonList(updated.previousImagePath)
                        );
                    }
                    JSObject data = new JSObject();
                    data.put("canceled", false);
                    data.put("card", updated.card);
                    resolveOk(call, data);
                } catch (FateqvizDb.NotFoundException e) {
                    String msg = e.getMessage();
                    resolveError(call, msg != null && !msg.isEmpty() ? msg : "Card not found");
                } catch (FateqvizMedia.MediaValidationException e) {
                    String msg = e.getMessage();
                    resolveError(call, msg != null && !msg.isEmpty() ? msg : "Media error");
                } catch (Exception e) {
                    Log.e(TAG, "onPickCardImageResult failed", e);
                    resolveError(call, "Media error");
                } finally {
                    call.release(getBridge());
                }
            });
        } catch (RejectedExecutionException e) {
            Log.e(TAG, "onPickCardImageResult rejected", e);
            resolveError(call, "Media error");
            call.release(getBridge());
        }
    }

    @PluginMethod
    public void mediaRemoveCardImage(PluginCall call) {
        Long cardId = readPositiveId(call.getData(), "cardId");
        if (cardId == null) {
            resolveError(call, "cardId must be a positive integer");
            return;
        }
        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Media error");
            return;
        }
        final Context appContext = getContext().getApplicationContext();
        try {
            exec.execute(() -> {
                try {
                    FateqvizDb database = ensureDb();
                    FateqvizDb.SetCardImageResult updated = database.setCardImage(cardId, null);
                    if (updated.previousImagePath != null) {
                        FateqvizMedia.cleanupOrphanMedia(
                            database,
                            appContext,
                            Collections.singletonList(updated.previousImagePath)
                        );
                    }
                    resolveOk(call, updated.card);
                } catch (FateqvizDb.NotFoundException e) {
                    String msg = e.getMessage();
                    resolveError(call, msg != null && !msg.isEmpty() ? msg : "Card not found");
                } catch (Exception e) {
                    Log.e(TAG, "mediaRemoveCardImage failed", e);
                    resolveError(call, "Media error");
                }
            });
        } catch (RejectedExecutionException e) {
            Log.e(TAG, "mediaRemoveCardImage rejected", e);
            resolveError(call, "Media error");
        }
    }

    @PluginMethod
    public void ttsGetVoices(PluginCall call) {
        ExecutorService exec = ttsExecutor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "TTS error");
            return;
        }
        try {
            exec.execute(() -> {
                try {
                    JSArray voices = ensureTts().getVoices();
                    resolveOk(call, voices);
                } catch (Exception e) {
                    Log.e(TAG, "ttsGetVoices failed", e);
                    resolveError(call, "TTS error");
                }
            });
        } catch (RejectedExecutionException e) {
            Log.e(TAG, "ttsGetVoices rejected", e);
            resolveError(call, "TTS error");
        }
    }

    @PluginMethod
    public void ttsSpeak(PluginCall call) {
        String rawText = call.getString("text");
        if (rawText == null || rawText.trim().isEmpty()) {
            resolveError(call, "text must not be empty");
            return;
        }
        String text = rawText.trim();
        if (text.length() > MAX_TTS_TEXT_LENGTH) {
            resolveError(call, "text is longer than " + MAX_TTS_TEXT_LENGTH + " characters");
            return;
        }
        String lang = call.getString("lang");
        if (!"en-US".equals(lang) && !"ru-RU".equals(lang)) {
            resolveError(call, "lang must be en-US or ru-RU");
            return;
        }
        String voiceUri = call.getString("voiceUri", null);

        ExecutorService exec = ttsExecutor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "TTS error");
            return;
        }
        try {
            exec.execute(() -> {
                try {
                    ensureTts().speak(text, lang, voiceUri, (ok, error) -> {
                        if (ok) {
                            resolveOk(call, true);
                        } else {
                            resolveError(call, error != null && !error.isEmpty() ? error : "TTS error");
                        }
                    });
                } catch (Exception e) {
                    Log.e(TAG, "ttsSpeak failed", e);
                    resolveError(call, "TTS error");
                }
            });
        } catch (RejectedExecutionException e) {
            Log.e(TAG, "ttsSpeak rejected", e);
            resolveError(call, "TTS error");
        }
    }

    @PluginMethod
    public void ttsStop(PluginCall call) {
        ExecutorService exec = ttsExecutor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "TTS error");
            return;
        }
        try {
            exec.execute(() -> {
                try {
                    if (tts != null) {
                        tts.stop();
                    }
                    resolveOk(call, true);
                } catch (Exception e) {
                    Log.e(TAG, "ttsStop failed", e);
                    resolveError(call, "TTS error");
                }
            });
        } catch (RejectedExecutionException e) {
            Log.e(TAG, "ttsStop rejected", e);
            resolveError(call, "TTS error");
        }
    }

    @PluginMethod
    public void backupSaveTextFile(PluginCall call) {
        Object rawName = call.getData().opt("defaultName");
        Object rawMime = call.getData().opt("mimeType");
        Object rawContent = call.getData().opt("content");
        if (!(rawName instanceof String) || !isValidExportFileName((String) rawName)) {
            resolveError(call, "Invalid export file name");
            return;
        }
        if (!(rawMime instanceof String) || (!"text/csv".equals(rawMime) && !"application/json".equals(rawMime))) {
            resolveError(call, "Invalid export mime type");
            return;
        }
        if (!(rawContent instanceof String) || ((String) rawContent).isEmpty()) {
            resolveError(call, "Export content must not be empty");
            return;
        }
        byte[] utf8 = ((String) rawContent).getBytes(StandardCharsets.UTF_8);
        if (utf8.length > MAX_EXPORT_TEXT_BYTES) {
            resolveError(call, "Export file is too large");
            return;
        }
        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Backup error");
            return;
        }
        if (!pickerInFlight.compareAndSet(false, true)) {
            resolveError(call, "Backup error");
            return;
        }

        final String defaultName = (String) rawName;
        final String mimeType = (String) rawMime;
        getBridge().executeOnMainThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(mimeType);
                intent.putExtra(Intent.EXTRA_TITLE, defaultName);
                startActivityForResult(call, intent, "onSaveTextFileResult");
            } catch (Exception e) {
                pickerInFlight.set(false);
                Log.e(TAG, "Failed to launch SAF export picker", e);
                resolveError(call, "Backup error");
            }
        });
    }

    @ActivityCallback
    private void onSaveTextFileResult(PluginCall call, ActivityResult result) {
        pickerInFlight.set(false);
        if (call == null) {
            return;
        }
        Uri uri = extractSafUri(result);
        if (uri == null) {
            JSObject data = new JSObject();
            data.put("canceled", true);
            resolveOk(call, data);
            call.release(getBridge());
            return;
        }

        String defaultName = call.getString("defaultName", "fateqviz-set.json");
        String content = call.getString("content");
        if (content == null || content.isEmpty()) {
            resolveError(call, "Export content must not be empty");
            call.release(getBridge());
            return;
        }

        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Backup error");
            call.release(getBridge());
            return;
        }

        final Context appContext = getContext().getApplicationContext();
        try {
            exec.execute(() -> {
                try {
                    byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
                    ContentResolver resolver = appContext.getContentResolver();
                    try (OutputStream out = openWriteStream(resolver, uri)) {
                        out.write(bytes);
                        out.flush();
                    }
                    String fileName = queryDisplayName(resolver, uri, defaultName);
                    JSObject data = new JSObject();
                    data.put("canceled", false);
                    data.put("fileName", fileName);
                    resolveOk(call, data);
                } catch (Exception e) {
                    Log.e(TAG, "onSaveTextFileResult failed", e);
                    resolveError(call, "Backup error");
                } finally {
                    call.release(getBridge());
                }
            });
        } catch (RejectedExecutionException e) {
            Log.e(TAG, "onSaveTextFileResult rejected", e);
            resolveError(call, "Backup error");
            call.release(getBridge());
        }
    }

    @PluginMethod
    public void backupCreateBackup(PluginCall call) {
        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Backup error");
            return;
        }
        if (!pickerInFlight.compareAndSet(false, true)) {
            resolveError(call, "Backup error");
            return;
        }

        final String defaultName = FateqvizBackup.defaultBackupFileName();
        getBridge().executeOnMainThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/zip");
                intent.putExtra(Intent.EXTRA_TITLE, defaultName);
                startActivityForResult(call, intent, "onCreateBackupResult");
            } catch (Exception e) {
                pickerInFlight.set(false);
                Log.e(TAG, "Failed to launch SAF backup creator", e);
                resolveError(call, "Backup error");
            }
        });
    }

    @ActivityCallback
    private void onCreateBackupResult(PluginCall call, ActivityResult result) {
        pickerInFlight.set(false);
        if (call == null) {
            return;
        }
        Uri uri = extractSafUri(result);
        if (uri == null) {
            JSObject data = new JSObject();
            data.put("canceled", true);
            resolveOk(call, data);
            call.release(getBridge());
            return;
        }

        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Backup error");
            call.release(getBridge());
            return;
        }

        final Context appContext = getContext().getApplicationContext();
        final String fallbackName = FateqvizBackup.defaultBackupFileName();
        try {
            exec.execute(() -> {
                try {
                    FateqvizBackup.CreateBackupPackageResult pkg = FateqvizBackup.createBackupPackage(
                        ensureDb(),
                        appContext
                    );
                    ContentResolver resolver = appContext.getContentResolver();
                    try (OutputStream out = openWriteStream(resolver, uri)) {
                        out.write(pkg.zipBytes);
                        out.flush();
                    }
                    String fileName = queryDisplayName(resolver, uri, fallbackName);
                    JSObject data = new JSObject();
                    data.put("canceled", false);
                    data.put("fileName", fileName);
                    data.put("folders", pkg.summary.folders);
                    data.put("sets", pkg.summary.sets);
                    data.put("cards", pkg.summary.cards);
                    data.put("mediaFiles", pkg.summary.mediaFiles);
                    resolveOk(call, data);
                } catch (FateqvizZip.InvalidZipException | FateqvizBackup.BackupValidationException e) {
                    String msg = e.getMessage();
                    resolveError(call, msg != null && !msg.isEmpty() ? msg : "Backup error");
                } catch (Exception e) {
                    Log.e(TAG, "onCreateBackupResult failed", e);
                    resolveError(call, "Backup error");
                } finally {
                    call.release(getBridge());
                }
            });
        } catch (RejectedExecutionException e) {
            Log.e(TAG, "onCreateBackupResult rejected", e);
            resolveError(call, "Backup error");
            call.release(getBridge());
        }
    }

    @PluginMethod
    public void backupInspectBackup(PluginCall call) {
        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Backup error");
            return;
        }
        if (!pickerInFlight.compareAndSet(false, true)) {
            resolveError(call, "Backup error");
            return;
        }

        getBridge().executeOnMainThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                startActivityForResult(call, intent, "onInspectBackupResult");
            } catch (Exception e) {
                pickerInFlight.set(false);
                Log.e(TAG, "Failed to launch SAF backup picker", e);
                resolveError(call, "Backup error");
            }
        });
    }

    @ActivityCallback
    private void onInspectBackupResult(PluginCall call, ActivityResult result) {
        pickerInFlight.set(false);
        if (call == null) {
            return;
        }
        Uri uri = extractSafUri(result);
        if (uri == null) {
            JSObject data = new JSObject();
            data.put("canceled", true);
            resolveOk(call, data);
            call.release(getBridge());
            return;
        }

        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Backup error");
            call.release(getBridge());
            return;
        }

        final Context appContext = getContext().getApplicationContext();
        try {
            exec.execute(() -> {
                try {
                    ContentResolver resolver = appContext.getContentResolver();
                    byte[] zipBytes;
                    try (InputStream in = resolver.openInputStream(uri)) {
                        if (in == null) {
                            throw new FateqvizBackup.BackupValidationException("Selected backup path is not a file");
                        }
                        zipBytes = FateqvizBackup.readBoundedZip(in);
                    }
                    FateqvizBackup.InspectedBackup inspected = FateqvizBackup.inspectBackupZip(
                        zipBytes,
                        FateqvizDb.SCHEMA_VERSION
                    );
                    String token = pendingRestores.store(appContext.getCacheDir(), zipBytes);
                    String fileName = queryDisplayName(resolver, uri, "backup.zip");

                    JSObject summary = new JSObject();
                    summary.put("folders", inspected.summary.folders);
                    summary.put("sets", inspected.summary.sets);
                    summary.put("cards", inspected.summary.cards);
                    summary.put("mediaFiles", inspected.summary.mediaFiles);
                    summary.put("exportedAt", inspected.summary.exportedAt);
                    summary.put("schemaVersion", inspected.summary.schemaVersion);

                    JSObject data = new JSObject();
                    data.put("canceled", false);
                    data.put("fileName", fileName);
                    data.put("token", token);
                    data.put("summary", summary);
                    resolveOk(call, data);
                } catch (FateqvizZip.InvalidZipException | FateqvizBackup.BackupValidationException e) {
                    String msg = e.getMessage();
                    resolveError(call, msg != null && !msg.isEmpty() ? msg : "Backup error");
                } catch (Exception e) {
                    Log.e(TAG, "onInspectBackupResult failed", e);
                    resolveError(call, "Backup error");
                } finally {
                    call.release(getBridge());
                }
            });
        } catch (RejectedExecutionException e) {
            Log.e(TAG, "onInspectBackupResult rejected", e);
            resolveError(call, "Backup error");
            call.release(getBridge());
        }
    }

    @PluginMethod
    public void backupRestoreBackup(PluginCall call) {
        Object rawToken = call.getData().opt("token");
        if (!(rawToken instanceof String) || !FateqvizBackup.TOKEN_RE.matcher((String) rawToken).matches()) {
            resolveError(call, "Invalid restore token");
            return;
        }
        final String token = (String) rawToken;
        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            resolveError(call, "Backup error");
            return;
        }
        final Context appContext = getContext().getApplicationContext();
        try {
            exec.execute(() -> {
                File pendingFile = pendingRestores.consume(token);
                if (pendingFile == null || !pendingFile.isFile()) {
                    resolveError(call, "Restore session expired or invalid");
                    return;
                }
                try {
                    byte[] zipBytes = FateqvizBackup.readFileBounded(pendingFile);
                    FateqvizBackup.BackupCounts counts = FateqvizBackup.restoreBackupZip(
                        ensureDb(),
                        appContext,
                        zipBytes
                    );
                    JSObject data = new JSObject();
                    data.put("folders", counts.folders);
                    data.put("sets", counts.sets);
                    data.put("cards", counts.cards);
                    data.put("mediaFiles", counts.mediaFiles);
                    resolveOk(call, data);
                } catch (FateqvizZip.InvalidZipException | FateqvizBackup.BackupValidationException e) {
                    String msg = e.getMessage();
                    resolveError(call, msg != null && !msg.isEmpty() ? msg : "Backup error");
                } catch (Exception e) {
                    Log.e(TAG, "backupRestoreBackup failed", e);
                    resolveError(call, "Backup error");
                } finally {
                    //noinspection ResultOfMethodCallIgnored
                    pendingFile.delete();
                }
            });
        } catch (RejectedExecutionException e) {
            Log.e(TAG, "backupRestoreBackup rejected", e);
            resolveError(call, "Backup error");
        }
    }

    @PluginMethod
    public void backupCancelRestore(PluginCall call) {
        Object rawToken = call.getData().opt("token");
        final String token = rawToken instanceof String ? (String) rawToken : null;
        ExecutorService exec = executor;
        if (exec == null || exec.isShutdown()) {
            if (token != null && !token.isEmpty() && token.length() <= 128) {
                pendingRestores.cancel(token);
            }
            resolveOk(call, null);
            return;
        }
        try {
            exec.execute(() -> {
                try {
                    if (token != null && !token.isEmpty() && token.length() <= 128) {
                        pendingRestores.cancel(token);
                    }
                    resolveOk(call, null);
                } catch (Exception e) {
                    Log.e(TAG, "backupCancelRestore failed", e);
                    resolveError(call, "Backup error");
                }
            });
        } catch (RejectedExecutionException e) {
            if (token != null && !token.isEmpty() && token.length() <= 128) {
                pendingRestores.cancel(token);
            }
            resolveOk(call, null);
        }
    }

    @PluginMethod
    public void copyText(PluginCall call) {
        Object rawText = call.getData().opt("text");
        if (!(rawText instanceof String)) {
            resolveError(call, "Invalid input");
            return;
        }
        final String text = (String) rawText;
        if (text.isEmpty() || text.length() > MAX_COPY_TEXT_LENGTH) {
            resolveError(call, "Invalid input");
            return;
        }

        getBridge().executeOnMainThread(() -> {
            try {
                ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null) {
                    resolveError(call, "Clipboard error");
                    return;
                }
                cm.setPrimaryClip(ClipData.newPlainText("Fateqviz", text));
                resolveOk(call, true);
            } catch (Exception e) {
                Log.e(TAG, "copyText failed", e);
                resolveError(call, "Clipboard error");
            }
        });
    }

    @PluginMethod
    public void setSystemTheme(PluginCall call) {
        Object rawTheme = call.getData().opt("theme");
        if (!(rawTheme instanceof String)) {
            resolveError(call, "Invalid theme");
            return;
        }
        String theme = (String) rawTheme;
        if (!MainActivity.THEME_LIGHT.equals(theme) && !MainActivity.THEME_DARK.equals(theme)) {
            resolveError(call, "Invalid theme");
            return;
        }
        final boolean isDark = MainActivity.THEME_DARK.equals(theme);
        getContext()
            .getSharedPreferences(MainActivity.UI_PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(MainActivity.UI_PREF_THEME, theme)
            .apply();

        getBridge().executeOnMainThread(() -> {
            try {
                MainActivity.applySystemTheme(getActivity(), getBridge().getWebView(), isDark);
                resolveOk(call, true);
            } catch (Exception e) {
                Log.e(TAG, "setSystemTheme failed", e);
                resolveError(call, "Theme error");
            }
        });
    }

    private static Uri extractSafUri(ActivityResult result) {
        if (result == null || result.getResultCode() != Activity.RESULT_OK) {
            return null;
        }
        Intent data = result.getData();
        return data != null ? data.getData() : null;
    }

    private static OutputStream openWriteStream(ContentResolver resolver, Uri uri) throws IOException {
        OutputStream out;
        try {
            out = resolver.openOutputStream(uri, "wt");
        } catch (IllegalArgumentException ignored) {
            out = resolver.openOutputStream(uri);
        }
        if (out == null) {
            throw new IOException("Could not open output stream for selected document");
        }
        return out;
    }

    private static String queryDisplayName(ContentResolver resolver, Uri uri, String fallback) {
        try (Cursor c = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) {
                String name = c.getString(0);
                if (name != null) {
                    String trimmed = name.trim();
                    int slash = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
                    String base = slash >= 0 ? trimmed.substring(slash + 1) : trimmed;
                    if (!base.isEmpty()) {
                        return base;
                    }
                }
            }
        } catch (Exception ignored) {
            // Provider may omit DISPLAY_NAME; fall back to suggested file name.
        }
        return fallback;
    }

    private static boolean isValidExportFileName(String name) {
        if (name == null || name.isEmpty() || name.length() > MAX_DEFAULT_NAME_LENGTH) {
            return false;
        }
        if (
            name.indexOf('\0') >= 0
                || name.contains("/")
                || name.contains("\\")
                || name.contains("..")
        ) {
            return false;
        }
        String lower = name.toLowerCase(Locale.US);
        return (lower.endsWith(".csv") && name.length() > 4) || (lower.endsWith(".json") && name.length() > 5);
    }

    private static void resolveOk(PluginCall call, Object data) {
        JSObject res = new JSObject();
        res.put("ok", true);
        res.put("data", data == null ? JSONObject.NULL : data);
        call.resolve(res);
    }

    private static void resolveError(PluginCall call, String message) {
        JSObject res = new JSObject();
        res.put("ok", false);
        res.put("error", message);
        call.resolve(res);
    }

    private static Long readPositiveId(JSONObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.isNull(key)) {
            return null;
        }
        Object raw = obj.opt(key);
        if (!(raw instanceof Number)) {
            return null;
        }
        double d = ((Number) raw).doubleValue();
        if (!Double.isFinite(d) || d <= 0 || Math.floor(d) != d || d > Long.MAX_VALUE) {
            return null;
        }
        return (long) d;
    }

    private static Object dispatch(FateqvizDb database, Context appContext, String op, JSONObject args)
        throws JSONException {
        switch (op) {
            case "createFolder":
                return database.createFolder(args.getString("name"));
            case "renameFolder":
                return database.renameFolder(args.getLong("id"), args.getString("name"));
            case "deleteFolder":
                database.deleteFolder(args.getLong("id"));
                return null;
            case "listFolders":
                return database.listFolders();
            case "createSet": {
                Long folderId = optNullableLong(args, "folderId");
                String title = args.getString("title");
                String description = args.isNull("description") ? "" : args.getString("description");
                List<FateqvizDb.CardDraft> cards = parseCardDrafts(args.optJSONArray("cards"));
                return database.createSet(folderId, title, description, cards);
            }
            case "updateSet":
                return database.updateSet(
                    args.getLong("id"),
                    args.getString("title"),
                    args.isNull("description") ? "" : args.getString("description")
                );
            case "deleteSet": {
                long setId = args.getLong("id");
                List<String> imagePaths = database.listSetImagePaths(setId);
                database.deleteSet(setId);
                if (!imagePaths.isEmpty()) {
                    FateqvizMedia.cleanupOrphanMedia(database, appContext, imagePaths);
                }
                return null;
            }
            case "getSet":
                return database.getSet(args.getLong("id"));
            case "listSets":
                return database.listSets();
            case "moveSet":
                return database.moveSet(args.getLong("id"), optNullableLong(args, "folderId"));
            case "addCard": {
                int starred = args.isNull("starred") ? 0 : args.getInt("starred");
                return database.addCard(
                    args.getLong("setId"),
                    args.getString("term"),
                    args.getString("definition"),
                    starred
                );
            }
            case "updateCard":
                return database.updateCard(
                    args.getLong("id"),
                    args.getString("term"),
                    args.getString("definition")
                );
            case "deleteCard": {
                long cardId = args.getLong("id");
                String prevImage = database.getCardImagePath(cardId);
                database.deleteCard(cardId);
                if (prevImage != null) {
                    FateqvizMedia.cleanupOrphanMedia(database, appContext, Collections.singletonList(prevImage));
                }
                return null;
            }
            case "listCards":
                return database.listCards(args.getLong("setId"));
            case "reorderCards":
                return database.reorderCards(args.getLong("setId"), parseLongList(args.getJSONArray("orderedIds")));
            case "moveCard":
                return database.moveCard(args.getLong("id"), args.getString("direction"));
            case "toggleStar":
                return database.toggleStar(args.getLong("id"));
            case "getDueSummary":
                return database.getDueSummary(args.getLong("at"));
            case "listDueCards":
                return database.listDueCards(
                    optNullableLong(args, "setId"),
                    args.getLong("at"),
                    args.optBoolean("includeNotDue", false)
                );
            case "getCardStateForReview":
                return database.getCardStateForReview(args.getLong("cardId"));
            case "saveCardReview":
                return database.saveCardReview(
                    args.getLong("cardId"),
                    args.getJSONObject("state"),
                    args.getInt("rating"),
                    args.getInt("correct"),
                    args.getLong("at")
                );
            case "getMatchBest":
                return database.getMatchBest(args.getLong("setId"));
            case "recordMatchSession":
                return database.recordMatchSession(
                    args.getLong("setId"),
                    args.getLong("elapsedMs"),
                    args.getLong("startedAt"),
                    args.getLong("finishedAt")
                );
            case "logStudyAnswers":
                return database.logStudyAnswers(
                    parseStudyLogs(args.getJSONArray("entries")),
                    args.getLong("fallbackNow")
                );
            case "getStatsRaw":
                return database.getStatsRaw(args.getLong("minWindowMs"), args.getLong("maxWindowMs"));
            case "getSetCardHistoryRaw":
                return database.getSetCardHistoryRaw(args.getLong("setId"));
            case "getSettings":
                return database.getSettings();
            case "updateSettings":
                return database.updateSettings(parseSettingEntries(args.getJSONArray("entries")));
            default:
                throw new UnknownOperationException(op);
        }
    }

    private static Long optNullableLong(JSONObject obj, String key) throws JSONException {
        if (obj.isNull(key)) {
            return null;
        }
        return obj.getLong(key);
    }

    private static List<FateqvizDb.CardDraft> parseCardDrafts(JSONArray arr) throws JSONException {
        List<FateqvizDb.CardDraft> list = new ArrayList<>();
        if (arr == null) {
            return list;
        }
        for (int i = 0; i < arr.length(); i++) {
            JSONObject item = arr.getJSONObject(i);
            int starred = item.isNull("starred") ? 0 : item.getInt("starred");
            list.add(new FateqvizDb.CardDraft(item.getString("term"), item.getString("definition"), starred));
        }
        return list;
    }

    private static List<Long> parseLongList(JSONArray arr) throws JSONException {
        List<Long> list = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            list.add(arr.getLong(i));
        }
        return list;
    }

    private static List<FateqvizDb.StudyLogInput> parseStudyLogs(JSONArray arr) throws JSONException {
        List<FateqvizDb.StudyLogInput> list = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            JSONObject item = arr.getJSONObject(i);
            Long reviewedAt = optNullableLong(item, "reviewedAt");
            list.add(
                new FateqvizDb.StudyLogInput(
                    item.getLong("cardId"),
                    item.getString("mode"),
                    item.getInt("correct"),
                    reviewedAt
                )
            );
        }
        return list;
    }

    private static List<Map.Entry<String, String>> parseSettingEntries(JSONArray arr) throws JSONException {
        List<Map.Entry<String, String>> list = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            JSONObject item = arr.getJSONObject(i);
            list.add(new AbstractMap.SimpleImmutableEntry<>(item.getString("key"), item.getString("value")));
        }
        return list;
    }
}
