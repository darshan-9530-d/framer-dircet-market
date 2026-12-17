import type {
  Enquiry,
  FarmerProfile,
  Feedback,
  MarketStats,
  OrderRequest,
  Product,
  ProductReviewStatus,
  User,
  UserAccountStatus,
} from './types';

const TOKEN_KEY = 'fdm_auth_token';

function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage restriction in sandboxed environments
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      setStoredToken(null);
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getMe: () => request<{ user: User | null }>('/api/auth/me'),

  login: async (email: string, password: string) => {
    const res = await request<{ user: User; token?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.token) setStoredToken(res.token);
    return { user: res.user };
  },

  register: async (payload: {
    name: string;
    email: string;
    password: string;
    phone: string;
    role: 'customer' | 'farmer';
    farm_name?: string;
    location?: string;
    address?: string;
    specialty?: string;
    bio?: string;
  }) => {
    const res = await request<{ user: User; token?: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token) setStoredToken(res.token);
    return { user: res.user };
  },

  logout: async () => {
    try {
      return await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
    }
  },

  getStats: () => request<MarketStats>('/api/stats'),

  getProducts: (params?: {
    search?: string;
    category?: string;
    availability?: string;
    farmer_id?: number;
    sort?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.category && params.category !== 'All') qs.set('category', params.category);
    if (params?.availability && params.availability !== 'All') qs.set('availability', params.availability);
    if (params?.farmer_id) qs.set('farmer_id', String(params.farmer_id));
    if (params?.sort) qs.set('sort', params.sort);
    const query = qs.toString();
    return request<{ products: Product[] }>(`/api/products${query ? `?${query}` : ''}`);
  },

  getFarmers: () => request<{ farmers: FarmerProfile[] }>('/api/farmers'),

  getFeedback: (params?: { farmer_id?: number; product_id?: number }) => {
    const qs = new URLSearchParams();
    if (params?.farmer_id) qs.set('farmer_id', String(params.farmer_id));
    if (params?.product_id) qs.set('product_id', String(params.product_id));
    const query = qs.toString();
    return request<{ feedback: Feedback[] }>(`/api/feedback${query ? `?${query}` : ''}`);
  },

  submitFeedback: (payload: { farmer_id: number; product_id?: number; rating: number; comment: string }) =>
    request<{ feedback_id: number }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateFarmerProfile: (payload: {
    name: string;
    phone: string;
    farm_name: string;
    location: string;
    address: string;
    specialty: string;
    bio: string;
  }) =>
    request<{ user: User }>('/api/farmer/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getFarmerProducts: () => request<{ products: Product[] }>('/api/farmer/products'),

  uploadProductImage: (filename: string, dataUrl: string) =>
    request<{ image_url: string }>('/api/farmer/upload-image', {
      method: 'POST',
      body: JSON.stringify({ filename, dataUrl }),
    }),

  createProduct: (payload: {
    product_name: string;
    category: string;
    price: number;
    market_price?: number | null;
    unit: string;
    quantity: number;
    location: string;
    availability: string;
    description: string;
    image_url?: string;
  }) =>
    request<{ product_id: number }>('/api/farmer/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProduct: (
    productId: number,
    payload: {
      product_name: string;
      category: string;
      price: number;
      market_price?: number | null;
      unit: string;
      quantity: number;
      location: string;
      availability: string;
      description: string;
      image_url?: string;
    }
  ) =>
    request<{ ok: boolean }>(`/api/farmer/products/${productId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteProduct: (productId: number) =>
    request<{ ok: boolean }>(`/api/farmer/products/${productId}`, {
      method: 'DELETE',
    }),

  getEnquiries: () => request<{ enquiries: Enquiry[] }>('/api/enquiries'),

  sendEnquiry: (payload: { farmer_id: number; product_id?: number; message: string }) =>
    request<{ enquiry_id: number }>('/api/enquiries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  replyEnquiry: (enquiryId: number, reply: string, status: 'Replied' | 'Closed' = 'Replied') =>
    request<{ ok: boolean }>(`/api/enquiries/${enquiryId}/reply`, {
      method: 'PUT',
      body: JSON.stringify({ reply, status }),
    }),

  getOrders: () => request<{ orders: OrderRequest[] }>('/api/orders'),

  createOrder: (payload: { product_id: number; quantity: number; delivery_note: string }) =>
    request<{ order_id: number }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createBatchOrders: (payload: {
    items: Array<{ product_id: number; quantity: number }>;
    delivery_note: string;
  }) =>
    request<{ order_ids: number[] }>('/api/orders/batch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateOrderStatus: (orderId: number, status: 'Accepted' | 'Fulfilled' | 'Declined' | 'Cancelled') =>
    request<{ ok: boolean }>(`/api/orders/${orderId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  getAdminOverview: () =>
    request<{
      users: Array<{
        user_id: number;
        name: string;
        email: string;
        phone: string;
        role: string;
        status: UserAccountStatus;
        created_at: string;
        farmer_id: number | null;
        farm_name: string | null;
        location: string | null;
      }>;
      products: Product[];
      enquiries: Enquiry[];
      orders: OrderRequest[];
    }>('/api/admin/overview'),

  updateUserStatus: (userId: number, status: UserAccountStatus) =>
    request<{ ok: boolean }>(`/api/admin/users/${userId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  updateProductReview: (productId: number, review_status: ProductReviewStatus) =>
    request<{ ok: boolean }>(`/api/admin/products/${productId}/review`, {
      method: 'PUT',
      body: JSON.stringify({ review_status }),
    }),
};
