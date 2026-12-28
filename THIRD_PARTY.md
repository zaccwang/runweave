# Third-party software

| Component | Source / licence | Redistribution in this repository |
|---|---|---|
| Official Agentic Web browser runtime | [agentic-web](https://github.com/cognizant-ai-labs/agentic-web), Apache-2.0; original [nsdeploy](https://github.com/cognizant-ai-lab/nsdeploy) commit 53a787c as identified in vendored README | Native browser runtime in both sites. Original licence and README retained. |
| Agentic Web page/bridge templates, local server, and generated network configuration | agentic-web, Apache-2.0 | Adapted to the RunWeave tools, consent, region model and page interface. See LICENSE-agentic-web. |
| Optional prebuilt LangChain runner | Previously shipped upstream minified bundle, containing multiple npm libraries | **Not distributed** here. The current static deployment mode already bypasses the optional LangChain runner (see runtime/index.js). Native agent behavior and official action bridge remain. Do not restore the optional bundle unless all its required third-party licence texts/notices are collected. |
| Python region tools | OSMnx, NumPy, SciPy, lxml, rasterio, Playwright, plus transitive dependencies | Installed separately by contributors, not vendored. Their own licences apply. |
| Web providers | Open-Meteo, Otari, optional model providers selected by users | Remote services, not copied code or bundled ML models. Service terms apply separately from our code licence. |

The project uses the owner's prior official checkout revision
`a5efcf59148eebb7f37a97874532f9f6d03637df` to build the agent networks.
This revision is taken from the validated project workflow; the current
audit did not independently retrieve the upstream checkout. The retained
runtime README identifies its upstream nsdeploy revision and upstream edits.
`docs/runtime-files.sha256` records the contents actually shipped. During
release preparation, compare the runtime and template provenance against the
owner's pinned checkout and retain any additional upstream NOTICE files if
present. Do not substitute latest upstream runtime without retesting.

All native runtime copies retain their original file notices. The optional
minified bundle was excluded because the existing package did not provide a
complete dependency licence inventory. The original product supports native
static mode only; no product functionality relies on that alternative runner.
