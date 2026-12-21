export interface User {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  default_address: string;
  city: string;
  preferred_cuisine: string;
  wallet_balance_inr: number;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface LoginChallengeResponse {
  requires_otp: boolean;
  challenge_token: string;
  email_masked: string;
  expires_in_seconds: number;
  resend_cooldown_seconds: number;
  delivery_channel: string;
  message: string;
}

export interface LocationReverseResult {
  city: string;
  locality: string | null;
  state: string | null;
  country: string | null;
  display_name: string;
  latitude: number;
  longitude: number;
  provider: string;
}

export interface MenuItem {
  id: number;
  restaurant_id: number;
  title: string;
  category: string;
  description: string;
  price_inr: number;
  is_veg: boolean;
  is_bestseller: boolean;
  rating: number;
}

export interface RestaurantSummary {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  cuisine_tags: string[];
  logo_url: string;
  accent_color: string;
  rating: number;
  review_count: number;
  delivery_time_mins: number;
  cost_for_two: number;
  locality: string;
  city: string;
  offer_text: string | null;
  is_pure_veg: boolean;
  is_featured: boolean;
  menu_source: string;
  item_count: number;
}

export interface RestaurantDetail extends RestaurantSummary {
  categories: string[];
  menu_items: MenuItem[];
}

export interface CartItem {
  menu_item_id: number;
  title: string;
  price_inr: number;
  is_veg: boolean;
  quantity: number;
}

export interface CartState {
  restaurant: {
    id: number;
    slug: string;
    name: string;
    logo_url: string;
    locality: string;
  } | null;
  items: CartItem[];
}

export interface OrderItem {
  id: number;
  menu_item_id: number | null;
  title: string;
  price_inr: number;
  quantity: number;
  is_veg: boolean;
}

export interface TrackingStage {
  key: string;
  label: string;
  description: string;
  completed: boolean;
  active: boolean;
}

export interface Order {
  id: number;
  order_number: string;
  user_id: number;
  restaurant_id: number;
  restaurant_name: string;
  restaurant_slug: string;
  restaurant_logo_url: string;
  restaurant_locality: string;
  status: string;
  payment_method: string;
  payment_status: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  subtotal_inr: number;
  delivery_fee_inr: number;
  platform_fee_inr: number;
  taxes_inr: number;
  discount_inr: number;
  wallet_used_inr: number;
  total_inr: number;
  delivery_address: string;
  delivery_instructions: string | null;
  rider_name: string;
  rider_phone: string;
  rider_vehicle: string;
  placed_at: string | null;
  estimated_delivery_at: string | null;
  delivered_at: string | null;
  created_at: string;
  invoice_ref: string;
  remaining_seconds: number;
  progress_percent: number;
  status_headline: string;
  stages: TrackingStage[];
  items: OrderItem[];
}

export interface OrderInvoice {
  invoice_number: string;
  order_number: string;
  issued_at: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  delivery_address: string;
  restaurant_name: string;
  restaurant_locality: string;
  payment_method: string;
  payment_status: string;
  payment_reference: string | null;
  subtotal_inr: number;
  delivery_fee_inr: number;
  platform_fee_inr: number;
  taxes_inr: number;
  discount_inr: number;
  wallet_used_inr: number;
  total_inr: number;
  items: OrderItem[];
}

export interface CheckoutResponse {
  order: Order;
  razorpay: {
    key_id: string;
    razorpay_order_id: string;
    amount_paise: number;
    currency: string;
  } | null;
}

export interface AppNotification {
  id: number;
  user_id: number;
  order_id: number | null;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

export interface LoyaltyVoucher {
  code: string;
  title: string;
  discount_inr: number;
  min_order_inr: number;
  token: string;
}

export interface RecommendationItem {
  restaurant_id: number;
  restaurant_name: string;
  restaurant_slug: string;
  dish_title: string;
  category: string;
  price_inr: number;
}

export interface RecommendationsResponse {
  preference: string;
  items: RecommendationItem[];
}
