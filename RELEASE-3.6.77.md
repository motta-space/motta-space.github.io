# Gravity Studio 3.6.77 — hosted catch-up

21 December 2026. Updates the hosted 3.6.44 release using the matching 3.6.77 modular source archive. The source archive descends from the deployed 3.6.44 release. The root portfolio, portfolio.html, /studio/ and /lab/ navigation, prior release HTML files, and unrelated assets remain intact. Private offline editor and development-only files are not published.

Includes the cumulative 3.6.45–77 instrument, sequencer, performance, recording, session, and cue-scheduler improvements. Latest 3.6.77 prevents an in-callback scheduling advance from deferring a due cue recall. Updated Lab studies and ten-instrument download match the hosted studies byte-for-byte.

Validation: all 78 packaged Node regression suites passed (including the original 3.6.73 baseline test); 85 executable hosted JavaScript bodies passed syntax checks, and explicit local page references resolve. Prior release QA recorded real Chromium dense ten-instrument recording and 32-cue arrangement passes. Fresh local browser execution was unavailable in the deployment workspace; physical-device, Safari and subjective audio review remain open.

Previous source, offline builds and historical release commits are retained.
