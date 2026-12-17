import { useMemo, useState } from 'react';
import { ArrowUpDown, Check, Search, ShoppingCart } from 'lucide-react';
import type { Product } from '../types';

interface PriceCompareViewProps {
  products: Product[];
  selectedIds: number[];
  cartQuantities?: Record<number, number>;
  onAddToCart?: (product: Product, quantity?: number) => void;
  onToggleSelect: (id: number) => void;
  onClearSelected: () => void;
  onInspectProduct: (product: Product) => void;
}

type CompareScope = 'All' | 'Vegetables' | 'Fruits' | 'Shortlisted';

export function PriceCompareView({
  products,
  selectedIds,
  cartQuantities = {},
  onAddToCart,
  onToggleSelect,
  onClearSelected,
  onInspectProduct,
}: PriceCompareViewProps) {
  const [scope, setScope] = useState<CompareScope>('All');
  const [query, setQuery] = useState('');

  const rowsToCompare = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => {
        if (scope === 'Shortlisted' && !selectedIds.includes(p.product_id)) return false;
        if ((scope === 'Vegetables' || scope === 'Fruits') && p.category !== scope) return false;
        if (q) {
          const hay = `${p.product_name} ${p.farm_name} ${p.location} ${p.category}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const savA = a.market_price && a.market_price > a.price ? (a.market_price - a.price) / a.market_price : 0;
        const savB = b.market_price && b.market_price > b.price ? (b.market_price - b.price) / b.market_price : 0;
        return savB - savA || a.price - b.price;
      });
  }, [products, scope, selectedIds, query]);

  const summary = useMemo(() => {
    const withMarket = rowsToCompare.filter((r) => r.market_price && r.market_price > r.price);
    if (withMarket.length === 0) {
      return { avgSavingsPct: 0, count: rowsToCompare.length };
    }
    const totalPct = withMarket.reduce((acc, r) => {
      const m = r.market_price || r.price;
      return acc + ((m - r.price) / m) * 100;
    }, 0);
    return {
      avgSavingsPct: Math.round(totalPct / withMarket.length),
      count: rowsToCompare.length,
    };
  }, [rowsToCompare]);

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E2E7E0]">
        <div className="max-w-2xl">
          <div className="text-xs font-medium text-[#3E5245] mb-1">
            Karnataka Daily Rate Sheet · HOPCOMS &amp; APMC Retail Benchmark vs Farm Gate
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#17211B] tracking-tight text-balance">
            Karnataka Market Today vs Direct Farm Price
          </h1>
          <p className="text-sm text-[#4F5D54] mt-2 leading-relaxed">
            Compare direct-from-grower rates across Kolar, Kodagu, Mandya, and Chikkamagaluru against today&apos;s prevailing Karnataka retail market prices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F5F2] rounded-lg">
          {(['All', 'Vegetables', 'Fruits', 'Shortlisted'] as CompareScope[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setScope(tab)}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                scope === tab ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
              }`}
            >
              {tab === 'Shortlisted' ? `Shortlisted (${selectedIds.length})` : tab}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-white border border-[#E2E7E0] rounded-xl p-4">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-[#5C6B61] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by Indian vegetable, fruit, farm, or Karnataka district..."
            aria-label="Filter price comparison sheet"
            className="w-full pl-10 pr-4 py-2 text-sm bg-[#FAFBF9] border border-[#D4DDD2] rounded-lg focus:outline-none focus:bg-white focus:border-[#1B4332]"
          />
        </div>

        <div className="md:col-span-6 flex flex-wrap items-center justify-between md:justify-end gap-6 text-xs text-[#4F5D54]">
          <div>
            Showing <span className="font-mono font-semibold text-[#17211B] tabular-nums">{summary.count}</span> produce lots
          </div>
          {summary.avgSavingsPct > 0 && (
            <div>
              Avg. Direct Savings:{' '}
              <span className="font-mono font-semibold text-[#15803D] tabular-nums">{summary.avgSavingsPct}% below market</span>
            </div>
          )}
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={onClearSelected}
              className="font-medium text-[#B91C1C] hover:underline whitespace-nowrap shrink-0"
            >
              Clear Shortlist
            </button>
          )}
        </div>
      </div>

      {rowsToCompare.length === 0 ? (
        <div className="bg-white border border-[#E2E7E0] rounded-xl p-12 text-center space-y-3">
          <ArrowUpDown className="w-8 h-8 text-[#5C6B61] mx-auto" strokeWidth={1.5} />
          <div className="text-base font-semibold text-[#17211B]">No produce matched your comparison filter</div>
          <p className="text-sm text-[#4F5D54] max-w-md mx-auto">
            {scope === 'Shortlisted'
              ? 'Click "Compare" on any produce card in the Marketplace or switch to All to view today’s Karnataka market rates.'
              : 'Clear your search filter to inspect all Karnataka vegetables and fruits.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E7E0] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E7E0] bg-[#FAFBF9] text-xs font-semibold text-[#3E5245]">
                <th className="py-3.5 px-5">Produce &amp; Farm</th>
                <th className="py-3.5 px-4">Karnataka District</th>
                <th className="py-3.5 px-4 text-right">Direct Farm Price</th>
                <th className="py-3.5 px-4 text-right">Karnataka Market Today</th>
                <th className="py-3.5 px-4 text-right">Direct Savings</th>
                <th className="py-3.5 px-4 text-right">Stock</th>
                <th className="py-3.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EC] text-sm">
              {rowsToCompare.map((item) => {
                const isChecked = selectedIds.includes(item.product_id);
                const marketPrice = item.market_price ?? null;
                const savings = marketPrice && marketPrice > item.price ? marketPrice - item.price : 0;
                const savingsPct = marketPrice && savings > 0 ? Math.round((savings / marketPrice) * 100) : 0;

                return (
                  <tr key={item.product_id} className="hover:bg-[#FAFBF9] transition-colors">
                    <td className="py-4 px-5">
                      <div className="font-semibold text-[#17211B]">{item.product_name}</div>
                      <div className="text-xs text-[#5C6B61] mt-0.5">
                        {item.farm_name} · {item.category}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-xs text-[#4F5D54]">{item.location}</td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums">
                      <div className="font-semibold text-[#17211B]">
                        ₹{item.price.toFixed(2)}{' '}
                        <span className="text-xs font-sans font-normal text-[#5C6B61]">/ {item.unit}</span>
                      </div>
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums text-xs text-[#4F5D54]">
                      {marketPrice ? `₹${marketPrice.toFixed(2)} / ${item.unit}` : '—'}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums text-xs">
                      {savings > 0 ? (
                        <span className="font-semibold text-[#15803D]">
                          -₹{savings.toFixed(0)} ({savingsPct}%)
                        </span>
                      ) : (
                        <span className="text-[#5C6B61]">—</span>
                      )}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums text-xs text-[#3E5245]">
                      <div>
                        {item.quantity} {item.unit}
                      </div>
                      <div
                        className={`font-sans font-medium mt-0.5 ${
                          item.availability === 'Available'
                            ? 'text-[#15803D]'
                            : item.availability === 'Limited Stock'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                        }`}
                      >
                        {item.availability}
                      </div>
                    </td>
                    <td className="py-4 px-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleSelect(item.product_id)}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                            isChecked
                              ? 'border-[#1B4332] bg-[#F3F7F4] text-[#1B4332]'
                              : 'border-[#D4DDD2] text-[#4F5D54] hover:border-[#1B4332]'
                          }`}
                          title="Toggle shortlist"
                        >
                          {isChecked ? (
                            <span className="inline-flex items-center gap-1">
                              <Check className="w-3 h-3" /> Shortlisted
                            </span>
                          ) : (
                            'Shortlist'
                          )}
                        </button>
                        {onAddToCart && (
                          <button
                            type="button"
                            disabled={item.availability === 'Out of Stock' || item.quantity <= 0}
                            onClick={() => onAddToCart(item, 1)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#D4DDD2] text-[#1B4332] hover:border-[#1B4332] hover:bg-[#F3F7F4] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                            title="Add 1 unit to cart"
                          >
                            <ShoppingCart className="w-3 h-3" />
                            {cartQuantities[item.product_id] ? `In Cart (${cartQuantities[item.product_id]})` : 'Add'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onInspectProduct(item)}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          Request / Enquire
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
