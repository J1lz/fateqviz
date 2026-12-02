package com.fateqviz.app;

import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.AbstractMap;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Capacitor plugin exposing Fateqviz local SQLite operations over a narrow allow-listed op bridge.
 * All database work executes sequentially on a dedicated single-threaded executor.
 */
@CapacitorPlugin(name = "Fateqviz")
public class FateqvizPlugin extends Plugin {

    private static final String TAG = "FateqvizPlugin";

    private ExecutorService executor;
    private FateqvizDb db;

    private static final class UnknownOperationException extends RuntimeException {

        UnknownOperationException(String op) {
            super("Unknown operation: " + op);
        }
    }

    @Override
    public void load() {
        executor = Executors.newSingleThreadExecutor();
    }

    @Override
    protected void handleOnDestroy() {
        ExecutorService exec = executor;
        if (exec == null) {
            return;
        }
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
        try {
            exec.execute(() -> {
                try {
                    FateqvizDb database = ensureDb();
                    Object data = dispatch(database, op, args);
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

    private static void resolveError(PluginCall call, String message) {
        JSObject res = new JSObject();
        res.put("ok", false);
        res.put("error", message);
        call.resolve(res);
    }

    private static Object dispatch(FateqvizDb database, String op, JSONObject args) throws JSONException {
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
            case "deleteSet":
                database.deleteSet(args.getLong("id"));
                return null;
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
            case "deleteCard":
                database.deleteCard(args.getLong("id"));
                return null;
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
