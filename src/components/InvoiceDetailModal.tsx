import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { X, Save, Plus, Trash2, Tag, Percent, Receipt, HelpCircle } from "lucide-react";
import { ExtractedInvoice, QueueItem, LineItem } from "../types";

interface InvoiceDetailModalProps {
  item: QueueItem;
  onClose: () => void;
  onSave: (id: string, updatedData: ExtractedInvoice) => void;
}

export default function InvoiceDetailModal({
  item,
  onClose,
  onSave,
}: InvoiceDetailModalProps) {
  const [formData, setFormData] = useState<ExtractedInvoice>({
    vendorName: "",
    vendorDetails: "",
    invoiceNumber: "",
    invoiceDate: "",
    totalAmount: 0,
    taxAmount: 0,
    currency: "USD",
    marksAndCuts: "",
    lineItems: [],
    hasCircleOnArticle: false,
    hasCutOnArticle: false,
    hasShortOrExcessWritten: false,
    shortOrExcessDetails: "",
  });

  useEffect(() => {
    if (item.extractedData) {
      setFormData(JSON.parse(JSON.stringify(item.extractedData)));
    }
  }, [item]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === "totalAmount" || name === "taxAmount" ? parseFloat(value) || 0 : value,
    }));
  };

  // Line item modifications
  const handleLineItemChange = (index: number, field: keyof LineItem, value: any) => {
    const updatedLineItems = [...formData.lineItems];
    const item = updatedLineItems[index];

    if (field === "quantity" || field === "unitPrice") {
      const numVal = parseFloat(value) || 0;
      item[field] = numVal;
      // Auto recalculate total price if possible
      const q = field === "quantity" ? numVal : item.quantity || 0;
      const p = field === "unitPrice" ? numVal : item.unitPrice || 0;
      item.totalPrice = parseFloat((q * p).toFixed(2));
    } else if (field === "totalPrice") {
      item.totalPrice = parseFloat(value) || 0;
    } else {
      item[field] = value as never;
    }

    // Auto update total amount by summing line items
    const sumTotal = updatedLineItems.reduce((acc, current) => acc + current.totalPrice, 0);

    setFormData((prev) => ({
      ...prev,
      lineItems: updatedLineItems,
      totalAmount: parseFloat(sumTotal.toFixed(2)),
    }));
  };

  const addLineItem = () => {
    const newItem: LineItem = {
      description: "New Line Item",
      quantity: 1,
      unitPrice: 0,
      totalPrice: 0,
    };
    setFormData((prev) => ({
      ...prev,
      lineItems: [...prev.lineItems, newItem],
    }));
  };

  const removeLineItem = (index: number) => {
    const updatedLineItems = formData.lineItems.filter((_, i) => i !== index);
    const sumTotal = updatedLineItems.reduce((acc, current) => acc + current.totalPrice, 0);
    setFormData((prev) => ({
      ...prev,
      lineItems: updatedLineItems,
      totalAmount: parseFloat(sumTotal.toFixed(2)),
    }));
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(item.id, formData);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh]"
      >
        {/* Header */}
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <span className="text-[10px] font-mono font-semibold bg-slate-200 text-slate-700 px-2 py-0.5 rounded uppercase tracking-wider">
              Verification Interface
            </span>
            <h3 className="text-lg font-bold text-slate-900 mt-1 flex items-center gap-2">
              Reviewing: {item.fileName}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-700 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSaveSubmit} className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* Left Column: General Metadata & Visual Marks */}
          <div className="space-y-5">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Receipt className="h-3.5 w-3.5" /> Core Invoice Information
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Vendor Name</label>
                <input
                  type="text"
                  name="vendorName"
                  value={formData.vendorName}
                  onChange={handleInputChange}
                  required
                  className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-slate-400 focus:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Number</label>
                <input
                  type="text"
                  name="invoiceNumber"
                  value={formData.invoiceNumber}
                  onChange={handleInputChange}
                  required
                  className="w-full text-xs font-mono border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-slate-400 focus:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vendor Details & Address</label>
              <textarea
                name="vendorDetails"
                value={formData.vendorDetails}
                onChange={handleInputChange}
                rows={2}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-slate-400 focus:bg-slate-50"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Date</label>
                <input
                  type="text"
                  name="invoiceDate"
                  value={formData.invoiceDate}
                  onChange={handleInputChange}
                  className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-slate-400 focus:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Currency</label>
                <input
                  type="text"
                  name="currency"
                  value={formData.currency}
                  onChange={handleInputChange}
                  className="w-full text-xs font-bold border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-slate-400 focus:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Tax Amount</label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-400 text-xs font-semibold">{formData.currency}</span>
                  <input
                    type="number"
                    step="any"
                    name="taxAmount"
                    value={formData.taxAmount}
                    onChange={handleInputChange}
                    className="w-full text-xs border border-slate-200 rounded-lg pl-10 pr-3 py-2 focus:outline-none focus:border-slate-400 focus:bg-slate-50"
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 mb-3">
                <Tag className="h-3.5 w-3.5" /> Specific Marks & Cuts (AI Visual Audit)
              </h4>
              <p className="text-[11px] text-slate-400 mb-2 leading-relaxed">
                This field contains specific cross marks, ink circles, physical cut marks, trim/crop lines, or handwritten short/excess notations. Stamps and signatures are explicitly ignored.
              </p>
              <textarea
                name="marksAndCuts"
                value={formData.marksAndCuts}
                onChange={handleInputChange}
                rows={4}
                required
                className="w-full text-xs border border-slate-200 rounded-xl p-3 focus:outline-none focus:border-slate-400 bg-slate-50/50 focus:bg-slate-50 font-medium text-slate-700 leading-relaxed mb-4"
                placeholder="Describe detected cross marks, circles, cuts, or short/excess notations..."
              />

              {/* Specific Partition Criteria checklist */}
              <div className="bg-slate-100/60 p-4 border border-slate-200 rounded-xl space-y-3.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Partition Criteria Checklist</span>
                
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.hasCircleOnArticle}
                    onChange={(e) => setFormData(prev => ({ ...prev, hasCircleOnArticle: e.target.checked }))}
                    className="mt-0.5 rounded border-slate-300 text-slate-800 focus:ring-slate-500 h-4 w-4"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-700 block">Circles on Article Name</span>
                    <span className="text-[10px] text-slate-400 block leading-normal">Ink circles, loop indicators, or highlight bubbles drawn on/around the item name.</span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.hasCutOnArticle}
                    onChange={(e) => setFormData(prev => ({ ...prev, hasCutOnArticle: e.target.checked }))}
                    className="mt-0.5 rounded border-slate-300 text-slate-800 focus:ring-slate-500 h-4 w-4"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-700 block">Cut on Article Name</span>
                    <span className="text-[10px] text-slate-400 block leading-normal">Cutter slashes, trim marks, or physical page crops intersecting item names.</span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.hasShortOrExcessWritten}
                    onChange={(e) => setFormData(prev => ({ ...prev, hasShortOrExcessWritten: e.target.checked }))}
                    className="mt-0.5 rounded border-slate-300 text-slate-800 focus:ring-slate-500 h-4 w-4"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-700 block">Short / Excess written anywhere</span>
                    <span className="text-[10px] text-slate-400 block leading-normal">Pen/marker annotations representing surplus or missing pieces/items.</span>
                  </div>
                </label>

                {formData.hasShortOrExcessWritten && (
                  <div className="pt-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Specify Short/Excess details</label>
                    <input
                      type="text"
                      name="shortOrExcessDetails"
                      value={formData.shortOrExcessDetails || ""}
                      onChange={handleInputChange}
                      placeholder="e.g. Frozen Peas: Short 5 Boxes written at bottom"
                      className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-slate-400 bg-white"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Line Items table & Totals */}
          <div className="space-y-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Percent className="h-3.5 w-3.5" /> Itemized Billing Details
                </h4>
                <button
                  type="button"
                  onClick={addLineItem}
                  className="px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-250 rounded-lg transition-colors flex items-center gap-1"
                >
                  <Plus className="h-3 w-3" /> Add Item
                </button>
              </div>

              {/* Line Items Table wrapper */}
              <div className="border border-slate-150 rounded-xl overflow-hidden max-h-[300px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-150 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50">
                      <th className="py-2 px-3">Description</th>
                      <th className="py-2 px-2 text-center w-14">Qty</th>
                      <th className="py-2 px-2 text-right w-24">Unit Price</th>
                      <th className="py-2 px-2 text-right w-24">Total</th>
                      <th className="py-2 px-3 text-center w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {formData.lineItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-4 text-center text-slate-400 italic">
                          No itemized products/services listed. Click 'Add Item' above to add billing records.
                        </td>
                      </tr>
                    ) : (
                      formData.lineItems.map((line, index) => (
                        <tr key={index} className="hover:bg-slate-50/50">
                          <td className="p-2">
                            <input
                              type="text"
                              value={line.description}
                              onChange={(e) => handleLineItemChange(index, "description", e.target.value)}
                              required
                              className="w-full border-b border-transparent hover:border-slate-200 focus:border-slate-400 focus:outline-none bg-transparent py-0.5"
                            />
                          </td>
                          <td className="p-2 text-center">
                            <input
                              type="number"
                              value={line.quantity || ""}
                              onChange={(e) => handleLineItemChange(index, "quantity", e.target.value)}
                              className="w-full text-center border-b border-transparent hover:border-slate-200 focus:border-slate-400 focus:outline-none bg-transparent py-0.5"
                            />
                          </td>
                          <td className="p-2 text-right">
                            <input
                              type="number"
                              step="any"
                              value={line.unitPrice || ""}
                              onChange={(e) => handleLineItemChange(index, "unitPrice", e.target.value)}
                              className="w-full text-right border-b border-transparent hover:border-slate-200 focus:border-slate-400 focus:outline-none bg-transparent py-0.5"
                            />
                          </td>
                          <td className="p-2 text-right">
                            <input
                              type="number"
                              step="any"
                              value={line.totalPrice}
                              onChange={(e) => handleLineItemChange(index, "totalPrice", e.target.value)}
                              required
                              className="w-full text-right border-b border-transparent hover:border-slate-200 focus:border-slate-400 focus:outline-none bg-transparent py-0.5 font-bold text-slate-700"
                            />
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeLineItem(index)}
                              className="p-1 text-red-400 hover:text-red-600 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Total summary Box */}
            <div className="bg-slate-50 border border-slate-150 rounded-xl p-4 mt-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
                <span>Summed Line Totals:</span>
                <span>
                  {formData.currency} {formData.lineItems.reduce((sum, item) => sum + (item.totalPrice || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex items-center justify-between text-base font-bold text-slate-800 border-t border-slate-200 pt-3">
                <span className="flex items-center gap-1.5">
                  Invoice Grand Total:
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 text-xs font-medium">{formData.currency}</span>
                  <input
                    type="number"
                    step="any"
                    name="totalAmount"
                    value={formData.totalAmount}
                    onChange={handleInputChange}
                    required
                    className="w-28 text-right text-base font-bold text-slate-800 bg-transparent border-b border-slate-300 focus:border-slate-500 focus:outline-none py-0.5"
                  />
                </div>
              </div>
            </div>
          </div>

        </form>

        {/* Footer */}
        <div className="p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="text-xs text-slate-400 flex items-center gap-1">
            <HelpCircle className="h-3.5 w-3.5" /> Changes saved here update the final downloaded Excel report instantly.
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-250 rounded-xl hover:bg-slate-50 transition-all"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveSubmit}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded-xl shadow-sm transition-all flex items-center gap-1.5"
            >
              <Save className="h-3.5 w-3.5" />
              Save Verification Details
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
