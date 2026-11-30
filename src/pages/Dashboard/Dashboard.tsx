import { useState, useEffect } from "react";
import { useData } from "@/contexts/DataContext";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { TrendingUp, DollarSign, ShoppingCart, ArrowUpRight } from "lucide-react";
import { SalesSummary } from "@/types";
import { addDays, format, isValid, parseISO, startOfISOWeek, subDays } from "date-fns";

const Dashboard = () => {
  const { getSalesSummary, salesData } = useData();
  const { user } = useAuth();
  const [period, setPeriod] = useState("weekly");
  
  const [summary, setSummary] = useState<SalesSummary | null>(null);

  useEffect(() => {
    const fetchSummary = async () => {
      try {
        const salesSummary = await getSalesSummary();
        setSummary(salesSummary);
      } catch (error) {
        console.error("Error fetching sales summary:", error);
        // Create a default summary with zero values to prevent errors
        setSummary({
          totalRevenue: 0,
          totalProfit: 0,
          totalSales: 0,
          averageOrderValue: 0,
          topSellingItems: [],
          paymentMethods: []
        });
      }
    };

    fetchSummary();
  }, [getSalesSummary]);
  
  const getTimeBasedData = () => {
    if (!salesData || salesData.length === 0) {
      return [];
    }

    const dailyTotals = new Map<string, { revenue: number; profit: number }>();
    salesData.forEach(item => {
      const date = parseISO(item.date.slice(0, 10));
      if (!isValid(date)) return;

      const key = format(date, "yyyy-MM-dd");
      const totals = dailyTotals.get(key) || { revenue: 0, profit: 0 };
      totals.revenue += Number(item.revenue) || 0;
      totals.profit += Number(item.profit) || 0;
      dailyTotals.set(key, totals);
    });

    if (dailyTotals.size === 0) return [];

    if (period === "daily") {
      const latestDate = parseISO(Array.from(dailyTotals.keys()).sort().pop()!);
      const firstDate = subDays(latestDate, 29);
      return Array.from({ length: 30 }, (_, index) => {
        const date = addDays(firstDate, index);
        const totals = dailyTotals.get(format(date, "yyyy-MM-dd"));
        return {
          name: format(date, "MMM d"),
          revenue: totals?.revenue || 0,
          profit: totals?.profit || 0
        };
      });
    }

    const groupedTotals = new Map<string, { name: string; revenue: number; profit: number }>();
    dailyTotals.forEach((totals, key) => {
      const date = parseISO(key);
      const groupDate = period === "weekly" ? startOfISOWeek(date) : date;
      const groupKey = period === "weekly"
        ? format(groupDate, "yyyy-MM-dd")
        : format(date, "yyyy-MM");
      const groupName = period === "weekly"
        ? `Week of ${format(groupDate, "MMM d")}`
        : format(date, "MMM yyyy");
      const group = groupedTotals.get(groupKey) || { name: groupName, revenue: 0, profit: 0 };
      group.revenue += totals.revenue;
      group.profit += totals.profit;
      groupedTotals.set(groupKey, group);
    });

    return Array.from(groupedTotals.entries())
      .sort(([firstKey], [secondKey]) => firstKey.localeCompare(secondKey))
      .map(([, group]) => group);
  };
  
  const timeData = getTimeBasedData();
  
  // Safely format currency values
  const formatCurrency = (value: number | undefined | null): string => {
    if (typeof value !== 'number') return '0.00';
    return value.toFixed(2);
  };
  
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back, {user?.name}</h1>
          <p className="text-muted-foreground">Here's an overview of your Cereaslplace sales data</p>
        </div>
        <div className="mt-4 md:mt-0">
          <Badge variant="outline" className="text-sm font-medium">
            Role: <span className="ml-1 capitalize">{user?.role}</span>
          </Badge>
        </div>
      </div>
      
      {/* Dashboard Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Ksh {formatCurrency(summary?.totalRevenue)}</div>
            <p className="text-xs text-muted-foreground">
              <span className="text-success-500 inline-flex items-center gap-1">
                <ArrowUpRight className="h-3 w-3" /> +2.5%
              </span>{" "}
              from last month
            </p>
          </CardContent>
        </Card>
        
        <Card className="transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Profit</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Ksh {formatCurrency(summary?.totalProfit)}</div>
            <p className="text-xs text-muted-foreground">
              <span className="text-success-500 inline-flex items-center gap-1">
                <ArrowUpRight className="h-3 w-3" /> +1.8%
              </span>{" "}
              from last month
            </p>
          </CardContent>
        </Card>
        
        <Card className="transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Sales</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.totalSales || 0} items</div>
            <p className="text-xs text-muted-foreground">
              <span className="text-success-500 inline-flex items-center gap-1">
                <ArrowUpRight className="h-3 w-3" /> +3.2%
              </span>{" "}
              from last month
            </p>
          </CardContent>
        </Card>
        
        <Card className="transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Order</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Ksh {formatCurrency(summary?.averageOrderValue)}</div>
            <p className="text-xs text-muted-foreground">
              <span className="text-success-500 inline-flex items-center gap-1">
                <ArrowUpRight className="h-3 w-3" /> +0.5%
              </span>{" "}
              from last month
            </p>
          </CardContent>
        </Card>
      </div>
      
      {/* Time-based data visualization */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="col-span-2">
          <CardHeader>
            <CardTitle>Sales Over Time</CardTitle>
            <Tabs value={period} onValueChange={setPeriod} className="w-full">
              <TabsList className="grid w-full max-w-xs grid-cols-3">
                <TabsTrigger value="daily">Daily</TabsTrigger>
                <TabsTrigger value="weekly">Weekly</TabsTrigger>
                <TabsTrigger value="monthly">Monthly</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              {timeData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeData} margin={{ top: 12, right: 16, left: 12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} minTickGap={24} />
                    <YAxis
                      width={76}
                      tick={{ fontSize: 12 }}
                      tickFormatter={value => `Ksh ${Number(value).toLocaleString()}`}
                    />
                    <Tooltip formatter={value => [`Ksh ${formatCurrency(Number(value))}`, undefined]} />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke="hsl(var(--primary))"
                      fill="hsl(var(--primary))"
                      fillOpacity={0.16}
                      strokeWidth={2}
                      dot={{ r: timeData.length === 1 ? 4 : 2, strokeWidth: 1 }}
                      activeDot={{ r: 5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="profit"
                      name="Profit"
                      stroke="#17b884"
                      fill="#17b884"
                      fillOpacity={0.1}
                      strokeWidth={2}
                      dot={{ r: timeData.length === 1 ? 4 : 2, strokeWidth: 1 }}
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  No sales data available yet. Record a sale to see trends here.
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;
