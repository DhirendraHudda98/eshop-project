import { Link } from 'react-router-dom';
import { Package, Mail, Phone, MapPin, Facebook, Twitter, Instagram, Linkedin, Heart } from 'lucide-react';

export default function Footer() {
  const currentYear = new Date().getFullYear();

  const handleSubscribe = (e) => {
    e.preventDefault();
    alert('Thank you for subscribing to our newsletter!');
  };

  return (
    <footer className="bg-white dark:bg-surface-900 border-t border-surface-200 dark:border-surface-800 transition-colors duration-300">
      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          
          {/* Column 1: Brand Info */}
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-2 text-lg font-bold text-surface-900 dark:text-white">
              <div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center">
                <Package className="w-4.5 h-4.5 text-white" />
              </div>
              <span>EShop</span>
            </Link>
            <p className="text-sm text-surface-500 dark:text-surface-400 leading-relaxed">
              India's premier e-commerce platform for high-quality products, swift delivery, and unmatched customer support.
            </p>
            <div className="flex items-center gap-3">
              <a href="#" className="p-2 bg-surface-50 dark:bg-surface-800 hover:bg-brand-50 dark:hover:bg-brand-900/30 text-surface-500 hover:text-brand-600 dark:hover:text-brand-400 rounded-xl transition-all duration-200">
                <Facebook className="w-4 h-4" />
              </a>
              <a href="#" className="p-2 bg-surface-50 dark:bg-surface-800 hover:bg-brand-50 dark:hover:bg-brand-900/30 text-surface-500 hover:text-brand-600 dark:hover:text-brand-400 rounded-xl transition-all duration-200">
                <Twitter className="w-4 h-4" />
              </a>
              <a href="#" className="p-2 bg-surface-50 dark:bg-surface-800 hover:bg-brand-50 dark:hover:bg-brand-900/30 text-surface-500 hover:text-brand-600 dark:hover:text-brand-400 rounded-xl transition-all duration-200">
                <Instagram className="w-4 h-4" />
              </a>
              <a href="#" className="p-2 bg-surface-50 dark:bg-surface-800 hover:bg-brand-50 dark:hover:bg-brand-900/30 text-surface-500 hover:text-brand-600 dark:hover:text-brand-400 rounded-xl transition-all duration-200">
                <Linkedin className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <h3 className="text-sm font-semibold text-surface-900 dark:text-white uppercase tracking-wider mb-4">
              Shop Categories
            </h3>
            <ul className="space-y-2">
              {[
                { label: 'Electronics', path: '/products?category=electronics' },
                { label: 'Fashion & Clothing', path: '/products?category=clothing' },
                { label: 'Books', path: '/products?category=books' },
                { label: 'Home & Kitchen', path: '/products?category=home' },
                { label: 'Sports & Outdoors', path: '/products?category=sports' },
              ].map((link, idx) => (
                <li key={idx}>
                  <Link to={link.path} className="text-sm text-surface-500 hover:text-brand-600 dark:text-surface-400 dark:hover:text-brand-400 transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Customer Support */}
          <div>
            <h3 className="text-sm font-semibold text-surface-900 dark:text-white uppercase tracking-wider mb-4">
              Customer Support
            </h3>
            <ul className="space-y-2">
              {[
                { label: 'My Profile', path: '/profile' },
                { label: 'My Orders', path: '/orders' },
                { label: 'Shopping Cart', path: '/cart' },
                { label: 'Wishlist', path: '/wishlist' },
                { label: 'Settings', path: '/settings' },
              ].map((link, idx) => (
                <li key={idx}>
                  <Link to={link.path} className="text-sm text-surface-500 hover:text-brand-600 dark:text-surface-400 dark:hover:text-brand-400 transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Newsletter */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-surface-900 dark:text-white uppercase tracking-wider mb-4">
              Stay Updated
            </h3>
            <p className="text-sm text-surface-500 dark:text-surface-400">
              Subscribe to get special offers, free giveaways, and once-in-a-lifetime deals.
            </p>
            <form onSubmit={handleSubscribe} className="flex gap-2">
              <input
                type="email"
                required
                placeholder="Enter email address"
                className="flex-1 px-3.5 py-2.5 bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl text-xs text-surface-900 dark:text-surface-100 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
              />
              <button
                type="submit"
                className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold shadow-md transition-colors"
              >
                Join
              </button>
            </form>
          </div>

        </div>

        {/* Middle divider */}
        <div className="mt-12 pt-8 border-t border-surface-100 dark:border-surface-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          
          {/* Contact Details */}
          <div className="flex flex-wrap justify-center sm:justify-start gap-6 text-xs text-surface-500 dark:text-surface-400">
            <span className="flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
              +91 98765 43210
            </span>
            <span className="flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
              support@eshop.in
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
              New Delhi, India
            </span>
          </div>

          <div className="text-xs text-surface-400 dark:text-surface-500 flex items-center gap-1">
            Made with <Heart className="w-3 h-3 text-red-500 fill-red-500 animate-pulse" /> in India
          </div>

        </div>

      </div>

      {/* Bottom Copyright Strip */}
      <div className="bg-surface-50 dark:bg-surface-950 py-4 transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <p className="text-[11px] text-surface-400 dark:text-surface-500">
            &copy; {currentYear} EShop India Private Limited. All rights reserved.
          </p>
          <div className="flex gap-4 text-[11px] text-surface-400 dark:text-surface-500">
            <a href="#" className="hover:underline">Privacy Policy</a>
            <a href="#" className="hover:underline">Terms of Use</a>
            <a href="#" className="hover:underline">Sitemap</a>
          </div>
        </div>
      </div>

    </footer>
  );
}
