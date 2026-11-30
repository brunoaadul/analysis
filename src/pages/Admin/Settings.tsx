
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useData } from "@/contexts/DataContext";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/sonner";
import { BellRing, Mail, Save } from "lucide-react";
import PermissionGuard from "@/components/auth/PermissionGuard";
import { loadDemoSettings, saveDemoSettings } from "@/demo/demoData";

const Settings = () => {
  const { isDemoMode } = useAuth();
  const { products, getSalesSummary, salesRecordCount, exportSalesCsv } = useData();
  const [settings, setSettings] = useState({
    companyName: "Cereaslplace",
    taxRate: "0",
    logoUrl: "",
    emailNotifications: true,
    reportFrequency: "weekly",
    currency: "KSH",
    dataRetention: "12"
  });

  useEffect(() => {
    if (isDemoMode) setSettings(loadDemoSettings());
  }, [isDemoMode]);
  
  const handleInputChange = (field: string, value: string | boolean) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };
  
  const handleSave = () => {
    if (isDemoMode) saveDemoSettings(settings);
    toast.success("Settings saved successfully");
  };

  const handleExportExcel = async () => {
    try {
      const { default: ExcelJS } = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      const settingsSheet = workbook.addWorksheet("Settings");
      settingsSheet.addRows([
        ["Setting", "Value"],
        ...Object.entries(settings)
      ]);
      const inventorySheet = workbook.addWorksheet("Inventory");
      inventorySheet.addRow(["Product", "Unit", "On hand", "Selling price"]);
      products.forEach(product => inventorySheet.addRow([
        product.name, product.unit, product.stockQuantity, product.sellingPrice
      ]));
      const summary = await getSalesSummary();
      const salesSheet = workbook.addWorksheet("Sales summary");
      salesSheet.addRows([
        ["Metric", "Value"],
        ["Records represented", salesRecordCount],
        ["Revenue", summary.totalRevenue],
        ["Profit", summary.totalProfit],
        ["Units sold", summary.totalSales],
        ["Average order value", summary.averageOrderValue]
      ]);
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "cerealsplace-summary.xlsx";
      link.click();
      URL.revokeObjectURL(url);
      toast.success("Workbook exported");
    } catch (error) {
      console.error("Error exporting workbook:", error);
      toast.error(error instanceof Error ? error.message : "Unable to export workbook");
    }
  };

  const handleBackupSettings = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cerealsplace-settings.json";
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Settings backup downloaded");
  };
  
  return (
    <PermissionGuard requiredRole="manager">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cereaslplace Settings</h1>
          <p className="text-muted-foreground">Manage Cereaslplace settings and preferences</p>
        </div>
        
        <Tabs defaultValue="general" className="space-y-4">
          <TabsList>
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="notifications">Notifications</TabsTrigger>
            <TabsTrigger value="data">Data Management</TabsTrigger>
          </TabsList>
          
          <TabsContent value="general">
            <Card>
              <CardHeader>
                <CardTitle>General Settings</CardTitle>
                <CardDescription>
                  Manage your Cereaslplace settings
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="companyName">Company Name</Label>
                  <Input 
                    id="companyName" 
                    value={settings.companyName}
                    onChange={(e) => handleInputChange("companyName", e.target.value)}
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="taxRate">Default Tax Rate (%)</Label>
                  <Input 
                    id="taxRate" 
                    type="number" 
                    value={settings.taxRate}
                    onChange={(e) => handleInputChange("taxRate", e.target.value)}
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="logoUrl">Company Logo URL</Label>
                  <Input 
                    id="logoUrl" 
                    placeholder="https://example.com/logo.png" 
                    value={settings.logoUrl}
                    onChange={(e) => handleInputChange("logoUrl", e.target.value)}
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="currency">Currency</Label>
                  <select 
                    id="currency" 
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    value={settings.currency}
                    onChange={(e) => handleInputChange("currency", e.target.value)}
                  >
                    <option value="KSH">KSH - Kenyan Shilling</option>
                    <option value="USD">USD - US Dollar</option>
                    <option value="EUR">EUR - Euro</option>
                    <option value="GBP">GBP - British Pound</option>
                  </select>
                </div>
              </CardContent>
              <CardFooter>
                <Button onClick={handleSave} className="flex items-center gap-2">
                  <Save className="h-4 w-4" />
                  <span>Save Changes</span>
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>
          
          <TabsContent value="notifications">
            <Card>
              <CardHeader>
                <CardTitle>Notification Settings</CardTitle>
                <CardDescription>
                  Configure how and when you want to receive notifications
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between space-x-2">
                  <div className="flex flex-col space-y-1">
                    <Label htmlFor="emailNotifications" className="flex items-center gap-2">
                      <Mail className="h-4 w-4" />
                      <span>Email Notifications</span>
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Receive email notifications for important events
                    </p>
                  </div>
                  <Switch
                    id="emailNotifications"
                    checked={settings.emailNotifications}
                    onCheckedChange={(checked) => handleInputChange("emailNotifications", checked)}
                  />
                </div>
                
                <div className="flex items-center justify-between space-x-2">
                  <div className="flex flex-col space-y-1">
                    <Label htmlFor="reportFrequency" className="flex items-center gap-2">
                      <BellRing className="h-4 w-4" />
                      <span>Report Frequency</span>
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      How often to send sales summary reports
                    </p>
                  </div>
                  <select 
                    id="reportFrequency" 
                    className="w-32 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    value={settings.reportFrequency}
                    onChange={(e) => handleInputChange("reportFrequency", e.target.value)}
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="never">Never</option>
                  </select>
                </div>
              </CardContent>
              <CardFooter>
                <Button onClick={handleSave} className="flex items-center gap-2">
                  <Save className="h-4 w-4" />
                  <span>Save Changes</span>
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>
          
          <TabsContent value="data">
            <Card>
              <CardHeader>
                <CardTitle>Data Management</CardTitle>
                <CardDescription>
                  Configure data retention and backup settings
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="dataRetention">Data Retention Period (months)</Label>
                  <Input 
                    id="dataRetention" 
                    type="number" 
                    value={settings.dataRetention}
                    onChange={(e) => handleInputChange("dataRetention", e.target.value)}
                  />
                  <p className="text-sm text-muted-foreground">
                    How long to keep sales records before automatic archiving
                  </p>
                </div>
                
                <div className="pt-4">
                  <h3 className="font-medium mb-2">Data Export Options</h3>
                  <div className="flex flex-col gap-2">
                    <Button variant="outline" className="justify-start" onClick={() => void handleExportExcel()}>
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="mr-2" viewBox="0 0 16 16">
                        <path d="M5.884 6.68a.5.5 0 1 0-.768.64L7.349 10l-2.233 2.68a.5.5 0 0 0 .768.64L8 10.781l2.116 2.54a.5.5 0 0 0 .768-.641L8.651 10l2.233-2.68a.5.5 0 0 0-.768-.64L8 9.219l-2.116-2.54z"/>
                        <path d="M14 14V4.5L9.5 0H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2M9.5 3A1.5 1.5 0 0 0 11 4.5h2V14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1h5.5v2z"/>
                      </svg>
                      Export Summary and Inventory (Excel)
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={() => void exportSalesCsv()}>
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="mr-2" viewBox="0 0 16 16">
                        <path d="M9.5 0H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V4.5L9.5 0zm0 1v2A1.5 1.5 0 0 0 11 4.5h2V14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1h5.5z"/>
                      </svg>
                      Export Sales Data (CSV)
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={handleBackupSettings}>
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="mr-2" viewBox="0 0 16 16">
                        <path d="M14 14V4.5L9.5 0H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2zM9.5 3A1.5 1.5 0 0 0 11 4.5h2V14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1h5.5v2z"/>
                        <path d="m8.93 6.588-2.29.287-.082.38.45.083c.294.07.352.176.288.469l-.738 3.468c-.194.897.105 1.319.808 1.319.545 0 1.178-.252 1.465-.598l.088-.416c-.2.176-.492.246-.686.246-.275 0-.375-.193-.304-.533L8.93 6.588zM9 4.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0z"/>
                      </svg>
                      Backup System Settings
                    </Button>
                  </div>
                </div>
              </CardContent>
              <CardFooter>
                <Button onClick={handleSave} className="flex items-center gap-2">
                  <Save className="h-4 w-4" />
                  <span>Save Changes</span>
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </PermissionGuard>
  );
};

export default Settings;
