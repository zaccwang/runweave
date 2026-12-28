# Contributing

1. Open an issue identifying a reproducible problem or proposed region/capability.
2. Run `python tools/sync_regions.py` and `node --test tests/*.test.mjs`.
3. For data changes, keep provenance, ODbL notices, exact source hashes,
   benchmark reports and review the reproducibility/region qualification gate.
   Do not substitute a different provider or raw private file without checking
   its redistribution rights. Data and code have separate licences.
4. Only commit material you have the right to contribute under its applicable
   licence. Preserve upstream notices. Do not add secrets, uploaded activity
   history, private origin coordinates, or browser logs.
5. Use `python tools/audit_release.py --staged` after staging; CI runs the
   deterministic suite and checks the built data/attribution. For new assets
   review preflight findings rather than bypassing them.

Describe the change and tests, not unsupported safety or performance claims.
