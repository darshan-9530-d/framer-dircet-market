import { useEffect, useState, type FormEvent } from 'react';
import { X, MapPin, Phone, Star, MessageSquare, ShoppingBag, ShoppingCart, ArrowRight, Check } from 'lucide-react';
import { api } from '../api';
import type { Feedback, Product, User } from '../types';
import { ProduceImage } from './ProduceImage';

interface ProductDetailModalProps {
  product: Product;
  user: User | null;
  cartQuantity?: number;
  onAddToCart?: (product: Product, quantity: number) => void;
  onClose: () => void;
  onRequireAuth: () => void;
  onActionCompleted: () => void;
}

export function ProductDetailModal({
  product,
  user,
  cartQuantity = 0,
  onAddToCart,
  onClose,
  onRequireAuth,
  onActionCompleted,
}: ProductDetailModalProps) {
  const [activeTab, setActiveTab] = useState<'order' | 'enquiry' | 'feedback'>('order');
  const [quantity, setQuantity] = useState<number>(Math.min(5, Math.max(1, product.quantity)));
  const [deliveryNote, setDeliveryNote] = useState('');
  const [enquiryMsg, setEnquiryMsg] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviews, setReviews] = useState<Feedback[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    api
      .getFeedback({ farmer_id: product.farmer_id })
      .then((res) => setReviews(res.feedback))
      .catch(() => setReviews([]));
  }, [product.farmer_id]);

  const totalEstimate = (product.price * (Number.isNaN(quantity) ? 0 : quantity)).toFixed(2);
  const isOutOfStock = product.availability === 'Out of Stock' || product.quantity <= 0;

  async function handleOrderSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (user.role !== 'customer') {
      setNotice({ type: 'error', text: 'Switch to a customer account to submit order requests.' });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      await api.createOrder({
        product_id: product.product_id,
        quantity,
        delivery_note: deliveryNote,
      });
      setNotice({
        type: 'success',
        text: `Order request for ${quantity} ${product.unit} sent directly to ${product.farm_name}. Track it in your Workspace.`,
      });
      setDeliveryNote('');
      onActionCompleted();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Unable to submit order request.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEnquirySubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (user.role !== 'customer') {
      setNotice({ type: 'error', text: 'Only customer accounts can send product enquiries.' });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      await api.sendEnquiry({
        farmer_id: product.farmer_id,
        product_id: product.product_id,
        message: enquiryMsg,
      });
      setNotice({
        type: 'success',
        text: `Enquiry delivered to ${product.farmer_name} (${product.farm_name}).`,
      });
      setEnquiryMsg('');
      onActionCompleted();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to send enquiry.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFeedbackSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (user.role !== 'customer') {
      setNotice({ type: 'error', text: 'Only customer accounts can post farm feedback.' });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      await api.submitFeedback({
        farmer_id: product.farmer_id,
        product_id: product.product_id,
        rating,
        comment,
      });
      const updated = await api.getFeedback({ farmer_id: product.farmer_id });
      setReviews(updated.feedback);
      setComment('');
      setNotice({ type: 'success', text: 'Thank you—your feedback has been recorded.' });
      onActionCompleted();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save feedback.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 md:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div className="bg-white border border-[#E2E7E0] rounded-xl w-full max-w-4xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E7E0]">
          <div className="text-xs font-medium text-[#5C6B61]">
            <span>{product.category}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{product.location}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{product.farm_name}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="p-2 text-[#4F5D54] hover:text-[#17211B] rounded-lg hover:bg-[#F3F5F2] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left column: Image + Farm Information + Recent Feedback */}
          <div className="lg:col-span-6 p-6 border-b lg:border-b-0 lg:border-r border-[#E2E7E0] space-y-6">
            <div className="aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#F3F5F2] border border-[#E2E7E0]">
              <ProduceImage
                src={product.image_url}
                alt={product.product_name}
                className="w-full h-full object-cover"
              />
            </div>

            <div>
              <h2 id="pdp-title" className="font-display text-2xl font-semibold text-[#17211B] tracking-tight">
                {product.product_name}
              </h2>
              <p className="text-sm text-[#4F5D54] leading-relaxed mt-2">
                {product.description || 'Freshly harvested agricultural produce listed directly by the farm.'}
              </p>
            </div>

            <div className="pt-4 border-t border-[#E2E7E0] space-y-2 text-sm text-[#3E5245]">
              <div className="font-semibold text-[#17211B]">Grower & Pickup Details</div>
              <div className="flex items-start gap-2 text-xs text-[#4F5D54]">
                <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[#1B4332]" />
                <span>
                  {product.farm_name} — {product.farmer_address}, {product.location}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#4F5D54]">
                <Phone className="w-4 h-4 shrink-0 text-[#1B4332]" />
                <span>
                  {product.farmer_name} · <span className="font-mono tabular-nums">{product.farmer_phone}</span>
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E7E0]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-[#17211B]">Buyer Feedback</span>
                <span className="text-xs text-[#4F5D54] font-mono tabular-nums">
                  {product.avg_rating ? `${product.avg_rating} / 5.0 (${product.review_count})` : 'No ratings yet'}
                </span>
              </div>
              {reviews.length === 0 ? (
                <p className="text-xs text-[#5C6B61]">No customer reviews recorded for this farm yet.</p>
              ) : (
                <div className="space-y-3 max-h-40 overflow-y-auto pr-1">
                  {reviews.slice(0, 4).map((fb) => (
                    <div key={fb.feedback_id} className="pb-3 border-b border-[#EEF2EC] last:border-b-0 last:pb-0">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#17211B]">{fb.customer_name}</span>
                        <span className="inline-flex items-center gap-1 text-[#1B4332] font-mono tabular-nums">
                          <Star className="w-3 h-3 fill-[#1B4332]" />
                          {fb.rating}.0
                        </span>
                      </div>
                      <p className="text-xs text-[#4F5D54] mt-1 leading-relaxed">{fb.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right column: Contiguous Purchase, Enquiry & Feedback Module */}
          <div className="lg:col-span-6 p-6 flex flex-col justify-between bg-[#FAFBF9]">
            <div className="space-y-6">
              <div className="flex items-baseline justify-between gap-4 pb-5 border-b border-[#E2E7E0]">
                <div>
                  <div className="text-xs font-medium text-[#5C6B61]">Direct Farm Price</div>
                  <div className="text-3xl font-semibold text-[#17211B] font-mono tabular-nums mt-1">
                    ₹{product.price.toFixed(2)}
                    <span className="text-sm font-sans font-normal text-[#5C6B61]"> / {product.unit}</span>
                  </div>
                  {product.market_price && product.market_price > product.price && (
                    <div className="text-xs text-[#4F5D54] mt-1 font-mono tabular-nums">
                      <span className="font-sans">Karnataka market today: </span>
                      <span className="line-through text-[#5C6B61]">
                        ₹{product.market_price.toFixed(2)}/{product.unit}
                      </span>
                      <span className="mx-1.5 text-[#D4DDD2]" aria-hidden="true">·</span>
                      <span className="font-sans font-medium text-[#15803D]">
                        Save ₹{(product.market_price - product.price).toFixed(0)}/{product.unit} (
                        {Math.round(((product.market_price - product.price) / product.market_price) * 100)}%)
                      </span>
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <div
                    className={`text-xs font-semibold ${
                      product.availability === 'Available'
                        ? 'text-[#15803D]'
                        : product.availability === 'Limited Stock'
                        ? 'text-[#B45309]'
                        : 'text-[#B91C1C]'
                    }`}
                  >
                    {product.availability}
                  </div>
                  <div className="text-xs text-[#5C6B61] font-mono tabular-nums mt-0.5">
                    {product.quantity} {product.unit} on hand
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#EAEFE8] rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('order');
                    setNotice(null);
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'order' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Order Request
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('enquiry');
                    setNotice(null);
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'enquiry' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Send Enquiry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('feedback');
                    setNotice(null);
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'feedback' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" />
                  Leave Review
                </button>
              </div>

              {notice && (
                <div
                  className={`p-3.5 rounded-lg border text-xs leading-relaxed ${
                    notice.type === 'success'
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                  }`}
                >
                  {notice.text}
                </div>
              )}

              {activeTab === 'order' && (
                <form onSubmit={handleOrderSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="order-qty">
                      Requested Quantity ({product.unit})
                    </label>
                    <input
                      id="order-qty"
                      type="number"
                      min={1}
                      max={Math.max(1, product.quantity)}
                      step="1"
                      disabled={isOutOfStock}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="order-note">
                      Pickup / Packaging Note
                    </label>
                    <textarea
                      id="order-note"
                      rows={3}
                      disabled={isOutOfStock}
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                      placeholder="Preferred pickup day, crate preference, or direct coordination note..."
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                    />
                  </div>

                  <div className="flex items-center justify-between py-3 border-y border-[#E2E7E0] text-sm">
                    <span className="text-[#4F5D54]">Estimated Direct Total</span>
                    <span className="font-mono font-semibold text-base text-[#17211B] tabular-nums">
                      ₹{totalEstimate}
                    </span>
                  </div>

                  <p className="text-xs text-[#5C6B61] leading-relaxed">
                    Order requests are sent directly to the farmer for confirmation. Settlement and pickup are arranged directly with the grower (no online payment fees).
                  </p>

                  {!user ? (
                    <div className="space-y-2.5">
                      {onAddToCart && (
                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() => {
                            onAddToCart(product, quantity);
                            setNotice({
                              type: 'success',
                              text: `Added ${quantity} ${product.unit} of ${product.product_name} to your cart.`,
                            });
                          }}
                          className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-[#1B4332] bg-[#F3F7F4] border border-[#1B4332] hover:bg-[#EAEFE8] disabled:opacity-50 rounded-lg transition-colors"
                        >
                          {cartQuantity > 0 ? <Check className="w-4 h-4" /> : <ShoppingCart className="w-4 h-4" />}
                          {isOutOfStock
                            ? 'Currently Out of Stock'
                            : cartQuantity > 0
                            ? `Add ${quantity} More to Cart (${cartQuantity} in cart)`
                            : `Add ${quantity} ${product.unit} to Cart`}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onRequireAuth}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors"
                      >
                        Sign In to Submit Request
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {onAddToCart && (
                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() => {
                            onAddToCart(product, quantity);
                            setNotice({
                              type: 'success',
                              text: `Added ${quantity} ${product.unit} of ${product.product_name} to your cart.`,
                            });
                          }}
                          className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-[#1B4332] bg-[#F3F7F4] border border-[#1B4332] hover:bg-[#EAEFE8] disabled:opacity-50 rounded-lg transition-colors"
                        >
                          {cartQuantity > 0 ? <Check className="w-4 h-4" /> : <ShoppingCart className="w-4 h-4" />}
                          {isOutOfStock
                            ? 'Currently Out of Stock'
                            : cartQuantity > 0
                            ? `Add ${quantity} More to Cart (${cartQuantity} in cart)`
                            : `Add ${quantity} ${product.unit} to Cart`}
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={submitting || isOutOfStock}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#143326] disabled:opacity-50 rounded-lg transition-colors"
                      >
                        {isOutOfStock
                          ? 'Currently Out of Stock'
                          : submitting
                          ? 'Sending Request...'
                          : 'Submit Order Request'}
                      </button>
                    </div>
                  )}
                </form>
              )}

              {activeTab === 'enquiry' && (
                <form onSubmit={handleEnquirySubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="enquiry-msg">
                      Direct Message to {product.farm_name}
                    </label>
                    <textarea
                      id="enquiry-msg"
                      rows={4}
                      required
                      value={enquiryMsg}
                      onChange={(e) => setEnquiryMsg(e.target.value)}
                      placeholder="Ask about harvest date, bulk pricing, grading, or farm pickup hours..."
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                    />
                  </div>
                  {!user ? (
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors"
                    >
                      Sign In to Send Enquiry
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full px-5 py-3 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#143326] disabled:opacity-50 rounded-lg transition-colors"
                    >
                      {submitting ? 'Sending Enquiry...' : 'Send Direct Enquiry'}
                    </button>
                  )}
                </form>
              )}

              {activeTab === 'feedback' && (
                <form onSubmit={handleFeedbackSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Rating</label>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setRating(val)}
                          className={`px-3 py-1.5 text-xs font-mono rounded-md border transition-colors ${
                            rating === val
                              ? 'border-[#1B4332] bg-[#1B4332] text-white'
                              : 'border-[#D4DDD2] bg-white text-[#4F5D54] hover:border-[#1B4332]'
                          }`}
                        >
                          {val} ★
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="fb-comment">
                      Your Experience
                    </label>
                    <textarea
                      id="fb-comment"
                      rows={3}
                      required
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Share produce quality, freshness, and communication feedback..."
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                    />
                  </div>
                  {!user ? (
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors"
                    >
                      Sign In to Post Feedback
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full px-5 py-3 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#143326] disabled:opacity-50 rounded-lg transition-colors"
                    >
                      {submitting ? 'Saving...' : 'Submit Feedback'}
                    </button>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
