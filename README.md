# Readywater MCP

티처몰 + 아이스크림몰을 함께 검색하고 비교하는 교사용 통합 쇼핑 MCP 서버입니다.

**GitHub**: https://github.com/reallygood83/readywater

## What It Does

Readywater는 두 교육 쇼핑몰을 같은 `Product` 형태로 정규화합니다.

- 티처몰: `https://shop.teacherville.co.kr`
- 아이스크림몰: `https://i-screammall.co.kr`

지원 도구:

- `search_products` — 티처몰 + 아이스크림몰 통합 검색
- `compare_malls` — 같은 검색어를 두 몰에서 나란히 비교
- `get_product_details` — 출처와 상품번호로 상세 조회
- `recommend_for_lesson` — 학년/수업 주제 기반 추천
- `build_budget_kit` — 예산 안에서 상품 조합
- `clear_cache` — 캐시 초기화

모든 상품 결과에는 구매 가능한 링크가 포함됩니다.

## Install

```bash
git clone https://github.com/reallygood83/readywater.git
cd readywater
npm install
npm run build
```

Claude Code와 Codex에 등록:

```bash
./scripts/setup-claude.sh
```

등록되는 MCP 이름:

- Claude Code: `readywater`
- Codex: `[mcp_servers.readywater]`
- Claude Code slash command: `/rw`
- Codex skill: `$rw` or `rw`

Codex/Claude Code를 완전히 재시작하면 새 MCP가 로드됩니다.

## Manual MCP Config

Claude Code:

```json
{
  "mcpServers": {
    "readywater": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/readywater/dist/combined.js"],
      "description": "티처몰 + 아이스크림몰 통합 교사용 쇼핑 MCP"
    }
  }
}
```

Codex:

```toml
[mcp_servers.readywater]
command = "node"
args = ["/ABSOLUTE/PATH/readywater/dist/combined.js"]
startup_timeout_sec = 30.0
tool_timeout_sec = 120.0
```

## Verify

```bash
npm run typecheck
npm test
npm run build
npm run smoke:mcp
```

## Example Uses

- `/rw 체육 교구를 티처몰과 아이스크림몰에서 비교해줘`
- `$rw 초등 5학년 체육 교구 100만원 예산으로 구성해줘`
- `체육 교구를 티처몰과 아이스크림몰에서 비교해줘`
- `초등 5학년 체육 교구 100만원 예산으로 구성해줘`
- `환경교육 수업 준비물을 두 몰에서 추천해줘`
- `아이스크림몰 상품번호 10742245 상세 확인해줘`

## WebUI Possibility

WebUI 전환 가능성은 높습니다. 핵심 로직은 `CombinedShoppingClient`에 분리되어 있어 Next.js 또는 Express API에서 그대로 호출할 수 있습니다.

자세한 설계는 [docs/webui-possibility.md](docs/webui-possibility.md)를 참고하세요.

## Notes

- 두 몰 모두 공식 공개 API 문서가 아니라 프론트엔드에서 사용하는 내부 엔드포인트를 활용합니다.
- 사이트 구조가 바뀌면 일부 기능이 깨질 수 있습니다.
- 실제 구매 전 가격, 옵션, 배송, 재고는 상세 페이지에서 확인해야 합니다.
