# Antigravity + Stitch MCP, 12 Dec 2026

The Antigravity CLI (`agy`) was connected to the Google Stitch MCP server (`https://stitch.googleapis.com/mcp`,
API key kept outside the repository).

## 1. "List my Stitch projects."

```
You have 2 Stitch projects (and 0 shared projects):

1. NazarAI Patient
   - Resource Name: projects/7352272146037605149
   - Role: OWNER | Visibility: PRIVATE | Type: DESIGN_V2 | Origin: WEB
   - Created: 2026-12-12T08:44:34.867115Z
   - Updated: 2026-12-12T09:01:36.254234Z

2. (Untitled)
   - Resource Name: projects/359155520261596930
```

## 2. Fetch the design and record it in DESIGN.md

The agent fetched the project, the screen "My Results — NazarAI"
(`projects/7352272146037605149/screens/node_9602864701459138046`) and its "Aperture — NazarAI Design System" theme
over MCP, compared them with `frontend/app/my/` and `frontend/app/globals.css`, and wrote the section
"Patient results screen (from Stitch)" at the end of `DESIGN.md`: the layout, a colour mapping from every Stitch
token to our existing CSS tokens, which component implements each part, and the deliberate differences.
