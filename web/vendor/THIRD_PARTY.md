# Third-party runtime assets

All assets are pinned and served locally. Runtime CDN access is not allowed by the application CSP.

| Package | Version | Asset SHA-256 | Official usage source |
|---|---:|---|---|
| markdown-it | 14.1.0 | `38c70a1e7ca91ab40e2d9e6e60129851a717ed1c7d4acbbdd41bf9503791cf68` | https://github.com/markdown-it/markdown-it |
| markdown-it-mark | 4.0.0 | `68a50a0e42702e482f403eaa7f36446341313dfa6b4c502bc4f4b689a2caa203` | https://github.com/markdown-it/markdown-it-mark |
| markdown-it-task-lists | 2.1.1 | `4f3b23f41bb3787957da2602fbccc4df0d017928c1fce62583159e096b832a81` | https://github.com/revin/markdown-it-task-lists |
| DOMPurify | 3.5.1 | `a13be6d8a4a810f42894a3112b219d642e403146100afee22d923a0ae9476d64` | https://github.com/cure53/DOMPurify |
| Mermaid | 11.12.0 | `07e37dfa97b337ccc85365d57eddf99b9706f09db3b59b260d0333b23b343c4b` | https://mermaid.js.org/config/usage.html |
| highlight.js | 11.12.0 | `8ab71eb09c51f501e5e25157d9cff100e46cc29bcbfc744d0b746d451fca7f53` | https://highlightjs.org/usage/ |

Each package directory contains its upstream license. markdown-it-task-lists uses ISC; the other packages use MIT.

Mermaid is vendored as its browser distribution. Web 0.1 invokes it only for `flowchart`/`graph`; other Mermaid diagram types are rejected before rendering. Version 11.12.0 avoids Mermaid 12's Safari 17.4+ baseline. The app uses `securityLevel: "strict"`, a custom `base` theme, and sanitizes both SVG and XHTML labels with DOMPurify's `foreignobject` integration point.
