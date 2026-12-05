export type UserRole = 'owner' | 'kasir' | 'dapur';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  cogs: number;
  isAvailable: boolean;
  prepStation: 'kitchen' | 'bar';
  variants: string[];
}

export interface DiningTable {
  id: string;
  number: number;
  name: string;
  capacity: number;
  area: string;
  status: 'empty' | 'occupied' | 'waiting_payment';
  activeOrderId: string | null;
  mergedWithTableId: string | null;
  activeOrder?: Order | null;
}

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string;
  menuName: string;
  unitPrice: number;
  unitCogs: number;
  quantity: number;
  variant: string;
  notes: string;
  status: 'active' | 'void';
  isPaid: boolean;
}

export interface Order {
  id: string;
  orderNumber: string;
  orderType: 'dine_in' | 'take_away';
  tableId: string | null;
  tableName: string | null;
  customerName: string | null;
  queueNumber: string | null;
  customerId: string | null;
  kdsStatus: 'pending' | 'preparing' | 'ready' | 'served';
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'void';
  subtotal: number;
  discountAmount: number;
  pointsRedeemed: number;
  taxAmount: number;
  serviceChargeAmount: number;
  totalAmount: number;
  paidAmount?: number;
  remainingAmount?: number;
  items?: OrderItem[];
  createdAt: string;
}

export interface Ingredient {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  minStock: number;
  costPerUnit: number;
  isLowStock: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  points: number;
  tier: 'Regular' | 'Silver' | 'Gold';
  totalSpent: number;
  visitCount: number;
}

export interface SystemSettings {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  taxEnabled: boolean;
  taxRate: number;
  taxApplyDineIn: boolean;
  taxApplyTakeAway: boolean;
  serviceChargeEnabled: boolean;
  serviceChargeRate: number;
  serviceApplyDineIn: boolean;
  serviceApplyTakeAway: boolean;
  pointsPerAmount: number;
  pointRedeemValue: number;
  kdsWarnMinutes: number;
  kdsCriticalMinutes: number;
}
