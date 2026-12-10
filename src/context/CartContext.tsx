import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CartItem, Product } from '../types';

const CART_STORAGE_KEY = '@sweettreats_cart_v1';

function iLimit(quantity: number, product: Product): number {
  const normalized = Number.isFinite(quantity) ? Math.floor(quantity) : 0;
  if (normalized <= 0) return 0;
  if (product.stock_quantity != null) {
    return Math.min(normalized, product.stock_quantity);
  }
  return normalized;
}

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  addItem: (product: Product, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  getItemQuantity: (productId: string) => number;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(CART_STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            const validItems = parsed.filter((item): item is CartItem => {
              if (!item || typeof item !== 'object') return false;
              const candidate = item as Partial<CartItem>;
              return Boolean(candidate.product?.id)
                && typeof candidate.quantity === 'number'
                && Number.isInteger(candidate.quantity)
                && candidate.quantity > 0;
            });
            setItems(validItems);
          }
        }
      })
      .catch(() => {})
      .finally(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items)).catch(() => {});
  }, [items, hydrated]);

  const addItem = useCallback((product: Product, quantity = 1) => {
    if (!product.is_available) return;

    setItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        const nextQuantity = iLimit(existing.quantity + quantity, product);
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, product, quantity: nextQuantity }
            : i
        );
      }
      const nextQuantity = iLimit(quantity, product);
      return nextQuantity > 0 ? [...prev, { product, quantity: nextQuantity }] : prev;
    });
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    setItems((prev) => {
      if (quantity <= 0) {
        return prev.filter((i) => i.product.id !== productId);
      }
      return prev
        .map((i) =>
          i.product.id === productId
            ? { ...i, quantity: iLimit(quantity, i.product) }
            : i
        )
        .filter((i) => i.quantity > 0);
    });
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((i) => i.product.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const getItemQuantity = useCallback(
    (productId: string) =>
      items.find((i) => i.product.id === productId)?.quantity ?? 0,
    [items]
  );

  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + Number(item.product.price) * item.quantity,
        0
      ),
    [items]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        subtotal,
        addItem,
        updateQuantity,
        removeItem,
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
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
