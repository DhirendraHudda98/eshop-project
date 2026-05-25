import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useParams, useSearchParams, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationProvider } from './context/NotificationContext';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ErrorBoundary from './components/ErrorBoundary';
import AdminDashboard from './pages/AdminDashboard';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5 * 60 * 1000,
    },
  },
});

const HomePage = lazy(() => import('./pages/HomePage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const ComparePage = lazy(() => import('./pages/ComparePage'));

function withNavigate(Component, extraProps = {}) {
  return function Wrapped(props) {
    const navigate = useNavigate();
    return <Component {...extraProps} {...props} onNavigate={(path) => navigate(path)} />;
  };
}

const HomePageWrap = withNavigate(HomePage);

function ProductsPageWrap() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  return <ProductsPage onNavigate={(path) => navigate(path)} initialCategory={searchParams.get('category') || 'all'} initialSearch={searchParams.get('q') || ''} />;
}

function ProductDetailPageWrap() {
  const navigate = useNavigate();
  const { id } = useParams();
  return <ProductDetailPage productId={id} onNavigate={(path) => navigate(path)} />;
}

const CartPageWrap = withNavigate(CartPage);
const OrdersPageWrap = withNavigate(OrdersPage);

const OrderDetailPage = lazy(() => import('./pages/OrdersPage').then(m => ({ default: m.OrderDetail })));

function OrderDetailPageWrap() {
  const navigate = useNavigate();
  const { id } = useParams();
  return <OrderDetailPage orderId={id} onNavigate={(path) => navigate(path)} />;
}

const WishlistPageWrap = withNavigate(WishlistPage);
const ProfilePageWrap = withNavigate(ProfilePage);
const SettingsPageWrap = withNavigate(SettingsPage);
const SearchPageWrap = withNavigate(SearchPage);
const NotificationsPageWrap = withNavigate(NotificationsPage);
const AdminDashboardWrap = withNavigate(AdminDashboard);
const LoginPageWrap = withNavigate(LoginPage);
const RegisterPageWrap = withNavigate(RegisterPage);
const ForgotPasswordPageWrap = withNavigate(ForgotPasswordPage);
const ComparePageWrap = withNavigate(ComparePage);

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePageWrap />} />
      <Route path="/products" element={<ProductsPageWrap />} />
      <Route path="/product/:id" element={<ProductDetailPageWrap />} />
      <Route path="/login" element={<LoginPageWrap />} />
      <Route path="/register" element={<RegisterPageWrap />} />
      <Route path="/forgot-password" element={<ForgotPasswordPageWrap />} />
      <Route path="/cart" element={<CartPageWrap />} />
      <Route path="/orders" element={<OrdersPageWrap />} />
      <Route path="/orders/:id" element={<OrderDetailPageWrap />} />
      <Route path="/profile" element={<ProfilePageWrap />} />
      <Route path="/settings" element={<SettingsPageWrap />} />
      <Route path="/search" element={<SearchPageWrap />} />
      <Route path="/wishlist" element={<WishlistPageWrap />} />
      <Route path="/notifications" element={<NotificationsPageWrap />} />
      <Route path="/admin" element={<AdminDashboardWrap />} />
      <Route path="/compare" element={<ComparePageWrap />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            <CartProvider>
              <WishlistProvider>
                <NotificationProvider>
                <ToastProvider>
                  <Toaster
                    position="top-right"
                    toastOptions={{
                      duration: 3500,
                      style: {
                        background: '#1e293b',
                        color: '#f8fafc',
                        borderRadius: '12px',
                        fontSize: '14px',
                        padding: '12px 16px',
                        border: '1px solid rgba(255,255,255,0.1)',
                      },
                      success: {
                        iconTheme: {
                          primary: '#10b981',
                          secondary: '#ffffff',
                        },
                      },
                      error: {
                        iconTheme: {
                          primary: '#ef4444',
                          secondary: '#ffffff',
                        },
                      },
                    }}
                  />
                  <div className="min-h-screen bg-surface-50 dark:bg-surface-950 text-surface-900 dark:text-surface-100 flex flex-col transition-colors duration-300">
                    <Navbar />
                    <ErrorBoundary>
                      <main className="flex-1">
                        <Suspense fallback={
                          <div className="min-h-screen bg-surface-50 dark:bg-surface-950 flex items-center justify-center">
                            <div className="w-8 h-8 border-[3px] border-surface-200 dark:border-surface-700 border-t-brand-600 rounded-full animate-spin" />
                          </div>
                        }>
                          <AppRoutes />
                        </Suspense>
                      </main>
                    </ErrorBoundary>
                    <Footer />
                  </div>
                </ToastProvider>
                </NotificationProvider>
              </WishlistProvider>
            </CartProvider>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
