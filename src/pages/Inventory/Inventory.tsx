import { FormEvent, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useData } from "@/contexts/DataContext";
import { InventoryMovement, Product, ProductUnit } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { toast } from "@/components/ui/sonner";
import { AlertTriangle, Boxes, Clock3, PackagePlus, Search } from "lucide-react";

const LOW_STOCK_THRESHOLD = 10;

const UNIT_LABELS: Record<ProductUnit, string> = {
  pcs: "pieces",
  kg: "kg",
  g: "g",
  L: "L",
  mL: "mL"
};

const formatQuantity = (quantity: number) =>
  Number(quantity).toLocaleString("en-KE", { maximumFractionDigits: 3 });

const formatCurrency = (amount: number) =>
  `Ksh ${Number(amount).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const getMovementLabel = (movementType: InventoryMovement["movementType"]) => {
  if (movementType === "opening") return "Opening balance";
  if (movementType === "restock") return "Restock";
  return "Sale";
};

const Inventory = () => {
  const { products, inventoryMovements, isProductsLoading, isMovementsLoading, restockProduct } = useData();
  const { hasPermission } = useAuth();
  const [search, setSearch] = useState("");
  const [productFilter, setProductFilter] = useState("all");
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockQuantity, setRestockQuantity] = useState("");
  const canRestock = hasPermission("manager");

  const lowStockProducts = products.filter(
    product => product.stockQuantity > 0 && product.stockQuantity <= LOW_STOCK_THRESHOLD
  );
  const outOfStockProducts = products.filter(product => product.stockQuantity === 0);

  const visibleProducts = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();
    return products.filter(product => {
      if (!product.name.toLowerCase().includes(searchTerm)) return false;
      if (productFilter === "low" && (product.stockQuantity === 0 || product.stockQuantity > LOW_STOCK_THRESHOLD)) {
        return false;
      }
      if (productFilter === "out" && product.stockQuantity !== 0) return false;
      return true;
    });
  }, [products, productFilter, search]);

  const openRestock = (product: Product) => {
    setRestockTarget(product);
    setRestockQuantity("");
  };

  const handleRestock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const quantity = Number(restockQuantity);
    if (!restockTarget || !Number.isFinite(quantity) || quantity <= 0 ||
      quantity > 999999999.999 || Math.abs(quantity * 1000 - Math.round(quantity * 1000)) >= 1e-7 ||
      (restockTarget.unit === "pcs" && !Number.isSafeInteger(quantity))) {
      toast.error(`Enter a valid restock amount in ${UNIT_LABELS[restockTarget?.unit || "pcs"]}`);
      return;
    }

    try {
      await restockProduct(restockTarget.id, quantity);
      toast.success(`${restockTarget.name} restocked`);
      setRestockTarget(null);
      setRestockQuantity("");
    } catch (error) {
      console.error("Error restocking inventory:", error);
      toast.error(error instanceof Error ? error.message : "Unable to restock product");
    }
  };

  const renderHistoryRows = () => {
    if (isMovementsLoading) {
      return <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">Loading stock history...</TableCell></TableRow>;
    }
    if (inventoryMovements.length === 0) {
      return <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">No stock movements recorded yet.</TableCell></TableRow>;
    }
    return inventoryMovements.map(movement => (
      <TableRow key={movement.id}>
        <TableCell className="whitespace-nowrap">{new Date(movement.createdAt).toLocaleString()}</TableCell>
        <TableCell className="font-medium">{movement.productName}</TableCell>
        <TableCell>{getMovementLabel(movement.movementType)}</TableCell>
        <TableCell className={`text-right font-medium ${movement.quantity < 0 ? "text-destructive" : "text-success-600"}`}>
          {movement.quantity > 0 ? "+" : ""}{formatQuantity(movement.quantity)} {UNIT_LABELS[movement.unit]}
        </TableCell>
        <TableCell className="text-right whitespace-nowrap">
          {formatQuantity(movement.stockBefore)} → {formatQuantity(movement.stockAfter)} {UNIT_LABELS[movement.unit]}
        </TableCell>
        <TableCell className="max-w-40 truncate">{movement.referenceNumber || "—"}</TableCell>
        <TableCell>{movement.actorName || "System"}</TableCell>
      </TableRow>
    ));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory</h1>
          <p className="text-muted-foreground">Monitor stock on hand and review every recorded stock movement.</p>
        </div>
        <Button asChild>
          <Link to="/pos"><PackagePlus className="mr-2 h-4 w-4" /> Add product</Link>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Products</CardTitle>
            <Boxes className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent><p className="text-2xl font-bold">{products.length}</p><p className="text-xs text-muted-foreground">Active inventory items</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Low stock</CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent><p className="text-2xl font-bold">{lowStockProducts.length}</p><p className="text-xs text-muted-foreground">At or below {LOW_STOCK_THRESHOLD} units</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Out of stock</CardTitle>
            <Clock3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent><p className="text-2xl font-bold">{outOfStockProducts.length}</p><p className="text-xs text-muted-foreground">Items needing replenishment</p></CardContent>
        </Card>
      </div>

      <Tabs defaultValue="stock" className="space-y-4">
        <TabsList>
          <TabsTrigger value="stock">Stock on hand</TabsTrigger>
          <TabsTrigger value="history">Movement history</TabsTrigger>
        </TabsList>

        <TabsContent value="stock" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search inventory"
                placeholder="Search inventory..."
                className="pl-9"
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
            </div>
            <select
              aria-label="Filter inventory"
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={productFilter}
              onChange={event => setProductFilter(event.target.value)}
            >
              <option value="all">All stock</option>
              <option value="low">Low stock</option>
              <option value="out">Out of stock</option>
            </select>
          </div>

          <div className="rounded-md border">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead className="text-right">Selling price</TableHead>
                    <TableHead className="text-right">On hand</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isProductsLoading ? (
                    <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">Loading inventory...</TableCell></TableRow>
                  ) : visibleProducts.length > 0 ? visibleProducts.map(product => {
                    const isOut = product.stockQuantity <= 0;
                    const isLow = product.stockQuantity <= LOW_STOCK_THRESHOLD;
                    return (
                      <TableRow key={product.id}>
                        <TableCell className="font-medium">{product.name}</TableCell>
                        <TableCell>{UNIT_LABELS[product.unit]}</TableCell>
                        <TableCell className="text-right">{formatCurrency(product.sellingPrice)} / {product.unit}</TableCell>
                        <TableCell className="text-right font-semibold">{formatQuantity(product.stockQuantity)} {UNIT_LABELS[product.unit]}</TableCell>
                        <TableCell>
                          <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${
                            isOut ? "bg-destructive/10 text-destructive" :
                            isLow ? "bg-amber-100 text-amber-800" :
                            "bg-emerald-100 text-emerald-800"
                          }`}>
                            {isOut ? "Out of stock" : isLow ? "Low stock" : "In stock"}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          {canRestock && (
                            <Button variant="outline" size="sm" onClick={() => openRestock(product)}>Restock</Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  }) : (
                    <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">No matching products.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Low stock means {LOW_STOCK_THRESHOLD} or fewer units in the product's selected unit.
            Fractional stock is supported for kg, g, L, and mL; pieces must be whole.
          </p>
        </TabsContent>

        <TabsContent value="history">
          <div className="rounded-md border">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Movement</TableHead>
                    <TableHead className="text-right">Change</TableHead>
                    <TableHead className="text-right">Stock before → after</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>Recorded by</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>{renderHistoryRows()}</TableBody>
              </Table>
            </div>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Showing the latest 300 stock movements. Sales, opening balances, and restocks are recorded with their stock balance.</p>
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(restockTarget)} onOpenChange={open => !open && setRestockTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restock {restockTarget?.name}</DialogTitle>
            <DialogDescription>
              Current stock: {restockTarget ? `${formatQuantity(restockTarget.stockQuantity)} ${UNIT_LABELS[restockTarget.unit]}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRestock} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="restock-quantity">Quantity received ({restockTarget ? UNIT_LABELS[restockTarget.unit] : ""})</Label>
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
              <Button type="submit">Record restock</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Inventory;
