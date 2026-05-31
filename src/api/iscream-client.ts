import { Product, SearchOptions, SearchResult } from '../types/product.js';

const SITE_URL = 'https://i-screammall.co.kr';
const API_URL = 'https://gw.i-screammall.co.kr';
const CDN_URL = 'https://cdn.i-screammall.co.kr';

const DEFAULT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
  'Content-Type': 'application/json',
  'Cookie': 'site_no=312; lang_cd=ko; mall_no=1;',
  'Origin': SITE_URL,
  'Referer': `${SITE_URL}/`,
};

function parseNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value !== 'string') return 0;
  const cleaned = value.replace(/[^0-9.]/g, '');
  if (!cleaned) return 0;
  return Number(cleaned) || 0;
}

function buildImageUrl(path: string | undefined): string {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return `${CDN_URL}/${path.replace(/^\/+/, '')}`;
}

function buildShopUrl(goodsNo: string): string {
  return `${SITE_URL}/goods/detail/${goodsNo}`;
}

function mapSearchItemToProduct(item: any): Product {
  const goodsNo = String(item.goodsNo || '');
  const category = Array.isArray(item.dispCtgNo) && item.dispCtgNo.length > 0
    ? item.dispCtgNo[0]?.ctgFullPathNm
    : undefined;

  return {
    goods_seq: goodsNo,
    goods_name: item.goodsNm || '',
    price: parseNumber(item.aplyPrc || item.salePrc),
    consumer_price: parseNumber(item.rcntSalePrc) || undefined,
    image_url: buildImageUrl(item.goodsRepImgPathNm),
    shop_url: buildShopUrl(goodsNo),
    mall: 'iscream',
    mall_name: '아이스크림몰',
    provider_name: item.mshopNm || item.brandNm,
    wish_count: parseNumber(item.wishListCnt) || undefined,
    review_count: parseNumber(item.goodsRevCnt) || undefined,
    average_rating: parseNumber(item.goodsRevStarscrAvgVal) || undefined,
    discount_rate: parseNumber(item.dcRate) || undefined,
    category_path: category,
    sale_status: item.saleStatCd,
    regist_date: item.goodsRegDtm || undefined,
    badges: [
      ...(item.brandNm ? [String(item.brandNm)] : []),
      ...((item.btmDispIconList || []).map((icon: any) => icon.iconNm).filter(Boolean)),
    ],
  };
}

function mapDetailToProduct(payload: any, goodsNo: string): Product & { description?: string; safety_certification?: string; detail_images?: string[] } {
  const base = payload?.prGoodsBase || {};
  const brand = payload?.prBrandMst || {};
  const review = payload?.revSummaryDto || {};
  const safety = Array.isArray(payload?.prGoodsSafeCertiHist) ? payload.prGoodsSafeCertiHist[0] : undefined;
  const contents = Array.isArray(payload?.prGoodsContInfo) ? payload.prGoodsContInfo : [];
  const descriptionHtml = contents.map((item: any) => item.goodsDtlDesc).filter(Boolean).join('\n');
  const detailImages = [...descriptionHtml.matchAll(/<img[^>]+src=["']([^"']+)["']/g)].map(match => match[1]);

  return {
    goods_seq: goodsNo,
    goods_name: base.goodsNm || `상품 #${goodsNo}`,
    price: parseNumber(base.salePrc || base.orgSalePrc),
    consumer_price: parseNumber(base.norPrc) || undefined,
    image_url: '',
    shop_url: buildShopUrl(goodsNo),
    mall: 'iscream',
    mall_name: '아이스크림몰',
    provider_name: base.mshopNm || brand.brandNm || base.entrNm,
    review_count: parseNumber(review.revTotCnt) || undefined,
    average_rating: parseNumber(review.avgScr) || undefined,
    discount_rate: parseNumber(base.saleRate) || undefined,
    category_path: base.dispCtgNm,
    sale_status: base.saleStatCd,
    regist_date: base.goodsRegDtm || undefined,
    safety_certification: safety?.safeCertiNm,
    detail_images: detailImages.slice(0, 8),
    description: descriptionHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 900),
  };
}

export class IscreamMallClient {
  private cache = new Map<string, { data: unknown; expires: number }>();
  private readonly cacheTtlMs: number;

  constructor(cacheTtlMinutes = 30) {
    this.cacheTtlMs = cacheTtlMinutes * 60 * 1000;
  }

  private getCacheKey(endpoint: string, params: Record<string, unknown>): string {
    const sorted = Object.keys(params)
      .sort()
      .map(key => `${key}=${Array.isArray(params[key]) ? params[key].join(',') : params[key] ?? ''}`)
      .join('&');
    return `${endpoint}?${sorted}`;
  }

  private getFromCache<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expires) {
      this.cache.delete(key);
      return null;
    }
    return entry.data as T;
  }

  private setCache(key: string, data: unknown): void {
    this.cache.set(key, { data, expires: Date.now() + this.cacheTtlMs });
  }

  private async fetchJson<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...DEFAULT_HEADERS,
        ...(options.headers || {}),
      },
    });

    if (!response.ok) {
      throw new Error(`i-Scream Mall API request failed: ${response.status} ${response.statusText}`);
    }

    const json = await response.json() as any;
    if (json.code && json.code !== '0000') {
      throw new Error(`i-Scream Mall API error: ${json.code} ${json.message || ''}`.trim());
    }

    return json as T;
  }

  async searchProducts(query: string, options: SearchOptions = {}): Promise<SearchResult> {
    const { page = 1, limit = 12, sort = 'relevance', minPrice, maxPrice } = options;
    const cacheKey = this.getCacheKey('iscream-search', { query, page, limit, sort, minPrice, maxPrice });
    const cached = this.getFromCache<SearchResult>(cacheKey);
    if (cached) return cached;

    const body = {
      siteNo: 312,
      langCd: 'ko',
      size: Math.min(50, Math.max(limit * 3, limit)),
      from: page,
      searchWord: query,
      ctgNoList: [],
      filters: '',
      sortField: '',
      sort: '',
      researchWords: [],
      excludedSearchWords: [],
      excludedFilters: '',
      entrNo: '',
      icePbYn: '',
      researchWord: '',
      isbnYn: '',
      kcCertOnly: '',
    };

    const raw = await this.fetchJson<any>('/api/goods/v1/search/product', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    let items = (raw.payload?.searchDataList || []).map(mapSearchItemToProduct) as Product[];

    items = items.filter(item => {
      if (minPrice && item.price < minPrice) return false;
      if (maxPrice && item.price > maxPrice) return false;
      return item.goods_seq && item.goods_name;
    });

    items.sort((a, b) => {
      switch (sort) {
        case 'price_low':
          return a.price - b.price;
        case 'price_high':
          return b.price - a.price;
        case 'popular':
          return (b.wish_count || 0) + (b.review_count || 0) * 5 - ((a.wish_count || 0) + (a.review_count || 0) * 5);
        case 'newest':
          return new Date(b.regist_date || 0).getTime() - new Date(a.regist_date || 0).getTime();
        case 'relevance':
        default:
          return 0;
      }
    });

    const result: SearchResult = {
      query,
      page,
      total_count: parseNumber(raw.payload?.totalCount) || undefined,
      items: items.slice(0, limit),
      has_more: items.length > limit || parseNumber(raw.payload?.totalCount) > page * limit,
    };

    this.setCache(cacheKey, result);
    return result;
  }

  async getProductDetail(goodsNo: string): Promise<any> {
    const cacheKey = `iscream-detail:${goodsNo}`;
    const cached = this.getFromCache<any>(cacheKey);
    if (cached) return cached;

    try {
      const raw = await this.fetchJson<any>(`/api/goods/v1/detail/goodsDetail?goodsNo=${encodeURIComponent(goodsNo)}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      const detail = mapDetailToProduct(raw.payload, goodsNo);
      this.setCache(cacheKey, detail);
      return detail;
    } catch (error) {
      return {
        goods_seq: goodsNo,
        mall: 'iscream',
        mall_name: '아이스크림몰',
        shop_url: buildShopUrl(goodsNo),
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  clearCache(): void {
    this.cache.clear();
  }
}

export const iscreamClient = new IscreamMallClient(30);
