# Final submission preparation

Internal release checklist with links to public materials. No changes to the
accepted sites are part of this documentation phase. F1/F1.1 owner-run
acceptance evidence is [here](evidence/F1-FINAL-ACCEPTANCE.md).

## Official submission requirements

Consult the [challenge overview](https://cognizant-agenticweb.devpost.com/)
and [official rules](https://cognizant-agenticweb.devpost.com/rules) before
submitting; organizer requirements and the actual Devpost form control.
Requirements checked December 31, 2026:

- The posted deadline is January 11, 2027, at 8:00 AM Pacific Standard Time
  (16:00 UTC). Aim for submission before January 10 rather than at the deadline.
- Supply the working, publicly accessible agentic website. Use
  https://runweave-zac.pages.dev/ as the principal project URL and identify
  https://routeweave-zac.pages.dev/ as its independently hosted specialist.
- Supply a text description, one or more actual website screenshots, and a
  publicly visible YouTube demonstration video under two minutes.
- The video must show the working project in a browser and the entrant's
  own explanation, not AI-generated narration; use original or authorized
  visual and audio material. Avoid credentials, private data and
  unauthorized third-party materials.
- If using Otari, the overview asks for the account email (enter only in
  the intended submission form) and short, truthful feedback about a
  problem or improvement opportunity. Never publish the account email,
  model key, or browser storage in the repository.
- Optional community tools/services can be described and linked. Point
  to the public RouteWeave API, complete ODbL data packs and pack tooling.
  Do not claim third-party adoption or a merged organizer contribution
  without evidence.

Official rules list four equally weighted criteria after Stage 1:
technical implementation, design, potential impact and quality of idea.
The [judge walkthrough](JUDGE-GUIDE.md) connects implementation evidence
to each, without asserting a predicted score.

## Documentation phase

- [x] English, judge-first [README](../README.md)
- [x] [Architecture and consent flows](ARCHITECTURE.md) distinguishing
  direct and model-backed paths
- [x] [Judge walkthrough](JUDGE-GUIDE.md) and verified public example
- [x] [Final technical evidence](evidence/F1-FINAL-ACCEPTANCE.md), with
  real versus scripted model distinction and warning scope
- [x] [Demo recording outline](../DEMO.md), not a fabricated recording
- [ ] Owner review, GitHub render and documentation commit
- [ ] Check organizer pull request status

## Organizer list pull request

[PR #466](https://github.com/cognizant-ai-labs/agentic-web/pull/466)
proposes listing both sites. Its previous owner-provided status was open
pending a maintainer review. The latest status could not be retrieved in
the F2 preparation environment; do not state that it has merged.

The owner can query the public API with PowerShell (no account credential
needed for public metadata):

```powershell
$pr = Invoke-RestMethod -Uri 'https://api.github.com/repos/cognizant-ai-labs/agentic-web/pulls/466' -Headers @{'User-Agent'='RunWeave-release-review'; 'Accept'='application/vnd.github+json'}
$pr | Select-Object number,state,draft,merged,mergeable_state,updated_at,merged_at,html_url
```

If GitHub rate-limits the request, open the PR directly. If merged, no
follow-up is needed. If still open after a reasonable review interval
(including holiday availability), one concise update may help:

> Hi maintainers, both RunWeave and RouteWeave are now publicly deployed and
> have passed the official Stage 1 checker at their root URLs. The official
> partner checker also reported that RouteWeave can be called from RunWeave.
> The project links and descriptions are unchanged. Thanks for reviewing
> the listing when you have a chance!

This is a suggested message only; no comment or PR update has been posted.
Respond to any review on the existing PR; do not open duplicate listings or
pretend a review has happened. Continue the Devpost submission preparation
while awaiting the organizer; the published submission requirements do not
list a merged directory PR as a prerequisite.

## F3 — video and screenshots (not yet recorded)

- [ ] Verify the accepted HTTPS URLs and manually check opt-in live weather.
- [ ] Use a new browser profile with no imported personal history; hide keys.
- [ ] Record the actual accepted build; target 1:45–1:55.
- [ ] Capture real screenshots of (a) RunWeave workout/map, (b) the consent
  card or verified execution trace, and (c) RouteWeave service portal.
- [ ] Check screenshots are current, readable, free of secrets or private
  locations, and retained outside the Git source tree unless deliberately
  reviewed and added. Do not bypass the release audit to upload screenshots.
- [ ] Use the entrant's own English narration; do not fake a provider call
  or result. Edit waits without implying a false speed measurement.
- [ ] Upload the video publicly to YouTube; verify playback without login.
- [ ] Upload at least one genuine website screenshot in the Devpost form.

## F4 / F5 — final submission

- [ ] Review the entered description and judging-criteria mapping.
- [ ] Add primary and specialist site links, source-repo link, developer API,
  public packs and demo link in appropriate fields.
- [ ] Provide actual Otari feedback and required account information in
  Devpost only. State what was observed; don't fabricate provider problems.
- [ ] Verify any third-party license/distribution and usage obligations.
- [ ] Verify the actual submission form and submission confirmation before
  the deadline.
- [ ] Preserve the accepted release commit, public deployment checks and
  redacted evidence. No unnecessary changes to published site assets.
