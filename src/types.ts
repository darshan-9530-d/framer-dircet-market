export type UserRole = 'farmer' | 'customer' | 'admin';

export type AvailabilityStatus = 'Available' | 'Limited Stock' | 'Out of Stock';

export type ProductReviewStatus = 'Approved' | 'Under Review' | 'Removed';

export type UserAccountStatus = 'Active' | 'Suspended';

export type EnquiryStatus = 'Pending' | 'Replied' | 'Closed';

export type OrderRequestStatus = 'Pending' | 'Accepted' | 'Fulfilled' | 'Declined' | 'Cancelled';

export interface User {
  user_id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserAccountStatus;
  created_at: string;
  farmer?: FarmerProfile | null;
}

export interface FarmerProfile {
  farmer_id: number;
  user_id: number;
  farm_name: string;
  address: string;
  location: string;
  bio: string;
  specialty: string;
  owner_name?: string;
  owner_email?: string;
  owner_phone?: string;
  product_count?: number;
  avg_rating?: number | null;
  review_count?: number;
}

export interface Product {
  product_id: number;
  farmer_id: number;
  product_name: string;
  category: string;
  price: number;
  market_price?: number | null;
  unit: string;
  quantity: number;
  location: string;
  availability: AvailabilityStatus;
  description: string;
  image_url: string;
  review_status: ProductReviewStatus;
  created_at: string;
  farm_name: string;
  farmer_name: string;
  farmer_phone: string;
  farmer_address: string;
  avg_rating: number | null;
  review_count: number;
}

export interface Enquiry {
  enquiry_id: number;
  customer_id: number;
  farmer_id: number;
  product_id: number | null;
  message: string;
  reply: string | null;
  status: EnquiryStatus;
  created_at: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  farm_name: string;
  farmer_name: string;
  product_name: string | null;
}

export interface OrderRequest {
  order_id: number;
  customer_id: number;
  farmer_id: number;
  product_id: number;
  quantity: number;
  total_price: number;
  delivery_note: string;
  request_date: string;
  status: OrderRequestStatus;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  farm_name: string;
  farmer_name: string;
  product_name: string;
  unit: string;
  unit_price: number;
}

export interface Feedback {
  feedback_id: number;
  customer_id: number;
  farmer_id: number;
  product_id: number | null;
  rating: number;
  comment: string;
  created_at: string;
  customer_name: string;
  farm_name: string;
  product_name: string | null;
}

export interface MarketStats {
  active_farms: number;
  listed_products: number;
  fulfilled_orders: number;
  total_enquiries: number;
}
