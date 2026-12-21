"use client";

import React from "react";
import { FileText, Printer, X } from "lucide-react";
import type { OrderInvoice } from "@/lib/types";
import { VegBadge } from "./VegBadge";

interface InvoiceModalProps {
  invoice: OrderInvoice | null;
  city: string;
  onClose: () => void;
}

export function InvoiceModal({ invoice, city, onClose }: InvoiceModalProps) {
  if (!invoice) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-tomato-400" />
            <div>
              <h3 className="text-sm font-extrabold">Tax Invoice</h3>
              <p className="text-[11px] text-slate-300">{invoice.invoice_number}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
            aria-label="Close invoice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-4 pb-4 border-b border-slate-100">
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-400">Billed To</p>
              <p className="font-bold text-slate-900 mt-1">{invoice.customer_name}</p>
              <p className="text-slate-600">{invoice.customer_email}</p>
              <p className="text-slate-600">{invoice.customer_phone}</p>
              <p className="text-slate-500 mt-1 leading-relaxed">{invoice.delivery_address}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-bold uppercase text-slate-400">Restaurant</p>
              <p className="font-bold text-slate-900 mt-1">{invoice.restaurant_name}</p>
              <p className="text-slate-600">
                {invoice.restaurant_locality}, {city}
              </p>
              <p className="text-slate-400 mt-2">
                Issued {new Date(invoice.issued_at).toLocaleDateString()}
              </p>
              <p className="text-slate-500 mt-0.5">Order #{invoice.order_number}</p>
            </div>
          </div>

          <div className="space-y-2 pb-3 border-b border-slate-100">
            {invoice.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-slate-700">
                <span className="flex items-center gap-2">
                  <VegBadge isVeg={item.is_veg} />
                  {item.quantity} × {item.title}
                </span>
                <span className="font-semibold text-slate-900">
                  ₹{item.price_inr * item.quantity}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-slate-600 pb-3 border-b border-slate-100">
            <div className="flex justify-between">
              <span>Item Subtotal</span>
              <span>₹{invoice.subtotal_inr}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery & Platform Fee</span>
              <span>₹{invoice.delivery_fee_inr + invoice.platform_fee_inr}</span>
            </div>
            <div className="flex justify-between">
              <span>GST (5%)</span>
              <span>₹{invoice.taxes_inr}</span>
            </div>
            {invoice.discount_inr > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Promo Discount</span>
                <span>-₹{invoice.discount_inr}</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-sm font-extrabold text-slate-900">
            <span>Total Paid ({invoice.payment_method})</span>
            <span>₹{invoice.total_inr}</span>
          </div>

          {invoice.payment_reference && (
            <p className="text-[11px] text-slate-400">
              Payment Reference: {invoice.payment_reference}
            </p>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
