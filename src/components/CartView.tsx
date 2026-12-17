import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { Product, User } from '../types';
import { ProduceImage } from './ProduceImage';

export interface CartEntry {
  product_id: number;
  quantity: number;
}

interface CartViewProps {
  items: CartEntry[];
  products: Product[];
  user: User | null;
  onUpdateQuantity: (productId: number, quantity: number) => void;
  onRemoveItem: (productId: number) => void;
  onClearCart: () => void;
  onBrowseMarket: () => void;
  onRequireAuth: () => void;
  onOpenWorkspace: () => void;
  onOrderCompleted: () => void;
  onInspectProduct: (product: Product) => void;
}

export function CartView({
  items,
  products,
  user,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onBrowseMarket,
  onRequireAuth,
  onOpenWorkspace,
  onOrderCompleted,
  onInspectProduct,
}: CartViewProps) {
  const [deliveryNote, setDeliveryNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [completedCount, setCompletedCount] = useState<number>(0);

  const resolvedItems = useMemo(() => {
    const map = new Map(products.map((p) => [p.product_id, p]));
    return items
      .map((entry) => {
        const product = map.get(entry.product_id);
        if (!product) return null;
        return {
          product,
          quantity: entry.quantity,
          isOutOfStock: product.availability === 'Out of Stock' || product.quantity <= 0,
          exceedsStock: entry.quantity > product.quantity,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);
  }, [items, products]);

  const totals = useMemo(() => {
    let farmTotal = 0;
    let marketTotal = 0;
    let totalUnits = 0;
    let farmCount = new Set<number>();

    for (const row of resolvedItems) {
      farmTotal += row.product.price * row.quantity;
      const mkt = row.product.market_price && row.product.market_price > row.product.price
        ? row.product.market_price
        : row.product.price;
      marketTotal += mkt * row.quantity;
      totalUnits += row.quantity;
      farmCount.add(row.product.farmer_id);
    }

    const savings = Math.max(0, marketTotal - farmTotal);
    const savingsPct = marketTotal > 0 ? Math.round((savings / marketTotal) * 100) : 0;

    return {
      farmTotal,
      marketTotal,
      savings,
      savingsPct,
      totalUnits,
      farmCount: farmCount.size,
    };
  }, [resolvedItems]);

  const hasStockIssue = resolvedItems.some((r) => r.isOutOfStock || r.exceedsStock);

  async function handleCheckout(e: FormEvent) {
    e.preventDefault();
    setNotice(null);

    if (!user) {
      onRequireAuth();
      return;
    }
    if (user.role !== 'customer') {
      setNotice({
        type: 'error',
        text: 'Switch to a customer account to submit direct order requests from your cart.',
      });
      return;
    }
    if (resolvedItems.length === 0) {
      setNotice({ type: 'error', text: 'Your cart is currently empty.' });
      return;
    }
    if (hasStockIssue) {
      setNotice({
        type: 'error',
        text: 'Please adjust quantities or remove out-of-stock produce before submitting your order.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        items: resolvedItems.map((r) => ({
          product_id: r.product.product_id,
          quantity: r.quantity,
        })),
        delivery_note: deliveryNote,
      };
      const res = await api.createBatchOrders(payload);
      setCompletedCount(res.order_ids.length);
      setDeliveryNote('');
      onClearCart();
      setNotice({
        type: 'success',
        text: `${res.order_ids.length} direct farm order ${res.order_ids.length === 1 ? 'request' : 'requests'} sent to growers. Track farmer confirmation in your Workspace.`,
      });
      onOrderCompleted();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit cart order requests.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E2E7E0]">
        <div>
          <div className="text-xs font-medium text-[#3E5245] mb-1">
            Direct Farm Basket · Zero Intermediary Markup
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#17211B] tracking-tight text-balance">
            Your Produce Cart
          </h1>
          <p className="text-sm text-[#4F5D54] mt-1.5">
            Review selected Karnataka farm harvests, adjust quantities, and send direct order requests to growers in one step.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {resolvedItems.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              className="px-3.5 py-2 text-xs font-medium text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Clear Cart
            </button>
          )}
          <button
            type="button"
            onClick={onBrowseMarket}
            className="px-4 py-2 text-xs font-medium text-[#17211B] bg-[#F3F5F2] hover:bg-[#EAEFE8] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Continue Browsing
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-4 rounded-xl border text-sm flex flex-wrap items-center justify-between gap-4 ${
            notice.type === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
          role="status"
        >
          <span>{notice.text}</span>
          {notice.type === 'success' && completedCount > 0 && user?.role === 'customer' && (
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1B4332] hover:bg-[#143326] rounded-md whitespace-nowrap shrink-0"
            >
              Track Orders in Workspace
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {resolvedItems.length === 0 ? (
        <div className="bg-white border border-[#E2E7E0] rounded-xl p-12 text-center space-y-4">
          <ShoppingCart className="w-9 h-9 text-[#5C6B61] mx-auto" strokeWidth={1.5} />
          <div className="text-lg font-semibold text-[#17211B]">Your cart is empty</div>
          <p className="text-sm text-[#4F5D54] max-w-md mx-auto">
            Add fresh Indian vegetables and Karnataka orchard fruits from the Marketplace or Price Comparison sheet to build your direct farm order.
          </p>
          <button
            type="button"
            onClick={onBrowseMarket}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors"
          >
            Browse Karnataka Produce
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Cart Line Items */}
          <div className="lg:col-span-8 bg-white border border-[#E2E7E0] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E7E0] bg-[#FAFBF9] flex items-center justify-between text-xs font-semibold text-[#3E5245]">
              <span>
                {resolvedItems.length} {resolvedItems.length === 1 ? 'Produce Lot' : 'Produce Lots'} across {totals.farmCount}{' '}
                {totals.farmCount === 1 ? 'Farm' : 'Farms'}
              </span>
              <span className="font-mono tabular-nums text-[#5C6B61]">{totals.totalUnits} total units</span>
            </div>

            <div className="divide-y divide-[#EEF2EC]">
              {resolvedItems.map(({ product, quantity, isOutOfStock, exceedsStock }) => {
                const lineTotal = product.price * quantity;
                const lineMarket =
                  product.market_price && product.market_price > product.price
                    ? product.market_price * quantity
                    : null;
                const lineSavings = lineMarket ? lineMarket - lineTotal : 0;

                return (
                  <div key={product.product_id} className="p-5 flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
                    <div className="flex items-start gap-4 min-w-0">
                      <button
                        type="button"
                        onClick={() => onInspectProduct(product)}
                        className="w-20 h-16 rounded-lg overflow-hidden bg-[#F3F5F2] border border-[#E2E7E0] shrink-0 focus-visible:outline-2 focus-visible:outline-[#1B4332]"
                      >
                        <ProduceImage
                          src={product.image_url}
                          alt={product.product_name}
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspectProduct(product)}
                          className="text-base font-semibold text-[#17211B] hover:text-[#1B4332] text-left transition-colors"
                        >
                          {product.product_name}
                        </button>
                        <div className="text-xs text-[#4F5D54] mt-0.5">
                          {product.farm_name}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          {product.location}
                        </div>
                        <div className="text-xs text-[#5C6B61] font-mono tabular-nums mt-1">
                          ₹{product.price.toFixed(2)}/{product.unit}
                          {product.market_price && product.market_price > product.price && (
                            <>
                              <span className="mx-1.5 text-[#D4DDD2]" aria-hidden="true">·</span>
                              <span className="line-through">₹{product.market_price.toFixed(0)}</span>
                              <span className="font-sans text-[#15803D] ml-1">market</span>
                            </>
                          )}
                        </div>
                        {isOutOfStock ? (
                          <div className="text-xs font-medium text-[#B91C1C] mt-1">
                            Currently out of stock — please remove this item.
                          </div>
                        ) : exceedsStock ? (
                          <div className="text-xs font-medium text-[#B45309] mt-1">
                            Only {product.quantity} {product.unit} available on farm.
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0">
                      <div className="flex items-center border border-[#D4DDD2] rounded-lg bg-[#FAFBF9]">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(product.product_id, quantity - 1)}
                          aria-label={`Decrease quantity for ${product.product_name}`}
                          className="p-2 text-[#4F5D54] hover:text-[#17211B] hover:bg-[#EEF2EC] rounded-l-lg transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, product.quantity)}
                          value={quantity}
                          aria-label={`Quantity for ${product.product_name}`}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(Math.max(1, product.quantity), Number(e.target.value) || 1));
                            onUpdateQuantity(product.product_id, val);
                          }}
                          className="w-12 text-center text-xs font-mono tabular-nums font-semibold text-[#17211B] bg-transparent py-1.5 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isOutOfStock || quantity >= product.quantity}
                          onClick={() => onUpdateQuantity(product.product_id, quantity + 1)}
                          aria-label={`Increase quantity for ${product.product_name}`}
                          className="p-2 text-[#4F5D54] hover:text-[#17211B] hover:bg-[#EEF2EC] disabled:opacity-40 rounded-r-lg transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-right min-w-[84px]">
                        <div className="font-mono tabular-nums text-sm font-semibold text-[#17211B]">
                          ₹{lineTotal.toFixed(2)}
                        </div>
                        {lineSavings > 0 && (
                          <div className="font-mono tabular-nums text-[11px] font-medium text-[#15803D]">
                            Save ₹{lineSavings.toFixed(0)}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.product_id)}
                        aria-label={`Remove ${product.product_name} from cart`}
                        className="p-2 text-[#5C6B61] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Summary & Batch Checkout Form */}
          <form onSubmit={handleCheckout} className="lg:col-span-4 bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-5">
            <h2 className="font-display text-lg font-semibold text-[#17211B] pb-3 border-b border-[#E2E7E0]">
              Direct Order Summary
            </h2>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-[#4F5D54]">
                <span>Karnataka Market Value</span>
                <span className="font-mono tabular-nums line-through text-[#5C6B61]">
                  ₹{totals.marketTotal.toFixed(2)}
                </span>
              </div>
              {totals.savings > 0 && (
                <div className="flex items-center justify-between text-[#15803D] font-medium">
                  <span>Direct-to-Farm Savings ({totals.savingsPct}%)</span>
                  <span className="font-mono tabular-nums">-₹{totals.savings.toFixed(2)}</span>
                </div>
              )}
              <div className="pt-3 border-t border-[#EEF2EC] flex items-baseline justify-between">
                <span className="font-semibold text-[#17211B]">Estimated Farm Total</span>
                <span className="font-mono tabular-nums text-2xl font-semibold text-[#17211B]">
                  ₹{totals.farmTotal.toFixed(2)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="cart-delivery-note">
                Pickup / Packaging Note for Growers
              </label>
              <textarea
                id="cart-delivery-note"
                rows={3}
                value={deliveryNote}
                onChange={(e) => setDeliveryNote(e.target.value)}
                placeholder="Preferred pickup morning, ventilated crate request, or contact instructions..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-[#D4DDD2] rounded-lg focus:outline-none focus:bg-white focus:border-[#1B4332]"
              />
            </div>

            <p className="text-xs text-[#5C6B61] leading-relaxed">
              Submitting sends direct order requests to each participating farm. Settlement and pickup are arranged directly with the growers with zero broker fees.
            </p>

            {!user ? (
              <button
                type="button"
                onClick={onRequireAuth}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors"
              >
                Sign In to Submit Cart Orders
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting || hasStockIssue}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#143326] disabled:opacity-50 rounded-lg transition-colors"
              >
                {submitting
                  ? 'Sending Order Requests...'
                  : `Submit ${resolvedItems.length} Direct Order ${resolvedItems.length === 1 ? 'Request' : 'Requests'}`}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
