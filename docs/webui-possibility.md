# Teacher Shopping MCP WebUI Possibility

## Short Verdict

WebUI conversion is highly feasible. The current combined MCP already separates the important business logic into API clients:

- `TeachervilleClient`
- `IscreamMallClient`
- `CombinedShoppingClient`

That means a WebUI does not need to speak MCP directly. It can import `CombinedShoppingClient` or call a thin HTTP API wrapper around it.

## Recommended Architecture

```text
Browser WebUI
  -> Next.js / Express API routes
    -> CombinedShoppingClient
      -> Teachermall internal API
      -> i-Scream Mall gateway API
```

## Best First WebUI

Build a small search-and-budget dashboard with:

- Search input
- Mall filter: All / Teachermall / i-Scream Mall
- Sort: relevance / popular / price low / price high / newest
- Budget input
- Grade and purpose fields
- Result cards with price, mall badge, review/popularity signals, image, and purchase link
- Compare view: Teachermall column vs i-Scream Mall column
- Budget kit table with total and remaining budget

## Why This Is Easier Than It Looks

The MCP server is only the transport layer. The hard parts are already reusable:

- Product normalization lives in the clients.
- Both malls produce the same `Product` shape.
- Purchase links are deterministic.
- Budget kit generation is in `CombinedShoppingClient`.

## Implementation Options

### Option A: Local Next.js App

Best for a polished internal demo.

- Pros: fast UI iteration, easy cards/tables/filtering, easy deployment to Vercel
- Cons: adds a separate frontend project

### Option B: Express API + Static HTML

Best for a lightweight proof of concept.

- Pros: minimal moving parts, can live in this repo
- Cons: less polished UI unless more frontend work is added

### Option C: Chat UI First

Best if the goal is AI search UX instead of a shopping catalog.

- Use one prompt box.
- The backend calls `CombinedShoppingClient`.
- Return structured JSON plus a natural-language recommendation.
- This is closest to the planned "AI search area" on Teachermall.

## Suggested First Endpoint Set

- `GET /api/search?q=체육%20교구&source=all`
- `GET /api/compare?q=체육%20교구`
- `POST /api/budget-kit`
- `GET /api/product/:source/:goodsNo`

## Risks

- Both malls use internal, undocumented endpoints.
- Rate limiting and cache policy should be added before public usage.
- Product prices and stock should be refreshed near purchase time.
- The UI must clearly mark source mall and always show the purchase link.

## Product Direction

For Teachermall, the best WebUI is not a generic shopping search page. The strongest version is an "AI school purchasing assistant":

- Teacher enters grade, subject, activity, budget.
- WebUI compares Teachermall and i-Scream Mall.
- Teachermall results receive extra value when they include lesson context, classroom kits, or teacher-curated bundles.
- Output includes purchase links, budget table, and activity usage notes.

