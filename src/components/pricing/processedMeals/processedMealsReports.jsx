import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../header.jsx";
import { sendHttpReq } from "../../../lib/httpHandler.jsx";

const today = () => {
  const value = new Date();
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
};

const money = (value) =>
  value === null || value === undefined || !Number.isFinite(Number(value))
    ? "—"
    : Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const readResponse = async (url) => {
  const response = await sendHttpReq(url, "GET");
  if (response && typeof response.json === "function") {
    const data = await response.json();
    if (!response.ok) throw new Error(data?.message || "حدث خطأ أثناء تحميل التقرير");
    return data;
  }
  if (response?.success === false || response?.ok === false) {
    throw new Error(response.message || "حدث خطأ أثناء تحميل التقرير");
  }
  return response || {};
};

export default function processedMealsReports() {
  const navigate = useNavigate();
  const [date, setDate] = useState(today());
  const [threshold, setThreshold] = useState("10");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [newSellingPrices, setNewSellingPrices] = useState({});
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await readResponse(`processedMeals-reports?date=${encodeURIComponent(date)}`);
      setProducts(Array.isArray(result.products) ? result.products : []);
      setCategories(Array.isArray(result.categories) ? result.categories : []);
      setNewSellingPrices({});
    } catch (requestError) {
      setError(requestError.message || "تعذر تحميل التقرير");
    } finally {
      setLoading(false);
    }
  }, [date]);

  const exportExcel = async () => {
    setExporting(true);
    setError("");

    try {
      // sendHttpReq يعيد JSON أو نصًا، وليس كائن Response؛ لذلك نستخدم
      // fetch مباشرةً هنا حتى نستطيع قراءة ملف Excel كـ Blob.
      const API_BASE_URL = "http://127.0.0.1:3000";
      const exportUrl =
        `${API_BASE_URL}/processedMeals-reports/export` +
        `?date=${encodeURIComponent(date)}` +
        `&threshold=${encodeURIComponent(threshold)}` +
        `&proposed=${encodeURIComponent(JSON.stringify(newSellingPrices))}`;

      const response = await fetch(exportUrl, {
        method: "GET",
        credentials: "include",
      });

      if (!response.ok) {
        const contentType = response.headers.get("content-type") || "";
        let message = "تعذر إنشاء ملف Excel";

        try {
          if (contentType.includes("application/json")) {
            const errorData = await response.json();
            message = errorData?.message || message;
          } else {
            const errorText = await response.text();
            message = errorText || message;
          }
        } catch {
          // استخدم الرسالة الافتراضية إذا تعذرت قراءة تفاصيل الخطأ.
        }

        throw new Error(message);
      }

      const blob = await response.blob();
      if (!blob.size) {
        throw new Error("السيرفر أرجع ملف Excel فارغًا");
      }

      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `processedMeals-Cost-Report-${date}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(objectUrl);
    } catch (exportError) {
      setError(exportError.message || "حدث خطأ أثناء تصدير التقرير");
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return products;
    return products.filter((product) =>
      [product.name, product.barcode, product.itemean, product.productCode]
        .some((value) => String(value || "").toLowerCase().includes(term)),
    );
  }, [products, search]);

  const numericThreshold = Number(threshold);
  const validThreshold = Number.isFinite(numericThreshold) && numericThreshold >= 0;

  // اعتمد في تحديد اللون على القيم المعروضة بعد التقريب لخانتين عشريتين،
  // حتى لا يظهر الصف أصفر بسبب فرق كسري صغير بينما التكلفتان تظهران متساويتين.
  const getIncreaseStatus = (product) => {
    const previousCost = Number(product.previousCost);
    const newCost = Number(product.newCost);

    if (
      product.previousCost === null ||
      product.previousCost === undefined ||
      product.newCost === null ||
      product.newCost === undefined ||
      !Number.isFinite(previousCost) ||
      !Number.isFinite(newCost)
    ) {
      return "neutral";
    }

    const roundedPreviousCost = Math.round((previousCost + Number.EPSILON) * 100) / 100;
    const roundedNewCost = Math.round((newCost + Number.EPSILON) * 100) / 100;

    // التكلفة الجديدة الأقل من السابقة أو المساوية لها = أخضر.
    if (roundedNewCost <= roundedPreviousCost) return "green";

    const increase = Number(product.increasePercent);
    if (
      product.increasePercent === null ||
      product.increasePercent === undefined ||
      !Number.isFinite(increase)
    ) {
      return "neutral";
    }

    if (!validThreshold || increase < numericThreshold) return "yellow";
    return "red";
  };

  const getRowStyle = (product) => {
    const status = getIncreaseStatus(product);

    if (status === "green") return "bg-green-50";
    if (status === "yellow") return "bg-yellow-50";
    if (status === "red") return "bg-red-50";
    return "bg-slate-50";
  };

  const getIncreaseTextStyle = (product) => {
    const status = getIncreaseStatus(product);

    if (status === "green") return "text-green-700";
    if (status === "yellow") return "text-amber-700";
    if (status === "red") return "text-red-700";
    return "text-slate-400";
  };

  const stats = useMemo(() => ({
    count: products.length,
    needsReview: products.filter((item) => item.increasePercent !== null && Number(item.increasePercent) >= (validThreshold ? numericThreshold : 10)).length,
    unavailable: products.filter((item) => item.newCost === null).length,
  }), [products, numericThreshold, validThreshold]);

  return (
    <div className="min-h-screen bg-slate-50" dir="rtl">
      <Header />
      <main className="mx-auto max-w-[1800px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-orange-600">إدارة البيتزا</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-800">تقارير تكاليف البيتزا</h1>
            <p className="mt-1 text-sm text-slate-500">مقارنة التكلفة السابقة بالتكلفة المعاد حسابها من أسعار الخامات الحالية.</p>
          </div>
          <button type="button" onClick={() => navigate(-1)} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100">
            <span className="ml-2">←</span> عودة
          </button>
        </div>

        <section className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-slate-500">إجمالي المنتجات</p>
            <p className="mt-1 text-2xl font-bold text-slate-800">{stats.count.toLocaleString("en-US")}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-slate-500">منتجات وصلت لحد الزيادة</p>
            <p className="mt-1 text-2xl font-bold text-red-600">{stats.needsReview.toLocaleString("en-US")}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-slate-500">تكلفة غير مكتملة</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{stats.unavailable.toLocaleString("en-US")}</p>
          </div>
        </section>

        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">تاريخ إعادة الحساب</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-orange-400" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">حد الزيادة (%)</span>
              <input type="number" min="0" step="0.1" value={threshold} onChange={(event) => setThreshold(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-orange-400" />
            </label>
            <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
              أسعار البيع الحالية معروضة لكل الفئات السبع حسب هامش الربح الساري.
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={loadReport}
                disabled={loading || exporting}
                className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "جاري التحديث..." : "إعادة تحميل التقرير"}
              </button>
              <button
                type="button"
                onClick={exportExcel}
                disabled={loading || exporting || products.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>📊</span>
                {exporting ? "جاري تجهيز Excel..." : "استخراج Excel"}
              </button>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="flex items-center gap-2"><i className="h-3 w-3 rounded bg-green-400" /> بدون زيادة</span>
            <span className="flex items-center gap-2"><i className="h-3 w-3 rounded bg-yellow-300" /> زيادة أقل من الحد</span>
            <span className="flex items-center gap-2"><i className="h-3 w-3 rounded bg-red-400" /> زيادة تساوي الحد أو تتجاوزه</span>
            <span className="text-slate-400">التقرير للعرض فقط؛ لا يغيّر الوصفات أو التكلفة المحفوظة.</span>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
            <div>
              <h2 className="font-bold text-slate-800">مقارنة تكاليف المنتجات</h2>
              <p className="mt-1 text-xs text-slate-500">سعر البيع الجديد إدخال مقترح محلي داخل التقرير ولا يتم حفظه.</p>
            </div>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="بحث بالاسم أو الباركود أو الكارتة..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-400 sm:max-w-sm" />
          </div>

          {error && <div className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">جاري حساب تكاليف الخامات وتحميل التقرير...</div>
          ) : !filteredProducts.length ? (
            <div className="p-12 text-center text-sm text-slate-500">لا توجد منتجات مطابقة للبحث.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1550px] w-full text-right text-sm">
                <thead className="bg-slate-100 text-xs font-bold text-slate-600">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-3">المنتج</th>
                    <th className="whitespace-nowrap px-3 py-3">الباركود</th>
                    <th className="whitespace-nowrap px-3 py-3">الكارتة (Itemean)</th>
                    <th className="whitespace-nowrap px-3 py-3">التكلفة السابقة / كجم</th>
                    <th className="whitespace-nowrap px-3 py-3">أسعار البيع الحالية لكل الفئات</th>
                    <th className="whitespace-nowrap px-3 py-3">التكلفة الجديدة / كجم</th>
                    <th className="whitespace-nowrap px-3 py-3">نسبة الزيادة</th>
                    <th className="whitespace-nowrap px-3 py-3">سعر البيع الجديد المقترح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((product) => {
                    const increase = product.increasePercent;
                    return (
                      <tr key={product.id} className={`${getRowStyle(product)} transition-colors`}>
                        <td className="max-w-65 px-3 py-3">
                          <div className="font-semibold text-slate-800">{product.name}</div>
                          <div className="mt-1 text-xs text-slate-500">كود: {product.productCode || "—"}</div>
                          {product.missingIngredients?.length > 0 && (
                            <details className="mt-2 text-xs text-red-700">
                              <summary className="cursor-pointer font-semibold">مكونات لم تُحسب ({product.missingIngredients.length})</summary>
                              <ul className="mt-1 list-inside list-disc">
                                {product.missingIngredients.map((item, index) => <li key={`${item.name}-${index}`}>{item.name}: {item.reason}</li>)}
                              </ul>
                            </details>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-600">{product.barcode || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-600">{product.itemean || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 font-semibold tabular-nums text-slate-700">{money(product.previousCost)}</td>
                        <td className="px-3 py-3">
                          <div className="grid min-w-62.5 grid-cols-2 gap-x-3 gap-y-1">
                            {(categories.length ? categories : Object.keys(product.currentSellingPrices || {})).map((region) => (
                              <div key={region} className="flex items-center justify-between gap-2 text-xs">
                                <span className="text-slate-500">{region}</span>
                                <span className="font-semibold tabular-nums text-slate-700">{money(product.currentSellingPrices?.[region])}</span>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-bold tabular-nums text-slate-900">{money(product.newCost)}</td>
                        <td className="whitespace-nowrap px-3 py-3">
                          {increase === null || increase === undefined ? <span className="text-slate-400">غير متاح</span> : <span className={`font-bold tabular-nums ${getIncreaseTextStyle(product)}`}>{Number(increase).toFixed(2)}%</span>}
                        </td>
                        <td className="px-3 py-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={newSellingPrices[product.id] ?? ""}
                            onChange={(event) => setNewSellingPrices((previous) => ({ ...previous, [product.id]: event.target.value }))}
                            placeholder="أدخل السعر المقترح"
                            className="w-40 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-orange-400"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">عدد النتائج: {filteredProducts.length.toLocaleString("en-US")}</div>
        </section>
      </main>
    </div>
  );
}
