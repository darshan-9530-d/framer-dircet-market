import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Plus, Pencil, Trash2, Check, X, Upload } from 'lucide-react';
import { api } from '../api';
import type { Enquiry, OrderRequest, Product, User } from '../types';
import { ProduceImage } from './ProduceImage';

interface FarmerDashboardProps {
  user: User;
  onUserUpdated: (user: User) => void;
  onCatalogChanged: () => void;
}

export function FarmerDashboard({ user, onUserUpdated, onCatalogChanged }: FarmerDashboardProps) {
  const [tab, setTab] = useState<'products' | 'orders' | 'enquiries' | 'profile'>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<OrderRequest[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add / Edit Product State
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [price, setPrice] = useState('50');
  const [marketPrice, setMarketPrice] = useState('');
  const [unit, setUnit] = useState('kg');
  const [quantity, setQuantity] = useState('100');
  const [location, setLocation] = useState(user.farmer?.location || '');
  const [availability, setAvailability] = useState<'Available' | 'Limited Stock' | 'Out of Stock'>('Available');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Enquiry Reply State
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  // Farm Profile State
  const [ownerName, setOwnerName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [farmName, setFarmName] = useState(user.farmer?.farm_name || '');
  const [farmLocation, setFarmLocation] = useState(user.farmer?.location || '');
  const [address, setAddress] = useState(user.farmer?.address || '');
  const [specialty, setSpecialty] = useState(user.farmer?.specialty || '');
  const [bio, setBio] = useState(user.farmer?.bio || '');

  async function loadAll() {
    setLoading(true);
    try {
      const [pRes, oRes, eRes] = await Promise.all([
        api.getFarmerProducts(),
        api.getOrders(),
        api.getEnquiries(),
      ]);
      setProducts(pRes.products);
      setOrders(oRes.orders);
      setEnquiries(eRes.enquiries);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load farmer data.' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openNewProduct() {
    setEditingProductId(null);
    setProductName('');
    setCategory('Vegetables');
    setPrice('50');
    setMarketPrice('');
    setUnit('kg');
    setQuantity('100');
    setLocation(user.farmer?.location || '');
    setAvailability('Available');
    setDescription('');
    setImageUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    setShowProductForm(true);
    setNotice(null);
  }

  function openEditProduct(p: Product) {
    setEditingProductId(p.product_id);
    setProductName(p.product_name);
    setCategory(p.category);
    setPrice(String(p.price));
    setMarketPrice(p.market_price ? String(p.market_price) : '');
    setUnit(p.unit);
    setQuantity(String(p.quantity));
    setLocation(p.location);
    setAvailability(p.availability);
    setDescription(p.description);
    setImageUrl(p.image_url);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setShowProductForm(true);
    setNotice(null);
  }

  async function handleImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setNotice({ type: 'error', text: 'Please select a valid image file (JPEG, PNG, WebP, or GIF).' });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setNotice({ type: 'error', text: 'Product image must be 8 MB or smaller.' });
      return;
    }

    setNotice(null);
    setUploadingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read the selected image file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadProductImage(file.name, dataUrl);
      setImageUrl(res.image_url);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to upload product photo.',
      });
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (!imageUrl) {
      setNotice({ type: 'error', text: 'Please upload a photo of your farm product before publishing.' });
      return;
    }
    try {
      const parsedMarketPrice = marketPrice.trim() ? Number(marketPrice) : null;
      const payload = {
        product_name: productName,
        category,
        price: Number(price),
        market_price: parsedMarketPrice,
        unit,
        quantity: Number(quantity),
        location,
        availability,
        description,
        image_url: imageUrl,
      };
      if (editingProductId) {
        await api.updateProduct(editingProductId, payload);
        setNotice({ type: 'success', text: 'Product listing updated.' });
      } else {
        await api.createProduct(payload);
        setNotice({ type: 'success', text: 'New agricultural product added to marketplace.' });
      }
      setShowProductForm(false);
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save product.' });
    }
  }

  async function handleDeleteProduct(productId: number) {
    setNotice(null);
    try {
      await api.deleteProduct(productId);
      setNotice({ type: 'success', text: 'Product listing removed.' });
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Unable to delete product.' });
    }
  }

  async function handleOrderAction(orderId: number, status: 'Accepted' | 'Fulfilled' | 'Declined') {
    setNotice(null);
    try {
      await api.updateOrderStatus(orderId, status);
      setNotice({ type: 'success', text: `Order #${orderId} marked as ${status}.` });
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update order status.' });
    }
  }

  async function handleReplyEnquiry(enquiryId: number) {
    const replyText = replyDrafts[enquiryId]?.trim();
    if (!replyText) return;
    setNotice(null);
    try {
      await api.replyEnquiry(enquiryId, replyText, 'Replied');
      setReplyDrafts((prev) => ({ ...prev, [enquiryId]: '' }));
      setNotice({ type: 'success', text: 'Reply sent to customer.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to send reply.' });
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      const res = await api.updateFarmerProfile({
        name: ownerName,
        phone,
        farm_name: farmName,
        location: farmLocation,
        address,
        specialty,
        bio,
      });
      onUserUpdated(res.user);
      setNotice({ type: 'success', text: 'Farm profile updated successfully.' });
      onCatalogChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save profile.' });
    }
  }

  const pendingOrdersCount = orders.filter((o) => o.status === 'Pending').length;
  const pendingEnquiriesCount = enquiries.filter((e) => e.status === 'Pending').length;

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      {/* Workspace Header */}
      <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-[#E2E7E0]">
        <div>
          <div className="text-xs font-medium text-[#5C6B61]">
            Farmer Dashboard · {user.farmer?.location || 'Regional Producer'}
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#17211B] tracking-tight mt-1">
            {user.farmer?.farm_name || user.name}
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3F5F2] rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'products' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
            }`}
          >
            Produce Inventory ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'orders' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
            }`}
          >
            Order Requests ({pendingOrdersCount} pending)
          </button>
          <button
            type="button"
            onClick={() => setTab('enquiries')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'enquiries' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
            }`}
          >
            Enquiries ({pendingEnquiriesCount} open)
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'profile' ? 'bg-white text-[#17211B] shadow-xs' : 'text-[#4F5D54] hover:text-[#17211B]'
            }`}
          >
            Farm Profile
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-lg border text-sm ${
            notice.type === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#E2E7E0] rounded-xl p-10 text-center text-sm text-[#5C6B61]">
          Loading farm workspace...
        </div>
      ) : (
        <>
          {tab === 'products' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm text-[#4F5D54]">
                  Manage harvest pricing, available quantities, and stock status shown to customers.
                </p>
                <button
                  type="button"
                  onClick={openNewProduct}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Add Agricultural Product
                </button>
              </div>

              {showProductForm && (
                <form
                  onSubmit={handleSaveProduct}
                  className="bg-white border border-[#D4DDD2] rounded-xl p-6 space-y-5"
                >
                  <div className="flex items-center justify-between pb-4 border-b border-[#E2E7E0]">
                    <h2 className="font-display text-lg font-semibold text-[#17211B]">
                      {editingProductId ? 'Update Produce Listing' : 'New Agricultural Product'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowProductForm(false)}
                      className="text-xs font-medium text-[#5C6B61] hover:text-[#17211B]"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Product Name</label>
                      <input
                        type="text"
                        required
                        value={productName}
                        onChange={(e) => setProductName(e.target.value)}
                        placeholder="e.g. Heirloom Vine Tomatoes"
                        className="w-full px-3.5 py-2 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:border-[#1B4332]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Category</label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm border border-[#D4DDD2] rounded-lg bg-white focus:outline-none focus:border-[#1B4332]"
                      >
                        <option value="Vegetables">Vegetables</option>
                        <option value="Fruits">Fruits</option>
                        <option value="Grains & Pulses">Grains & Pulses</option>
                        <option value="Dairy & Honey">Dairy & Honey</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Harvest Location</label>
                      <input
                        type="text"
                        required
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:border-[#1B4332]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Farm Price (₹)</label>
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        required
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-[#D4DDD2] rounded-lg focus:outline-none focus:border-[#1B4332]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Market Today (₹ opt.)</label>
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={marketPrice}
                        onChange={(e) => setMarketPrice(e.target.value)}
                        placeholder="e.g. 68"
                        className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-[#D4DDD2] rounded-lg focus:outline-none focus:border-[#1B4332]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Unit</label>
                      <input
                        type="text"
                        required
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        placeholder="kg / bunch / dozen"
                        className="w-full px-3.5 py-2 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:border-[#1B4332]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Available Quantity</label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        required
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-[#D4DDD2] rounded-lg focus:outline-none focus:border-[#1B4332]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Availability</label>
                      <select
                        value={availability}
                        onChange={(e) => setAvailability(e.target.value as 'Available' | 'Limited Stock' | 'Out of Stock')}
                        className="w-full px-3.5 py-2 text-sm border border-[#D4DDD2] rounded-lg bg-white focus:outline-none focus:border-[#1B4332]"
                      >
                        <option value="Available">Available</option>
                        <option value="Limited Stock">Limited Stock</option>
                        <option value="Out of Stock">Out of Stock</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                    <div>
                      <label className="block text-xs font-medium text-[#3E5245] mb-1.5" htmlFor="product-photo-upload">
                        Product Photograph
                      </label>
                      <input
                        ref={fileInputRef}
                        id="product-photo-upload"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handleImageUpload}
                        className="sr-only"
                      />
                      {imageUrl ? (
                        <div className="flex items-center gap-4 p-3 border border-[#D4DDD2] rounded-lg bg-[#FAFBF9]">
                          <div className="w-20 h-16 rounded-md overflow-hidden bg-[#EEF2EC] border border-[#E2E7E0] shrink-0">
                            <ProduceImage
                              src={imageUrl}
                              alt={productName || 'Uploaded farm product photo'}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-medium text-[#17211B] truncate">
                              {uploadingImage ? 'Uploading photo...' : 'Product photo uploaded'}
                            </div>
                            <div className="flex items-center gap-3 mt-2">
                              <button
                                type="button"
                                disabled={uploadingImage}
                                onClick={() => fileInputRef.current?.click()}
                                className="text-xs font-medium text-[#1B4332] hover:underline whitespace-nowrap shrink-0"
                              >
                                Replace Photo
                              </button>
                              <button
                                type="button"
                                disabled={uploadingImage}
                                onClick={() => {
                                  setImageUrl('');
                                  if (fileInputRef.current) fileInputRef.current.value = '';
                                }}
                                className="text-xs font-medium text-[#B91C1C] hover:underline whitespace-nowrap shrink-0"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={uploadingImage}
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full flex items-center justify-center gap-2.5 px-4 py-4 border border-dashed border-[#B7C4B4] hover:border-[#1B4332] rounded-lg bg-[#FAFBF9] text-xs font-medium text-[#3E5245] transition-colors"
                        >
                          <Upload className="w-4 h-4 text-[#1B4332]" />
                          <span>
                            {uploadingImage ? 'Uploading your photo...' : 'Upload farm product photo (JPEG, PNG, WebP)'}
                          </span>
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Description</label>
                      <textarea
                        rows={3}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Harvest method, variety, crate packing details..."
                        className="w-full px-3.5 py-2 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:border-[#1B4332]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-3">
                    <button
                      type="submit"
                      disabled={uploadingImage}
                      className="px-5 py-2.5 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] disabled:opacity-60 rounded-lg transition-colors"
                    >
                      {editingProductId ? 'Save Changes' : 'Publish Produce Listing'}
                    </button>
                  </div>
                </form>
              )}

              {products.length === 0 ? (
                <div className="bg-white border border-[#E2E7E0] rounded-xl p-12 text-center space-y-3">
                  <div className="text-base font-semibold text-[#17211B]">No produce listed yet</div>
                  <p className="text-sm text-[#4F5D54]">Add your first harvest batch to appear in customer searches.</p>
                  <button
                    type="button"
                    onClick={openNewProduct}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#1B4332] rounded-lg"
                  >
                    Add First Product
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-[#E2E7E0] rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2E7E0] bg-[#FAFBF9] text-xs font-semibold text-[#3E5245]">
                        <th className="py-3.5 px-5">Product</th>
                        <th className="py-3.5 px-4">Category</th>
                        <th className="py-3.5 px-4 text-right">Price</th>
                        <th className="py-3.5 px-4 text-right">Quantity</th>
                        <th className="py-3.5 px-4">Availability</th>
                        <th className="py-3.5 px-4">Review</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2EC] text-sm">
                      {products.map((p) => (
                        <tr key={p.product_id} className="hover:bg-[#FAFBF9]">
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-9 rounded-md overflow-hidden bg-[#F3F5F2] shrink-0">
                                <ProduceImage src={p.image_url} alt={p.product_name} className="w-full h-full object-cover" />
                              </div>
                              <div>
                                <div className="font-semibold text-[#17211B]">{p.product_name}</div>
                                <div className="text-xs text-[#5C6B61]">{p.location}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#4F5D54]">{p.category}</td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#17211B]">
                            <div>₹{p.price.toFixed(2)} / {p.unit}</div>
                            {p.market_price && (
                              <div className="text-[11px] text-[#5C6B61]">Mkt: ₹{p.market_price.toFixed(0)}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#3E5245]">
                            {p.quantity} {p.unit}
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            <span
                              className={`font-medium ${
                                p.availability === 'Available'
                                  ? 'text-[#15803D]'
                                  : p.availability === 'Limited Stock'
                                  ? 'text-[#B45309]'
                                  : 'text-[#B91C1C]'
                              }`}
                            >
                              {p.availability}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#4F5D54]">{p.review_status}</td>
                          <td className="py-3.5 px-5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditProduct(p)}
                                className="p-1.5 text-[#3E5245] hover:text-[#1B4332] hover:bg-[#EEF2EC] rounded-md transition-colors"
                                aria-label={`Edit ${p.product_name}`}
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(p.product_id)}
                                className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors"
                                aria-label={`Delete ${p.product_name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'orders' && (
            <div className="bg-white border border-[#E2E7E0] rounded-xl overflow-x-auto">
              {orders.length === 0 ? (
                <div className="p-12 text-center text-sm text-[#5C6B61]">
                  No customer order requests received yet.
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E7E0] bg-[#FAFBF9] text-xs font-semibold text-[#3E5245]">
                      <th className="py-3.5 px-5">Order & Customer</th>
                      <th className="py-3.5 px-4">Product</th>
                      <th className="py-3.5 px-4 text-right">Quantity</th>
                      <th className="py-3.5 px-4 text-right">Total Est.</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-5 text-right">Response</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EC] text-sm">
                    {orders.map((o) => (
                      <tr key={o.order_id} className="hover:bg-[#FAFBF9]">
                        <td className="py-4 px-5">
                          <div className="font-semibold text-[#17211B]">
                            #{o.order_id} · {o.customer_name}
                          </div>
                          <div className="text-xs text-[#5C6B61] font-mono tabular-nums mt-0.5">
                            {o.customer_phone} · {new Date(o.request_date).toLocaleDateString()}
                          </div>
                          {o.delivery_note && (
                            <div className="text-xs text-[#4F5D54] mt-1">Note: {o.delivery_note}</div>
                          )}
                        </td>
                        <td className="py-4 px-4 text-xs font-medium text-[#17211B]">{o.product_name}</td>
                        <td className="py-4 px-4 text-right font-mono tabular-nums text-xs">
                          {o.quantity} {o.unit}
                        </td>
                        <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-[#17211B]">
                          ₹{o.total_price.toFixed(2)}
                        </td>
                        <td className="py-4 px-4 text-xs font-semibold">
                          <span
                            className={
                              o.status === 'Fulfilled' || o.status === 'Accepted'
                                ? 'text-[#15803D]'
                                : o.status === 'Pending'
                                ? 'text-[#B45309]'
                                : 'text-[#B91C1C]'
                            }
                          >
                            {o.status}
                          </span>
                        </td>
                        <td className="py-4 px-5 text-right">
                          {o.status === 'Pending' && (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleOrderAction(o.order_id, 'Accepted')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-md whitespace-nowrap shrink-0"
                              >
                                <Check className="w-3.5 h-3.5" /> Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOrderAction(o.order_id, 'Declined')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-md whitespace-nowrap shrink-0"
                              >
                                <X className="w-3.5 h-3.5" /> Decline
                              </button>
                            </div>
                          )}
                          {o.status === 'Accepted' && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(o.order_id, 'Fulfilled')}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-md whitespace-nowrap shrink-0"
                            >
                              Mark Fulfilled
                            </button>
                          )}
                          {(o.status === 'Fulfilled' || o.status === 'Declined' || o.status === 'Cancelled') && (
                            <span className="text-xs text-[#5C6B61]">Completed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'enquiries' && (
            <div className="space-y-4">
              {enquiries.length === 0 ? (
                <div className="bg-white border border-[#E2E7E0] rounded-xl p-12 text-center text-sm text-[#5C6B61]">
                  No customer enquiries received yet.
                </div>
              ) : (
                enquiries.map((enq) => (
                  <div key={enq.enquiry_id} className="bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="text-[#4F5D54]">
                        <span className="font-semibold text-[#17211B]">{enq.customer_name}</span>
                        <span className="mx-2" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{enq.customer_phone}</span>
                        {enq.product_name && (
                          <>
                            <span className="mx-2" aria-hidden="true">·</span>
                            <span>Re: {enq.product_name}</span>
                          </>
                        )}
                      </div>
                      <span
                        className={`font-semibold ${
                          enq.status === 'Replied' ? 'text-[#15803D]' : 'text-[#B45309]'
                        }`}
                      >
                        {enq.status}
                      </span>
                    </div>

                    <p className="text-sm text-[#17211B] leading-relaxed">{enq.message}</p>

                    {enq.reply ? (
                      <div className="pt-3 border-t border-[#EEF2EC] text-sm text-[#3E5245]">
                        <span className="text-xs font-semibold text-[#1B4332] block mb-1">Your Reply</span>
                        {enq.reply}
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-[#EEF2EC] flex flex-col sm:flex-row gap-3">
                        <input
                          type="text"
                          value={replyDrafts[enq.enquiry_id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [enq.enquiry_id]: e.target.value }))
                          }
                          placeholder="Write your reply regarding harvest availability or pickup..."
                          className="flex-1 px-3.5 py-2 text-sm border border-[#D4DDD2] rounded-lg focus:outline-none focus:border-[#1B4332]"
                        />
                        <button
                          type="button"
                          onClick={() => handleReplyEnquiry(enq.enquiry_id)}
                          className="px-4 py-2 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          Send Reply
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="bg-white border border-[#E2E7E0] rounded-xl p-6 md:p-8 space-y-5 max-w-3xl">
              <div className="pb-4 border-b border-[#E2E7E0]">
                <h2 className="font-display text-xl font-semibold text-[#17211B]">Farm Profile Settings</h2>
                <p className="text-xs text-[#4F5D54] mt-1">
                  Displayed to customers across produce listings and the Regional Farms Directory.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Grower Name</label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Contact Phone</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Farm Name</label>
                  <input
                    type="text"
                    required
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5">City / District</label>
                  <input
                    type="text"
                    required
                    value={farmLocation}
                    onChange={(e) => setFarmLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Farm Pickup Address</label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Specialty</label>
                  <input
                    type="text"
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3E5245] mb-1.5">Farm Bio & Growing Practices</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDD2] rounded-lg"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#143326] rounded-lg transition-colors"
                >
                  Save Farm Profile
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
