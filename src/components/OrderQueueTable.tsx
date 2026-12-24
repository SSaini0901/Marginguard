import React from "react";
import { ChevronRight, Lock, RefreshCw, Search, X } from "lucide-react";
import { CodOrder, OrderStatus, PolicyConfig, RecommendedAction } from "../types";
import { formatInr } from "../lib/kpis";
import { computeCaseWeights } from "../lib/policy";

export type QueueFilter = "All" | OrderStatus;

interface OrderQueueTableProps {
  orders: CodOrder[];
  totalCount: number;
  activeFilter: QueueFilter;
  onFilterChange: (filter: QueueFilter) => void;
  counts: Record<QueueFilter, number>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedOrderId: string | null;
  onSelectOrder: (order: CodOrder) => void;
  onRetryOrder: (order: CodOrder) => void;
  evaluatingOrderId: string | null;
  killSwitchActive: boolean;
  rejectionThreshold: number;
  policy: PolicyConfig;
}

function getActionStyle(action: RecommendedAction): string {
  switch (action) {
    case "Approve COD":
      return "text-emerald-800 bg-emerald-50 border-emerald-200";
    case "₹75 UPI Nudge":
      return "text-amber-800 bg-amber-50 border-amber-200";
    case "Hold for Address Confirm":
      return "text-indigo-800 bg-indigo-50 border-indigo-200";
    case "Disable COD":
      return "text-red-800 bg-red-50 border-red-200";
  }
}

function getStatusTextStyle(status: OrderStatus): string {
  switch (status) {
    case "Needs Review":
      return "text-indigo-700 font-semibold";
    case "AI Retry":
      return "text-amber-800 font-semibold";
    case "Auto-Approved / Nudge Sent":
      return "text-emerald-700 font-semibold";
    case "Dispatched (Locked)":
      return "text-slate-700 font-semibold";
    case "Overridden":
      return "text-violet-700 font-semibold";
    case "Rejected / Cancelled":
      return "text-rose-800 font-semibold";
    case "Rolled Back":
      return "text-red-700 font-semibold";
  }
}

const FILTERS: QueueFilter[] = [
  "All",
  "Needs Review",
  "AI Retry",
  "Auto-Approved / Nudge Sent",
  "Dispatched (Locked)",
  "Overridden",
  "Rejected / Cancelled",
  "Rolled Back",
];

export const OrderQueueTable: React.FC<OrderQueueTableProps> = ({
  orders,
  totalCount,
  activeFilter,
  onFilterChange,
  counts,
  searchQuery,
  onSearchChange,
  selectedOrderId,
  onSelectOrder,
  onRetryOrder,
  evaluatingOrderId,
  killSwitchActive,
  rejectionThreshold,
  policy,
}) => {
  return (
    <section
      aria-label="COD Decision Queue"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Toolbar: Mutually Exclusive Filter Chips + Search */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Filter queue by mutually exclusive status"
        >
          {FILTERS.map((filter) => {
            const isActive = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onFilterChange(filter)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? "bg-[#0B1F44] text-white border-[#0B1F44]"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                {filter === "Dispatched (Locked)" && (
                  <Lock className={`w-3 h-3 ${isActive ? "text-slate-300" : "text-slate-400"}`} />
                )}
                <span>{filter}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    isActive ? "text-slate-300" : "text-slate-400"
                  }`}
                >
                  {counts[filter]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search Order ID or Pincode..."
            aria-label="Search orders by Order ID or Pincode"
            className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B50EC] focus:border-[#2B50EC] text-slate-900 placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Queue Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1040px]">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <th scope="col" className="px-4 py-2.5 whitespace-nowrap">Order ID</th>
              <th scope="col" className="px-4 py-2.5 whitespace-nowrap">City / Pincode</th>
              <th scope="col" className="px-4 py-2.5 text-right whitespace-nowrap">Value (₹)</th>
              <th scope="col" className="px-4 py-2.5 whitespace-nowrap">Buyer</th>
              <th scope="col" className="px-4 py-2.5 whitespace-nowrap">AI Signal Summary</th>
              <th scope="col" className="px-4 py-2.5 whitespace-nowrap">Effective Action</th>
              <th scope="col" className="px-4 py-2.5 text-right whitespace-nowrap">Confidence</th>
              <th scope="col" className="px-4 py-2.5 whitespace-nowrap">Status</th>
              <th scope="col" className="px-4 py-2.5 text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[13px]">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    No COD orders match your current filter.
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Showing 0 of {totalCount} orders. Try clearing your search query or switching to All.
                  </p>
                </td>
              </tr>
            ) : (
              orders.map((order) => {
                const isSelected = selectedOrderId === order.id;
                const isDispatched = order.fulfillmentStatus === "DISPATCHED";
                const actionShown =
                  order.status === "AI Retry"
                    ? undefined
                    : killSwitchActive && order.status !== "Rolled Back" && !isDispatched
                    ? "Approve COD"
                    : order.effectiveAction;

                return (
                  <tr
                    key={order.id}
                    onClick={() => onSelectOrder(order)}
                    className={`group cursor-pointer transition-colors ${
                      isSelected ? "bg-indigo-50/70" : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-[#0B1F44] whitespace-nowrap tabular-nums">
                      <div>{order.id}</div>
                      {order.falseDeclineSave && order.status !== "AI Retry" && (
                        <div className="text-[11px] font-sans font-medium text-emerald-700">
                          False-decline save
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="text-slate-900 font-medium">{order.city}</div>
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {order.pincode}
                        {order.cohortPaused ? " · Cohort paused" : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                      {formatInr(order.valueInr)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="text-slate-800 font-medium">{order.buyerType}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {order.buyerType === "Repeat"
                          ? `${order.pastOrders} deliv · ${order.pastRtoCount} RTO`
                          : "First order"}
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-[260px]">
                      {order.isEvaluating ? (
                        <div className="flex items-center gap-1.5 text-xs text-indigo-700">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          Evaluating via AI Evaluator...
                        </div>
                      ) : order.status === "AI Retry" ? (
                        <div>
                          <div className="text-xs font-semibold text-amber-800">
                            AI Retry Required
                          </div>
                          <div
                            className="text-[11px] text-slate-500 truncate"
                            title={order.aiErrorMessage}
                          >
                            {order.aiErrorCode || "TRANSPORT_ERROR"} · No decision applied
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="text-slate-700 truncate" title={order.signalSummary}>
                            {order.signalSummary}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate tabular-nums">
                            {typeof order.riskScore === "number" ? (
                              <>
                                <span
                                  className={`font-mono font-semibold ${
                                    order.riskScore >= rejectionThreshold
                                      ? "text-red-700"
                                      : order.whyNotAutoRejected
                                      ? "text-amber-700"
                                      : "text-slate-600"
                                  }`}
                                >
                                  AI Risk {order.riskScore}/{rejectionThreshold}
                                </span>
                                {(() => {
                                  const top = computeCaseWeights(order, policy).topFactor;
                                  return top ? (
                                    <span className="text-slate-500">
                                      {" "}· Top: {top.label} {top.pct}%
                                    </span>
                                  ) : null;
                                })()}
                                {order.whyNotAutoRejected && order.status !== "Rejected / Cancelled" && (
                                  <span className="text-amber-700"> · Why not rejected</span>
                                )}
                              </>
                            ) : (
                              `${order.skuCategory} · ${order.pincodeRtoBenchmarkPct}% pin RTO`
                            )}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {order.isEvaluating ? (
                        <span className="text-xs text-slate-400">Waiting...</span>
                      ) : actionShown ? (
                        <div className="flex flex-col items-start gap-0.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold border rounded whitespace-nowrap ${getActionStyle(
                              actionShown
                            )}`}
                          >
                            {order.status === "Rejected / Cancelled" ? "Rejected / Cancelled" : actionShown}
                          </span>
                          {killSwitchActive && !isDispatched && order.effectiveAction && order.effectiveAction !== "Approve COD" && (
                            <span className="text-[11px] text-red-700">
                              Frozen (was {order.effectiveAction})
                            </span>
                          )}
                          {!killSwitchActive && order.status === "Overridden" && order.recommendedAction && order.recommendedAction !== order.effectiveAction && (
                            <span className="text-[11px] text-slate-500">
                              Orig: {order.recommendedAction}
                            </span>
                          )}
                          {order.status === "Rejected / Cancelled" && order.rejectionReasonCode && (
                            <span className="text-[11px] font-mono text-rose-700">
                              {order.rejectionReasonCode}
                            </span>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(evaluatingOrderId)}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRetryOrder(order);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded hover:bg-amber-100 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Retry AI Check
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 whitespace-nowrap tabular-nums">
                      {order.isEvaluating || typeof order.confidencePct !== "number"
                        ? "—"
                        : `${order.confidencePct}%`}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-0.5">
                        <span className={`inline-flex items-center gap-1 text-xs ${getStatusTextStyle(order.status)}`}>
                          {isDispatched && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                          {order.isEvaluating ? "Evaluating..." : order.status}
                        </span>
                        {isDispatched ? (
                          <span
                            className="text-[10px] font-medium text-slate-500"
                            title="Locked — Order Dispatched (Override Unavailable)"
                          >
                            Override unavailable
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono text-slate-400">
                            PRE_DISPATCH
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectOrder(order);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2B50EC] bg-white border border-slate-200 rounded hover:border-[#2B50EC] hover:bg-indigo-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B50EC] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {isDispatched ? "Inspect" : "Inspect / Decide"}
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Subtle footer summary */}
      <div className="px-4 sm:px-5 py-2.5 bg-[#F8FAFC] border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          Showing <strong className="font-mono text-slate-700">{orders.length}</strong> of{" "}
          <strong className="font-mono text-slate-700">{totalCount}</strong> COD orders · High-confidence orders auto-act without manual click
        </span>
        <span>
          RTO freight assumption: ₹180–₹240 / return · Gross margin assumption: 28%
        </span>
      </div>
    </section>
  );
};
