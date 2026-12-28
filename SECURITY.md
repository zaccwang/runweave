# Security and privacy

This is a browser-based research preview, with no guarantee of route or weather
safety. Do not paste credentials, addresses, sensitive activity history or
private trace receipts into issues. If repository private vulnerability
reporting is enabled, use GitHub's Security > Report a vulnerability.
Otherwise ask the maintainer for a private reporting channel without posting
exploit details or personal data publicly.

The official browser runtime provides visitor BYOK and consent. Model chats
and tool results go to the chosen model service; activity history remains
local in the page. A selected map origin may be revealed by a separately
approved direct map request; review the actual payload before allowing.
Weather provider sees city-grid coordinates and ordinary request metadata.
The public graph database is public by design. The per-frame compute limit
is not server-side abuse protection. Do not assume any cryptographic privacy
or full security audit from the acceptance tests.

If a real key was committed, revoke/rotate it immediately and remove it from
Git history; deletion in a later commit is not sufficient. Never commit your
Otari/OpenRouter key or copied browser storage.
