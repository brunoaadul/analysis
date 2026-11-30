import { InventoryMovement, Product, ProductUnit, SalesItem, User } from "@/types";

export const DEMO_SALES_COUNT = 100;
export const DEMO_STORAGE_KEY = "cerealsplace-demo-data-v1";
const DAILY_SALES_COUNTS = [2, 5, 3, 7, 1, 6, 4, 8, 2, 5, 3, 6, 1, 7, 4, 9, 2, 5, 3, 7, 4, 6];
const DAYS_OF_SALES = DAILY_SALES_COUNTS.length;
const PAYMENT_MODES = ["Cash", "M-Pesa", "Card"];

const demoProducts: Product[] = [
  { id: "demo-product-1", name: "Maize Flour 2kg", sellingPrice: 180, buyingPrice: 145, unit: "pcs", stockQuantity: 84 },
  { id: "demo-product-2", name: "Rice 1kg", sellingPrice: 220, buyingPrice: 176, unit: "kg", stockQuantity: 126.5 },
  { id: "demo-product-3", name: "Green Gram", sellingPrice: 260, buyingPrice: 205, unit: "kg", stockQuantity: 47.25 },
  { id: "demo-product-4", name: "Cooking Oil 1L", sellingPrice: 310, buyingPrice: 268, unit: "pcs", stockQuantity: 39 },
  { id: "demo-product-5", name: "Sugar", sellingPrice: 165, buyingPrice: 132, unit: "kg", stockQuantity: 68.75 },
  { id: "demo-product-6", name: "Tea Leaves 250g", sellingPrice: 145, buyingPrice: 112, unit: "pcs", stockQuantity: 6 },
  { id: "demo-product-7", name: "Beans", sellingPrice: 235, buyingPrice: 186, unit: "kg", stockQuantity: 92.4 },
  { id: "demo-product-8", name: "Wheat Flour 2kg", sellingPrice: 175, buyingPrice: 139, unit: "pcs", stockQuantity: 0 }
];

export interface DemoDataState {
  products: Product[];
  sales: SalesItem[];
  movements: InventoryMovement[];
  deletedSaleIds: string[];
}

export const DEMO_USER: User = {
  id: "demo-manager",
  name: "Amina Njeri",
  email: "demo@cerealsplace.local",
  role: "admin"
};

const DEMO_USERS_KEY = "cerealsplace-demo-users-v1";
const DEMO_SETTINGS_KEY = "cerealsplace-demo-settings-v1";

export const DEMO_DEFAULT_USERS: User[] = [
  DEMO_USER,
  { id: "demo-cashier-1", name: "Brian Otieno", email: "brian@cerealsplace.local", role: "user" },
  { id: "demo-manager-2", name: "Wanjiku Kamau", email: "wanjiku@cerealsplace.local", role: "manager" }
];

export const DEMO_DEFAULT_SETTINGS = {
  companyName: "Cereaslplace",
  taxRate: "0",
  logoUrl: "",
  emailNotifications: true,
  reportFrequency: "weekly",
  currency: "KSH",
  dataRetention: "12"
};

const safeRead = <T>(key: string, fallback: T): T => {
  const saved = window.localStorage.getItem(key);
  if (!saved) return fallback;
  try {
    return JSON.parse(saved) as T;
  } catch (error) {
    console.error(`Unable to read local demo data from ${key}`, error);
    window.localStorage.removeItem(key);
    return fallback;
  }
};

const formatDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const getSyntheticSaleDayIndex = (index: number) => {
  let firstIndexOfDay = 0;
  for (let dayIndex = 0; dayIndex < DAILY_SALES_COUNTS.length; dayIndex += 1) {
    firstIndexOfDay += DAILY_SALES_COUNTS[dayIndex];
    if (index < firstIndexOfDay) return dayIndex;
  }
  return DAYS_OF_SALES - 1;
};

const getDateForIndex = (index: number) => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - DAYS_OF_SALES + getSyntheticSaleDayIndex(index) + 1);
  return formatDate(date);
};

const getSaleParts = (index: number) => {
  const productIndex = index % demoProducts.length;
  const paymentIndex = Math.floor(index / demoProducts.length) % PAYMENT_MODES.length;
  const product = demoProducts[productIndex];
  const quantityPattern = Math.floor(index / (demoProducts.length * PAYMENT_MODES.length)) % 4;
  const quantity = product.unit === "pcs"
    ? 1 + quantityPattern
    : 0.25 + quantityPattern * 0.25;
  return { productIndex, paymentIndex, product, quantity };
};

export const getSyntheticSaleAggregateId = (index: number) => {
  const { productIndex, paymentIndex } = getSaleParts(index);
  const dayIndex = getSyntheticSaleDayIndex(index);
  return `demo-aggregate-${dayIndex}-${productIndex}-${paymentIndex}`;
};

export const createSyntheticSale = (index: number, date = getDateForIndex(index)): SalesItem => {
  const { paymentIndex, product, quantity } = getSaleParts(index);
  const revenue = Math.round(product.sellingPrice * quantity * 100) / 100;
  const profit = Math.round((product.sellingPrice - product.buyingPrice) * quantity * 100) / 100;
  return {
    id: `demo-sale-${index}`,
    date,
    orderNumber: `SIM-${String(index + 1).padStart(8, "0")}`,
    itemName: product.name,
    sellingPrice: product.sellingPrice,
    unit: product.unit,
    quantity: String(quantity),
    buyingPrice: product.buyingPrice,
    paymentMode: PAYMENT_MODES[paymentIndex],
    profit,
    revenue
  };
};

export const matchesSyntheticSale = (index: number, search: string, date: string) => {
  const normalized = search.toLowerCase();
  const { paymentIndex, product } = getSaleParts(index);
  return product.name.toLowerCase().includes(normalized) ||
    `sim-${String(index + 1).padStart(8, "0")}`.includes(normalized) ||
    PAYMENT_MODES[paymentIndex].toLowerCase().includes(normalized) ||
    date.includes(normalized);
};

export const createSyntheticAnalytics = (deletedSaleIds: string[] = []): SalesItem[] => {
  const buckets = new Map<string, {
    date: string;
    productIndex: number;
    paymentIndex: number;
    quantity: number;
    revenue: number;
    profit: number;
    recordCount: number;
  }>();

  const deletedIds = new Set(deletedSaleIds);
  for (let index = 0; index < DEMO_SALES_COUNT; index += 1) {
    if (deletedIds.has(`demo-sale-${index}`)) continue;
    const sale = createSyntheticSale(index);
    const { productIndex, paymentIndex } = getSaleParts(index);
    const dayIndex = getSyntheticSaleDayIndex(index);
    const key = `${dayIndex}-${productIndex}-${paymentIndex}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        date: sale.date,
        productIndex,
        paymentIndex,
        quantity: 0,
        revenue: 0,
        profit: 0,
        recordCount: 0
      };
      buckets.set(key, bucket);
    }

    bucket.quantity += Number(sale.quantity);
    bucket.revenue += sale.revenue;
    bucket.profit += sale.profit;
    bucket.recordCount += 1;
  }

  const syntheticAnalytics = Array.from(buckets.entries()).map(([key, bucket]) => {
    const product = demoProducts[bucket.productIndex];
    return {
      id: `demo-aggregate-${key}`,
      date: bucket.date,
      orderNumber: `SIM-BATCH-${key}`,
      itemName: product.name,
      sellingPrice: product.sellingPrice,
      unit: product.unit,
      quantity: String(Math.round(bucket.quantity * 1000) / 1000),
      buyingPrice: product.buyingPrice,
      paymentMode: PAYMENT_MODES[bucket.paymentIndex],
      profit: Math.round(bucket.profit * 100) / 100,
      revenue: Math.round(bucket.revenue * 100) / 100,
      recordCount: bucket.recordCount
    };
  });

  return syntheticAnalytics;
};

const createInitialMovements = (products: Product[]) => {
  const now = new Date();
  const movements: InventoryMovement[] = [];

  products.forEach((product, productIndex) => {
    let balance = product.stockQuantity + 13;
    movements.push({
      id: `demo-opening-${product.id}`,
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      movementType: "opening",
      quantity: balance,
      stockBefore: 0,
      stockAfter: balance,
      referenceNumber: "OPENING",
      actorName: "System",
      createdAt: new Date(now.getTime() - 150 * 86400000).toISOString()
    });

    const changes = [-2, 12, -5, 9, -27];
    changes.forEach((change, eventIndex) => {
      const before = balance;
      balance = Math.round((balance + change) * 1000) / 1000;
      const createdAt = new Date(now.getTime() - (30 - eventIndex * 5 + productIndex) * 86400000);
      movements.push({
        id: `demo-movement-${product.id}-${eventIndex}`,
        productId: product.id,
        productName: product.name,
        unit: product.unit,
        movementType: change > 0 ? "restock" : "sale",
        quantity: change,
        stockBefore: before,
        stockAfter: balance,
        referenceNumber: change > 0 ? `RST-${productIndex + 14}${eventIndex}` : `SIM-${productIndex + 37}${eventIndex}`,
        actorName: change > 0 ? "Amina Njeri" : "Demo cashier",
        createdAt: createdAt.toISOString()
      });
    });
  });

  return movements.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};

export const createInitialDemoState = (): DemoDataState => {
  const products = demoProducts.map(product => ({ ...product }));
  return {
    products,
    sales: [],
    movements: createInitialMovements(products),
    deletedSaleIds: []
  };
};

export const readDemoState = (): DemoDataState => {
  const fallback = createInitialDemoState();
  const saved = safeRead<DemoDataState | null>(DEMO_STORAGE_KEY, null);
  if (!saved || !Array.isArray(saved.products) || !Array.isArray(saved.sales) ||
      !Array.isArray(saved.movements) || !Array.isArray(saved.deletedSaleIds)) {
    return fallback;
  }
  return {
    ...saved,
    deletedSaleIds: saved.deletedSaleIds.filter(id => {
      const match = /^demo-sale-(\d+)$/.exec(id);
      if (!match) return false;
      const index = Number(match[1]);
      return Number.isSafeInteger(index) && index >= 0 && index < DEMO_SALES_COUNT;
    })
  };
};

export const writeDemoState = (state: DemoDataState) => {
  window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
};

export const resetDemoState = () => {
  window.localStorage.removeItem(DEMO_STORAGE_KEY);
  window.localStorage.removeItem(DEMO_USERS_KEY);
  window.localStorage.removeItem(DEMO_SETTINGS_KEY);
};

export const loadDemoUsers = () => safeRead<User[]>(DEMO_USERS_KEY, DEMO_DEFAULT_USERS);
export const saveDemoUsers = (users: User[]) => window.localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(users));

export const loadDemoSettings = () =>
  safeRead<typeof DEMO_DEFAULT_SETTINGS>(DEMO_SETTINGS_KEY, DEMO_DEFAULT_SETTINGS);
export const saveDemoSettings = (settings: typeof DEMO_DEFAULT_SETTINGS) =>
  window.localStorage.setItem(DEMO_SETTINGS_KEY, JSON.stringify(settings));

export const matchesDemoSale = (sale: SalesItem, search: string) => {
  if (!search) return true;
  const normalized = search.toLowerCase();
  return sale.itemName.toLowerCase().includes(normalized) ||
    sale.orderNumber.toLowerCase().includes(normalized) ||
    sale.paymentMode.toLowerCase().includes(normalized) ||
    sale.date.includes(normalized);
};

export const DEMO_UNITS: ProductUnit[] = ["pcs", "kg", "g", "L", "mL"];
