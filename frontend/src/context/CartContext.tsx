"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { CartItem, CartState, MenuItem } from "@/lib/types";
import { useLocation } from "./LocationContext";

const CART_STORAGE_KEY = "tomato_cart_v1";

interface RestaurantRef {
  id: number;
  slug: string;
  name: string;
  logo_url: string;
  locality: string;
}

interface CartContextValue {
  cart: CartState;
  isDrawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  totalItems: number;
  subtotalInr: number;
  pendingConflict: { restaurant: RestaurantRef; item: MenuItem } | null;
  confirmReplaceCart: () => void;
  cancelReplaceCart: () => void;
  addItem: (restaurant: RestaurantRef, item: MenuItem) => void;
  updateQuantity: (menuItemId: number, delta: number) => void;
  replaceWithOrderItems: (restaurant: RestaurantRef, items: CartItem[]) => void;
  clearCart: () => void;
  getItemQuantity: (menuItemId: number) => number;
}

const EMPTY_CART: CartState = { restaurant: null, items: [] };

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { city, locality } = useLocation();
  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [hydrated, setHydrated] = useState(false);
  const [isDrawerOpen, setDrawerOpen] = useState(false);
  const [pendingConflict, setPendingConflict] = useState<{
    restaurant: RestaurantRef;
    item: MenuItem;
  } | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as CartState;
        if (parsed && Array.isArray(parsed.items)) {
          setCart(parsed);
        }
      }
    } catch {
      // ignore invalid storage
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  }, [cart, hydrated]);

  // Keep the cart restaurant's displayed locality aligned with the user's current city
  useEffect(() => {
    const slug = cart.restaurant?.slug;
    if (!hydrated || !slug) return;
    let active = true;
    api
      .getRestaurant(slug, { city, locality })
      .then((rest) => {
        if (!active) return;
        setCart((prev) => {
          if (!prev.restaurant || prev.restaurant.slug !== slug) return prev;
          if (prev.restaurant.locality === rest.locality) return prev;
          return {
            ...prev,
            restaurant: { ...prev.restaurant, locality: rest.locality },
          };
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [hydrated, cart.restaurant?.slug, city, locality]);

  const addItem = useCallback(
    (restaurant: RestaurantRef, item: MenuItem) => {
      if (cart.restaurant && cart.restaurant.id !== restaurant.id && cart.items.length > 0) {
        setPendingConflict({ restaurant, item });
        return;
      }
      setCart((prev) => {
        const existing = prev.items.find((i) => i.menu_item_id === item.id);
        const nextItems = existing
          ? prev.items.map((i) =>
              i.menu_item_id === item.id ? { ...i, quantity: i.quantity + 1 } : i
            )
          : [
              ...prev.items,
              {
                menu_item_id: item.id,
                title: item.title,
                price_inr: item.price_inr,
                is_veg: item.is_veg,
                quantity: 1,
              },
            ];
        return { restaurant, items: nextItems };
      });
    },
    [cart.restaurant, cart.items.length]
  );

  const confirmReplaceCart = useCallback(() => {
    if (!pendingConflict) return;
    const { restaurant, item } = pendingConflict;
    setCart({
      restaurant,
      items: [
        {
          menu_item_id: item.id,
          title: item.title,
          price_inr: item.price_inr,
          is_veg: item.is_veg,
          quantity: 1,
        },
      ],
    });
    setPendingConflict(null);
  }, [pendingConflict]);

  const cancelReplaceCart = useCallback(() => {
    setPendingConflict(null);
  }, []);

  const updateQuantity = useCallback((menuItemId: number, delta: number) => {
    setCart((prev) => {
      const nextItems = prev.items
        .map((i) =>
          i.menu_item_id === menuItemId ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0);
      return {
        restaurant: nextItems.length > 0 ? prev.restaurant : null,
        items: nextItems,
      };
    });
  }, []);

  const replaceWithOrderItems = useCallback(
    (restaurant: RestaurantRef, items: CartItem[]) => {
      setCart({ restaurant, items });
      setDrawerOpen(true);
    },
    []
  );

  const clearCart = useCallback(() => {
    setCart(EMPTY_CART);
  }, []);

  const getItemQuantity = useCallback(
    (menuItemId: number) =>
      cart.items.find((i) => i.menu_item_id === menuItemId)?.quantity ?? 0,
    [cart.items]
  );

  const totalItems = cart.items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotalInr = cart.items.reduce((sum, i) => sum + i.price_inr * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        isDrawerOpen,
        setDrawerOpen,
        totalItems,
        subtotalInr,
        pendingConflict,
        confirmReplaceCart,
        cancelReplaceCart,
        addItem,
        updateQuantity,
        replaceWithOrderItems,
        clearCart,
        getItemQuantity,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
