import type {
  AppNotification,
  AuthResponse,
  CheckoutResponse,
  LocationReverseResult,
  LoginChallengeResponse,
  LoyaltyVoucher,
  Order,
  OrderInvoice,
  RecommendationsResponse,
  RestaurantDetail,
  RestaurantSummary,
  User,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const TOKEN_STORAGE_KEY = "tomato_access_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = false, headers, ...rest } = options;
  const finalHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(headers as Record<string, string>),
  };

  if (auth) {
    const token = getStoredToken();
    if (token) {
      finalHeaders["Authorization"] = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: finalHeaders,
    cache: "no-store",
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (typeof errBody?.detail === "string") {
        detail = errBody.detail;
      } else if (Array.isArray(errBody?.detail)) {
        detail = errBody.detail.map((e: { msg?: string }) => e.msg).join(", ");
      }
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(res.status, detail);
  }

  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  signup: (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    default_address: string;
    city: string;
  }) =>
    apiFetch<AuthResponse>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<LoginChallengeResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  verifyLoginOtp: (payload: { challenge_token: string; otp: string; email?: string }) =>
    apiFetch<AuthResponse>("/api/auth/login/verify-otp", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  resendLoginOtp: (payload: { challenge_token: string }) =>
    apiFetch<LoginChallengeResponse>("/api/auth/login/resend-otp", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  reverseGeocode: (lat: number, lon: number) =>
    apiFetch<LocationReverseResult>(
      `/api/location/reverse?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`
    ),

  getMe: () => apiFetch<User>("/api/auth/me", { auth: true }),

  updateProfile: (
    payload: Partial<
      Pick<User, "full_name" | "phone" | "default_address" | "city" | "preferred_cuisine">
    >
  ) =>
    apiFetch<User>("/api/auth/me", {
      method: "PUT",
      auth: true,
      body: JSON.stringify(payload),
    }),

  exportPreferences: () =>
    apiFetch<{ bundle: string }>("/api/auth/preferences/export", {
      method: "POST",
      auth: true,
    }),

  importPreferences: (bundle: string) =>
    apiFetch<User>("/api/auth/preferences/import", {
      method: "POST",
      auth: true,
      body: JSON.stringify({ bundle }),
    }),

  // Restaurants
  getRecommendations: () =>
    apiFetch<RecommendationsResponse>("/api/restaurants/recommendations", {
      auth: true,
    }),
  getRestaurants: (params?: {
    q?: string;
    cuisine?: string;
    veg_only?: boolean;
    min_rating?: number;
    max_cost_two?: number;
    sort?: string;
    city?: string;
    locality?: string | null;
  }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set("q", params.q);
    if (params?.cuisine) search.set("cuisine", params.cuisine);
    if (params?.veg_only) search.set("veg_only", "true");
    if (params?.min_rating) search.set("min_rating", String(params.min_rating));
    if (params?.max_cost_two) search.set("max_cost_two", String(params.max_cost_two));
    if (params?.sort) search.set("sort", params.sort);
    if (params?.city) search.set("city", params.city);
    if (params?.locality) search.set("locality", params.locality);
    const qs = search.toString();
    return apiFetch<RestaurantSummary[]>(`/api/restaurants${qs ? `?${qs}` : ""}`);
  },

  getRestaurant: (
    slug: string,
    params?: { q?: string; veg_only?: boolean; city?: string; locality?: string | null }
  ) => {
    const search = new URLSearchParams();
    if (params?.q) search.set("q", params.q);
    if (params?.veg_only) search.set("veg_only", "true");
    if (params?.city) search.set("city", params.city);
    if (params?.locality) search.set("locality", params.locality);
    const qs = search.toString();
    return apiFetch<RestaurantDetail>(
      `/api/restaurants/${encodeURIComponent(slug)}${qs ? `?${qs}` : ""}`
    );
  },

  // Orders & Razorpay
  getLoyaltyVoucher: () =>
    apiFetch<LoyaltyVoucher>("/api/promotions/voucher", { auth: true }),

  checkout: (payload: {
    restaurant_id: number;
    items: { menu_item_id: number; quantity: number }[];
    delivery_address: string;
    delivery_instructions?: string;
    payment_method: "RAZORPAY" | "COD";
    promo_code?: string;
    voucher_token?: string;
    use_wallet?: boolean;
    city?: string;
    locality?: string | null;
  }) =>
    apiFetch<CheckoutResponse>("/api/orders/checkout", {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),

  verifyPayment: (payload: {
    order_id: number;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) =>
    apiFetch<Order>("/api/payments/verify", {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),

  getOrders: (params?: { city?: string; locality?: string | null }) => {
    const search = new URLSearchParams();
    if (params?.city) search.set("city", params.city);
    if (params?.locality) search.set("locality", params.locality);
    const qs = search.toString();
    return apiFetch<Order[]>(`/api/orders${qs ? `?${qs}` : ""}`, { auth: true });
  },

  getOrder: (id: number | string, params?: { city?: string; locality?: string | null }) => {
    const search = new URLSearchParams();
    if (params?.city) search.set("city", params.city);
    if (params?.locality) search.set("locality", params.locality);
    const qs = search.toString();
    return apiFetch<Order>(`/api/orders/${id}${qs ? `?${qs}` : ""}`, { auth: true });
  },

  getOrderInvoice: (ref: string, params?: { city?: string; locality?: string | null }) => {
    const search = new URLSearchParams({ ref });
    if (params?.city) search.set("city", params.city);
    if (params?.locality) search.set("locality", params.locality);
    return apiFetch<OrderInvoice>(`/api/orders/invoice?${search.toString()}`, { auth: true });
  },

  cancelOrder: (id: number | string) =>
    apiFetch<Order>(`/api/orders/${id}/cancel`, {
      method: "POST",
      auth: true,
    }),

  // Notifications
  getNotifications: () =>
    apiFetch<AppNotification[]>("/api/notifications", { auth: true }),

  markNotificationRead: (id: number) =>
    apiFetch<AppNotification>(`/api/notifications/${id}/read`, {
      method: "POST",
      auth: true,
    }),

  markAllNotificationsRead: () =>
    apiFetch<{ ok: boolean }>("/api/notifications/read-all", {
      method: "POST",
      auth: true,
    }),
};
