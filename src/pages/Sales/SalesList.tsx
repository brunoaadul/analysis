import { useEffect, useMemo, useState } from "react";
import { useData } from "@/contexts/DataContext";
import { useAuth } from "@/contexts/AuthContext";
import { SalesItem } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Pagination, 
  PaginationContent, 
  PaginationItem, 
  PaginationLink, 
  PaginationNext, 
  PaginationPrevious 
} from "@/components/ui/pagination";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "@/components/ui/sonner";
import { Download, FileSpreadsheet, Search, Trash } from "lucide-react";
import PermissionGuard from "@/components/auth/PermissionGuard";

const SalesList = () => {
  const { salesData, deleteSalesItem, getSalesPage, exportSalesCsv, salesRecordCount, isDemoMode } = useData();
  const { hasPermission } = useAuth();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedItem, setSelectedItem] = useState<SalesItem | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  
  const itemsPerPage = 10;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 180);
    return () => window.clearTimeout(timer);
  }, [search]);

  const salesPage = useMemo(
    () => getSalesPage(debouncedSearch, currentPage, itemsPerPage),
    [getSalesPage, debouncedSearch, currentPage]
  );
  const paginatedItems = salesPage.items;
  const totalPages = Math.ceil(salesPage.total / itemsPerPage);
  const visiblePages = Array.from(
    { length: Math.min(5, Math.max(0, Math.min(totalPages, currentPage + 2) - Math.max(1, currentPage - 2) + 1)) },
    (_, index) => Math.max(1, currentPage - 2) + index
  );
  
  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };
  
  const handleDeleteItem = () => {
    if (selectedItem) {
      deleteSalesItem(selectedItem.id);
      setIsDeleteDialogOpen(false);
      setSelectedItem(null);
    }
  };
  
  const confirmDelete = (item: SalesItem) => {
    setSelectedItem(item);
    setIsDeleteDialogOpen(true);
  };
  
  const exportToExcel = () => {
    if (salesRecordCount === 0) {
      toast.error('No data to export');
      return;
    }
    void exportSalesCsv();
  };
  
  const formatCurrency = (amount: number | undefined | null) => {
    if (amount === undefined || amount === null || isNaN(Number(amount))) return 'Ksh 0.00';
    return `Ksh ${Number(amount).toFixed(2)}`;
  };
  
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sales Records</h1>
          <p className="text-muted-foreground">
            View and manage {salesRecordCount.toLocaleString()} {isDemoMode ? "simulated " : ""}sales records
          </p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search records..."
              className="pl-8"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>
          
          <PermissionGuard requiredRole="manager">
            <Button variant="outline" onClick={exportToExcel} className="flex items-center gap-2">
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">Export</span>
            </Button>
          </PermissionGuard>
        </div>
      </div>
      
      <div className="data-grid rounded-md border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Order #</TableHead>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Selling Price</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Buying Price</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="text-right">Profit</TableHead>
                <TableHead className="w-[80px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedItems.length > 0 ? (
                paginatedItems.map(item => (
                  <TableRow key={item.id}>
                    <TableCell>{new Date(item.date).toLocaleDateString()}</TableCell>
                    <TableCell>{item.orderNumber}</TableCell>
                    <TableCell>{item.itemName}</TableCell>
                    <TableCell className="text-right">{formatCurrency(item.sellingPrice)}</TableCell>
                    <TableCell className="text-right">{item.quantity} {item.unit || ""}</TableCell>
                    <TableCell className="text-right">{formatCurrency(item.buyingPrice)}</TableCell>
                    <TableCell>{item.paymentMode}</TableCell>
                    <TableCell className="text-right">{formatCurrency(item.revenue)}</TableCell>
                    <TableCell className="text-right">
                      <span className={item.profit && item.profit > 0 ? "text-success-600" : "text-destructive"}>
                        {formatCurrency(item.profit)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <PermissionGuard requiredRole="admin">
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          onClick={() => confirmDelete(item)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash className="h-4 w-4" />
                        </Button>
                      </PermissionGuard>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={10} className="h-24 text-center">
                    {salesRecordCount === 0 ? (
                      <div className="flex flex-col items-center justify-center text-muted-foreground">
                        <FileSpreadsheet className="h-8 w-8 mb-2" />
                        <p>No sales data available</p>
                        <p className="text-sm">Upload an Excel file or add items manually</p>
                      </div>
                    ) : (
                      <div className="text-muted-foreground">
                        No results found for "{search}"
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        
        {totalPages > 1 && (
          <div className="p-4 border-t">
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious 
                    href="#" 
                    onClick={(e) => {
                      e.preventDefault();
                      if (currentPage > 1) handlePageChange(currentPage - 1);
                    }}
                    className={currentPage === 1 ? "pointer-events-none opacity-50" : ""}
                  />
                </PaginationItem>
                
                {currentPage > 3 && (
                  <>
                    <PaginationItem>
                      <PaginationLink href="#" onClick={event => { event.preventDefault(); handlePageChange(1); }}>
                        1
                      </PaginationLink>
                    </PaginationItem>
                    <PaginationItem><span className="px-2 text-muted-foreground">…</span></PaginationItem>
                  </>
                )}
                {visiblePages.map(page => (
                  <PaginationItem key={page}>
                    <PaginationLink 
                      href="#" 
                      onClick={(e) => {
                        e.preventDefault();
                        handlePageChange(page);
                      }}
                      isActive={page === currentPage}
                    >
                      {page}
                    </PaginationLink>
                  </PaginationItem>
                ))}
                {currentPage < totalPages - 2 && (
                  <>
                    <PaginationItem><span className="px-2 text-muted-foreground">…</span></PaginationItem>
                    <PaginationItem>
                      <PaginationLink href="#" onClick={event => { event.preventDefault(); handlePageChange(totalPages); }}>
                        {totalPages}
                      </PaginationLink>
                    </PaginationItem>
                  </>
                )}
                
                <PaginationItem>
                  <PaginationNext 
                    href="#" 
                    onClick={(e) => {
                      e.preventDefault();
                      if (currentPage < totalPages) handlePageChange(currentPage + 1);
                    }}
                    className={currentPage === totalPages ? "pointer-events-none opacity-50" : ""}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}
      </div>
      
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Sales Record</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this sales record? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          
          {selectedItem && (
            <div className="bg-muted p-3 rounded-md text-sm">
              <div><strong>Item:</strong> {selectedItem.itemName}</div>
              <div><strong>Order:</strong> {selectedItem.orderNumber}</div>
              <div><strong>Date:</strong> {new Date(selectedItem.date).toLocaleDateString()}</div>
              <div><strong>Amount:</strong> {formatCurrency(selectedItem.revenue)}</div>
            </div>
          )}
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteItem}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SalesList;
