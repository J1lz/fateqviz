# Fateqviz Export and Backup Formats

This document describes the offline file formats produced and accepted by Fateqviz:

1. Full backup archive (`.zip`, format `fateqviz-backup`).
2. Single-set JSON export (`.json`, format `fateqviz-set`).
3. Single-set CSV export (`.csv`, RFC 4180 UTF-8).

All formats are self-contained, local, and require no network connection.

## 1. Full Backup Archive (`.zip`)

A full backup is a standard PKZIP archive (UTF-8 filenames, Stored or Deflate compression, CRC-32 verified) with the following layout:

```text
fateqviz-backup-YYYY-MM-DD.zip
├── data.json
└── media/
    └── <relative media files, if any>
```

Rules for archive entries:
- `data.json` must appear at the root of the archive.
- Optional media assets live under `media/` using POSIX forward-slash relative paths (for example, `media/img-01.png` or `media/sub/diagram.png`).
- When no local media files exist, the archive contains only `data.json`.
- Unknown top-level entries, duplicate entry names, absolute paths, Windows drive letters, null bytes, and `..` path traversal segments are rejected.
- Encrypted archives, multi-disk archives, ZIP64 archives, and archives exceeding 10,000 entries or 50 MB uncompressed are rejected.

### `data.json` Schema (`format: "fateqviz-backup"`, `formatVersion: 1`)

Top-level object:

```json
{
  "format": "fateqviz-backup",
  "formatVersion": 1,
  "schemaVersion": 1,
  "appVersion": "0.0.1",
  "exportedAt": "2026-11-30T00:00:00.000Z",
  "data": {
    "folders": [],
    "sets": [],
    "cards": [],
    "card_state": [],
    "review_log": [],
    "sessions": [],
    "settings": []
  }
}
```

Top-level fields:
- `format`: fixed string `"fateqviz-backup"`.
- `formatVersion`: integer `1`.
- `schemaVersion`: SQLite `PRAGMA user_version` of the exported database (must satisfy `1 <= schemaVersion <= current app schema version`).
- `appVersion`: Fateqviz application version string that created the backup.
- `exportedAt`: ISO 8601 UTC timestamp string.
- `data`: deterministic snapshot of all 7 SQLite tables, ordered by primary key (`id`, `card_id`, or `key`).

#### Table Columns

1. `folders` (`ORDER BY id`)
   - `id`: positive integer primary key
   - `name`: string (1 to 100 chars)
   - `created_at`: integer Unix timestamp (ms)
2. `sets` (`ORDER BY id`)
   - `id`: positive integer primary key
   - `folder_id`: integer referencing `folders.id`, or `null`
   - `title`: string (1 to 200 chars)
   - `description`: string (0 to 2000 chars)
   - `created_at`: integer Unix timestamp (ms)
   - `updated_at`: integer Unix timestamp (ms)
3. `cards` (`ORDER BY id`)
   - `id`: positive integer primary key
   - `set_id`: integer referencing `sets.id`
   - `position`: non-negative integer card order within the set
   - `term`: string (1 to 5000 chars)
   - `definition`: string (1 to 5000 chars)
   - `image_path`: safe relative path string, or `null`
   - `starred`: `0` or `1`
4. `card_state` (`ORDER BY card_id`)
   - `card_id`: integer primary key referencing `cards.id`
   - `due`: integer Unix timestamp (ms)
   - `stability`: finite number
   - `difficulty`: finite number
   - `reps`: non-negative integer
   - `lapses`: non-negative integer
   - `state`: non-negative integer
   - `last_review`: integer Unix timestamp (ms), or `null`
5. `review_log` (`ORDER BY id`)
   - `id`: positive integer primary key
   - `card_id`: integer referencing `cards.id`
   - `mode`: non-empty string (study mode name)
   - `rating`: integer, or `null`
   - `correct`: `0` or `1`
   - `reviewed_at`: integer Unix timestamp (ms)
6. `sessions` (`ORDER BY id`)
   - `id`: positive integer primary key
   - `set_id`: integer referencing `sets.id`
   - `mode`: non-empty string
   - `started_at`: integer Unix timestamp (ms)
   - `finished_at`: integer Unix timestamp (ms), or `null`
   - `score`: finite number, or `null`
7. `settings` (`ORDER BY key`)
   - `key`: non-empty string primary key
   - `value`: string

## 2. Single-Set JSON Export (`.json`)

Used to share or archive a single study set while keeping its description and starred card flags. It imports cleanly back through the Fateqviz Import page.

```json
{
  "format": "fateqviz-set",
  "version": 1,
  "exportedAt": "2026-11-30T00:00:00.000Z",
  "set": {
    "title": "Sample set",
    "description": "Optional description"
  },
  "cards": [
    {
      "term": "Hello",
      "definition": "Привет",
      "starred": 1
    }
  ]
}
```

Validation rules on import:
- UTF-8 encoding (optional leading BOM stripped).
- `format` must equal `"fateqviz-set"` and `version` must equal `1`.
- `set.title`: non-empty string up to 200 characters; `set.description`: string up to 2000 characters.
- `cards`: array of 1 to 1000 card objects, each with non-empty `term` and `definition` (up to 5000 characters each) and `starred` equal to `0` or `1` (defaults to `0` if omitted).

## 3. Single-Set CSV Export (`.csv`)

Used for spreadsheets and plain-text exchange with other flashcard tools:
- UTF-8 encoded, RFC 4180 compliant, `\r\n` line endings.
- Exactly two columns per row: `term,definition` (no header row).
- Any field containing `,`, `"`, `\n`, `\r`, or leading/trailing whitespace is wrapped in double quotes `"..."` with internal quotes doubled as `""`.
- Round-trips cleanly when imported back into Fateqviz with the Comma separator.

## 4. Restore Safety Guarantees

Restoring a full backup replaces all existing Fateqviz data, so the following safeguards are enforced before and during restore:

1. **Inspection before confirmation**: the `.zip` archive is parsed, CRC-checked, path-checked, and fully validated (including format, version, schema version, field limits, and foreign-key integrity across all 7 tables) before showing the confirmation dialog. Invalid archives are rejected without modifying the database or `media/`.
2. **Mandatory confirmation dialog**: the UI displays the chosen filename, export date, and counts of folders, sets, cards, and media files, requiring explicit user confirmation. Canceling discards the pending restore token and leaves all data untouched.
3. **Path-traversal protection**: every archive entry and media target path is verified against traversal (`..`), absolute paths, drive letters, null bytes, and Windows-invalid path segments, and media extraction verifies every resolved file stays inside the staging directory.
4. **Pre-restore safety copy**: before altering the database, Fateqviz runs `PRAGMA wal_checkpoint(TRUNCATE)` and copies the live SQLite file into `<dataDir>/backups/fateqviz.db.pre-restore.<timestamp>.bak`.
5. **Atomic SQLite transaction**: all 7 tables are cleared in reverse foreign-key order and repopulated with exact IDs and timestamps inside a single SQLite transaction (`foreign_keys = ON`). Any error rolls back the entire database atomically.
6. **Staged media swap**: media files are written to a temporary staging folder and swapped into `<dataDir>/media/` only after the database transaction commits, removing stale files cleanly.
