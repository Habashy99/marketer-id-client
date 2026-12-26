import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../components/header.jsx";
import { ArrowRight, RefreshCw, Search, X } from "lucide-react";
import { sendHttpReq } from "../../lib/httpHandler.jsx";

const SECTIONS = [
  {
    id: "poultry",
    title: "الدواجن",
    subtitle: "إدارة ومتابعة أسعار الدواجن",
    icon: "🐔",
    color: "green",
    status: "available",
  },
  {
    id: "eggs",
    title: "البيض",
    subtitle: "إدارة ومتابعة أسعار البيض",
    icon: "🥚",
    color: "amber",
    status: "available",
  },
  {
    id: "fish",
    title: "السمك",
    subtitle: "إدارة ومتابعة أسعار الأسماك",
    icon: "🐟",
    color: "blue",
    status: "available",
  },
];

const ACTIVITIES = [
  {
    title: "البورصة اليومية",
    description: "متابعة وتسجيل أسعار السوق",
    icon: "📊",
    path: "/pricing/exchange",
  },
  {
    title: "معاملات الموردين",
    description: "إدارة معاملات الموردين والفروع",
    icon: "🚚",
    path: "/pricing/suppliers",
  },
  {
    title: "تكلفة المصنعات",
    description: "متابعة تكاليف المنتجات المصنعة",
    icon: "🏭",
    path: "/pricing/manufacturing",
  },
  {
    title: "التسعير وهوامش الربح",
    description: "متابعة أسعار البيع والأرباح",
    icon: "💰",
    path: "/pricing/selling-prices",
  },
];

const today = () => {
  const date = new Date();

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const number = (value, digits = 0) => {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    !Number.isFinite(Number(value))
  ) {
    return "—";
  }

  return Number(value).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
};

const money = (value) => {
  const formatted = number(value, 2);

  return formatted === "—" ? formatted : `${formatted} ج.م`;
};

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? String(value).slice(0, 10)
    : date.toLocaleDateString("ar-EG");
};

const getFishTypeLabel = (value) => {
  const type = String(value ?? "")
    .trim()
    .toLowerCase();

  if (type === "whole") return "سمك كامل";
  if (type === "normal") return "سمك عادي";

  return value || "غير محدد";
};

const getEggTypeLabel = (value) => {
  const type = String(value ?? "")
    .trim()
    .toLowerCase();

  const labels = {
    white: "أبيض",
    red: "أحمر",
    baladi: "بلدي",
  };

  return labels[type] || value || "غير محدد";
};

async function requestData(url) {
  const response = await sendHttpReq(url, "GET");

  if (response && typeof response.json === "function") {
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data?.message || "تعذر تحميل بيانات لوحة التحكم.");
    }

    return data;
  }

  if (response?.success === false || response?.ok === false) {
    throw new Error(
      response.message || response.error || "تعذر تحميل بيانات لوحة التحكم.",
    );
  }

  return response ?? {};
}

/* -------------------------------------------------------------------------- */
/* Statistics Card                                                            */
/* -------------------------------------------------------------------------- */

function StatCard({ item }) {
  const colors = {
    blue: "bg-blue-50 text-blue-600",
    purple: "bg-purple-50 text-purple-600",
    orange: "bg-orange-50 text-orange-600",
    green: "bg-green-50 text-green-600",
    amber: "bg-amber-50 text-amber-600",
  };

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
      <div className="flex items-center justify-between">
        <div
          className={`flex h-12 w-12 items-center justify-center rounded-xl text-2xl ${colors[item.color]}`}
        >
          {item.icon}
        </div>

        <span className="text-xs text-gray-400">بيانات فعلية</span>
      </div>

      <p className="mt-5 text-sm text-gray-500">{item.title}</p>

      <h3 className="mt-1 text-3xl font-bold text-gray-800" dir="ltr">
        {item.value}
      </h3>

      <p className="mt-2 text-xs text-gray-400">{item.description}</p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Pricing Section Card                                                       */
/* -------------------------------------------------------------------------- */

function SectionCard({ section, active, onClick }) {
  const styles = {
    poultry: {
      border: "border-green-500",
      background: "bg-green-50",
      icon: "bg-green-100",
      text: "text-green-700",
    },
    eggs: {
      border: "border-amber-400",
      background: "bg-amber-50",
      icon: "bg-amber-100",
      text: "text-amber-700",
    },
    fish: {
      border: "border-blue-400",
      background: "bg-blue-50",
      icon: "bg-blue-100",
      text: "text-blue-700",
    },
  };

  const style = styles[section.id];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-2xl border-2 p-5 text-right transition duration-200 hover:-translate-y-1 hover:shadow-lg ${
        active
          ? `${style.border} ${style.background} shadow-sm`
          : "border-gray-100 bg-white hover:border-gray-200"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-14 w-14 items-center justify-center rounded-2xl text-3xl ${style.icon}`}
        >
          {section.icon}
        </div>

        {section.status === "available" ? (
          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
            متاح
          </span>
        ) : (
          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-500">
            قريبًا
          </span>
        )}
      </div>

      <h3 className="mt-5 text-xl font-bold text-gray-800">{section.title}</h3>

      <p className="mt-2 text-sm text-gray-500">{section.subtitle}</p>

      <div
        className={`mt-5 flex items-center justify-between text-sm font-semibold ${style.text}`}
      >
        <span>
          {section.status === "available" ? "عرض لوحة التحكم" : "قيد التجهيز"}
        </span>

        <span>←</span>
      </div>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Exchange Chart                                                             */
/* -------------------------------------------------------------------------- */

function ExchangeChart({ data, loading }) {
  const maxValue = Math.max(
    1,
    ...data.flatMap((item) => [
      Number(item.whitePrice) || 0,
      Number(item.baladiPrice) || 0,
    ]),
  );

  return (
    <div className="mt-6">
      <div className="mb-6 flex flex-wrap items-center justify-center gap-6">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-green-500" />

          <span className="text-sm font-semibold text-gray-600">
            الفراخ البيضاء
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-orange-500" />

          <span className="text-sm font-semibold text-gray-600">
            الفراخ البلدي
          </span>
        </div>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center text-sm text-gray-400">
          جاري تحميل حركة البورصة...
        </div>
      ) : data.length === 0 ? (
        <div className="flex h-64 items-center justify-center text-sm text-gray-400">
          لا توجد سجلات بورصة خلال الفترة المحددة.
        </div>
      ) : (
        <div className="flex h-64 items-end justify-between gap-2 border-b border-gray-100 px-2 sm:gap-4">
          {data.map((item, index) => {
            const white = Number(item.whitePrice) || 0;
            const baladi = Number(item.baladiPrice) || 0;
            const label = formatDate(item.exchangeDate);

            return (
              <div
                key={item.exchangeId ?? `${label}-${index}`}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              >
                <div className="mb-2 flex flex-col items-center gap-1">
                  <span className="text-[10px] font-bold text-orange-600 sm:text-xs">
                    {number(baladi)}
                  </span>

                  <span className="text-[10px] font-bold text-green-600 sm:text-xs">
                    {number(white)}
                  </span>
                </div>

                <div className="flex h-[75%] w-full items-end justify-center gap-1">
                  <div
                    className="w-1/2 max-w-8 rounded-t-md bg-green-500 transition-all"
                    style={{
                      height: `${
                        white > 0 ? Math.max(2, (white / maxValue) * 100) : 0
                      }%`,
                    }}
                    title={`الفراخ البيضاء: ${money(white)}`}
                  />

                  <div
                    className="w-1/2 max-w-8 rounded-t-md bg-orange-500 transition-all"
                    style={{
                      height: `${
                        baladi > 0 ? Math.max(2, (baladi / maxValue) * 100) : 0
                      }%`,
                    }}
                    title={`الفراخ البلدي: ${money(baladi)}`}
                  />
                </div>

                <span className="mt-3 max-w-full truncate whitespace-nowrap text-[9px] text-gray-500 sm:text-xs">
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-4 text-center text-xs text-gray-400">
        أسعار البورصة المسجلة بالجنيه المصري لكل كيلو
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Poultry Dashboard Content                                                  */
/* -------------------------------------------------------------------------- */

function PoultryProductsPanel({ date, navigate }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [costStatus, setCostStatus] = useState("all");
  const [marginStatus, setMarginStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);

  useEffect(() => {
    const timer = setTimeout(
      async () => {
        setLoading(true);
        setError("");
        try {
          const params = new URLSearchParams({
            date: date || today(),
            page: String(page),
            pageSize: "25",
            search,
            category,
            costStatus,
            marginStatus,
          });
          const result = await requestData(
            `pricing-dashboard/products?${params.toString()}`,
          );
          if (!result?.success)
            throw new Error(result?.message || "تعذر تحميل الأصناف.");
          setData(result);
        } catch (requestError) {
          setError(requestError.message || "تعذر تحميل بيانات الأصناف.");
        } finally {
          setLoading(false);
        }
      },
      search ? 350 : 0,
    );
    return () => clearTimeout(timer);
  }, [date, page, search, category, costStatus, marginStatus]);

  const statistics = data?.statistics ?? {};
  const products = data?.products ?? [];
  const pagination = data?.pagination ?? {};

  const resetPage = (setter, value) => {
    setter(value);
    setPage(1);
  };

  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
      <div className="border-b border-gray-100 p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h3 className="font-bold text-gray-800">
              تفاصيل تكاليف وهوامش ربح الأصناف
            </h3>
            <p className="mt-1 text-xs text-gray-400">
              بيانات الأصناف النشطة مع بحث وتصفية وترقيم صفحات من السيرفر
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/pricing/selling-prices")}
            className="text-sm font-semibold text-green-700 hover:text-green-800"
          >
            إدارة أسعار البيع والهوامش ←
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            [
              "إجمالي الأصناف",
              statistics.totalProducts,
              "bg-gray-50 text-gray-800",
            ],
            [
              "لها تكلفة",
              statistics.productsWithCost,
              "bg-green-50 text-green-700",
            ],
            [
              "بدون تكلفة",
              statistics.productsMissingCost,
              "bg-amber-50 text-amber-700",
            ],
            [
              "متوسط هامش الربح",
              statistics.averageProfitMargin == null
                ? "—"
                : `${number(statistics.averageProfitMargin, 2)}%`,
              "bg-blue-50 text-blue-700",
            ],
          ].map(([label, value, color]) => (
            <div key={label} className={`rounded-xl p-4 ${color}`}>
              <p className="text-xs opacity-80">{label}</p>
              <p className="mt-2 text-xl font-bold">
                {typeof value === "number" ? number(value) : (value ?? "—")}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-gray-100 px-4 py-3">
            <p className="text-xs text-gray-500">لها هامش ربح</p>
            <p className="mt-1 font-bold text-green-700">
              {number(statistics.productsWithMargin)}
            </p>
          </div>
          <div className="rounded-xl border border-gray-100 px-4 py-3">
            <p className="text-xs text-gray-500">بدون هامش ربح</p>
            <p className="mt-1 font-bold text-amber-700">
              {number(statistics.productsMissingMargin)}
            </p>
          </div>
          <div className="rounded-xl border border-gray-100 px-4 py-3 lg:col-span-2">
            <p className="text-xs text-gray-500">تاريخ احتساب البيانات</p>
            <p className="mt-1 font-semibold text-gray-700">
              {formatDate(data?.date || date)}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative">
            <Search
              size={17}
              className="absolute right-3 top-3.5 text-gray-400"
            />
            <input
              value={search}
              onChange={(event) => resetPage(setSearch, event.target.value)}
              placeholder="بحث بالاسم أو الكود أو الباركود..."
              className="w-full rounded-xl border border-gray-200 py-3 pr-10 pl-3 text-sm outline-none focus:border-green-500"
            />
          </div>
          <select
            value={category}
            onChange={(event) => resetPage(setCategory, event.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm outline-none focus:border-green-500"
          >
            <option value="ALL">كل التصنيفات</option>
            <option value="POULTRY">الدواجن</option>
            <option value="MANUFACTURED">المصنعات</option>
            <option value="PACKED">المعبأ</option>
          </select>
          <select
            value={costStatus}
            onChange={(event) => resetPage(setCostStatus, event.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm outline-none focus:border-green-500"
          >
            <option value="all">كل حالات التكلفة</option>
            <option value="withCost">لها تكلفة</option>
            <option value="missingCost">بدون تكلفة</option>
          </select>
          <select
            value={marginStatus}
            onChange={(event) => resetPage(setMarginStatus, event.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm outline-none focus:border-green-500"
          >
            <option value="all">كل حالات الهامش</option>
            <option value="withMargin">لها هامش</option>
            <option value="missingMargin">بدون هامش</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {loading && !data ? (
        <div className="p-12 text-center text-sm text-gray-400">
          جاري تحميل الأصناف...
        </div>
      ) : products.length === 0 ? (
        <div className="p-12 text-center text-sm text-gray-400">
          {loading
            ? "جاري تحديث النتائج..."
            : "لا توجد أصناف مطابقة لخيارات البحث."}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-220 text-right text-sm">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="px-4 py-4">الصنف</th>
                <th className="px-4 py-4">التصنيف</th>
                <th className="px-4 py-4">التكلفة الحالية</th>
                <th className="px-4 py-4">إجمالي تكلفة التصنيع</th>
                <th className="px-4 py-4">سعر البيع الاسترشادي</th>
                <th className="px-4 py-4">متوسط الهامش</th>
                <th className="px-4 py-4">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {products.map((product) => {
                const review =
                  product.needsCostReview || product.needsMarginReview;
                return (
                  <tr
                    key={product.productId}
                    onClick={() => setSelectedProduct(product)}
                    className="cursor-pointer transition hover:bg-green-50/60"
                  >
                    <td className="px-4 py-4">
                      <p className="font-semibold text-gray-800">
                        {product.productName || "—"}
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        {product.productCode ||
                          product.barcode ||
                          product.itemean ||
                          "—"}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-gray-600">
                      {product.productCategory || "—"}
                    </td>
                    <td className="px-4 py-4 text-gray-700">
                      {money(product.currentCost)}
                    </td>
                    <td className="px-4 py-4 text-gray-700">
                      {money(product.manufacturingTotalCost)}
                    </td>
                    <td className="px-4 py-4 text-gray-700">
                      {money(product.indicativeSellingPrice)}
                    </td>
                    <td className="px-4 py-4 font-bold text-green-700">
                      {product.averageMargin == null
                        ? "—"
                        : `${number(product.averageMargin, 2)}%`}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${review ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}
                      >
                        {review ? "يحتاج مراجعة" : "جيد"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-col justify-between gap-3 border-t border-gray-100 p-4 sm:flex-row sm:items-center">
        <p className="text-xs text-gray-500">
          عرض{" "}
          {products.length ? (page - 1) * (pagination.pageSize || 25) + 1 : 0}–
          {(page - 1) * (pagination.pageSize || 25) + products.length} من{" "}
          {number(pagination.total)}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!pagination.hasPreviousPage || loading}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm disabled:opacity-40"
          >
            السابق
          </button>
          <span className="px-2 text-sm text-gray-600">
            صفحة {number(pagination.page || page)} من{" "}
            {number(pagination.totalPages || 0)}
          </span>
          <button
            type="button"
            disabled={!pagination.hasNextPage || loading}
            onClick={() => setPage((value) => value + 1)}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm disabled:opacity-40"
          >
            التالي
          </button>
        </div>
      </div>

      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            dir="rtl"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-100 p-5">
              <div>
                <h3 className="text-lg font-bold text-gray-800">
                  تفاصيل الصنف
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  {selectedProduct.productName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
              {[
                ["كود الصنف", selectedProduct.productCode],
                ["رقم الكارتة", selectedProduct.itemean],
                ["الباركود", selectedProduct.barcode],
                ["التصنيف", selectedProduct.productCategory],
                ["وحدة القياس", selectedProduct.baseUnit],
                ["التكلفة الحالية", money(selectedProduct.currentCost)],
                [
                  "إجمالي تكلفة التصنيع",
                  money(selectedProduct.manufacturingTotalCost),
                ],
                [
                  "تاريخ سريان التكلفة",
                  formatDate(selectedProduct.costEffectiveDate),
                ],
                [
                  "سعر البيع الاسترشادي",
                  money(selectedProduct.indicativeSellingPrice),
                ],
                [
                  "متوسط هامش الربح",
                  selectedProduct.averageMargin == null
                    ? "—"
                    : `${number(selectedProduct.averageMargin, 2)}%`,
                ],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">{label}</p>
                  <p className="mt-2 wrap-break-word font-semibold text-gray-800">
                    {value ?? "—"}
                  </p>
                </div>
              ))}
            </div>
            <div className="px-5 pb-5">
              <h4 className="mb-3 font-bold text-gray-800">
                هوامش الربح حسب فئة البيع
              </h4>
              {selectedProduct.categoryMargins?.length ? (
                <div className="overflow-x-auto rounded-xl border border-gray-100">
                  <table className="w-full text-right text-sm">
                    <thead className="bg-gray-50 text-gray-500">
                      <tr>
                        <th className="px-4 py-3">الفئة</th>
                        <th className="px-4 py-3">الهامش</th>
                        <th className="px-4 py-3">بداية السريان</th>
                        <th className="px-4 py-3">نهاية السريان</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {selectedProduct.categoryMargins.map((margin, index) => (
                        <tr key={`${margin.sellingCategory}-${index}`}>
                          <td className="px-4 py-3 font-semibold">
                            {margin.sellingCategory}
                          </td>
                          <td className="px-4 py-3 font-bold text-green-700">
                            {number(margin.marginPercentage, 2)}%
                          </td>
                          <td className="px-4 py-3">
                            {formatDate(margin.startDate)}
                          </td>
                          <td className="px-4 py-3">
                            {formatDate(margin.endDate)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-xl bg-gray-50 p-6 text-center text-sm text-gray-400">
                  لا توجد هوامش ربح سارية لهذا الصنف.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function PoultryDashboardContent({
  navigate,
  period,
  setPeriod,
  dashboard,
  loading,
  error,
  onRetry,
}) {
  const statistics = dashboard?.statistics ?? {};

  const stats = [
    {
      title: "عدد الأصناف",
      value: number(statistics.activeProducts),
      description: "صنف نشط في نظام التكلفة",
      icon: "📦",
      color: "blue",
    },
    {
      title: "عدد الموردين",
      value: number(statistics.activeSuppliers),
      description: "مورد مرتبط بأصناف التكلفة",
      icon: "🚚",
      color: "purple",
    },
    {
      title: "عدد الفروع",
      value: number(statistics.branches),
      description: "فرع مسجل بالنظام",
      icon: "🏢",
      color: "orange",
    },
    {
      title: "متوسط هامش الربح",
      value:
        statistics.averageProfitMargin == null
          ? "—"
          : `${number(statistics.averageProfitMargin, 2)}%`,
      description: "متوسط الهوامش المسجلة للأصناف",
      icon: "📈",
      color: "green",
    },
  ];

  const products = dashboard?.products ?? [];
  const alerts = dashboard?.alerts ?? [];
  const visibleProducts = products.slice(0, 10);

  return (
    <section className="mt-9">
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl">🐔</span>

            <h2 className="text-xl font-bold text-gray-800">
              لوحة تحكم الدواجن
            </h2>
          </div>

          <p className="mt-2 text-sm text-gray-500">
            متابعة أسعار السوق والتكاليف وهوامش الربح
          </p>
        </div>

        <select
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
          className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-green-500"
        >
          <option value="week">آخر 7 أيام</option>
          <option value="month">الشهر الحالي</option>
          <option value="year">آخر 12 شهرًا</option>
        </select>
      </div>

      {error && (
        <div className="mb-5 flex flex-col justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center">
          <span>{error}</span>

          <button
            type="button"
            onClick={onRetry}
            className="font-semibold underline"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => (
          <StatCard key={item.title} item={item} />
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-gray-800">حركة أسعار البورصة</h3>

              <p className="mt-1 text-xs text-gray-400">
                السجلات الفعلية خلال الفترة المحددة
              </p>
            </div>

            <span className="rounded-lg bg-green-50 px-3 py-2 text-xs font-semibold text-green-700">
              {number(dashboard?.exchangeTrend?.length ?? 0)} سجل
            </span>
          </div>

          <ExchangeChart
            data={dashboard?.exchangeTrend ?? []}
            loading={loading}
          />
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h3 className="font-bold text-gray-800">الشاشات الرئيسية</h3>

          <p className="mt-1 text-xs text-gray-400">
            انتقال سريع إلى أنظمة إدارة التسعير
          </p>

          <div className="mt-6 space-y-5">
            {ACTIVITIES.map((activity) => (
              <button
                key={activity.path}
                type="button"
                onClick={() => navigate(activity.path)}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-right transition hover:bg-gray-50"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-xl">
                  {activity.icon}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-800">
                    {activity.title}
                  </p>

                  <p className="mt-1 text-xs text-gray-400">
                    {activity.description}
                  </p>
                </div>

                <span className="text-gray-400">←</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <PoultryProductsPanel date={dashboard?.date} navigate={navigate} />

      <div className="mt-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <h3 className="font-bold text-gray-800">ملخص إدارة السمك</h3>

        <p className="mt-1 text-xs text-gray-400">
          مؤشرات مستقلة من نظام تكاليف وهوامش السمك
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-xs text-gray-500">أنواع السمك</p>

            <p className="mt-2 text-xl font-bold">
              {number(dashboard?.fish?.fishTypeCount)}
            </p>
          </div>

          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-xs text-gray-500">مجموعات الباركود</p>

            <p className="mt-2 text-xl font-bold">
              {number(dashboard?.fish?.barcodeGroupCount)}
            </p>
          </div>

          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-xs text-gray-500">بطاقات لها تكلفة</p>

            <p className="mt-2 text-xl font-bold">
              {number(dashboard?.fish?.costedBarcodeCount)}
            </p>
          </div>

          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-xs text-gray-500">متوسط هامش السمك</p>

            <p className="mt-2 text-xl font-bold">
              {dashboard?.fish?.averageMargin == null
                ? "—"
                : `${number(dashboard.fish.averageMargin, 2)}%`}
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs text-gray-400">
          دفعات التكلفة خلال الفترة:{" "}
          {number(dashboard?.fish?.costActivity?.batchCount)} — آخر تحديث:{" "}
          {formatDate(dashboard?.fish?.costActivity?.latestBatchAt)}
        </p>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Eggs Dashboard Content                                                     */
/* -------------------------------------------------------------------------- */

function EggsDashboardContent({
  dashboard,
  period,
  setPeriod,
  loading,
  error,
  onRetry,
  navigate,
}) {
  const eggs = dashboard?.eggs ?? {};

  const latestPrices = Array.isArray(eggs.latestPrices)
    ? eggs.latestPrices
    : [];

  const periodPrices = Array.isArray(eggs.periodPrices)
    ? eggs.periodPrices
    : [];

  const basicProducts = Array.isArray(eggs.basicProducts)
    ? eggs.basicProducts
    : [];

  const manufacturedProducts = Array.isArray(eggs.manufacturedProducts)
    ? eggs.manufacturedProducts
    : [];

  const [search, setSearch] = useState("");
  const [eggTypeFilter, setEggTypeFilter] = useState("all");
  const [exchangeFilter, setExchangeFilter] = useState("all");

  const filteredLatestPrices = useMemo(() => {
    const searchValue = search.trim().toLowerCase();

    return latestPrices.filter((item) => {
      const eggType = String(item.eggType ?? "").toLowerCase();
      const exchangeName = String(
        item.exchangeName ?? "",
      ).toLowerCase();
      const eggLabel = String(item.eggTypeLabel ?? "").toLowerCase();

      const matchesSearch =
        !searchValue ||
        eggType.includes(searchValue) ||
        exchangeName.includes(searchValue) ||
        eggLabel.includes(searchValue);

      const matchesEggType =
        eggTypeFilter === "all" || eggType === eggTypeFilter;

      const matchesExchange =
        exchangeFilter === "all" ||
        String(item.exchangeTypeId) === exchangeFilter;

      return matchesSearch && matchesEggType && matchesExchange;
    });
  }, [latestPrices, search, eggTypeFilter, exchangeFilter]);

  const exchangeOptions = useMemo(() => {
    const unique = new Map();

    latestPrices.forEach((item) => {
      const id = item.exchangeTypeId;

      if (id !== null && id !== undefined) {
        unique.set(String(id), item.exchangeName || `بورصة ${id}`);
      }
    });

    return Array.from(unique.entries()).map(([id, name]) => ({
      id,
      name,
    }));
  }, [latestPrices]);

  const stats = [
    {
      title: "أصناف البيض النشطة",
      value: number(eggs.activeProducts),
      description: "أصناف مصنفة ضمن قسم البيض",
      icon: "📦",
      color: "blue",
    },
    {
      title: "أنواع البورصة النشطة",
      value: number(eggs.activeExchangeTypes),
      description: "أنواع بورصة مفعلة",
      icon: "📊",
      color: "purple",
    },
    {
      title: "إسنادات أنواع البيض",
      value: number(eggs.activeAssignments),
      description: "إجمالي الإسنادات المسجلة",
      icon: "🔗",
      color: "orange",
    },
    {
      title: "إجمالي سجلات البورصة",
      value: number(eggs.totalExchangeRecords),
      description: "السجلات حتى تاريخ لوحة التحكم",
      icon: "📈",
      color: "green",
    },
  ];

  return (
    <section className="mt-9">
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl">🥚</span>

            <h2 className="text-xl font-bold text-gray-800">
              لوحة تحكم إدارة البيض
            </h2>
          </div>

          <p className="mt-2 text-sm text-gray-500">
            متابعة أصناف البيض وأنواع البورصة والأسعار المسجلة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-amber-500"
          >
            <option value="week">آخر 7 أيام</option>
            <option value="month">الشهر الحالي</option>
            <option value="year">آخر 12 شهرًا</option>
          </select>

          <button
            type="button"
            onClick={() => navigate("/pricing/exchange")}
            className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-700 transition hover:bg-amber-100"
          >
            إدارة البورصة ←
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 flex flex-col justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center">
          <span>{error}</span>

          <button
            type="button"
            onClick={onRetry}
            className="font-semibold underline"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => (
          <StatCard key={item.title} item={item} />
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5">
          <p className="text-sm text-amber-700">سجلات البورصة خلال الفترة</p>

          <p className="mt-2 text-2xl font-bold text-amber-900">
            {number(eggs.exchangeRecordsInPeriod)}
          </p>

          <p className="mt-1 text-xs text-amber-700">
            حسب الفترة المحددة في أعلى اللوحة
          </p>
        </div>

        <div className="rounded-2xl border border-green-100 bg-green-50 p-5">
          <p className="text-sm text-green-700">آخر تاريخ تسجيل</p>

          <p className="mt-2 text-xl font-bold text-green-900">
            {formatDate(eggs.latestExchangeDate)}
          </p>

          <p className="mt-1 text-xs text-green-700">
            آخر تاريخ مسجل في تاريخ البيانات المحدد
          </p>
        </div>

        <div className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
          <p className="text-sm text-blue-700">عدد الأسعار الأحدث</p>

          <p className="mt-2 text-2xl font-bold text-blue-900">
            {number(latestPrices.length)}
          </p>

          <p className="mt-1 text-xs text-blue-700">
            أحدث سعر لكل نوع بيض ونوع بورصة
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 p-5">
            <div>
              <h3 className="font-bold text-gray-800">المنتجات الأساسية للبيض</h3>
              <p className="mt-1 text-xs text-gray-400">
                الأصناف النشطة المصنفة EGG في CostProducts
              </p>
            </div>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-bold text-amber-700">
              {basicProducts.length}
            </span>
          </div>
          {basicProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-400">
              لا توجد منتجات أساسية نشطة للبيض.
            </div>
          ) : (
            <div className="max-h-105 overflow-auto">
              <table className="w-full min-w-140 text-right text-sm">
                <thead className="sticky top-0 bg-gray-50 text-gray-500">
                  <tr>
                    <th className="px-4 py-3">الصنف</th>
                    <th className="px-4 py-3">الباركود</th>
                    <th className="px-4 py-3">Itemean</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {basicProducts.map((product) => (
                    <tr key={product.id} className="hover:bg-amber-50/40">
                      <td className="px-4 py-3 font-semibold text-gray-800">{product.name || "—"}</td>
                      <td className="px-4 py-3 text-gray-600">{product.barcode || "—"}</td>
                      <td className="px-4 py-3 text-gray-600">{product.itemean || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 p-5">
            <div>
              <h3 className="font-bold text-gray-800">المنتجات المصنعة المرتبطة بالبيض</h3>
              <p className="mt-1 text-xs text-gray-400">
                منتجات EGG_MANUFACTURED التي تحتوي وصفتها النشطة على مكوّن من EGG
              </p>
            </div>
            <span className="rounded-full bg-green-50 px-3 py-1 text-sm font-bold text-green-700">
              {manufacturedProducts.length}
            </span>
          </div>
          {manufacturedProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-400">
              لا توجد منتجات مصنعة مرتبطة بمنتجات البيض الأساسية.
            </div>
          ) : (
            <div className="max-h-105 overflow-auto">
              <table className="w-full min-w-160 text-right text-sm">
                <thead className="sticky top-0 bg-gray-50 text-gray-500">
                  <tr>
                    <th className="px-4 py-3">المنتج المصنع</th>
                    <th className="px-4 py-3">الباركود</th>
                    <th className="px-4 py-3">الإنتاج</th>
                    <th className="px-4 py-3">تكلفة الوحدة</th>
                    <th className="px-4 py-3">مكونات البيض</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {manufacturedProducts.map((product) => (
                    <tr key={product.id} className="align-top hover:bg-green-50/40">
                      <td className="px-4 py-3 font-semibold text-gray-800">{product.name || "—"}</td>
                      <td className="px-4 py-3 text-gray-600">{product.barcode || "—"}</td>
                      <td className="px-4 py-3 text-gray-600">{number(product.outputQuantity)}</td>
                      <td className="px-4 py-3 font-bold text-green-700">
                        {product.unitCost == null ? "—" : money(product.unitCost)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          {(Array.isArray(product.ingredients) ? product.ingredients : []).map((ingredient) => (
                            <div key={ingredient.id} className="text-xs text-gray-600">
                              {ingredient.productName || "بيض"} — {number(ingredient.eggsUsed)} بيضة
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="border-b border-gray-100 p-5">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div>
              <h3 className="font-bold text-gray-800">
                أحدث أسعار البيض المسجلة
              </h3>

              <p className="mt-1 text-xs text-gray-400">
                آخر سعر مسجل لكل نوع بيض داخل كل بورصة
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search
                  size={17}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="بحث بنوع البيض أو البورصة..."
                  className="w-full rounded-xl border border-gray-200 py-3 pr-10 pl-3 text-sm outline-none transition focus:border-amber-400 sm:w-64"
                />

                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    title="مسح البحث"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <select
                value={eggTypeFilter}
                onChange={(event) => setEggTypeFilter(event.target.value)}
                className="rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm outline-none focus:border-amber-400"
              >
                <option value="all">كل أنواع البيض</option>
                <option value="white">أبيض</option>
                <option value="red">أحمر</option>
                <option value="baladi">بلدي</option>
              </select>

              <select
                value={exchangeFilter}
                onChange={(event) => setExchangeFilter(event.target.value)}
                className="rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm outline-none focus:border-amber-400"
              >
                <option value="all">كل أنواع البورصة</option>
                {exchangeOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="mt-4 text-xs text-gray-500">
            عدد النتائج:{" "}
            <strong className="text-gray-800">
              {number(filteredLatestPrices.length)}
            </strong>
          </p>
        </div>

        {loading && !dashboard ? (
          <div className="p-12 text-center text-sm text-gray-400">
            جاري تحميل بيانات البيض...
          </div>
        ) : filteredLatestPrices.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-4xl">🥚</div>

            <p className="mt-4 font-semibold text-gray-700">
              لا توجد أسعار بيض مسجلة
            </p>

            <p className="mt-2 text-sm text-gray-400">
              لا توجد بيانات مطابقة للفلاتر الحالية أو لم يتم تسجيل أسعار بعد.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-180 text-right text-sm">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="whitespace-nowrap px-4 py-4">نوع البيض</th>
                  <th className="whitespace-nowrap px-4 py-4">نوع البورصة</th>
                  <th className="whitespace-nowrap px-4 py-4">السعر</th>
                  <th className="whitespace-nowrap px-4 py-4">تاريخ السعر</th>
                  <th className="whitespace-nowrap px-4 py-4">تاريخ الحفظ</th>
                  <th className="whitespace-nowrap px-4 py-4">نوع السعر</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredLatestPrices.map((item, index) => (
                  <tr
                    key={
                      item.id ??
                      `${item.eggType}-${item.exchangeTypeId}-${index}`
                    }
                    className="transition hover:bg-amber-50/50"
                  >
                    <td className="whitespace-nowrap px-4 py-4">
                      <span className="font-semibold text-gray-800">
                        {item.eggTypeLabel ||
                          getEggTypeLabel(item.eggType)}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                      {item.exchangeName || "—"}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 font-bold text-amber-700">
                      {money(item.price)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                      {formatDate(item.exchangeDate)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                      {formatDate(item.savedAt)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          item.isAverage
                            ? "bg-purple-100 text-purple-700"
                            : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {item.isAverage ? "متوسط" : "سعر عادي"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="border-b border-gray-100 p-5">
          <h3 className="font-bold text-gray-800">
            سجل أسعار البيض خلال الفترة
          </h3>

          <p className="mt-1 text-xs text-gray-400">
            جميع الأسعار التي تم تسجيلها خلال الفترة المختارة
          </p>
        </div>

        {periodPrices.length === 0 ? (
          <div className="p-10 text-center text-sm text-gray-400">
            لا توجد سجلات خلال الفترة المحددة.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-180 text-right text-sm">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="whitespace-nowrap px-4 py-4">نوع البيض</th>
                  <th className="whitespace-nowrap px-4 py-4">نوع البورصة</th>
                  <th className="whitespace-nowrap px-4 py-4">السعر</th>
                  <th className="whitespace-nowrap px-4 py-4">تاريخ السعر</th>
                  <th className="whitespace-nowrap px-4 py-4">تاريخ الحفظ</th>
                  <th className="whitespace-nowrap px-4 py-4">دفعة الحفظ</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {periodPrices.map((item, index) => (
                  <tr
                    key={item.id ?? `${item.saveBatchId}-${index}`}
                    className="transition hover:bg-gray-50"
                  >
                    <td className="whitespace-nowrap px-4 py-4 font-semibold text-gray-800">
                      {item.eggTypeLabel ||
                        getEggTypeLabel(item.eggType)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                      {item.exchangeName || "—"}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 font-bold text-amber-700">
                      {money(item.price)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                      {formatDate(item.exchangeDate)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                      {formatDate(item.savedAt)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-4 text-xs text-gray-500">
                      {item.saveBatchId || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-4 text-xs text-gray-400">
        تاريخ احتساب البيانات: {formatDate(dashboard?.date)} — آخر تحديث
        للأسعار: {formatDate(eggs.latestExchangeDate)}
      </p>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Fish Dashboard Content                                                     */
/* -------------------------------------------------------------------------- */

function FishDashboardContent({
  dashboard,
  fishDetails,
  period,
  setPeriod,
  loading,
  fishLoading,
  error,
  fishError,
  onRetry,
  onPageChange,
}) {
  // الملخص يأتي من الطلب الرئيسي، أما البطاقات فتأتي من endpoint مستقل.
  const fish = {
    ...(dashboard?.fish ?? {}),
    ...(fishDetails?.fish ?? {}),
  };
  const products = Array.isArray(fish.products) ? fish.products : [];
  const displayError = error || fishError;

  const [search, setSearch] = useState("");
  const [fishTypeFilter, setFishTypeFilter] = useState("all");
  const [costFilter, setCostFilter] = useState("all");
  const [selectedProduct, setSelectedProduct] = useState(null);

  const filteredProducts = useMemo(() => {
    const searchValue = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !searchValue ||
        [
          product.productName,
          product.itemean,
          product.barcode,
          product.costBarcode,
          product.flavour,
        ].some((value) =>
          String(value ?? "")
            .toLowerCase()
            .includes(searchValue),
        );

      const matchesType =
        fishTypeFilter === "all" ||
        String(product.fishTypeCode).toLowerCase() === fishTypeFilter;

      const matchesCost =
        costFilter === "all" ||
        (costFilter === "withCost" && !product.needsCostReview) ||
        (costFilter === "missingCost" && product.needsCostReview) ||
        (costFilter === "withMargin" && !product.needsMarginReview) ||
        (costFilter === "missingMargin" && product.needsMarginReview);

      return matchesSearch && matchesType && matchesCost;
    });
  }, [products, search, fishTypeFilter, costFilter]);

  const stats = [
    {
      title: "أنواع السمك",
      value: number(fish.fishTypeCount),
      description: "أنواع مسجلة في النظام",
      icon: "🐟",
      color: "blue",
    },
    {
      title: "مجموعات الباركود",
      value: number(fish.barcodeGroupCount),
      description: "مجموعات الباركود المسجلة",
      icon: "🏷️",
      color: "purple",
    },
    {
      title: "بطاقات لها تكلفة",
      value: number(fish.productsWithCost ?? fish.costedBarcodeCount),
      description: "باركودات لها تكلفة متاحة",
      icon: "💰",
      color: "green",
    },
    {
      title: "متوسط هامش الربح",
      value:
        fish.averageMargin == null ? "—" : `${number(fish.averageMargin, 2)}%`,
      description: "متوسط الهوامش المسجلة",
      icon: "📈",
      color: "orange",
    },
  ];

  return (
    <section className="mt-9">
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl">🐟</span>

            <h2 className="text-xl font-bold text-gray-800">
              لوحة تحكم إدارة السمك
            </h2>
          </div>

          <p className="mt-2 text-sm text-gray-500">
            متابعة أنواع السمك والباركودات والتكاليف وهوامش الربح
          </p>
        </div>

        <select
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
          className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-blue-500"
        >
          <option value="week">آخر 7 أيام</option>
          <option value="month">الشهر الحالي</option>
          <option value="year">آخر 12 شهرًا</option>
        </select>
      </div>

      {displayError && (
        <div className="mb-5 flex flex-col justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center">
          <span>{displayError}</span>

          <button
            type="button"
            onClick={onRetry}
            className="font-semibold underline"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => (
          <StatCard key={item.title} item={item} />
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
          <p className="text-sm text-blue-700">عدد البطاقات المعروضة</p>

          <p className="mt-2 text-2xl font-bold text-blue-900">
            {number(fish.productsCount ?? products.length)}
          </p>

          <p className="mt-1 text-xs text-blue-600">
            الباركودات المفتوحة للبيع
          </p>
        </div>

        <div className="rounded-2xl border border-green-100 bg-green-50 p-5">
          <p className="text-sm text-green-700">دفعات التكلفة خلال الفترة</p>

          <p className="mt-2 text-2xl font-bold text-green-900">
            {number(fish.costActivity?.batchCount)}
          </p>

          <p className="mt-1 text-xs text-green-600">
            آخر تحديث: {formatDate(fish.costActivity?.latestBatchAt)}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5">
          <p className="text-sm text-amber-700">بطاقات تحتاج إلى مراجعة</p>

          <p className="mt-2 text-2xl font-bold text-amber-900">
            {number(fish.productsMissingCost)}
          </p>

          <p className="mt-1 text-xs text-amber-600">لا توجد لها تكلفة صالحة</p>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="border-b border-gray-100 p-5">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div>
              <h3 className="font-bold text-gray-800">
                أصناف السمك والتكاليف وهوامش الربح
              </h3>

              <p className="mt-1 text-xs text-gray-400">
                تفاصيل البطاقات والباركودات المفتوحة للبيع
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search
                  size={17}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="بحث داخل الصفحة الحالية بالاسم أو الباركود"
                  className="w-full rounded-xl border border-gray-200 py-3 pr-10 pl-3 text-sm outline-none transition focus:border-blue-400 sm:w-72"
                />

                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    title="مسح البحث"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <select
                value={fishTypeFilter}
                onChange={(event) => setFishTypeFilter(event.target.value)}
                className="rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-400"
              >
                <option value="all">كل أنواع السمك</option>
                <option value="normal">سمك عادي</option>
                <option value="whole">سمك كامل</option>
              </select>

              <select
                value={costFilter}
                onChange={(event) => setCostFilter(event.target.value)}
                className="rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-400"
              >
                <option value="all">كل الحالات</option>
                <option value="withCost">له تكلفة</option>
                <option value="missingCost">بدون تكلفة</option>
                <option value="withMargin">له هامش ربح</option>
                <option value="missingMargin">بدون هامش ربح</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
            <span>
              بطاقات الصفحة:{" "}
              <strong className="text-gray-800">
                {number(filteredProducts.length)}
              </strong>{" "}
              من إجمالي {number(fish.productsCount)}
            </span>

            <span>تاريخ البيانات: {formatDate(dashboard?.date)}</span>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-4">
            <span className="text-xs text-gray-500">
              صفحة {number(fishDetails?.pagination?.page ?? 1)} من{" "}
              {number(fishDetails?.pagination?.totalPages ?? 1)}
            </span>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={
                  !fishDetails?.pagination?.hasPreviousPage || fishLoading
                }
                onClick={() =>
                  onPageChange?.((fishDetails?.pagination?.page ?? 1) - 1)
                }
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                السابقة
              </button>
              <button
                type="button"
                disabled={!fishDetails?.pagination?.hasNextPage || fishLoading}
                onClick={() =>
                  onPageChange?.((fishDetails?.pagination?.page ?? 1) + 1)
                }
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                التالية
              </button>
            </div>
          </div>
        </div>

        {(loading || fishLoading) && products.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-400">
            جاري تحميل بيانات السمك...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-4xl">🐟</div>

            <p className="mt-4 font-semibold text-gray-700">
              لا توجد أصناف مطابقة
            </p>

            <p className="mt-2 text-sm text-gray-400">
              جرّب تغيير البحث أو خيارات التصفية.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-250 text-right text-sm">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="whitespace-nowrap px-4 py-4 font-semibold">
                    الصنف
                  </th>

                  <th className="whitespace-nowrap px-4 py-4 font-semibold">
                    رقم الكارتة
                  </th>

                  <th className="whitespace-nowrap px-4 py-4 font-semibold">
                    الباركود
                  </th>

                  <th className="whitespace-nowrap px-4 py-4 font-semibold">
                    النوع
                  </th>

                  <th className="whitespace-nowrap px-4 py-4 font-semibold">
                    التكلفة
                  </th>

                  <th className="whitespace-nowrap px-4 py-4 font-semibold">
                    سعر البيع
                  </th>

                  <th className="whitespace-nowrap px-4 py-4 font-semibold">
                    متوسط الهامش
                  </th>

                  <th className="whitespace-nowrap px-4 py-4 font-semibold">
                    حالة التكلفة
                  </th>

                  <th className="whitespace-nowrap px-4 py-4 font-semibold">
                    التفاصيل
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredProducts.map((product, index) => {
                  const review =
                    product.needsCostReview || product.needsMarginReview;

                  return (
                    <tr
                      key={`${product.itemean}-${product.barcode}-${product.fishTypeCode}-${index}`}
                      className="transition hover:bg-blue-50/40"
                    >
                      <td className="px-4 py-4">
                        <div className="min-w-40 font-semibold text-gray-800">
                          {product.productName || "بدون اسم"}
                        </div>

                        {product.flavour && (
                          <div className="mt-1 text-xs text-gray-400">
                            {product.flavour}
                          </div>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                        {product.itemean || "—"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                        {product.barcode || "—"}

                        {product.costBarcode &&
                          product.costBarcode !== product.barcode && (
                            <div className="mt-1 text-[10px] text-blue-600">
                              تكلفة الكامل: {product.costBarcode}
                            </div>
                          )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            product.fishTypeCode === "whole"
                              ? "bg-purple-100 text-purple-700"
                              : "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {getFishTypeLabel(product.fishTypeCode)}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 font-semibold text-gray-700">
                        {money(product.currentCost)}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                        {money(product.retailPrice)}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 font-bold text-green-700">
                        {product.averageMargin == null
                          ? "—"
                          : `${number(product.averageMargin, 2)}%`}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            review
                              ? "bg-amber-100 text-amber-700"
                              : "bg-green-100 text-green-700"
                          }`}
                        >
                          {product.needsCostReview
                            ? "تكلفة تحتاج مراجعة"
                            : product.needsMarginReview
                              ? "هامش غير مسجل"
                              : "مكتمل"}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(product)}
                          className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                        >
                          عرض التفاصيل
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-green-100 bg-green-50 p-5">
          <h3 className="font-bold text-green-800">حالة التكلفة</h3>

          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm text-green-700">بطاقات لها تكلفة</span>

            <strong className="text-xl text-green-900">
              {number(fish.productsWithCost ?? fish.costedBarcodeCount)}
            </strong>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-green-700">بطاقات بدون تكلفة</span>

            <strong className="text-xl text-green-900">
              {number(fish.productsMissingCost)}
            </strong>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
          <h3 className="font-bold text-blue-800">حالة هوامش الربح</h3>

          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm text-blue-700">بطاقات لها هامش</span>

            <strong className="text-xl text-blue-900">
              {number(fish.productsWithMargin)}
            </strong>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-blue-700">بطاقات بدون هامش</span>

            <strong className="text-xl text-blue-900">
              {number(fish.productsMissingMargin)}
            </strong>
          </div>
        </div>
      </div>

      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            dir="rtl"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-5">
              <div>
                <h3 className="text-lg font-bold text-gray-800">
                  تفاصيل صنف السمك
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  {selectedProduct.productName || "بدون اسم"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                title="إغلاق"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
              {[
                ["رقم الكارتة", selectedProduct.itemean],
                ["الباركود", selectedProduct.barcode],
                ["نوع السمك", getFishTypeLabel(selectedProduct.fishTypeCode)],
                ["وحدة البيع", selectedProduct.unit],
                ["باركود التكلفة", selectedProduct.costBarcode],
                ["التكلفة الحالية", money(selectedProduct.currentCost)],
                ["سعر البيع", money(selectedProduct.retailPrice)],
                [
                  "متوسط هامش الربح",
                  selectedProduct.averageMargin == null
                    ? "—"
                    : `${number(selectedProduct.averageMargin, 2)}%`,
                ],
                ["رقم دفعة التكلفة", selectedProduct.batchId],
                ["رقم التكلفة", selectedProduct.costNumber],
                ["تاريخ التكلفة", formatDate(selectedProduct.costCreatedAt)],
                ["آخر حركة", formatDate(selectedProduct.lastTransactionDate)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">{label}</p>

                  <p className="mt-2 wrap-break-word font-semibold text-gray-800">
                    {value === null || value === undefined || value === ""
                      ? "—"
                      : value}
                  </p>
                </div>
              ))}
            </div>

            <div className="px-5 pb-5">
              <h4 className="mb-3 font-bold text-gray-800">
                هوامش الربح حسب فئة البيع
              </h4>

              {selectedProduct.categoryMargins?.length ? (
                <div className="overflow-x-auto rounded-xl border border-gray-100">
                  <table className="w-full min-w-120 text-right text-sm">
                    <thead className="bg-gray-50 text-gray-500">
                      <tr>
                        <th className="px-4 py-3">الفئة</th>
                        <th className="px-4 py-3">الهامش</th>
                        <th className="px-4 py-3">مبلغ إضافي</th>
                        <th className="px-4 py-3">التقريب</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {selectedProduct.categoryMargins.map((margin, index) => (
                        <tr key={`${margin.sellingCategory}-${index}`}>
                          <td className="px-4 py-3 font-semibold text-gray-700">
                            {margin.sellingCategory || "—"}
                          </td>

                          <td className="px-4 py-3 font-bold text-green-700">
                            {number(margin.marginPercentage, 2)}%
                          </td>

                          <td className="px-4 py-3 text-gray-600">
                            {money(margin.additionalAmount)}
                          </td>

                          <td className="px-4 py-3 text-gray-600">
                            {margin.roundingType || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-xl bg-gray-50 p-6 text-center text-sm text-gray-400">
                  لا توجد هوامش ربح مسجلة لهذا الصنف.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Pricing Dashboard                                                     */
/* -------------------------------------------------------------------------- */

export default function PoultryDashboard() {
  const navigate = useNavigate();

  const [selectedSection, setSelectedSection] = useState("poultry");
  const [period, setPeriod] = useState("week");
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fishDetails, setFishDetails] = useState(null);
  const [fishLoading, setFishLoading] = useState(false);
  const [fishError, setFishError] = useState("");
  const [fishPage, setFishPage] = useState(1);

  const selectedSectionData = useMemo(
    () => SECTIONS.find((section) => section.id === selectedSection),
    [selectedSection],
  );

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await requestData(
        `pricing-dashboard?period=${encodeURIComponent(period)}&date=${encodeURIComponent(today())}`,
      );

      if (!result || result.success !== true) {
        throw new Error(
          result?.message || "السيرفر لم يُرجع بيانات لوحة التحكم.",
        );
      }

      setDashboard(result);
    } catch (requestError) {
      setError(requestError.message || "تعذر الاتصال بخدمة لوحة تحكم التسعير.");
    } finally {
      setLoading(false);
    }
  }, [period]);

  const loadFishProducts = useCallback(async (page = 1) => {
    setFishLoading(true);
    setFishError("");

    try {
      const result = await requestData(
        `pricing-dashboard/fish-products?date=${encodeURIComponent(today())}&page=${page}&pageSize=200`,
      );

      if (!result || result.success !== true || !result.fish) {
        throw new Error(
          result?.message || "السيرفر لم يُرجع تفاصيل بطاقات السمك.",
        );
      }

      setFishDetails(result);
    } catch (requestError) {
      setFishError(requestError.message || "تعذر تحميل تفاصيل بطاقات السمك.");
    } finally {
      setFishLoading(false);
    }
  }, []);

  const handleFishPageChange = useCallback(
    (nextPage) => {
      setFishPage(nextPage);
      loadFishProducts(nextPage);
    },
    [loadFishProducts],
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // لا نحمّل تفاصيل السمك إلا عند فتح قسم السمك.
  useEffect(() => {
    if (selectedSection === "fish") {
      loadFishProducts();
    }
  }, [selectedSection, loadFishProducts]);

  const handleRefresh = useCallback(() => {
    loadDashboard();

    if (selectedSection === "fish") {
      loadFishProducts(fishPage);
    }
  }, [loadDashboard, loadFishProducts, selectedSection, fishPage]);

  const handleSectionChange = (section) => {
    setSelectedSection(section.id);
  };

  return (
    <div dir="rtl" className="min-h-screen bg-gray-50">
      <Header />

      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 shadow-sm transition hover:border-green-200 hover:bg-green-50 hover:text-green-700"
              title="العودة لنظام التسعير"
            >
              <ArrowRight size={20} />
            </button>

            <div>
              <h1 className="text-2xl font-bold text-gray-800 md:text-3xl">
                لوحة تحكم إدارة التسعير
              </h1>

              <p className="mt-2 text-sm text-gray-500">
                نظرة عامة على أقسام التسعير ومؤشرات الأداء الفعلية
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600 shadow-sm">
            <span className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  error
                    ? "bg-red-500"
                    : loading
                      ? "bg-amber-500"
                      : "bg-green-500"
                }`}
              />

              {error
                ? "تعذر تحديث البيانات"
                : loading
                  ? "جاري تحديث البيانات"
                  : `آخر تاريخ بيانات: ${formatDate(dashboard?.date)}`}
            </span>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || (selectedSection === "fish" && fishLoading)}
              title="تحديث البيانات"
              className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-40"
            >
              <RefreshCw
                size={17}
                className={
                  loading || (selectedSection === "fish" && fishLoading)
                    ? "animate-spin"
                    : ""
                }
              />
            </button>
          </div>
        </div>

        {/* Pricing Sections */}

        <section>
          <div className="mb-4">
            <h2 className="text-lg font-bold text-gray-800">أقسام التسعير</h2>

            <p className="mt-1 text-sm text-gray-500">
              اختر القسم الذي تريد متابعة مؤشراته
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {SECTIONS.map((section) => (
              <SectionCard
                key={section.id}
                section={section}
                active={selectedSection === section.id}
                onClick={() => handleSectionChange(section)}
              />
            ))}
          </div>
        </section>

        {/* Poultry Dashboard */}

        {selectedSectionData?.id === "poultry" && (
          <PoultryDashboardContent
            navigate={navigate}
            period={period}
            setPeriod={setPeriod}
            dashboard={dashboard}
            loading={loading}
            error={error}
            onRetry={loadDashboard}
          />
        )}

        {/* Eggs Dashboard */}

        {selectedSectionData?.id === "eggs" && (
          <EggsDashboardContent
            dashboard={dashboard}
            period={period}
            setPeriod={setPeriod}
            loading={loading}
            error={error}
            onRetry={loadDashboard}
            navigate={navigate}
          />
        )}

        {/* Fish Dashboard */}

        {selectedSectionData?.id === "fish" && (
          <FishDashboardContent
            dashboard={dashboard}
            fishDetails={fishDetails}
            period={period}
            setPeriod={setPeriod}
            loading={loading}
            fishLoading={fishLoading}
            error={error}
            fishError={fishError}
            onRetry={handleRefresh}
            onPageChange={handleFishPageChange}
          />
        )}

        <footer className="mt-10 border-t border-gray-200 py-5 text-center text-xs text-gray-400">
          لوحة تحكم إدارة التسعير
        </footer>
      </main>
    </div>
  );
}
