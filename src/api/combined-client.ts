import { client as teachermallClient } from './client.js';
import { iscreamClient } from './iscream-client.js';
import { Product, SearchOptions, SortOption } from '../types/product.js';

export type MallSource = 'all' | 'teachermall' | 'iscream';

interface UnifiedSearchOptions extends SearchOptions {
  source?: MallSource;
}

interface BudgetOptions {
  itemCount?: number;
  source?: MallSource;
  excludeKeywords?: string[];
}

function tagTeachermall(item: Product): Product {
  return {
    ...item,
    mall: 'teachermall',
    mall_name: '티처몰',
  };
}

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[()[\]{}'"“”‘’]/g, ' ').replace(/\s+/g, ' ').trim();
}

function getSpecificTokens(text: string): string[] {
  const generic = new Set(['교구', '준비물', '수업', '학급', '초등', '유치원']);
  return normalizeText(text)
    .split(/\s+/)
    .filter(token => token.length > 1)
    .filter(token => !generic.has(token))
    .filter(token => !/^\d+학년$/.test(token));
}

function productHaystack(item: Product): string {
  return normalizeText([
    item.goods_name,
    item.category_path || '',
    item.provider_name || '',
    item.properties || '',
  ].join(' '));
}

function keywordScore(item: Product, query: string): number {
  const name = normalizeText(item.goods_name);
  const haystack = productHaystack(item);
  const queryNorm = normalizeText(query);
  const tokens = queryNorm.split(/\s+/).filter(token => token.length > 1);

  let score = 0;
  if (name.includes(queryNorm)) score += 220;
  for (const token of tokens) {
    if (name.includes(token)) score += 80;
    else if (haystack.includes(token)) score += 35;
  }

  score += Math.min(item.purchase_count || 0, 1000) * 0.25;
  score += Math.min(item.wish_count || 0, 500) * 0.35;
  score += Math.min(item.review_count || 0, 100) * 3;
  score += (item.average_rating || 0) * 10;
  if (item.category_path) score += 20;
  if (item.shop_url) score += 10;
  if (item.mall === 'teachermall' && /수업|학급|교구|준비물|선생님|티처몰only/i.test(item.goods_name)) score += 35;

  return score;
}

function sortProducts(items: Product[], sort: SortOption, query: string): Product[] {
  return [...items].sort((a, b) => {
    switch (sort) {
      case 'price_low':
        return a.price - b.price;
      case 'price_high':
        return b.price - a.price;
      case 'popular':
        return ((b.purchase_count || 0) + (b.wish_count || 0) + (b.review_count || 0) * 5)
          - ((a.purchase_count || 0) + (a.wish_count || 0) + (a.review_count || 0) * 5);
      case 'newest':
        return new Date(b.regist_date || 0).getTime() - new Date(a.regist_date || 0).getTime();
      case 'relevance':
      default:
        return keywordScore(b, query) - keywordScore(a, query);
    }
  });
}

export class CombinedShoppingClient {
  async searchProducts(query: string, options: UnifiedSearchOptions = {}): Promise<Product[]> {
    const { source = 'all', limit = 12, sort = 'relevance', minPrice, maxPrice, page = 1 } = options;
    const fetchLimit = Math.min(30, Math.max(limit * 2, limit));
    const jobs: Promise<Product[]>[] = [];

    if (source === 'all' || source === 'teachermall') {
      jobs.push(
        teachermallClient.searchProducts(query, { page, limit: fetchLimit, sort, minPrice, maxPrice })
          .then(result => result.items.map(tagTeachermall))
          .catch(() => [])
      );
    }

    if (source === 'all' || source === 'iscream') {
      jobs.push(
        iscreamClient.searchProducts(query, { page, limit: fetchLimit, sort, minPrice, maxPrice })
          .then(result => result.items)
          .catch(() => [])
      );
    }

    const merged = (await Promise.all(jobs)).flat();
    const deduped = Array.from(new Map(merged.map(item => [`${item.mall}:${item.goods_seq}`, item])).values());
    return sortProducts(deduped, sort, query).slice(0, limit);
  }

  async compareMalls(query: string, options: Omit<UnifiedSearchOptions, 'source'> = {}): Promise<{ teachermall: Product[]; iscream: Product[]; combined: Product[] }> {
    const { limit = 6, sort = 'relevance', minPrice, maxPrice, page = 1 } = options;
    const [teachermall, iscream] = await Promise.all([
      this.searchProducts(query, { source: 'teachermall', limit, sort, minPrice, maxPrice, page }),
      this.searchProducts(query, { source: 'iscream', limit, sort, minPrice, maxPrice, page }),
    ]);

    return {
      teachermall,
      iscream,
      combined: sortProducts([...teachermall, ...iscream], sort, query).slice(0, limit * 2),
    };
  }

  async getProductDetail(source: Exclude<MallSource, 'all'>, goodsNo: string): Promise<any> {
    if (source === 'iscream') return iscreamClient.getProductDetail(goodsNo);
    return teachermallClient.getProductDetail(goodsNo);
  }

  async buildBudgetKit(needs: string[], maxBudget: number, options: BudgetOptions = {}) {
    const { itemCount = 8, source = 'all', excludeKeywords = [] } = options;
    const candidates: Product[] = [];

    for (const need of needs) {
      const results = await this.searchProducts(need, {
        source,
        limit: 10,
        sort: 'relevance',
        maxPrice: maxBudget,
      });
      candidates.push(...results);
    }

    const unique = Array.from(new Map(candidates.map(item => [`${item.mall}:${item.goods_seq}`, item])).values())
      .filter(item => {
        const haystack = productHaystack(item);
        const specificTokens = getSpecificTokens(needs.join(' '));
        const hasSpecificMatch = specificTokens.length === 0 || specificTokens.some(token => haystack.includes(token));
        const isExcluded = excludeKeywords.some(keyword => haystack.includes(normalizeText(keyword)));
        return hasSpecificMatch && !isExcluded;
      })
      .sort((a, b) => {
        const aSignal = keywordScore(a, needs.join(' ')) / Math.max(a.price, 500);
        const bSignal = keywordScore(b, needs.join(' ')) / Math.max(b.price, 500);
        return bSignal - aSignal;
      });

    const selected: Product[] = [];
    let totalCost = 0;

    for (const item of unique) {
      if (selected.length >= itemCount) break;
      if (item.price <= 0) continue;
      if (totalCost + item.price <= maxBudget) {
        selected.push(item);
        totalCost += item.price;
      }
    }

    return {
      items: selected,
      totalCost,
      remaining: maxBudget - totalCost,
      allCandidates: unique.slice(0, 20),
    };
  }

  clearCache(): void {
    teachermallClient.clearCache();
    iscreamClient.clearCache();
  }
}

export const combinedClient = new CombinedShoppingClient();
