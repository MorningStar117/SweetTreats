import { decode } from 'base64-arraybuffer';
import { DEMO_PRODUCTS } from '../data/demoProducts';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  CartItem,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  ProductCategory,
} from '../types';
import { generateReceiptNumber } from '../utils/format';

export interface ProductInput {
  name: string;
  description: string;
  category: ProductCategory;
  price: number;
  image_url: string | null;
  is_available: boolean;
  stock_quantity: number | null;
  variants?: { label: string; price_adjustment?: number }[];
}

export interface PlaceOrderInput {
  userId: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  notes: string;
  items: CartItem[];
  deliveryFee?: number;
  fulfillmentType?: 'Delivery' | 'Pickup';
}

export async function fetchProducts(includeUnavailable = false): Promise<{
  products: Product[];
  fromDemo: boolean;
}> {
  if (!isSupabaseConfigured) {
    return { products: DEMO_PRODUCTS, fromDemo: true };
  }

  let query = supabase
    .from('products')
    .select('*')
    .order('category', { ascending: true })
    .order('created_at', { ascending: false });

  if (!includeUnavailable) {
    query = query.eq('is_available', true);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message);
  }

  return {
    products: (data ?? []).map((item) => ({
      ...item,
      price: Number(item.price),
    })) as Product[],
    fromDemo: false,
  };
}

export async function uploadProductImage(
  base64Data: string,
  mimeType = 'image/jpeg'
): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('Configure Supabase in .env before uploading images.');
  }

  const ext = mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const fileName = `bakery-${Date.now()}-${Math.floor(Math.random() * 10000)}.${ext}`;
  const filePath = `uploads/${fileName}`;

  const { error } = await supabase.storage
    .from('product-images')
    .upload(filePath, decode(base64Data), {
      contentType: mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(error.message);
  }

  const { data } = supabase.storage.from('product-images').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function createProduct(input: ProductInput): Promise<Product> {
  const { data, error } = await supabase
    .from('products')
    .insert({
      name: input.name.trim(),
      description: input.description.trim(),
      category: input.category,
      price: input.price,
      image_url: input.image_url,
      is_available: input.is_available,
      stock_quantity: input.stock_quantity,
      variants: input.variants ?? [],
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return { ...data, price: Number(data.price) } as Product;
}

export async function updateProduct(
  id: string,
  updates: Partial<ProductInput>
): Promise<Product> {
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.name !== undefined) payload.name = updates.name.trim();
  if (updates.description !== undefined)
    payload.description = updates.description.trim();
  if (updates.category !== undefined) payload.category = updates.category;
  if (updates.price !== undefined) payload.price = updates.price;
  if (updates.image_url !== undefined) payload.image_url = updates.image_url;
  if (updates.is_available !== undefined)
    payload.is_available = updates.is_available;
  if (updates.stock_quantity !== undefined)
    payload.stock_quantity = updates.stock_quantity;
  if (updates.variants !== undefined)
    payload.variants = updates.variants;

  const { data, error } = await supabase
    .from('products')
    .update(payload)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return { ...data, price: Number(data.price) } as Product;
}

export async function deleteProduct(id: string): Promise<void> {
  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function placeOrder(input: PlaceOrderInput): Promise<Order> {
  if (!isSupabaseConfigured) {
    throw new Error('Configure Supabase in .env to submit orders.');
  }

  const deliveryFee = input.deliveryFee ?? 3.5;
  const receiptNumber = generateReceiptNumber();

  if (input.items.some((item) => item.product.id.startsWith('demo-'))) {
    throw new Error('Live Supabase products are required before checkout.');
  }

  const quantities = new Map<string, number>();
  for (const item of input.items) {
    quantities.set(item.product.id, (quantities.get(item.product.id) ?? 0) + item.quantity);
  }

  const itemsPayload = Array.from(quantities, ([product_id, quantity]) => ({
    product_id,
    quantity,
  }));

  const { data: orderId, error: rpcError } = await supabase.rpc('place_order', {
    p_user_id: input.userId,
    p_receipt_number: receiptNumber,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone,
    p_delivery_address: input.deliveryAddress,
    p_payment_method: input.paymentMethod,
    p_payment_reference: input.paymentReference,
    p_notes: input.notes,
    p_delivery_fee: deliveryFee,
    p_items: itemsPayload,
  });

  if (rpcError) throw new Error(rpcError.message);
  if (!orderId) throw new Error('The order could not be created.');

  const { data: orderData, error: orderError } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .single();

  if (orderError) throw new Error(orderError.message);

  if (input.fulfillmentType) {
    const { error: fulfillmentError } = await supabase.rpc('set_order_fulfillment', {
      p_order_id: orderId,
      p_fulfillment_type: input.fulfillmentType,
    });
    if (fulfillmentError) throw new Error(fulfillmentError.message);
  }

  return {
    ...orderData,
    subtotal: Number(orderData.subtotal),
    delivery_fee: Number(orderData.delivery_fee),
    total_amount: Number(orderData.total_amount),
  } as Order;
}

export async function fetchUserOrders(userId: string): Promise<Order[]> {
  if (!isSupabaseConfigured) return [];

  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((order) => ({
    ...order,
    subtotal: Number(order.subtotal),
    delivery_fee: Number(order.delivery_fee),
    total_amount: Number(order.total_amount),
  })) as Order[];
}

export async function fetchAllOrders(): Promise<Order[]> {
  if (!isSupabaseConfigured) return [];

  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((order) => ({
    ...order,
    subtotal: Number(order.subtotal),
    delivery_fee: Number(order.delivery_fee),
    total_amount: Number(order.total_amount),
  })) as Order[];
}

export async function updateOrderStatus(
  orderId: string,
  orderStatus: OrderStatus,
  paymentStatus?: PaymentStatus
): Promise<void> {
  const { error } = await supabase.rpc('update_order_lifecycle', {
    p_order_id: orderId,
    p_order_status: orderStatus,
    p_payment_status: paymentStatus ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function cancelOwnOrder(orderId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_own_order', { p_order_id: orderId });
  if (error) throw new Error(error.message);
}

export async function fetchStoreSettings(): Promise<Record<string, unknown>> {
  const { data, error } = await supabase
    .from('store_settings')
    .select('key, value');
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((setting) => [setting.key, setting.value]));
}

export async function fetchOrderNotifications(userId: string) {
  const { data, error } = await supabase
    .from('order_notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const { error } = await supabase
    .from('order_notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId);
  if (error) throw new Error(error.message);
}
