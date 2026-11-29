
import { createContext, useCallback, useContext, useState, ReactNode, useEffect } from "react";
import { CheckoutItem, InventoryMovement, Product, ProductUnit, SalesItem, SalesSummary, DateRangeFilter } from "@/types";
import { toast } from "@/components/ui/sonner";
import { API_ENDPOINTS } from "@/config/api";
import { useAuth } from "@/contexts/AuthContext";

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

const DataContext = createContext<DataContextType | undefined>(undefined);

const INITIAL_SALES_DATA: SalesItem[] = [];

// Using API_ENDPOINTS from config/api.ts

export const DataProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [salesData, setSalesData] = useState<SalesItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [isProductsLoading, setIsProductsLoading] = useState(true);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [isMovementsLoading, setIsMovementsLoading] = useState(true);
  const [isCheckoutLoading, setIsCheckoutLoading] = useState(false);

  const refreshInventoryMovements = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    if (!user) {
      setInventoryMovements([]);
      setIsMovementsLoading(false);
      return;
    }
    void refreshInventoryMovements();
  }, [user, refreshInventoryMovements]);

  // Fetch data from MySQL database via API
  useEffect(() => {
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
  }, [user]);

  useEffect(() => {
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
  }, [user]);

  const calculateProfitAndRevenue = (item: Omit<SalesItem, "id" | "profit" | "revenue"> & { revenue?: number; profit?: number }) => {
    // Recalculate profit as (sellingPrice - buyingPrice) absolute per record, ignoring quantity
    const revenue = item.sellingPrice || 0; // revenue is selling price, not multiplied by quantity
    const profit = (item.sellingPrice || 0) - (item.buyingPrice || 0); // absolute profit per record
    return { ...item, revenue, profit };
  };

  const uploadExcelFile = async (file: File) => {
    setIsLoading(true);
    try {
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
      toast.error("Failed to process Excel file. Please ensure the server is running and try again.");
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
      toast.error("Failed to add item. Please ensure the server is running and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const deleteSalesItem = async (id: string) => {
    setIsLoading(true);
    try {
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
      toast.error("Failed to delete item. Please ensure the server is running and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const addProduct = async (product: Omit<Product, "id">) => {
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

  const getSalesSummary = async (): Promise<SalesSummary> => {
    try {
      const totalRevenue = salesData.reduce((sum, item) => sum + (Number(item.revenue) || 0), 0);
      const totalProfit = salesData.reduce((sum, item) => sum + (Number(item.profit) || 0), 0);
      const totalSales = salesData.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
      const revenuePerOrder = new Map<string, number>();
      salesData.forEach(item => {
        const orderKey = item.orderNumber || item.id;
        revenuePerOrder.set(
          orderKey,
          (revenuePerOrder.get(orderKey) || 0) + (Number(item.revenue) || 0)
        );
      });
      const averageOrderValue = revenuePerOrder.size > 0
        ? totalRevenue / revenuePerOrder.size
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

      // Payment methods summary (optional, keep empty for now)
      const paymentMethods: { method: string; count: number }[] = [];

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
  };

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
    filteredSalesData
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
