
import { useState } from "react";
import { useData } from "@/contexts/DataContext";
import { DateRangeFilter } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format, getISODay, getISOWeek, getISOWeekYear, isValid, parseISO, startOfISOWeek } from "date-fns";
import { Calendar as CalendarIcon, CheckCircle2, FilterX } from "lucide-react";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell
} from "recharts";

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884D8", "#3D50B8"];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const SalesAnalysis = () => {
  const { filteredSalesData } = useData();
  const [chartType, setChartType] = useState("daily");
  const [dateRange, setDateRange] = useState<DateRangeFilter>({
    startDate: null,
    endDate: null
  });

  const handleStartDateSelect = (date: Date | undefined) => {
    if (date) {
      setDateRange(prev => ({ ...prev, startDate: date }));
    }
  };

  const handleEndDateSelect = (date: Date | undefined) => {
    if (date) {
      setDateRange(prev => ({ ...prev, endDate: date }));
    }
  };

  const clearDateFilter = () => {
    setDateRange({ startDate: null, endDate: null });
  };

  const filterApplied = dateRange.startDate !== null || dateRange.endDate !== null;
  
  const salesData = filteredSalesData(dateRange);
  
  // Prepare data for different chart types
  const prepareDailyData = () => {
    const dateMap = new Map<string, { revenue: number; profit: number }>();
    
    salesData.forEach(item => {
      const date = item.date;
      const revenue = item.revenue || 0;
      const profit = item.profit || 0;
      
      if (dateMap.has(date)) {
        const current = dateMap.get(date)!;
        dateMap.set(date, {
          revenue: current.revenue + revenue,
          profit: current.profit + profit
        });
      } else {
        dateMap.set(date, { revenue, profit });
      }
    });
    
    return Array.from(dateMap.entries())
      .map(([date, data]) => ({
        date,
        revenue: data.revenue,
        profit: data.profit
      }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  };

  const prepareWeekdayData = () => {
    const weekdayTotals = WEEKDAYS.map(date => ({ date, revenue: 0, profit: 0 }));
    const datesByWeekday = WEEKDAYS.map(() => new Set<string>());

    salesData.forEach(item => {
      const date = parseISO(item.date);
      if (!isValid(date)) return;

      const weekdayIndex = getISODay(date) - 1;
      weekdayTotals[weekdayIndex].revenue += Number(item.revenue) || 0;
      weekdayTotals[weekdayIndex].profit += Number(item.profit) || 0;
      datesByWeekday[weekdayIndex].add(format(date, "yyyy-MM-dd"));
    });

    return weekdayTotals.map((weekday, index) => {
      const dayCount = datesByWeekday[index].size;
      return {
        ...weekday,
        days: dayCount,
        revenue: dayCount ? weekday.revenue / dayCount : 0,
        profit: dayCount ? weekday.profit / dayCount : 0
      };
    });
  };

  const prepareWeeklyData = () => {
    const weekMap = new Map<string, { date: string; sortDate: string; revenue: number; profit: number }>();

    salesData.forEach(item => {
      const date = parseISO(item.date);
      if (!isValid(date)) return;

      const weekStart = startOfISOWeek(date);
      const sortDate = format(weekStart, "yyyy-MM-dd");
      let week = weekMap.get(sortDate);
      if (!week) {
        week = {
          date: `Week ${getISOWeek(date)}, ${getISOWeekYear(date)}`,
          sortDate,
          revenue: 0,
          profit: 0
        };
        weekMap.set(sortDate, week);
      }

      week.revenue += Number(item.revenue) || 0;
      week.profit += Number(item.profit) || 0;
    });

    return Array.from(weekMap.values())
      .sort((a, b) => a.sortDate.localeCompare(b.sortDate))
      .map(({ sortDate: _sortDate, ...week }) => week);
  };
  
  const prepareItemData = () => {
    const itemMap = new Map<string, { revenue: number; profit: number; quantity: number }>();
    
    salesData.forEach(item => {
      const itemName = item.itemName;
      const revenue = Number(item.revenue) || 0;
      const profit = Number(item.profit) || 0;
      const quantity = Number(item.quantity) || 0;
      
      if (itemMap.has(itemName)) {
        const current = itemMap.get(itemName)!;
        itemMap.set(itemName, {
          revenue: current.revenue + revenue,
          profit: current.profit + profit,
          quantity: current.quantity + quantity
        });
      } else {
        itemMap.set(itemName, { revenue, profit, quantity });
      }
    });
    
    return Array.from(itemMap.entries())
      .map(([name, data]) => ({
        name,
        revenue: data.revenue,
        profit: data.profit,
        quantity: data.quantity
      }))
      .sort((a, b) => b.revenue - a.revenue);
  };
  
  const preparePaymentData = () => {
    const paymentMap = new Map<string, number>();
    
    salesData.forEach(item => {
      const paymentMode = item.paymentMode;
      const count = paymentMap.get(paymentMode) || 0;
      paymentMap.set(paymentMode, count + (item.recordCount || 1));
    });
    
    return Array.from(paymentMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  };
  
  const dailyData = prepareDailyData();
  const weekdayData = prepareWeekdayData();
  const weeklyData = prepareWeeklyData();
  const itemData = prepareItemData();
  const paymentData = preparePaymentData();
  const transactionCount = salesData.reduce((total, item) => total + (item.recordCount || 1), 0);
  const timelineData = chartType === "weekday"
    ? weekdayData
    : chartType === "weekly"
      ? weeklyData
      : dailyData;
  const hasTimelineData = chartType === "weekday"
    ? weekdayData.some(weekday => weekday.days > 0)
    : timelineData.length > 0;
  const timelineTitle = chartType === "weekday"
    ? "Average Revenue by Weekday"
    : chartType === "weekly"
      ? "Weekly Revenue"
      : chartType === "profit"
        ? "Profit Over Time"
        : chartType === "comparison"
          ? "Revenue vs Profit"
          : "Revenue Over Time";
  const timelineDescription = chartType === "weekday"
    ? "Average revenue and profit per calendar day, grouped Monday to Sunday"
    : chartType === "weekly"
      ? "Revenue and profit grouped by ISO week (Monday to Sunday)"
      : chartType === "profit"
        ? "Profit over time"
        : chartType === "comparison"
          ? "Revenue vs profit comparison"
          : "Daily revenue from sales";
  const formatTimelineLabel = (value: string) => chartType === "daily"
    ? format(parseISO(value), "MMM d, yyyy")
    : value;
  
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sales Analysis</h1>
          <p className="text-muted-foreground">Analyze and visualize your sales data</p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4" />
                {dateRange.startDate ? format(dateRange.startDate, "PPP") : "Start Date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="single"
                selected={dateRange.startDate || undefined}
                onSelect={handleStartDateSelect}
                initialFocus
              />
            </PopoverContent>
          </Popover>
          
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4" />
                {dateRange.endDate ? format(dateRange.endDate, "PPP") : "End Date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="single"
                selected={dateRange.endDate || undefined}
                onSelect={handleEndDateSelect}
                initialFocus
              />
            </PopoverContent>
          </Popover>
          
          {filterApplied && (
            <Button variant="ghost" size="icon" onClick={clearDateFilter}>
              <FilterX className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
      
      {filterApplied && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted px-4 py-2 rounded-md">
          <CheckCircle2 className="h-4 w-4 text-green-500" />
          <p>
            Filtered data from 
            {dateRange.startDate ? ` ${format(dateRange.startDate, "PP")}` : " the beginning"} 
            to 
            {dateRange.endDate ? ` ${format(dateRange.endDate, "PP")}` : " the end"}
          </p>
        </div>
      )}
      
      <Tabs defaultValue="timeline" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
          <TabsList>
            <TabsTrigger value="timeline">Timeline Analysis</TabsTrigger>
            <TabsTrigger value="products">Product Analysis</TabsTrigger>
            <TabsTrigger value="payment">Payment Methods</TabsTrigger>
          </TabsList>
          
          <div className="w-full sm:w-auto">
            <Select value={chartType} onValueChange={setChartType}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Chart Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily Revenue</SelectItem>
                <SelectItem value="weekday">Day of Week</SelectItem>
                <SelectItem value="weekly">Weekly Revenue</SelectItem>
                <SelectItem value="profit">Profit Over Time</SelectItem>
                <SelectItem value="comparison">Revenue vs Profit</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        
        <TabsContent value="timeline" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{timelineTitle}</CardTitle>
              <CardDescription>{timelineDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[400px]">
                {hasTimelineData ? (
                  <ResponsiveContainer width="100%" height="100%">
                    {chartType === "comparison" ? (
                      <BarChart
                        data={timelineData}
                        margin={{ top: 20, right: 30, left: 20, bottom: 70 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis 
                          dataKey="date" 
                          angle={-45} 
                          textAnchor="end" 
                          height={70}
                          tickFormatter={formatTimelineLabel}
                        />
                        <YAxis />
                        <Tooltip 
                          formatter={(value: number) => [`Ksh ${value.toFixed(2)}`, ""]}
                          labelFormatter={formatTimelineLabel}
                        />
                        <Legend />
                        <Bar dataKey="revenue" name="Revenue" fill="#0c99ff" />
                        <Bar dataKey="profit" name="Profit" fill="#17b884" />
                      </BarChart>
                    ) : (
                      <LineChart
                        data={timelineData}
                        margin={{ top: 20, right: 30, left: 20, bottom: 70 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis 
                          dataKey="date" 
                          angle={-45} 
                          textAnchor="end" 
                          height={70}
                          tickFormatter={formatTimelineLabel}
                        />
                        <YAxis />
                        <Tooltip 
                          formatter={(value: number) => [`Ksh ${value.toFixed(2)}`, ""]}
                          labelFormatter={formatTimelineLabel}
                        />
                        <Legend />
                        {["daily", "weekday", "weekly"].includes(chartType) && (
                          <Line 
                            type="monotone" 
                            dataKey="revenue" 
                            name={chartType === "weekday" ? "Average revenue" : "Revenue"}
                            stroke="#0c99ff" 
                            activeDot={{ r: 8 }} 
                          />
                        )}
                        {["profit", "weekday", "weekly"].includes(chartType) && (
                          <Line 
                            type="monotone" 
                            dataKey="profit" 
                            name={chartType === "weekday" ? "Average profit" : "Profit"}
                            stroke="#17b884" 
                            activeDot={{ r: 8 }} 
                          />
                        )}
                      </LineChart>
                    )}
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center">
                    <p className="text-muted-foreground">No data available for the selected period</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="products" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Product Performance</CardTitle>
              <CardDescription>
                Analysis of sales by product
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[400px]">
                {itemData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={itemData.slice(0, 10)}
                      layout="vertical"
                      margin={{ top: 20, right: 30, left: 100, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} opacity={0.2} />
                      <XAxis type="number" />
                      <YAxis 
                        type="category" 
                        dataKey="name" 
                        width={100}
                        tickFormatter={(value) => 
                          value.length > 15 ? `${value.substring(0, 15)}...` : value
                        }
                      />
                      <Tooltip formatter={(value: number) => [`Ksh ${value.toFixed(2)}`, ""]} />
                      <Legend />
                      <Bar dataKey="revenue" name="Revenue" fill="#0c99ff" />
                      <Bar dataKey="profit" name="Profit" fill="#17b884" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center">
                    <p className="text-muted-foreground">No product data available</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
          
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Product Revenue Ranking (Best to Worst)</CardTitle>
                <CardDescription>Ranked by total revenue for the selected date range</CardDescription>
              </CardHeader>
              <CardContent>
                  <div className="space-y-4 max-h-[28rem] overflow-y-auto pr-2">
                    {itemData.map((item, index) => (
                    <div key={index} className="flex items-center">
                      <span className="font-medium text-muted-foreground w-8">{index + 1}.</span>
                      <div className="flex-1">
                        <p className="font-medium">{item.name}</p>
                        <p className="text-sm text-muted-foreground">
                          Sold: {item.quantity} units
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium">Ksh {item.revenue.toFixed(2)}</p>
                        <p className="text-sm text-success-600">
                          Ksh {item.profit.toFixed(2)} profit
                        </p>
                      </div>
                    </div>
                  ))}
                  
                  {itemData.length === 0 && (
                    <p className="text-center text-muted-foreground py-8">No data available</p>
                  )}
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader>
                <CardTitle>Top Products by Quantity</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {[...itemData]
                    .sort((a, b) => b.quantity - a.quantity)
                    .slice(0, 5)
                    .map((item, index) => (
                      <div key={index} className="flex items-center">
                        <span className="font-medium text-muted-foreground w-8">{index + 1}.</span>
                        <div className="flex-1">
                          <p className="font-medium">{item.name}</p>
                          <p className="text-sm text-muted-foreground">
                            Revenue: <span>Ksh {item.revenue.toFixed(2)}</span>
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-medium">{item.quantity} units</p>
                          <p className="text-sm text-success-600">
                            Ksh <span>{(item.profit / item.quantity).toFixed(2)}</span>/unit
                          </p>
                        </div>
                      </div>
                    ))}
                  
                  {itemData.length === 0 && (
                    <p className="text-center text-muted-foreground py-8">No data available</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
        
        <TabsContent value="payment" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Payment Method Distribution</CardTitle>
              <CardDescription>
                Analysis of sales by payment method
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[400px]">
                {paymentData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentData}
                        cx="50%"
                        cy="50%"
                        labelLine={true}
                        outerRadius={150}
                        fill="#8884d8"
                        dataKey="value"
                        nameKey="name"
                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                      >
                        {paymentData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => [value, "Transactions"]} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center">
                    <p className="text-muted-foreground">No payment data available</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader>
              <CardTitle>Payment Methods Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {paymentData.map((method, index) => (
                  <div 
                    key={index} 
                    className="bg-white p-4 rounded-lg border border-border flex items-center justify-between"
                    style={{ borderLeftColor: COLORS[index % COLORS.length], borderLeftWidth: '4px' }}
                  >
                    <div>
                      <p className="font-medium">{method.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {((method.value / transactionCount) * 100).toFixed(1)}% of transactions
                      </p>
                    </div>
                    <div className="text-2xl font-bold">{method.value}</div>
                  </div>
                ))}
                
                {paymentData.length === 0 && (
                  <div className="col-span-3 text-center text-muted-foreground py-8">
                    No payment data available
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default SalesAnalysis;
