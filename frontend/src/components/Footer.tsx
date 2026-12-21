import Link from "next/link";

export function Footer() {
  return (
    <footer className="bg-slate-950 text-slate-300 mt-16 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-tomato-500 text-white font-black italic text-lg flex items-center justify-center">
              t
            </span>
            <span className="text-xl font-black italic text-white">tomato</span>
          </div>
          <p className="text-xs text-slate-400 mt-2 max-w-md">
            Freshly prepared meals from your favorite local restaurants, delivered hot to your
            doorstep with live order tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-400">
          <Link href="/" className="hover:text-white transition-colors">
            Restaurants
          </Link>
          <Link href="/orders" className="hover:text-white transition-colors">
            Order History
          </Link>
          <Link href="/checkout" className="hover:text-white transition-colors">
            Checkout
          </Link>
          <Link href="/login" className="hover:text-white transition-colors">
            Account
          </Link>
        </div>
      </div>
    </footer>
  );
}
