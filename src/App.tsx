import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import { CustomerHeader } from './components/CustomerHeader';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { AuthModal } from './components/AuthModal';
import { ToastContainer } from './components/ToastContainer';
import { LocationGate } from './components/LocationGate';
import { HomePage } from './pages/HomePage';
import { CategoryPage } from './pages/CategoryPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrdersPage } from './pages/OrdersPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { WishlistPage } from './pages/WishlistPage';
import { AccountPage } from './pages/AccountPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { DeliveryDashboard } from './pages/delivery/DeliveryDashboard';

function StorefrontShell({ children }: { children: React.ReactNode }) {
  return (
    <LocationGate>
      <div className="flex min-h-screen flex-col bg-white">
        <CustomerHeader />
        <div className="flex-1">{children}</div>
        <Footer />
        <CartDrawer />
      </div>
    </LocationGate>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <Routes>
          <Route path="/" element={<StorefrontShell><HomePage /></StorefrontShell>} />
          <Route path="/category/:slug" element={<StorefrontShell><CategoryPage /></StorefrontShell>} />
          <Route path="/product/:id" element={<StorefrontShell><ProductDetailPage /></StorefrontShell>} />
          <Route path="/checkout" element={<StorefrontShell><CheckoutPage /></StorefrontShell>} />
          <Route path="/orders" element={<StorefrontShell><OrdersPage /></StorefrontShell>} />
          <Route path="/orders/:id" element={<StorefrontShell><OrderTrackingPage /></StorefrontShell>} />
          <Route path="/wishlist" element={<StorefrontShell><WishlistPage /></StorefrontShell>} />
          <Route path="/account" element={<StorefrontShell><AccountPage /></StorefrontShell>} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/delivery" element={<DeliveryDashboard />} />
          <Route path="*" element={<StorefrontShell><HomePage /></StorefrontShell>} />
        </Routes>
        <AuthModal />
        <ToastContainer />
      </StoreProvider>
    </BrowserRouter>
  );
}

export default App;
