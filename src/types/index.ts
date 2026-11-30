
export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl?: string;
}

export type UserRole = 'admin' | 'manager' | 'user';

export interface SalesItem {
  id: string;
  date: string;
  orderNumber: string;
  itemName: string;
  sellingPrice: number;
  unit?: ProductUnit;
  quantity: string;
  buyingPrice: number;
  paymentMode: string;
  profit: number;
  revenue: number;
  recordCount?: number;
}

export interface Product {
  id: string;
  name: string;
  sellingPrice: number;
  buyingPrice: number;
  unit: ProductUnit;
  stockQuantity: number;
}

export type ProductUnit = "pcs" | "kg" | "g" | "L" | "mL";

export interface InventoryMovement {
  id: string;
  productId: string;
  productName: string;
  unit: ProductUnit;
  movementType: "opening" | "restock" | "sale";
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  referenceNumber: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface CheckoutItem {
  productId: string;
  quantity: number;
}

export interface SalesSummary {
  totalRevenue: number;
  totalProfit: number;
  totalSales: number;
  averageOrderValue: number;
  topSellingItems: { name: string; quantity: number }[];
  paymentMethods: { method: string; count: number }[];
}

export interface DateRangeFilter {
  startDate: Date | null;
  endDate: Date | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  timestamp: Date;
  isSystemMessage?: boolean;
}
