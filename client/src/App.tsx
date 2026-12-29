import Weekly from "./pages/Weekly";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import ScrollToTop from "./components/ScrollToTop";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import SendCard from "./pages/SendCardPreview";
import OrderConfirmed from "./pages/OrderConfirmed";
import AdminOrders from "./pages/AdminOrders";
import AdminOrderDetail from "./pages/AdminOrderDetail";
import FAQ from "./pages/FAQ";
import Policies from "./pages/Policies";
import PlanLetter from "./pages/PlanLetter";
import Messages from "./pages/Messages";
import Books from "./pages/Books";
import "./send-progress-labels.css";

function Router() {
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path="/weekly" component={Weekly} />
      <Route path={"/send"} component={SendCard} />
      <Route path={"/order-confirmed"} component={OrderConfirmed} />
      <Route path={"/messages"} component={Messages} />
      <Route path="/ebooks" component={Books} />
      <Route path="/ebooks/:action" component={Books} />
      <Route path="/workbooks/:deck" component={Books} />
      <Route path={"/admin/orders"} component={AdminOrders} />
      <Route path={"/admin/order"} component={AdminOrderDetail} />
      <Route path={"/faq"} component={FAQ} />
      <Route path={"/policies"} component={Policies} />
      <Route path={"/plan"} component={PlanLetter} />
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <ScrollToTop />
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
