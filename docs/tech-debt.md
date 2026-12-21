# Technical debt

No new TODO in code without a row here. R-TODO-DEBT matches the first column.

ID | Area | Description | Impact | Added
---|---|---|---|---
DEBT-001 | Gaming | 40-player slither/paperio collision detection and paperio territory diffing require spatial hashing (uniform grid or quadtree); naive O(N²) will not sustain 30Hz tick. | Required before 8b multiplayer engines | Phase 8a-S3A
MEDIA-1 | Feed | sharp re-encodes untrusted images | Track codec updates | Phase 2
MEDIA-2 | Feed | aws4fetch signs private S3 URLs | Verify provider compatibility on deployment | Phase 2
TECH-1 | Tech Club | react-markdown renders Markdown without injecting raw HTML | Track parser updates | Phase 6
GAME-1 | Chess | chess.js implements legal move and terminal rules via ADR-0014 | Track compatible releases | Phase 8a-S1
GAME-2 | Gaming | socket.io-client promoted from root test dependency into web runtime for live rooms | Keep versions aligned | Phase 8a-S1
GAME-3 | Competition | Open registration deferred; participants selected at creation | Future registration workflow | Phase 8a-S2
