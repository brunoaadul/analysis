import { FormEvent, useMemo, useState } from "react";
import { useData } from "@/contexts/DataContext";
import { useAuth } from "@/contexts/AuthContext";
import { CheckoutItem, Product, ProductUnit, SalesItem } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/sonner";
import {
  Banknote,
  Boxes,
  CreditCard,
  Minus,
  PackagePlus,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2
} from "lucide-react";

interface CartLine {
  product: Product;
  quantity: number;
  quantityInput: string;
}

interface Receipt {
  orderNumber: string;
  date: string;
  paymentMode: string;
  items: SalesItem[];
  total: number;
  amountReceived: number;
  changeDue: number;
}

const formatCurrency = (amount: number) =>
  `Ksh ${amount.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PRODUCT_UNITS: { value: ProductUnit; label: string }[] = [
  { value: "pcs", label: "Pieces (whole numbers)" },
  { value: "kg", label: "Kilograms (kg)" },
  { value: "g", label: "Grams (g)" },
  { value: "L", label: "Litres (L)" },
  { value: "mL", label: "Millilitres (mL)" }
];

const isProductUnit = (value: string): value is ProductUnit =>
  PRODUCT_UNITS.some(unit => unit.value === value);

const getQuantityStep = (unit: ProductUnit) => unit === "kg" || unit === "L" ? 0.1 : 1;

const isValidQuantity = (quantity: number, unit: ProductUnit, allowZero = false) =>
  Number.isFinite(quantity) &&
  (allowZero ? quantity >= 0 : quantity > 0) &&
  quantity <= 999999999.999 &&
  Math.abs(quantity * 1000 - Math.round(quantity * 1000)) < 1e-7 &&
  (unit !== "pcs" || Number.isSafeInteger(quantity));

const PointOfSale = () => {
  const {
    products,
    isProductsLoading,
    isCheckoutLoading,
    addProduct,
    restockProduct,
    checkoutSale
  } = useData();
  const { hasPermission } = useAuth();
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [cashReceived, setCashReceived] = useState("");
  const [isProductDialogOpen, setIsProductDialogOpen] = useState(false);
  const [newProduct, setNewProduct] = useState({
    name: "",
    sellingPrice: "",
    buyingPrice: "",
    stockQuantity: "",
    unit: "pcs" as ProductUnit
  });
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockQuantity, setRestockQuantity] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const canManageInventory = hasPermission("manager");

  const filteredProducts = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();
    return products.filter(product =>
      (product.stockQuantity > 0 || canManageInventory) &&
      product.name.toLowerCase().includes(searchTerm)
    );
  }, [products, search, canManageInventory]);

  const total = cart.reduce(
    (sum, line) => sum + Math.round(line.product.sellingPrice * line.quantity * 100) / 100,
    0
  );
  const receivedAmount = Number(cashReceived);
  const canCompleteSale =
    cart.length > 0 &&
    !isCheckoutLoading &&
    cart.every(line => isValidQuantity(line.quantity, line.product.unit)) &&
    (paymentMode !== "Cash" || (Number.isFinite(receivedAmount) && receivedAmount >= total));

  const addToCart = (product: Product) => {
    const step = getQuantityStep(product.unit);
    setCart(current => {
      const existing = current.find(line => line.product.id === product.id);
      if (existing && existing.quantity >= product.stockQuantity) {
        toast.error(`Only ${product.stockQuantity} ${product.unit} of ${product.name} in stock`);
        return current;
      }
      if (!existing && product.stockQuantity <= 0) {
        toast.error(`${product.name} is out of stock`);
        return current;
      }
      if (existing) {
        return current.map(line => {
          if (line.product.id !== product.id) return line;
          const quantity = Math.min(line.quantity + step, product.stockQuantity);
          return { ...line, quantity, quantityInput: String(quantity) };
        });
      }
      const quantity = Math.min(step, product.stockQuantity);
      return [...current, { product, quantity, quantityInput: String(quantity) }];
    });
  };

  const changeQuantity = (productId: string, change: number) => {
    setCart(current =>
      current
        .map(line => {
          if (line.product.id !== productId) return line;
          const quantity = Math.max(0, Math.min(
            Math.round((line.quantity + change) * 1000) / 1000,
            line.product.stockQuantity
          ));
          return { ...line, quantity, quantityInput: quantity === 0 ? "" : String(quantity) };
        })
        .filter(line => line.quantity > 0)
    );
  };

  const updateCartQuantity = (productId: string, input: string) => {
    setCart(current => current.map(line => {
      if (line.product.id !== productId) return line;
      if (input === "") return { ...line, quantity: 0, quantityInput: "" };
      const quantity = Number(input);
      if (!Number.isFinite(quantity) || quantity > line.product.stockQuantity) return line;
      if (line.product.unit === "pcs" && !Number.isSafeInteger(quantity)) return line;
      if (Math.abs(quantity * 1000 - Math.round(quantity * 1000)) >= 1e-7) return line;
      return { ...line, quantity, quantityInput: input };
    }));
  };

  const completeSale = async () => {
    if (!canCompleteSale) return;
    const checkoutItems: CheckoutItem[] = cart.map(line => ({
      productId: line.product.id,
      quantity: line.quantity
    }));

    try {
      const result = await checkoutSale(checkoutItems, paymentMode);
      const paid = paymentMode === "Cash" ? receivedAmount : total;
      setReceipt({
        orderNumber: result.orderNumber,
        date: new Date().toLocaleString(),
        paymentMode,
        items: result.items,
        total,
        amountReceived: paid,
        changeDue: Math.max(0, paid - total)
      });
      setCart([]);
      setCashReceived("");
      toast.success("Sale completed");
    } catch (error) {
      console.error("Error completing checkout:", error);
      toast.error(error instanceof Error ? error.message : "Unable to complete sale");
    }
  };

  const handleAddProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const sellingPrice = Number(newProduct.sellingPrice);
    const buyingPrice = Number(newProduct.buyingPrice);
    const stockQuantity = Number(newProduct.stockQuantity);
    if (
      !newProduct.name.trim() ||
      !Number.isFinite(sellingPrice) || sellingPrice <= 0 ||
      !Number.isFinite(buyingPrice) || buyingPrice < 0 ||
      !isValidQuantity(stockQuantity, newProduct.unit, true)
    ) {
      toast.error("Enter a product name, valid prices, and a valid stock quantity for its unit");
      return;
    }

    try {
      await addProduct({
        name: newProduct.name.trim(),
        sellingPrice,
        buyingPrice,
        unit: newProduct.unit,
        stockQuantity
      });
      setNewProduct({ name: "", sellingPrice: "", buyingPrice: "", stockQuantity: "", unit: "pcs" });
      setIsProductDialogOpen(false);
      toast.success("Product added to inventory");
    } catch (error) {
      console.error("Error adding product:", error);
      toast.error(error instanceof Error ? error.message : "Unable to add product");
    }
  };

  const handleRestock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const quantity = Number(restockQuantity);
    if (!restockTarget || !isValidQuantity(quantity, restockTarget.unit)) {
      toast.error("Enter a valid restock amount for this product's unit");
      return;
    }

    try {
      await restockProduct(restockTarget.id, quantity);
      toast.success(`${restockTarget.name} restocked`);
      setRestockTarget(null);
      setRestockQuantity("");
    } catch (error) {
      console.error("Error restocking product:", error);
      toast.error(error instanceof Error ? error.message : "Unable to restock product");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Point of Sale</h1>
          <p className="text-muted-foreground">Build a cart, take payment, and print a receipt.</p>
        </div>
        {canManageInventory && (
          <Button onClick={() => setIsProductDialogOpen(true)}>
            <PackagePlus className="mr-2 h-4 w-4" />
            Add product
          </Button>
        )}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search products"
              placeholder="Search products..."
              className="pl-9"
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          {isProductsLoading ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">Loading inventory...</CardContent></Card>
          ) : filteredProducts.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map(product => (
                <Card key={product.id} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">{product.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{formatCurrency(product.sellingPrice)}</span>
                      <span className="text-xs text-muted-foreground">
                        {product.stockQuantity} {product.unit} in stock
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Button className="flex-1" disabled={product.stockQuantity <= 0} onClick={() => addToCart(product)}>
                        <Plus className="mr-1 h-4 w-4" /> Add
                      </Button>
                      {canManageInventory && (
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={`Restock ${product.name}`}
                          onClick={() => setRestockTarget(product)}
                        >
                          <Boxes className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
                <Boxes className="h-9 w-9 text-muted-foreground" />
                <p className="font-medium">
                  {products.length === 0 ? "No products in inventory yet" : "No matching products in stock"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {products.length === 0
                    ? "A manager can add products and their opening stock."
                    : "Try another search or restock a product."}
                </p>
                {canManageInventory && products.length === 0 && (
                  <Button className="mt-2" onClick={() => setIsProductDialogOpen(true)}>
                    <PackagePlus className="mr-2 h-4 w-4" /> Add first product
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </section>

        <Card className="xl:sticky xl:top-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5" /> Current sale
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {cart.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Add products to start a sale.</p>
            ) : (
              <div className="max-h-72 space-y-4 overflow-y-auto">
                {cart.map(line => (
                  <div key={line.product.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{line.product.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatCurrency(line.product.sellingPrice)} / {line.product.unit}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Decrease ${line.product.name} quantity`}
                        onClick={() => changeQuantity(line.product.id, -getQuantityStep(line.product.unit))}
                      >
                        {line.quantity <= getQuantityStep(line.product.unit)
                          ? <Trash2 className="h-3.5 w-3.5" />
                          : <Minus className="h-3.5 w-3.5" />}
                      </Button>
                      <Input
                        aria-label={`${line.product.name} quantity`}
                        type="number"
                        min={line.product.unit === "pcs" ? "1" : "0.001"}
                        max={line.product.stockQuantity}
                        step={line.product.unit === "pcs" ? "1" : "0.001"}
                        className="h-8 w-20 px-1 text-center"
                        value={line.quantityInput}
                        onChange={event => updateCartQuantity(line.product.id, event.target.value)}
                      />
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Increase ${line.product.name} quantity`}
                        disabled={line.quantity >= line.product.stockQuantity}
                        onClick={() => changeQuantity(line.product.id, getQuantityStep(line.product.unit))}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3 border-t pt-4">
              <div className="flex items-center justify-between text-lg font-semibold">
                <span>Total</span><span>{formatCurrency(total)}</span>
              </div>
              <div className="space-y-2">
                <Label>Payment method</Label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { name: "Cash", icon: Banknote },
                    { name: "M-Pesa", icon: Smartphone },
                    { name: "Card", icon: CreditCard }
                  ].map(method => {
                    const Icon = method.icon;
                    return (
                      <Button
                        key={method.name}
                        type="button"
                        variant={paymentMode === method.name ? "default" : "outline"}
                        className="px-2"
                        onClick={() => setPaymentMode(method.name)}
                      >
                        <Icon className="mr-1.5 h-4 w-4" />{method.name}
                      </Button>
                    );
                  })}
                </div>
              </div>

              {paymentMode === "Cash" && (
                <div className="space-y-2">
                  <Label htmlFor="cash-received">Cash received</Label>
                  <Input
                    id="cash-received"
                    type="number"
                    min={total}
                    step="0.01"
                    value={cashReceived}
                    onChange={event => setCashReceived(event.target.value)}
                    placeholder="Enter amount received"
                  />
                  {receivedAmount >= total && total > 0 && (
                    <p className="text-sm text-muted-foreground">
                      Change due: <span className="font-medium text-foreground">{formatCurrency(receivedAmount - total)}</span>
                    </p>
                  )}
                </div>
              )}

              <Button className="w-full" disabled={!canCompleteSale} onClick={completeSale}>
                {isCheckoutLoading ? "Processing..." : "Complete sale"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={isProductDialogOpen} onOpenChange={setIsProductDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add inventory product</DialogTitle>
            <DialogDescription>Enter the product's sale price, cost, and opening stock.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddProduct} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="product-name">Product name</Label>
              <Input
                id="product-name"
                maxLength={255}
                required
                value={newProduct.name}
                onChange={event => setNewProduct(current => ({ ...current, name: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-unit">Unit of measure</Label>
              <Select
                value={newProduct.unit}
                onValueChange={value => {
                  if (isProductUnit(value)) {
                    setNewProduct(current => ({ ...current, unit: value }));
                  }
                }}
              >
                <SelectTrigger id="product-unit"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PRODUCT_UNITS.map(unit => (
                    <SelectItem key={unit.value} value={unit.value}>{unit.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="product-selling-price">Selling price (Ksh)</Label>
                <Input
                  id="product-selling-price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={newProduct.sellingPrice}
                  onChange={event => setNewProduct(current => ({ ...current, sellingPrice: event.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-buying-price">Cost price (Ksh)</Label>
                <Input
                  id="product-buying-price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={newProduct.buyingPrice}
                  onChange={event => setNewProduct(current => ({ ...current, buyingPrice: event.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-stock">Opening stock ({newProduct.unit})</Label>
              <Input
                id="product-stock"
                type="number"
                min="0"
                step={newProduct.unit === "pcs" ? "1" : "0.001"}
                required
                value={newProduct.stockQuantity}
                onChange={event => setNewProduct(current => ({ ...current, stockQuantity: event.target.value }))}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsProductDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Save product</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(restockTarget)} onOpenChange={open => !open && setRestockTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restock {restockTarget?.name}</DialogTitle>
            <DialogDescription>
              Enter the quantity received in {restockTarget?.unit || "units"}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRestock} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="restock-quantity">Quantity received ({restockTarget?.unit})</Label>
              <Input
                id="restock-quantity"
                type="number"
                min={restockTarget?.unit === "pcs" ? "1" : "0.001"}
                step={restockTarget?.unit === "pcs" ? "1" : "0.001"}
                required
                value={restockQuantity}
                onChange={event => setRestockQuantity(event.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRestockTarget(null)}>Cancel</Button>
              <Button type="submit">Add stock</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(receipt)} onOpenChange={open => !open && setReceipt(null)}>
        <DialogContent className="receipt-dialog max-w-sm">
          <DialogHeader>
            <DialogTitle>Sale complete</DialogTitle>
            <DialogDescription>Print a receipt for this transaction.</DialogDescription>
          </DialogHeader>
          {receipt && (
            <article className="receipt-print space-y-3 text-sm">
              <header className="space-y-1 text-center">
                <h2 className="text-xl font-bold">Excel Flow</h2>
                <p>Sales receipt</p>
                <p>{receipt.date}</p>
              </header>
              <div className="border-y border-dashed py-2">
                <p>Receipt: {receipt.orderNumber}</p>
                <p>Payment: {receipt.paymentMode}</p>
              </div>
              <div className="space-y-2">
                {receipt.items.map(item => (
                  <div key={item.id} className="flex justify-between gap-3">
                    <span>{item.itemName} × {item.quantity} {item.unit || "pcs"}</span>
                    <span>{formatCurrency(item.revenue)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1 border-t border-dashed pt-2">
                <div className="flex justify-between font-bold">
                  <span>Total</span><span>{formatCurrency(receipt.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Received</span><span>{formatCurrency(receipt.amountReceived)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Change</span><span>{formatCurrency(receipt.changeDue)}</span>
                </div>
              </div>
              <p className="pt-2 text-center">Thank you for shopping with us!</p>
            </article>
          )}
          <DialogFooter className="receipt-actions">
            <Button variant="outline" onClick={() => setReceipt(null)}>Close</Button>
            <Button onClick={() => window.print()}>
              <Printer className="mr-2 h-4 w-4" /> Print receipt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PointOfSale;
