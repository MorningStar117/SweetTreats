export type ProductCategory = 'Cakes' | 'Cake slices' | 'Cupcakes';

export const CATEGORIES: ProductCategory[] = ['Cakes', 'Cake slices', 'Cupcakes'];

export type PaymentMethod = 'Bank payment' | 'Mobile Money' | 'Cash';

export const PAYMENT_METHODS: {
  id: PaymentMethod;
  title: string;
  subtitle: string;
  instructions: string;
  icon: 'business-outline' | 'phone-portrait-outline' | 'cash-outline';
}[] = [
  {
    id: 'Bank payment',
    title: 'Bank payment',
    subtitle: 'Direct bank transfer to SweetTreats Bakery',
    instructions: 'Transfer to SweetTreats Bakery • Account: 0123-456-789 • Bank: Blossom Trust Bank. Enter your transfer reference below.',
    icon: 'business-outline',
  },
  {
    id: 'Mobile Money',
    title: 'Mobile Money',
    subtitle: 'Instant pay via Mobile Money wallet',
    instructions: 'Send payment to Merchant Code *185*4422# (SweetTreats). Enter your Mobile Money transaction ID or phone number below.',
    icon: 'phone-portrait-outline',
  },
  {
    id: 'Cash',
    title: 'Cash',
    subtitle: 'Pay with cash on delivery or pickup',
    instructions: 'Have exact cash ready when your fresh treats arrive or when collecting at our bakery counter.',
    icon: 'cash-outline',
  },
];

export type UserRole = 'customer' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  delivery_address: string;
  role: UserRole;
  created_at: string;
}

export interface ProductVariant {
  label: string;
  price_adjustment?: number;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  category: ProductCategory;
  price: number;
  stock_quantity?: number | null;
  variants?: ProductVariant[];
  image_url: string | null;
  is_available: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'baking'
  | 'ready'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'paid' | 'cash_on_delivery';

export interface StoreSetting<T = unknown> {
  key: string;
  value: T;
}

export interface OrderNotification {
  id: string;
  user_id: string;
  order_id: string | null;
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  product_category: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface Order {
  id: string;
  receipt_number: string;
  user_id: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  payment_method: PaymentMethod;
  payment_reference: string;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  notes: string;
  fulfillment_type?: 'Delivery' | 'Pickup';
  cancelled_at?: string | null;
  created_at: string;
  order_items?: OrderItem[];
}
