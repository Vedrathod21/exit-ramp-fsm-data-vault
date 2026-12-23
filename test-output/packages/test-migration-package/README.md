# EXITRAMP FSM DATA VAULT — Migration Package

**Cloud Dynasty**  
*Beyond Boundaries. Beyond Time.*

## Package Information

| Field | Value |
|-------|-------|
| Package ID | `ff572eae-a712-4386-8ad9-82528509d766` |
| Created | 2026-12-23T09:42:44.495Z |
| Schema Version | 2024.12.exitramp.1 |
| Source System | LegacyFSM-Pro |
| Target Hint | Test Target |

## Entity Counts

- Jobs: 2
- Customers: 2
- Forms: 1
- Media: 2
- Communications: 2

## Contents

```
manifest.json          — Package metadata + checksums
README.md              — This file
data/
  jobs.json
  customers.json
  forms.json
  communications.json
  media-index.json
  snapshot.json
media/                 — Binary media files (photos, docs, etc.)
```

## How to Use

1. Unzip this package (or use the directory as-is).
2. Read `manifest.json` for structure and integrity checksums.
3. Import the JSON files into your target FSM, archive, or data warehouse.
4. Place media files according to the paths in `media-index.json`.

This package is **vendor-neutral**. No proprietary lock-in. Full fidelity of jobs, media, forms and customer communications is preserved.

---
Cloud Dynasty · EXITRAMP FSM DATA VAULT  
Beyond Boundaries. Beyond Time.
