
import { createContext, useCallback, useContext, useState, ReactNode, useEffect, useRef } from "react";
import { CheckoutItem, InventoryMovement, Product, ProductUnit, SalesItem, SalesSummary, DateRangeFilter } from "@/types";
import { toast } from "@/components/ui/sonner";
import { API_ENDPOINTS } from "@/config/api";
import { useAuth } from "@/contexts/AuthContext";
import {
  createSyntheticAnalytics,
  createSyntheticSale,
  DEMO_SALES_COUNT,
  DemoDataState,
  getSyntheticSaleDayIndex,
  matchesDemoSale,
  matchesSyntheticSale,
  readDemoState,
  writeDemoState
} from "@/demo/demoData";

interface DataContextType {
  salesData: SalesItem[];
  products: Product[];
  inventoryMovements: InventoryMovement[];
  isLoading: boolean;
  isProductsLoading: boolean;
  isMovementsLoading: boolean;
  isCheckoutLoading: boolean;
  uploadExcelFile: (file: File) => Promise<void>;
  addSalesItem: (item: Omit<SalesItem, "id" | "profit" | "revenue">) => Promise<void>;
  deleteSalesItem: (id: string) => Promise<void>;
  addProduct: (product: Omit<Product, "id">) => Promise<void>;
  restockProduct: (productId: string, quantity: number) => Promise<void>;
  checkoutSale: (items: CheckoutItem[], paymentMode: string) => Promise<{
    orderNumber: string;
    items: SalesItem[];
  }>;
  getSalesSummary: () => Promise<SalesSummary>;
  filteredSalesData: (filter?: DateRangeFilter) => SalesItem[];
  getSalesPage: (search: string, page: number, pageSize: number) => { items: SalesItem[]; total: number };
  exportSalesCsv: () => void;
  salesRecordCount: number;
  isDemoMode: boolean;
}

interface CheckoutResponse {
  error?: string;
  orderNumber: string;
  items: Array<{
    id: string | number;
    date: string;
    order_number: string;
    item_name: string;
    selling_price: number | string;
    unit: ProductUnit;
    quantity: number | string;
    buying_price: number | string;
    payment_mode: string;
    profit: number | string;
    revenue: number | string;
  }>;
  products: Product[];
}

interface SalesApiRecord {
  id: string | number;
  date: string;
  order_number: string;
  item_name: string;
  selling_price: number | string;
  unit?: ProductUnit;
  quantity: number | string;
  buying_price: number | string;
  payment_mode: string;
  profit: number | string;
  revenue: number | string;
}

const normalizeHeader = (value: string) => value.trim().toLowerCase().replace(/[_-]+/g, " ");

const getExcelCellText = (cell: { text?: string; value?: unknown }) => {
  if (cell.value instanceof Date) {
    const date = cell.value;
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");
  }
  return String(cell.text ?? cell.value ?? "").trim();
};

const parseDemoExcelFile = async (file: File): Promise<Omit<SalesItem, "id" | "profit" | "revenue">[]> => {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error("The workbook does not contain a worksheet");

  const headers = new Map<string, number>();
  worksheet.getRow(1).eachCell((cell, column) => {
    headers.set(normalizeHeader(getExcelCellText(cell)), column);
  });
  const findColumn = (...names: string[]) => names
    .map(name => headers.get(name))
    .find((column): column is number => column !== undefined);
  const dateColumn = findColumn("date");
  const orderColumn = findColumn("no", "order number", "order");
  const itemColumn = findColumn("item", "item name", "product");
  const sellingColumn = findColumn("price", "selling price");
  const quantityColumn = findColumn("quantity", "qty");
  const buyingColumn = findColumn("buying price", "cost price");
  const paymentColumn = findColumn("payment mode", "payment");

  if (!dateColumn || !orderColumn || !itemColumn || !sellingColumn || !quantityColumn || !buyingColumn || !paymentColumn) {
    throw new Error("Required columns: date, no, item, price, quantity, buying price, payment mode");
  }

  const imported: Omit<SalesItem, "id" | "profit" | "revenue">[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const date = getExcelCellText(row.getCell(dateColumn));
    const orderNumber = getExcelCellText(row.getCell(orderColumn));
    const itemName = getExcelCellText(row.getCell(itemColumn));
    const sellingPrice = Number(getExcelCellText(row.getCell(sellingColumn)));
    const quantity = getExcelCellText(row.getCell(quantityColumn));
    const buyingPrice = Number(getExcelCellText(row.getCell(buyingColumn)));
    const paymentMode = getExcelCellText(row.getCell(paymentColumn));

    if (!date || !orderNumber || !itemName || !paymentMode ||
        !Number.isFinite(sellingPrice) || !Number.isFinite(buyingPrice) || !quantity) return;

    imported.push({ date, orderNumber, itemName, sellingPrice, quantity, buyingPrice, paymentMode });
  });
  return imported;
};

const DataContext = createContext<DataContextType | undefined>(undefined);

const INITIAL_SALES_DATA: SalesItem[] = [];

// Using API_ENDPOINTS from config/api.ts

export const DataProvider = ({ children }: { children: ReactNode }) => {
  const { user, isDemoMode } = useAuth();
  const [salesData, setSalesData] = useState<SalesItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [isProductsLoading, setIsProductsLoading] = useState(false);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [isMovementsLoading, setIsMovementsLoading] = useState(false);
  const [isCheckoutLoading, setIsCheckoutLoading] = useState(false);
  const [demoState, setDemoState] = useState<DemoDataState>(() => readDemoState());
  const demoStateRef = useRef(demoState);

  const commitDemoState = useCallback((update: (current: DemoDataState) => DemoDataState) => {
    const updated = update(demoStateRef.current);
    demoStateRef.current = updated;
    setDemoState(updated);
    writeDemoState(updated);
    return updated;
  }, []);

  const refreshInventoryMovements = useCallback(async () => {
    if (isDemoMode) {
      setInventoryMovements(demoStateRef.current.movements);
      setIsMovementsLoading(false);
      return;
    }

    setIsMovementsLoading(true);
    try {
      const response = await fetch(API_ENDPOINTS.INVENTORY.MOVEMENTS, {
        credentials: "include"
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `API error: ${response.status}`);
      }
      setInventoryMovements(data);
    } catch (error) {
      console.error("Error fetching inventory movements:", error);
      toast.error("Failed to load stock history.");
    } finally {
      setIsMovementsLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    if (isDemoMode) {
      setInventoryMovements(demoStateRef.current.movements);
      setIsMovementsLoading(false);
      return;
    }
    if (!user) {
      setInventoryMovements([]);
      setIsMovementsLoading(false);
      return;
    }
    void refreshInventoryMovements();
  }, [user, isDemoMode, refreshInventoryMovements]);

  // Fetch data from MySQL database via API
  useEffect(() => {
    if (isDemoMode) {
      setSalesData([
        ...createSyntheticAnalytics(demoStateRef.current.deletedSaleIds),
        ...demoStateRef.current.sales
      ]);
      setIsLoading(false);
      return;
    }
    if (!user) {
      setSalesData([]);
      setIsLoading(false);
      return;
    }

    const fetchSalesData = async () => {
      setIsLoading(true);
      try {
        // Fetch data from MySQL via API
        const response = await fetch(API_ENDPOINTS.SALES.GET_ALL, { credentials: 'include' });
        
        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }
        
        const data: SalesApiRecord[] = await response.json();
        
        // Transform data to match our frontend model if needed
        const transformedData = data.map(item => ({
          id: item.id.toString(),
          date: item.date.substring(0, 10), // Format YYYY-MM-DD
          orderNumber: item.order_number,
          itemName: item.item_name,
          sellingPrice: Number(item.selling_price) || 0,
          unit: item.unit,
          quantity: String(item.quantity),
          buyingPrice: Number(item.buying_price) || 0,
          paymentMode: item.payment_mode,
          profit: Number(item.profit) || 0,
          revenue: Number(item.revenue) || 0
        }));
        
        setSalesData(transformedData);
      } catch (error) {
        console.error("Error fetching sales data from API:", error);
        toast.error("Failed to load sales data from server. Please ensure the server is running.");
        setSalesData(INITIAL_SALES_DATA);
      } finally {
        setIsLoading(false);
      }
    };

    fetchSalesData();
  }, [user, isDemoMode]);

  useEffect(() => {
    if (isDemoMode) {
      setProducts(demoStateRef.current.products);
      setIsProductsLoading(false);
      return;
    }
    if (!user) {
      setProducts([]);
      setIsProductsLoading(false);
      return;
    }

    const fetchProducts = async () => {
      setIsProductsLoading(true);
      try {
        const response = await fetch(API_ENDPOINTS.PRODUCTS.GET_ALL, {
          credentials: "include"
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || `API error: ${response.status}`);
        }
        setProducts(data);
      } catch (error) {
        console.error("Error fetching products:", error);
        toast.error("Failed to load inventory. Please check the server and database setup.");
      } finally {
        setIsProductsLoading(false);
      }
    };

    fetchProducts();
  }, [user, isDemoMode]);

  const calculateProfitAndRevenue = (item: Omit<SalesItem, "id" | "profit" | "revenue"> & { revenue?: number; profit?: number }) => {
    // Recalculate profit as (sellingPrice - buyingPrice) absolute per record, ignoring quantity
    const revenue = item.sellingPrice || 0; // revenue is selling price, not multiplied by quantity
    const profit = (item.sellingPrice || 0) - (item.buyingPrice || 0); // absolute profit per record
    return { ...item, revenue, profit };
  };

  const uploadExcelFile = async (file: File) => {
    setIsLoading(true);
    try {
      if (isDemoMode) {
        const importedRows = await parseDemoExcelFile(file);
        const transformedItems = importedRows.map(item => ({
          ...calculateProfitAndRevenue(item),
          id: `demo-import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        }));
        const updatedState = commitDemoState(current => ({
          ...current,
          sales: [...current.sales, ...transformedItems]
        }));
        setSalesData([
          ...createSyntheticAnalytics(updatedState.deletedSaleIds),
          ...updatedState.sales
        ]);
        toast.success(`Imported ${transformedItems.length} sales records into this browser demo`);
        return;
      }

      // Send Excel file to MySQL via API
      const formData = new FormData();
      formData.append('file', file);
      
      const response = await fetch(API_ENDPOINTS.SALES.UPLOAD, {
        method: 'POST',
        credentials: 'include',
        body: formData
      });
      
      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }
      
      const newItems: SalesApiRecord[] = await response.json();
      
      // Transform data to match our frontend model if needed
      const transformedItems = newItems.map(item => ({
        id: item.id.toString(),
        date: item.date.substring(0, 10), // Format YYYY-MM-DD
        orderNumber: item.order_number,
        itemName: item.item_name,
        sellingPrice: Number(item.selling_price) || 0,
        unit: item.unit,
        quantity: String(item.quantity),
        buyingPrice: Number(item.buying_price) || 0,
        paymentMode: item.payment_mode,
        profit: Number(item.profit) || 0,
        revenue: Number(item.revenue) || 0
      }));
      
      setSalesData(prevData => [...prevData, ...transformedItems]);
      
      toast.success(`Successfully imported ${transformedItems.length} items`);
    } catch (error) {
      console.error("Error uploading file:", error);
      toast.error(error instanceof Error ? error.message : "Failed to process Excel file");
    } finally {
      setIsLoading(false);
    }
  };

  const addSalesItem = async (item: Omit<SalesItem, "id" | "profit" | "revenue">) => {
    setIsLoading(true);
    try {
      const newItem = {
        ...item
      };
      
      const itemWithCalculations = calculateProfitAndRevenue(newItem);

      if (isDemoMode) {
        const transformedItem: SalesItem = {
          ...itemWithCalculations,
          id: `demo-manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        };
        const updatedState = commitDemoState(current => ({
          ...current,
          sales: [...current.sales, transformedItem]
        }));
        setSalesData([
          ...createSyntheticAnalytics(updatedState.deletedSaleIds),
          ...updatedState.sales
        ]);
        toast.success("Item added to the browser demo");
        return;
      }
      
      // Prepare data for API (convert to snake_case for backend)
      const apiItem = {
        date: itemWithCalculations.date,
        order_number: itemWithCalculations.orderNumber,
        item_name: itemWithCalculations.itemName,
        selling_price: itemWithCalculations.sellingPrice,
        quantity: itemWithCalculations.quantity,
        buying_price: itemWithCalculations.buyingPrice,
        payment_mode: itemWithCalculations.paymentMode,
        profit: itemWithCalculations.profit,
        revenue: itemWithCalculations.revenue
      };
      
      // Send to MySQL via API
      const response = await fetch(API_ENDPOINTS.SALES.ADD, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(apiItem)
      });
      
      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }
      
      const addedItem = await response.json();
      
      // Transform response to match frontend model
      const transformedItem: SalesItem = {
        id: addedItem.id.toString(),
        date: addedItem.date.substring(0, 10), // Format YYYY-MM-DD
        orderNumber: addedItem.order_number,
        itemName: addedItem.item_name,
        sellingPrice: addedItem.selling_price,
        unit: addedItem.unit,
        quantity: addedItem.quantity,
        buyingPrice: addedItem.buying_price,
        paymentMode: addedItem.payment_mode,
        profit: addedItem.profit,
        revenue: addedItem.revenue
      };
      
      setSalesData(prevData => [...prevData, transformedItem]);
      
      toast.success("Item added successfully");
    } catch (error) {
      console.error("Error adding item:", error);
      toast.error(error instanceof Error ? error.message : "Failed to add sales item");
    } finally {
      setIsLoading(false);
    }
  };

  const deleteSalesItem = async (id: string) => {
    setIsLoading(true);
    try {
      if (isDemoMode) {
        if (id.startsWith("demo-sale-")) {
          const index = Number(id.slice("demo-sale-".length));
          if (!Number.isSafeInteger(index) || index < 0 || index >= DEMO_SALES_COUNT) {
            throw new Error("Invalid generated demo sale");
          }
          const deleted = new Set(demoStateRef.current.deletedSaleIds);
          if (deleted.has(id)) return;
          deleted.add(id);
          const updatedState = commitDemoState(current => ({
            ...current,
            deletedSaleIds: [...deleted]
          }));
          setSalesData([
            ...createSyntheticAnalytics(updatedState.deletedSaleIds),
            ...updatedState.sales
          ]);
        } else {
          const updatedState = commitDemoState(current => ({
            ...current,
            sales: current.sales.filter(item => item.id !== id)
          }));
          setSalesData([
            ...createSyntheticAnalytics(updatedState.deletedSaleIds),
            ...updatedState.sales
          ]);
        }
        toast.success("Sales record removed from the browser demo");
        return;
      }

      console.log(`Deleting item with ID: ${id}`);
      
      // Delete from MySQL via API
      const response = await fetch(`${API_ENDPOINTS.SALES.DELETE}/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      
      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }
      
      // Update local state
      setSalesData(prevData => {
        const updatedData = prevData.filter(item => item.id !== id);
        console.log(`Filtered data: ${updatedData.length} items (removed ID: ${id})`);
        return updatedData;
      });
      
      toast.success("Item deleted successfully");
    } catch (error) {
      console.error("Error deleting item:", error);
      toast.error(error instanceof Error ? error.message : "Failed to delete sales item");
    } finally {
      setIsLoading(false);
    }
  };

  const addProduct = async (product: Omit<Product, "id">) => {
    if (isDemoMode) {
      const newProduct: Product = {
        ...product,
        id: `demo-product-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      };
      const movement: InventoryMovement = {
        id: `demo-opening-${newProduct.id}`,
        productId: newProduct.id,
        productName: newProduct.name,
        unit: newProduct.unit,
        movementType: "opening",
        quantity: newProduct.stockQuantity,
        stockBefore: 0,
        stockAfter: newProduct.stockQuantity,
        referenceNumber: "OPENING",
        actorName: "Amina Njeri",
        createdAt: new Date().toISOString()
      };
      const updatedState = commitDemoState(current => ({
        ...current,
        products: [...current.products, newProduct].sort((a, b) => a.name.localeCompare(b.name)),
        movements: [movement, ...current.movements].slice(0, 300)
      }));
      setProducts(updatedState.products);
      setInventoryMovements(updatedState.movements);
      return;
    }

    const response = await fetch(API_ENDPOINTS.PRODUCTS.ADD, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(product)
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || `API error: ${response.status}`);
    }
    setProducts(previous => [...previous, data].sort((a, b) => a.name.localeCompare(b.name)));
    void refreshInventoryMovements();
  };

  const restockProduct = async (productId: string, quantity: number) => {
    if (isDemoMode) {
      const currentProduct = demoStateRef.current.products.find(product => product.id === productId);
      if (!currentProduct) throw new Error("Product not found in the demo inventory");
      if (!Number.isFinite(quantity) || quantity <= 0 ||
          (currentProduct.unit === "pcs" && !Number.isSafeInteger(quantity)) ||
          Math.abs(quantity * 1000 - Math.round(quantity * 1000)) >= 1e-7) {
        throw new Error("Enter a valid restock quantity for this product unit");
      }

      const before = currentProduct.stockQuantity;
      const updatedProduct = {
        ...currentProduct,
        stockQuantity: Math.round((before + quantity) * 1000) / 1000
      };
      const movement: InventoryMovement = {
        id: `demo-restock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        productId,
        productName: currentProduct.name,
        unit: currentProduct.unit,
        movementType: "restock",
        quantity,
        stockBefore: before,
        stockAfter: updatedProduct.stockQuantity,
        referenceNumber: `RST-${Date.now().toString().slice(-6)}`,
        actorName: "Amina Njeri",
        createdAt: new Date().toISOString()
      };
      const updatedState = commitDemoState(current => ({
        ...current,
        products: current.products.map(product => product.id === productId ? updatedProduct : product),
        movements: [movement, ...current.movements].slice(0, 300)
      }));
      setProducts(updatedState.products);
      setInventoryMovements(updatedState.movements);
      return;
    }

    const response = await fetch(`${API_ENDPOINTS.PRODUCTS.RESTOCK}/${productId}/stock`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || `API error: ${response.status}`);
    }
    setProducts(previous => previous.map(product => product.id === data.id ? data : product));
    void refreshInventoryMovements();
  };

  const checkoutSale = async (items: CheckoutItem[], paymentMode: string) => {
    setIsCheckoutLoading(true);
    try {
      if (isDemoMode) {
        if (items.length === 0) throw new Error("Add at least one product to the sale");
        const current = demoStateRef.current;
        const date = new Date();
        const localDate = [
          date.getFullYear(),
          String(date.getMonth() + 1).padStart(2, "0"),
          String(date.getDate()).padStart(2, "0")
        ].join("-");
        const orderNumber = `DEMO-${Date.now().toString(36).toUpperCase()}`;
        const updatedProducts = current.products.map(product => ({ ...product }));
        const addedItems: SalesItem[] = [];
        const newMovements: InventoryMovement[] = [];

        items.forEach((item, index) => {
          const product = updatedProducts.find(candidate => candidate.id === item.productId);
          if (!product) throw new Error("A product in this sale is no longer available");
          if (!Number.isFinite(item.quantity) || item.quantity <= 0 ||
              item.quantity > product.stockQuantity ||
              (product.unit === "pcs" && !Number.isSafeInteger(item.quantity)) ||
              Math.abs(item.quantity * 1000 - Math.round(item.quantity * 1000)) >= 1e-7) {
            throw new Error(`Invalid quantity or insufficient stock for ${product.name}`);
          }

          const stockBefore = product.stockQuantity;
          product.stockQuantity = Math.round((stockBefore - item.quantity) * 1000) / 1000;
          const revenue = Math.round(product.sellingPrice * item.quantity * 100) / 100;
          const profit = Math.round((product.sellingPrice - product.buyingPrice) * item.quantity * 100) / 100;
          addedItems.push({
            id: `demo-pos-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
            date: localDate,
            orderNumber,
            itemName: product.name,
            sellingPrice: product.sellingPrice,
            unit: product.unit,
            quantity: String(item.quantity),
            buyingPrice: product.buyingPrice,
            paymentMode,
            profit,
            revenue
          });
          newMovements.push({
            id: `demo-sale-movement-${Date.now()}-${index}`,
            productId: product.id,
            productName: product.name,
            unit: product.unit,
            movementType: "sale",
            quantity: -item.quantity,
            stockBefore,
            stockAfter: product.stockQuantity,
            referenceNumber: orderNumber,
            actorName: "Amina Njeri",
            createdAt: new Date().toISOString()
          });
        });

        const updatedState = commitDemoState(state => ({
          ...state,
          products: updatedProducts,
          sales: [...state.sales, ...addedItems],
          movements: [...newMovements, ...state.movements].slice(0, 300)
        }));
        setProducts(updatedState.products);
        setInventoryMovements(updatedState.movements);
        setSalesData(previous => [...previous, ...addedItems]);
        return { orderNumber, items: addedItems };
      }

      const localDate = new Date();
      const date = [
        localDate.getFullYear(),
        String(localDate.getMonth() + 1).padStart(2, "0"),
        String(localDate.getDate()).padStart(2, "0")
      ].join("-");
      const response = await fetch(API_ENDPOINTS.SALES.CHECKOUT, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          paymentMode,
          items: items.map(item => ({ ...item, productId: Number(item.productId) }))
        })
      });
      const data: CheckoutResponse = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `API error: ${response.status}`);
      }

      const addedItems: SalesItem[] = data.items.map(item => ({
        id: String(item.id),
        date: item.date.substring(0, 10),
        orderNumber: item.order_number,
        itemName: item.item_name,
        sellingPrice: Number(item.selling_price),
        unit: item.unit,
        quantity: String(item.quantity),
        buyingPrice: Number(item.buying_price),
        paymentMode: item.payment_mode,
        profit: Number(item.profit),
        revenue: Number(item.revenue)
      }));
      const updatedProducts = new Map(data.products.map(product => [product.id, product]));
      setSalesData(previous => [...previous, ...addedItems]);
      setProducts(previous => previous.map(product => updatedProducts.get(product.id) || product));
      void refreshInventoryMovements();

      return { orderNumber: data.orderNumber, items: addedItems };
    } finally {
      setIsCheckoutLoading(false);
    }
  };

  const filteredSalesData = (filter?: DateRangeFilter) => {
    if (!filter || (!filter.startDate && !filter.endDate)) {
      return salesData;
    }

    return salesData.filter(item => {
      const itemDate = new Date(item.date);
      
      if (filter.startDate && filter.endDate) {
        return itemDate >= filter.startDate && itemDate <= filter.endDate;
      }
      
      if (filter.startDate) {
        return itemDate >= filter.startDate;
      }
      
      if (filter.endDate) {
        return itemDate <= filter.endDate;
      }
      
      return true;
    });
  };

  const salesRecordCount = isDemoMode
    ? DEMO_SALES_COUNT - demoStateRef.current.deletedSaleIds.length + demoStateRef.current.sales.length
    : salesData.length;

  const getSalesPage = (search: string, page: number, pageSize: number) => {
    const safePage = Math.max(1, Math.floor(page));
    const safePageSize = Math.max(1, Math.floor(pageSize));
    const offset = (safePage - 1) * safePageSize;
    if (!isDemoMode) {
      const matching = salesData.filter(item => matchesDemoSale(item, search.trim()));
      return { items: matching.slice(offset, offset + safePageSize), total: matching.length };
    }

    const current = demoStateRef.current;
    const customItems = current.sales
      .filter(item => matchesDemoSale(item, search.trim()))
      .sort((a, b) => b.date.localeCompare(a.date) || b.orderNumber.localeCompare(a.orderNumber));
    const deleted = new Set(current.deletedSaleIds);
    const items: SalesItem[] = [];

    if (!search.trim()) {
      const totalGenerated = DEMO_SALES_COUNT - deleted.size;
      const total = totalGenerated + customItems.length;
      if (offset < customItems.length) {
        items.push(...customItems.slice(offset, offset + safePageSize));
      }
      const generatedOffset = Math.max(0, offset - customItems.length);
      let generatedIndex = 0;
      for (let index = DEMO_SALES_COUNT - 1;
           index >= 0 && items.length < safePageSize;
           index -= 1) {
        if (deleted.has(`demo-sale-${index}`)) continue;
        if (generatedIndex >= generatedOffset) items.push(createSyntheticSale(index));
        generatedIndex += 1;
      }
      return { items, total };
    }

    const generatedOffset = Math.max(0, offset - customItems.length);
    const generatedLimit = Math.max(0, safePageSize - Math.max(0, customItems.length - offset));
    let generatedCount = 0;
    const generatedItems: SalesItem[] = [];
    let activeDayIndex = -1;
    let activeDate = "";
    const searchTerm = search.trim();
    for (let index = DEMO_SALES_COUNT - 1; index >= 0; index -= 1) {
      if (deleted.has(`demo-sale-${index}`)) continue;
      const dayIndex = getSyntheticSaleDayIndex(index);
      if (dayIndex !== activeDayIndex) {
        activeDayIndex = dayIndex;
        activeDate = createSyntheticSale(index).date;
      }
      if (!matchesSyntheticSale(index, searchTerm, activeDate)) continue;
      if (generatedCount >= generatedOffset && generatedItems.length < generatedLimit) {
        generatedItems.push(createSyntheticSale(index, activeDate));
      }
      generatedCount += 1;
    }

    if (offset < customItems.length) {
      items.push(...customItems.slice(offset, offset + safePageSize));
      if (items.length < safePageSize) items.push(...generatedItems);
    } else {
      items.push(...generatedItems);
    }
    return { items, total: customItems.length + generatedCount };
  };

  const exportSalesCsv = async () => {
    setIsLoading(true);
    try {
      const rows: string[] = [];
      const chunks: string[] = [];
      const headers = ["Date", "Order Number", "Item", "Selling Price", "Quantity", "Buying Price", "Payment Mode", "Revenue", "Profit"];
      const formatRow = (values: unknown[]) => values
        .map(value => `"${String(value ?? "").replace(/"/g, '""')}"`)
        .join(",");
      rows.push(formatRow(headers));
      const appendItem = (item: SalesItem) => {
        rows.push(formatRow([
          item.date, item.orderNumber, item.itemName, item.sellingPrice, item.quantity,
          item.buyingPrice, item.paymentMode, item.revenue, item.profit
        ]));
        if (rows.length >= 5000) chunks.push(`${rows.splice(0, rows.length).join("\r\n")}\r\n`);
      };

      if (isDemoMode) {
        const deleted = new Set(demoStateRef.current.deletedSaleIds);
        let activeDayIndex = -1;
        let activeDate = "";
        for (let index = 0; index < DEMO_SALES_COUNT; index += 1) {
          const dayIndex = getSyntheticSaleDayIndex(index);
          if (dayIndex !== activeDayIndex) {
            activeDayIndex = dayIndex;
            activeDate = createSyntheticSale(index).date;
          }
          if (!deleted.has(`demo-sale-${index}`)) appendItem(createSyntheticSale(index, activeDate));
          if (index > 0 && index % 10000 === 0) {
            await new Promise<void>(resolve => window.setTimeout(resolve, 0));
          }
        }
        demoStateRef.current.sales.forEach(appendItem);
      } else {
        salesData.forEach(appendItem);
      }

      if (rows.length > 0) chunks.push(rows.join("\r\n"));
      const blob = new Blob(chunks, { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = isDemoMode ? "cerealsplace-demo-sales.csv" : "sales_data.csv";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${salesRecordCount.toLocaleString()} sales records to CSV`);
    } catch (error) {
      console.error("Error exporting sales data:", error);
      toast.error(error instanceof Error ? error.message : "Unable to export sales data");
    } finally {
      setIsLoading(false);
    }
  };

  const getSalesSummary = useCallback(async (): Promise<SalesSummary> => {
    try {
      const totalRevenue = salesData.reduce((sum, item) => sum + (Number(item.revenue) || 0), 0);
      const totalProfit = salesData.reduce((sum, item) => sum + (Number(item.profit) || 0), 0);
      const totalSales = salesData.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
      const orderCount = salesData.reduce((sum, item) => sum + (item.recordCount || 0), 0);
      const individualOrders = new Set<string>();
      salesData.forEach(item => {
        if (!item.recordCount) individualOrders.add(item.orderNumber || item.id);
      });
      const totalOrders = orderCount + individualOrders.size;
      const averageOrderValue = totalOrders > 0
        ? totalRevenue / totalOrders
        : 0;

      // Sum quantity per product
      const quantityPerProduct: Record<string, number> = {};
      salesData.forEach(item => {
        if (!quantityPerProduct[item.itemName]) {
          quantityPerProduct[item.itemName] = 0;
        }
        quantityPerProduct[item.itemName] += Number(item.quantity) || 0;
      });

      // Prepare topSellingItems array from quantityPerProduct
      const topSellingItems = Object.entries(quantityPerProduct)
        .map(([itemName, quantity]) => ({ name: itemName, quantity }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 5); // top 5 items

      const paymentCounts = new Map<string, number>();
      salesData.forEach(item => {
        paymentCounts.set(
          item.paymentMode,
          (paymentCounts.get(item.paymentMode) || 0) + (item.recordCount || 1)
        );
      });
      const paymentMethods = Array.from(paymentCounts.entries())
        .map(([method, count]) => ({ method, count }))
        .sort((a, b) => b.count - a.count);

      return {
        totalRevenue,
        totalProfit,
        totalSales,
        averageOrderValue,
        topSellingItems,
        paymentMethods
      };
    } catch (error) {
      console.error("Error calculating sales summary:", error);
      toast.error("Failed to calculate sales summary.");

      // Return empty summary if error occurs
      return {
        totalRevenue: 0,
        totalProfit: 0,
        totalSales: 0,
        averageOrderValue: 0,
        topSellingItems: [],
        paymentMethods: []
      };
    }
  }, [salesData]);

  const value = {
    salesData,
    products,
    inventoryMovements,
    isLoading,
    isProductsLoading,
    isMovementsLoading,
    isCheckoutLoading,
    uploadExcelFile,
    addSalesItem,
    deleteSalesItem,
    addProduct,
    restockProduct,
    checkoutSale,
    getSalesSummary,
    filteredSalesData,
    getSalesPage,
    exportSalesCsv,
    salesRecordCount,
    isDemoMode
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};

export const useData = () => {
  const context = useContext(DataContext);
  if (context === undefined) {
    throw new Error("useData must be used within a DataProvider");
  }
  return context;
};
