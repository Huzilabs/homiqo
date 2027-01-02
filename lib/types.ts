import type { ORDER_STATUSES } from "./config";

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface Product {
  id: string;
  name: string;
  slug: string;
  category: string;
  short_description: string;
  description: string;
  features: string[];
  faqs: { q: string; a: string }[];
  price: number;
  compare_at_price: number | null;
  stock: number;
  bundle_save?: number;
  bundle4_price?: number | null; // price for 4 units ("Buy 3 + 1 FREE"), see lib/config.ts bundleLine()
  addon_price?: number | null; // special price when added from the order form next to another product
  components?: string[] | null;
  sale_ends_at?: string | null;
  images: string[];
  videos: string[];
  is_active: boolean;
  is_featured: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  phone: string;
  email: string | null;
  address: string;
  city: string;
  postal_code?: string | null;
  notes: string | null;
  payment_method: string;
  status: OrderStatus;
  tracking_number: string | null;
  courier: string | null;
  subtotal: number;
  shipping_fee: number;
  discount?: number;
  offer_discount?: number;
  bundle_discount?: number;
  combo_discount?: number;
  total: number;
  created_at: string;
  updated_at: string;
  postex_status?: string | null;
  call_status?: string | null;
  call_note?: string | null;
  source?: string;
  customer_confirmed_at?: string | null;
  customer_response?: string | null;
  postex_attempt_reason?: string | null;
  postex_attempt_at?: string | null;
  issue_followup?: string | null; // what the admin did about a delivery problem
  issue_note?: string | null;
  issue_since?: string | null;
  issue_updated_at?: string | null;
  call_attempts?: number;
  call_status_at?: string | null;
  postex_synced_at?: string | null;
  postex_history?: {
    transactionStatus?: string;
    transactionStatusHistory?: { transactionStatusMessage: string; transactionStatusMessageCode?: string; updatedAt?: string }[];
  } | null;
  postex_error?: string | null;
  postex_city?: string | null;
  replacement_tracking?: string | null;
  geo_lat?: number | null; // customer's shared location from the order form (optional)
  geo_lng?: number | null;
  geo_accuracy?: number | null; // metres
  geo_address?: string | null; // approx. area from one admin lookup (OpenStreetMap)
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  product_image: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderEvent {
  status: OrderStatus;
  note: string | null;
  created_at: string;
}

export interface TrackedOrder {
  order_number: string;
  customer_name: string;
  city: string;
  status: OrderStatus;
  courier: string | null;
  tracking_number: string | null;
  postex_status?: string | null;
  postex_attempt_reason?: string | null;
  customer_confirmed_at?: string | null;
  customer_response?: string | null;
  subtotal: number;
  shipping_fee: number;
  discount?: number;
  total: number;
  payment_method: string;
  created_at: string;
  items: Pick<OrderItem, "product_name" | "product_image" | "unit_price" | "quantity" | "line_total">[];
  events: OrderEvent[];
  has_location?: boolean; // the order already has the customer's location (track_order, 17 Dec 2026)
}

export interface CartItem {
  product_id: string;
  slug: string;
  name: string;
  price: number;
  image: string | null;
  quantity: number;
  stock: number;
  bundle_save?: number;
  bundle4_price?: number | null; // price for 4 units ("Buy 3 + 1 FREE"), see lib/config.ts bundleLine()
  category?: string | null;
}
