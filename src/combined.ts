#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { combinedClient, MallSource } from './api/combined-client.js';
import { Product, SortOption } from './types/product.js';

const server = new McpServer({
  name: 'teacher-shopping-mcp',
  version: '0.1.0',
  description: '티처몰 + 아이스크림몰 통합 교사용 쇼핑 MCP — 두 몰을 함께 검색, 비교, 예산 조합합니다.',
});

const sourceSchema = z.enum(['all', 'teachermall', 'iscream']).default('all');
const sortSchema = z.enum(['relevance', 'price_low', 'price_high', 'popular', 'newest']).default('relevance');

function mallLabel(item: Product): string {
  return item.mall_name || (item.mall === 'iscream' ? '아이스크림몰' : '티처몰');
}

function formatProduct(item: Product, index: number): string {
  const priceText = item.consumer_price && item.consumer_price > item.price
    ? `~~${item.consumer_price.toLocaleString()}원~~ → **${item.price.toLocaleString()}원**`
    : `**${item.price.toLocaleString()}원**`;
  const signals = [
    item.purchase_count ? `구매 ${item.purchase_count.toLocaleString()}회` : '',
    item.wish_count ? `찜 ${item.wish_count.toLocaleString()}회` : '',
    item.review_count ? `리뷰 ${item.review_count.toLocaleString()}개` : '',
    item.average_rating ? `평점 ${item.average_rating}` : '',
    item.discount_rate ? `할인 ${item.discount_rate}%` : '',
  ].filter(Boolean).join(' · ');

  return [
    `${index}. **[${item.goods_name}](${item.shop_url})**`,
    `   몰: ${mallLabel(item)}${item.provider_name ? ` · 판매처: ${item.provider_name}` : ''}`,
    `   가격: ${priceText}${signals ? ` (${signals})` : ''}`,
    item.category_path ? `   카테고리: ${item.category_path}` : '',
    `   구매 링크: ${item.shop_url}`,
    item.image_url ? `   이미지: ${item.image_url}` : '',
  ].filter(Boolean).join('\n');
}

server.tool(
  'search_products',
  {
    query: z.string().min(1).describe('검색어 (예: 체육 교구, 5학년 과학, 학급 보상)'),
    source: sourceSchema.describe('검색 대상: all, teachermall, iscream'),
    page: z.number().int().min(1).default(1).describe('페이지 번호'),
    limit: z.number().int().min(1).max(30).default(12).describe('결과 개수'),
    sort: sortSchema.describe('정렬 기준'),
    minPrice: z.number().optional().describe('최소 가격'),
    maxPrice: z.number().optional().describe('최대 가격'),
  },
  async ({ query, source, page, limit, sort, minPrice, maxPrice }) => {
    const items = await combinedClient.searchProducts(query, {
      source: source as MallSource,
      page,
      limit,
      sort: sort as SortOption,
      minPrice,
      maxPrice,
    });

    if (items.length === 0) {
      return { content: [{ type: 'text', text: `검색 결과가 없습니다: ${query}` }] };
    }

    const counts = items.reduce<Record<string, number>>((acc, item) => {
      acc[mallLabel(item)] = (acc[mallLabel(item)] || 0) + 1;
      return acc;
    }, {});
    const countText = Object.entries(counts).map(([mall, count]) => `${mall} ${count}개`).join(', ');
    const text = items.map((item, index) => formatProduct(item, index + 1)).join('\n\n');

    return {
      content: [{
        type: 'text',
        text: `통합 검색 결과: **${query}** (${countText})\n\n${text}`,
      }],
    };
  }
);

server.tool(
  'compare_malls',
  {
    query: z.string().min(1).describe('비교할 검색어'),
    limit: z.number().int().min(1).max(10).default(5).describe('각 몰별 결과 개수'),
    sort: sortSchema.describe('정렬 기준'),
    minPrice: z.number().optional().describe('최소 가격'),
    maxPrice: z.number().optional().describe('최대 가격'),
  },
  async ({ query, limit, sort, minPrice, maxPrice }) => {
    const result = await combinedClient.compareMalls(query, {
      limit,
      sort: sort as SortOption,
      minPrice,
      maxPrice,
    });

    const teachermallText = result.teachermall.length
      ? result.teachermall.map((item, index) => formatProduct(item, index + 1)).join('\n\n')
      : '결과 없음';
    const iscreamText = result.iscream.length
      ? result.iscream.map((item, index) => formatProduct(item, index + 1)).join('\n\n')
      : '결과 없음';

    return {
      content: [{
        type: 'text',
        text: `# 몰별 비교: ${query}\n\n## 티처몰\n\n${teachermallText}\n\n## 아이스크림몰\n\n${iscreamText}`,
      }],
    };
  }
);

server.tool(
  'get_product_details',
  {
    source: z.enum(['teachermall', 'iscream']).describe('상품 출처'),
    goods_no: z.string().or(z.number()).describe('상품 번호'),
  },
  async ({ source, goods_no }) => {
    const detail = await combinedClient.getProductDetail(source, String(goods_no));

    if (detail.error) {
      return { content: [{ type: 'text', text: `상세 조회 실패: ${detail.error}\n구매 링크: ${detail.shop_url}` }] };
    }

    const images = (detail.detail_images || detail.images || []).slice(0, 5).map((url: string) => `- ${url}`).join('\n');
    const text = [
      `# ${detail.goods_name || detail.title || `상품 #${goods_no}`}`,
      '',
      `몰: ${detail.mall_name || (source === 'iscream' ? '아이스크림몰' : '티처몰')}`,
      `가격: ${detail.price ? `${detail.price.toLocaleString()}원` : '확인 필요'}`,
      detail.consumer_price ? `정가: ${detail.consumer_price.toLocaleString()}원` : '',
      detail.provider_name ? `판매처: ${detail.provider_name}` : '',
      detail.category_path ? `카테고리: ${detail.category_path}` : '',
      detail.safety_certification ? `안전 인증: ${detail.safety_certification}` : '',
      detail.review_count ? `리뷰: ${detail.review_count.toLocaleString()}개` : '',
      detail.average_rating ? `평점: ${detail.average_rating}` : '',
      `구매 링크: ${detail.shop_url}`,
      '',
      detail.description ? `## 설명\n${detail.description}` : '',
      images ? `## 이미지\n${images}` : '',
    ].filter(Boolean).join('\n');

    return { content: [{ type: 'text', text }] };
  }
);

server.tool(
  'recommend_for_lesson',
  {
    topic: z.string().min(2).describe('수업 주제/활동 목표'),
    grade: z.string().optional().describe('학년'),
    source: sourceSchema.describe('추천 대상 몰'),
    minPrice: z.number().optional().describe('최소 가격'),
    maxPrice: z.number().optional().describe('최대 가격'),
    limit: z.number().int().min(3).max(20).default(8).describe('추천 개수'),
    excludeKeywords: z.array(z.string()).optional().describe('제외할 키워드'),
  },
  async ({ topic, grade, source, minPrice, maxPrice, limit, excludeKeywords = [] }) => {
    const query = [grade, topic, '교구'].filter(Boolean).join(' ');
    const items = (await combinedClient.searchProducts(query, {
      source: source as MallSource,
      limit: limit + excludeKeywords.length,
      sort: 'relevance',
      minPrice,
      maxPrice,
    })).filter(item => !excludeKeywords.some(keyword => item.goods_name.includes(keyword))).slice(0, limit);

    if (items.length === 0) {
      return { content: [{ type: 'text', text: `추천 결과가 없습니다: ${query}` }] };
    }

    const text = items.map((item, index) => formatProduct(item, index + 1)).join('\n\n');
    return {
      content: [{
        type: 'text',
        text: `# ${topic}${grade ? ` (${grade})` : ''} 수업 준비물 통합 추천\n\n${text}`,
      }],
    };
  }
);

server.tool(
  'build_budget_kit',
  {
    purpose: z.string().min(2).describe('구성 목적 (예: 5학년 체육, 환경교육, 학급 보상)'),
    grade: z.string().optional().describe('학년'),
    maxBudget: z.number().min(1000).describe('최대 예산'),
    itemCount: z.number().int().min(3).max(15).default(8).describe('상품 수'),
    source: sourceSchema.describe('구성 대상 몰'),
    excludeKeywords: z.array(z.string()).optional().describe('제외할 키워드'),
  },
  async ({ purpose, grade, maxBudget, itemCount, source, excludeKeywords = [] }) => {
    const needs = [
      [grade, purpose].filter(Boolean).join(' '),
      purpose,
      `${purpose} 교구`,
      `${purpose} 준비물`,
    ].filter(Boolean);
    const kit = await combinedClient.buildBudgetKit(needs, maxBudget, {
      itemCount,
      source: source as MallSource,
      excludeKeywords,
    });

    const text = kit.items.map((item, index) => formatProduct(item, index + 1)).join('\n\n');
    return {
      content: [{
        type: 'text',
        text: `# 예산 ${maxBudget.toLocaleString()}원 통합 구성: ${purpose}\n\n총액: **${kit.totalCost.toLocaleString()}원** | 남은 예산: **${kit.remaining.toLocaleString()}원**\n\n${text || '예산 내 조합을 찾지 못했습니다.'}`,
      }],
    };
  }
);

server.tool(
  'clear_cache',
  {},
  async () => {
    combinedClient.clearCache();
    return { content: [{ type: 'text', text: '통합 MCP 캐시가 초기화되었습니다.' }] };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Teacher Shopping MCP server started (Teachermall + i-Scream Mall)');
}

main().catch((err) => {
  console.error('Fatal error in Teacher Shopping MCP:', err);
  process.exit(1);
});
