---
name: rw
description: 티처몰 + 아이스크림몰 통합 쇼핑 MCP(readywater)로 교사용 상품 검색, 비교, 추천, 예산 구성을 수행합니다.
---

# Readywater Shopping Skill

Use the `readywater` MCP server for teacher shopping requests that mention 티처몰, 아이스크림몰, 교구, 준비물, 수업, 학급운영, 예산 구성, 상품 비교, or purchase links.

## Tool Routing

Prefer these MCP tools:

- `mcp__readywater__search_products` for general cross-mall product search.
- `mcp__readywater__compare_malls` for side-by-side Teachermall vs i-Scream Mall comparison.
- `mcp__readywater__recommend_for_lesson` for grade/topic/activity recommendations.
- `mcp__readywater__build_budget_kit` when a budget is specified.
- `mcp__readywater__get_product_details` for a known source and product number.
- `mcp__readywater__clear_cache` only for debugging stale results.

If the exact MCP tool names are exposed with a different prefix, use the available `readywater` tools shown by Codex.

## Response Rules

- Always include purchase links for every recommended product.
- Clearly mark the mall: 티처몰 or 아이스크림몰.
- Include price, total budget, and remaining budget when relevant.
- Explain concrete classroom or lesson activity uses when the user asks for recommendations.
- If the user asks for a saved document, save it to the requested path and verify the file exists.

## Common Invocations

```text
$rw 체육 교구를 티처몰과 아이스크림몰에서 비교해줘
rw 초등 5학년 체육 교구 100만원 예산으로 구성해줘
rw 환경교육 수업 준비물을 두 몰에서 추천해줘
rw 아이스크림몰 10742245 상세 확인해줘
```

