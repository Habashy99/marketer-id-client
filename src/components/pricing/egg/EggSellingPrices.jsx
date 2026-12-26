
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../header.jsx";
import { sendHttpReq } from "../../../lib/httpHandler";
import {
  Egg,
  RefreshCw,
  Search,
  Plus,
  Pencil,
  Trash2,
  History,
  X,
  Save,
  CalendarDays,
  TrendingUp,
  Package,
  CircleDollarSign,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ArrowRight,
} from "lucide-react";

const TODAY = new Date().toISOString().slice(0, 10);
const API_BASE = "/egg-selling-prices";

const CATEGORIES = [
  "الإسكندرية",
  "القاهرة",
  "المنصورة",
  "الساحل الشمالي",
  "الغردقة",
  "الجيزة",
  "أسيوط",
];

const EGG_TYPES = {
  WHITE: "بيض أبيض",
  RED: "بيض أحمر",
  BALADI: "بيض بلدي",
};

const apiRequest = async (path, method = "GET", body) => {
  const response = await sendHttpReq(`${API_BASE}${path}`, method, body);
  const data = response?.data ?? response;

  if (data?.success === false) {
    throw new Error(data.message || "حدث خطأ أثناء تنفيذ الطلب.");
  }

  return data;
};

const text = (value) => String(value ?? "").trim();

const number = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const money = (value) =>
  value === null || value === undefined
    ? "—"
    : Number(value).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString("ar-EG") : "—";

const createEmptyMargins = () =>
  Object.fromEntries(
    CATEGORIES.map((category) => [
      category,
      { profitMargin: "", additionalAmount: "0" },
    ]),
  );

function StatCard({ icon: Icon, label, value, hint, tone = "amber" }) {
  const tones = {
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    blue: "bg-blue-50 text-blue-700 ring-blue-100",
    slate: "bg-slate-100 text-slate-700 ring-slate-200",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>

          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
            {value}
          </p>

          {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
        </div>

        <div className={`rounded-xl p-3 ring-1 ${tones[tone]}`}>
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

function EggSellingPrices() {
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [margins, setMargins] = useState([]);
  const [history, setHistory] = useState([]);

  const [categories, setCategories] = useState(CATEGORIES);

  const [selectedDate, setSelectedDate] = useState(TODAY);
  const [search, setSearch] = useState("");

  const [eggTypeFilter, setEggTypeFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  const [showHistory, setShowHistory] = useState(false);
  const [historyCategory, setHistoryCategory] = useState("ALL");
  const [historyDate, setHistoryDate] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingMargin, setEditingMargin] = useState(null);

  const [formProductId, setFormProductId] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [showProductOptions, setShowProductOptions] = useState(false);

  const [formMargins, setFormMargins] = useState(createEmptyMargins());

  const [editValues, setEditValues] = useState({
    profitMargin: "",
    additionalAmount: "0",
  });

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState({ type: "", message: "" });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [costData, marginData, categoryData] = await Promise.all([
        apiRequest(`/costs?date=${encodeURIComponent(selectedDate)}`),
        apiRequest("/margins"),
        apiRequest("/categories"),
      ]);

      setProducts(Array.isArray(costData.products) ? costData.products : []);

      setMargins(
        Array.isArray(marginData.margins) ? marginData.margins : [],
      );

      setCategories(
        Array.isArray(categoryData.categories) && categoryData.categories.length
          ? categoryData.categories
          : CATEGORIES,
      );
    } catch (err) {
      setError(err.message || "تعذر تحميل بيانات أسعار بيع البيض.");
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  const loadHistory = useCallback(async () => {
    const params = new URLSearchParams();

    if (historyCategory !== "ALL") {
      params.set("category", historyCategory);
    }

    if (historyDate) {
      params.set("date", historyDate);
    }

    const data = await apiRequest(`/history?${params.toString()}`);

    setHistory(Array.isArray(data.history) ? data.history : []);
  }, [historyCategory, historyDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (showHistory) {
      loadHistory().catch((err) =>
        setError(err.message || "تعذر تحميل السجل التاريخي."),
      );
    }
  }, [showHistory, loadHistory]);

  const activeMargins = useMemo(
    () => margins.filter((item) => item.isActive),
    [margins],
  );

  const visibleProducts = useMemo(() => {
    const keyword = search.toLocaleLowerCase("ar");

    return products.filter((product) => {
      const matchesSearch =
        !keyword ||
        [
          product.productName,
          product.productCode,
          product.itemean,
          product.barcode,
        ].some((value) =>
          text(value).toLocaleLowerCase("ar").includes(keyword),
        );

      const matchesType =
        eggTypeFilter === "ALL" || product.eggType === eggTypeFilter;

      const matchesCategory =
        categoryFilter === "ALL" ||
        product.categoryData?.some(
          (item) =>
            item.category === categoryFilter && item.profitMargin !== null,
        );

      return matchesSearch && matchesType && matchesCategory;
    });
  }, [products, search, eggTypeFilter, categoryFilter]);

  const stats = useMemo(() => {
    const costed = products.filter(
      (product) =>
        product.highestCost !== null && product.highestCost !== undefined,
    ).length;

    const marginValues = activeMargins.map((item) =>
      number(item.profitMargin),
    );

    return {
      products: products.length,
      costed,
      margins: activeMargins.length,
      average: marginValues.length
        ? marginValues.reduce((sum, value) => sum + value, 0) /
          marginValues.length
        : 0,
    };
  }, [products, activeMargins]);

  const selectedFormProduct = useMemo(
    () =>
      products.find(
        (product) => String(product.productId) === String(formProductId),
      ),
    [products, formProductId],
  );

  const filteredFormProducts = useMemo(() => {
    const keyword = productSearch.trim().toLocaleLowerCase("ar");

    return products.filter((product) => {
      if (!keyword) return true;

      return [
        product.productName,
        product.productCode,
        product.itemean,
        product.barcode,
      ].some((value) =>
        text(value).toLocaleLowerCase("ar").includes(keyword),
      );
    });
  }, [products, productSearch]);

  const resetForm = () => {
    setShowForm(false);
    setEditingMargin(null);
    setFormProductId("");
    setProductSearch("");
    setShowProductOptions(false);

    setFormMargins(createEmptyMargins());

    setEditValues({
      profitMargin: "",
      additionalAmount: "0",
    });
  };

  const openCreate = (productId = "") => {
    setEditingMargin(null);
    setFormProductId(String(productId || ""));
    setProductSearch("");
    setShowProductOptions(false);

    setFormMargins(createEmptyMargins());

    setEditValues({
      profitMargin: "",
      additionalAmount: "0",
    });

    setNotice({ type: "", message: "" });
    setShowForm(true);
  };

  const openEdit = (margin) => {
    setEditingMargin(margin);
    setFormProductId(String(margin.productId || ""));

    setProductSearch("");
    setShowProductOptions(false);

    setEditValues({
      profitMargin: String(margin.profitMargin ?? ""),
      additionalAmount: String(margin.additionalAmount ?? 0),
    });

    setNotice({ type: "", message: "" });
    setShowForm(true);
  };

  const selectFormProduct = (product) => {
    setFormProductId(String(product.productId));
    setProductSearch("");
    setShowProductOptions(false);
  };

  const updateFormMargin = (category, field, value) => {
    setFormMargins((current) => ({
      ...current,
      [category]: {
        ...current[category],
        [field]: value,
      },
    }));
  };

  const submitForm = async (event) => {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setNotice({ type: "", message: "" });

    try {
      if (editingMargin) {
        const profitMargin = Number(editValues.profitMargin);
        const additionalAmount = Number(editValues.additionalAmount || 0);

        if (
          !Number.isFinite(profitMargin) ||
          profitMargin < 0 ||
          profitMargin > 1000 ||
          !Number.isFinite(additionalAmount) ||
          additionalAmount < 0
        ) {
          throw new Error("أدخل نسبة ربح ومبلغًا إضافيًا صحيحين.");
        }

        await apiRequest(`/margins/${editingMargin.id}`, "PUT", {
          profitMargin,
          additionalAmount,
        });

        setNotice({
          type: "success",
          message: "تم تعديل هامش الربح وتسجيل التغيير في السجل التاريخي.",
        });
      } else {
        if (!formProductId) {
          throw new Error("اختر الصنف أولاً.");
        }

        const values = categories.map((category) => ({
          sellingCategory: category,
          profitMargin: formMargins[category]?.profitMargin,
          additionalAmount:
            formMargins[category]?.additionalAmount ?? "0",
        }));

        const invalid = values.find(
          (item) =>
            item.profitMargin === "" ||
            !Number.isFinite(Number(item.profitMargin)) ||
            Number(item.profitMargin) < 0 ||
            Number(item.profitMargin) > 1000 ||
            !Number.isFinite(Number(item.additionalAmount)) ||
            Number(item.additionalAmount) < 0,
        );

        if (invalid) {
          throw new Error(
            `راجع هامش الربح والمبلغ الإضافي لفئة ${invalid.sellingCategory}.`,
          );
        }

        const product = products.find(
          (item) => String(item.productId) === String(formProductId),
        );

        if (!product?.eggType || !EGG_TYPES[product.eggType]) {
          throw new Error(
            "الصنف ليس له نوع بيض محدد. حدّد نوعه أولاً من منظومة تصنيف البيض.",
          );
        }

        await apiRequest("/margins", "POST", {
          productId: Number(formProductId),
          eggType: product.eggType,
          margins: values.map((item) => ({
            ...item,
            profitMargin: Number(item.profitMargin),
            additionalAmount: Number(item.additionalAmount),
          })),
        });

        setNotice({
          type: "success",
          message:
            "تم إنشاء إصدارات هوامش الربح الجديدة وتعطيل الإصدارات السابقة مع الاحتفاظ بها تاريخيًا.",
        });
      }

      resetForm();
      await loadData();

      if (showHistory) {
        await loadHistory();
      }
    } catch (err) {
      setNotice({
        type: "error",
        message: err.message || "تعذر حفظ هامش الربح.",
      });
    } finally {
      setSaving(false);
    }
  };

  const deleteMargin = async (margin) => {
    if (
      !window.confirm(
        `هل تريد تعطيل هامش الربح لفئة ${margin.sellingCategory}؟ سيظل محفوظًا في السجل التاريخي.`,
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      await apiRequest(`/margins/${margin.id}`, "DELETE");

      setNotice({
        type: "success",
        message: "تم تعطيل هامش الربح مع الاحتفاظ بسجله.",
      });

      await loadData();

      if (showHistory) {
        await loadHistory();
      }
    } catch (err) {
      setNotice({
        type: "error",
        message: err.message || "تعذر تعطيل هامش الربح.",
      });
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-amber-400 focus:ring-4 focus:ring-amber-100";

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-800">
      <Header />

      <main className="mx-auto max-w-[1700px] space-y-5 p-4 sm:p-6">
        <section className="overflow-hidden rounded-2xl border border-amber-200 bg-linear-to-l from-amber-50 via-white to-white shadow-sm">
          <div className="flex flex-col justify-between gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <Egg size={30} />
              </div>

              <div>
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-700">
                  <span>نظام التسعير</span>
                  <span className="text-amber-300">/</span>
                  <span>منظومة البيض</span>
                </div>

                <h1 className="text-2xl font-extrabold text-slate-900">
                  أسعار بيع البيض وهوامش الربح
                </h1>

                <p className="mt-1 text-sm text-slate-500">
                  متابعة تكلفة البيض من البورصة ومعاملات الموردين، وتحديد هوامش
                  الربح حسب مناطق البيع.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                <ArrowRight size={16} />
                رجوع
              </button>

              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                <CalendarDays size={16} className="text-amber-700" />

                <input
                  type="date"
                  value={selectedDate}
                  onChange={(event) => setSelectedDate(event.target.value)}
                  className="bg-transparent outline-none"
                />
              </label>

              <button
                onClick={() => loadData()}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-sm font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={loading ? "animate-spin" : ""}
                />
                تحديث
              </button>

              <button
                onClick={() => openCreate()}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-amber-700"
              >
                <Plus size={17} />
                إضافة هوامش جديدة
              </button>
            </div>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={Package}
            label="منتجات البيض"
            value={stats.products}
            hint="الأصناف النشطة في منظومة التكلفة"
          />

          <StatCard
            icon={CircleDollarSign}
            label="أصناف لها تكلفة"
            value={stats.costed}
            hint="لها سعر بورصة ومعامل مورد متاح"
            tone="emerald"
          />

          <StatCard
            icon={TrendingUp}
            label="هوامش فعالة"
            value={stats.margins}
            hint="إصدارات هوامش الربح الحالية"
            tone="blue"
          />

          <StatCard
            icon={Egg}
            label="متوسط هامش الربح"
            value={`${stats.average.toFixed(2)}%`}
            hint="متوسط الهوامش الفعالة"
            tone="slate"
          />
        </section>

        {notice.message && (
          <div
            className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${
              notice.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {notice.type === "success" ? (
              <CheckCircle2 size={18} />
            ) : (
              <AlertCircle size={18} />
            )}

            <span>{notice.message}</span>

            <button
              className="mr-auto"
              onClick={() => setNotice({ type: "", message: "" })}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {showForm && (
          <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 bg-amber-50/70 px-5 py-4">
              <div>
                <h2 className="font-extrabold text-slate-900">
                  {editingMargin
                    ? "تعديل هامش الربح الحالي"
                    : "إضافة إصدار جديد لهوامش الربح"}
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  {editingMargin
                    ? "سيتم تعديل الإصدار المحدد وتسجيل التغيير في السجل."
                    : "سيتم حفظ إصدار مستقل لكل منطقة، وتعطيل الإصدار السابق عند وجوده."}
                </p>
              </div>

              <button
                onClick={resetForm}
                className="rounded-lg p-2 text-slate-500 hover:bg-white"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={submitForm} className="space-y-4 p-5">
              {editingMargin ? (
                <div className="grid gap-3 md:grid-cols-4">
                  <div className="md:col-span-2">
                    <label className="mb-1.5 block text-xs font-bold text-slate-500">
                      الصنف
                    </label>

                    <div className="rounded-xl bg-slate-50 px-3 py-3 text-sm font-bold">
                      {editingMargin.productName || "—"}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-500">
                      منطقة البيع
                    </label>

                    <div className="rounded-xl bg-slate-50 px-3 py-3 text-sm font-bold">
                      {editingMargin.sellingCategory}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-500">
                      نوع البيض
                    </label>

                    <div className="rounded-xl bg-slate-50 px-3 py-3 text-sm font-bold">
                      {EGG_TYPES[editingMargin.eggType] ||
                        editingMargin.eggType}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-500">
                      هامش الربح %
                    </label>

                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      max="1000"
                      step="0.01"
                      value={editValues.profitMargin}
                      onChange={(e) =>
                        setEditValues((v) => ({
                          ...v,
                          profitMargin: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-500">
                      مبلغ إضافي
                    </label>

                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      step="0.01"
                      value={editValues.additionalAmount}
                      onChange={(e) =>
                        setEditValues((v) => ({
                          ...v,
                          additionalAmount: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid gap-3 md:grid-cols-3">
                    <div className="relative md:col-span-2">
                      <label className="mb-1.5 block text-xs font-bold text-slate-500">
                        الصنف
                      </label>

                      <div className="relative">
                        <div className="relative">
                          <Search
                            size={17}
                            className="absolute right-3 top-3 text-slate-400"
                          />

                          <input
                            className={`${inputClass} pr-10 pl-10`}
                            type="text"
                            placeholder="ابحث باسم الصنف أو الباركود..."
                            value={
                              showProductOptions
                                ? productSearch
                                : selectedFormProduct
                                  ? `${selectedFormProduct.productName} — ${
                                      selectedFormProduct.barcode ||
                                      selectedFormProduct.itemean ||
                                      selectedFormProduct.productCode ||
                                      ""
                                    }`
                                  : productSearch
                            }
                            onFocus={() => {
                              setProductSearch("");
                              setShowProductOptions(true);
                            }}
                            onChange={(event) => {
                              setProductSearch(event.target.value);
                              setShowProductOptions(true);
                              setFormProductId("");
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Escape") {
                                setShowProductOptions(false);
                                setProductSearch("");
                              }

                              if (
                                event.key === "Enter" &&
                                filteredFormProducts.length === 1
                              ) {
                                event.preventDefault();
                                selectFormProduct(filteredFormProducts[0]);
                              }
                            }}
                          />

                          <button
                            type="button"
                            onClick={() => {
                              setShowProductOptions((value) => !value);
                              setProductSearch("");
                            }}
                            className="absolute left-3 top-2.5 rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                            title="عرض الأصناف"
                          >
                            <ChevronDown
                              size={18}
                              className={`transition-transform ${
                                showProductOptions ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                        </div>

                        {showProductOptions && (
                          <>
                            <button
                              type="button"
                              aria-label="إغلاق قائمة الأصناف"
                              className="fixed inset-0 z-10 cursor-default"
                              onClick={() =>
                                setShowProductOptions(false)
                              }
                            />

                            <div className="absolute right-0 top-full z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                              {filteredFormProducts.length === 0 ? (
                                <div className="p-4 text-center text-sm text-slate-500">
                                  لا توجد أصناف مطابقة للبحث.
                                </div>
                              ) : (
                                filteredFormProducts.map((product) => (
                                  <button
                                    key={product.productId}
                                    type="button"
                                    onClick={() =>
                                      selectFormProduct(product)
                                    }
                                    className={`flex w-full flex-col gap-1 border-b border-slate-100 px-4 py-3 text-right transition last:border-0 hover:bg-amber-50 ${
                                      String(product.productId) ===
                                      String(formProductId)
                                        ? "bg-amber-50"
                                        : ""
                                    }`}
                                  >
                                    <span className="text-sm font-bold text-slate-800">
                                      {product.productName || "صنف بدون اسم"}
                                    </span>

                                    <span className="text-xs text-slate-500">
                                      الباركود: {product.barcode || "—"}
                                      {" · "}
                                      الكود:{" "}
                                      {product.productCode ||
                                        product.itemean ||
                                        "—"}
                                    </span>

                                    <span className="text-xs font-semibold text-amber-700">
                                      {EGG_TYPES[product.eggType] ||
                                        "نوع البيض غير محدد"}
                                    </span>
                                  </button>
                                ))
                              )}
                            </div>
                          </>
                        )}
                      </div>

                      <p className="mt-1.5 text-xs text-slate-400">
                        يمكنك البحث بالاسم أو الباركود، أو فتح القائمة واختيار
                        الصنف مباشرة.
                      </p>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-500">
                        نوع البيض
                      </label>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold">
                        {EGG_TYPES[selectedFormProduct?.eggType] ||
                          "يُحدد من تصنيف الصنف"}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-212.5 text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500">
                        <tr>
                          <th className="px-4 py-3 text-right">
                            منطقة البيع
                          </th>

                          <th className="px-4 py-3 text-right">
                            هامش الربح %
                          </th>

                          <th className="px-4 py-3 text-right">
                            مبلغ إضافي (جنيه)
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {categories.map((category) => (
                          <tr key={category}>
                            <td className="px-4 py-2.5 font-bold text-slate-700">
                              {category}
                            </td>

                            <td className="px-4 py-2">
                              <input
                                className={inputClass}
                                type="number"
                                min="0"
                                max="1000"
                                step="0.01"
                                placeholder="مثال: 20"
                                value={
                                  formMargins[category]?.profitMargin ?? ""
                                }
                                onChange={(e) =>
                                  updateFormMargin(
                                    category,
                                    "profitMargin",
                                    e.target.value,
                                  )
                                }
                              />
                            </td>

                            <td className="px-4 py-2">
                              <input
                                className={inputClass}
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  formMargins[category]?.additionalAmount ??
                                  "0"
                                }
                                onChange={(e) =>
                                  updateFormMargin(
                                    category,
                                    "additionalAmount",
                                    e.target.value,
                                  )
                                }
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
                >
                  إلغاء
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  <Save size={17} />

                  {saving
                    ? "جارٍ الحفظ..."
                    : editingMargin
                      ? "حفظ التعديل"
                      : "إنشاء الإصدارات"}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                منتجات البيض وأسعار البيع
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                التكلفة محسوبة من أحدث بورصة متاحة حتى التاريخ المحدد وأعلى
                تكلفة فعلية لمعاملات الموردين.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <div className="relative">
                <Search
                  size={16}
                  className="absolute right-3 top-3 text-slate-400"
                />

                <input
                  className={`${inputClass} pr-9`}
                  placeholder="بحث بالاسم أو الباركود"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className={inputClass}
                value={eggTypeFilter}
                onChange={(e) => setEggTypeFilter(e.target.value)}
              >
                <option value="ALL">كل أنواع البيض</option>

                {Object.entries(EGG_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                className={inputClass}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="ALL">كل المناطق / كل الهوامش</option>

                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">
              <RefreshCw className="mx-auto mb-3 animate-spin" />
              جارٍ تحميل بيانات البيض...
            </div>
          ) : visibleProducts.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              لا توجد منتجات مطابقة لبحثك.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-312.5 text-sm">
                <thead className="bg-slate-50 text-xs font-bold text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-right">الصنف</th>
                    <th className="px-4 py-3 text-right">نوع البيض</th>
                    <th className="px-4 py-3 text-right">الباركود</th>
                    <th className="px-4 py-3 text-right">التكلفة</th>
                    <th className="px-4 py-3 text-right">المورد الأعلى</th>
                    <th className="px-4 py-3 text-right">سعر البورصة</th>
                    <th className="px-4 py-3 text-right">
                      هوامش وأسعار البيع
                    </th>
                    <th className="px-4 py-3 text-center">إجراء</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {visibleProducts.map((product) => (
                    <tr
                      key={product.productId}
                      className="align-top hover:bg-amber-50/30"
                    >
                      <td className="px-4 py-4">
                        <div className="font-bold text-slate-900">
                          {product.productName || "صنف بدون اسم"}
                        </div>

                        <div className="mt-1 text-xs text-slate-400">
                          كود:{" "}
                          {product.productCode ||
                            product.itemean ||
                            product.productId}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                          {EGG_TYPES[product.eggType] || "غير محدد"}
                        </span>
                      </td>

                      <td className="px-4 py-4 font-mono text-xs text-slate-600">
                        {product.barcode || "—"}
                      </td>

                      <td className="px-4 py-4">
                        <div className="font-extrabold text-slate-900">
                          {money(product.highestCost)}
                        </div>

                        <div className="mt-1 text-[11px] text-slate-400">
                          {product.baseUnit || ""}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="font-semibold text-slate-700">
                          {product.highestSupplier?.supplierName ||
                            (product.supplierId
                              ? `مورد ${product.supplierId}`
                              : "غير متاح")}
                        </div>

                        <div className="mt-1 text-xs text-slate-400">
                          {product.priceSource || "لا توجد معاملة مورد فعالة"}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="font-bold text-slate-700">
                          {money(product.exchangePrice)}
                        </div>

                        <div className="mt-1 text-xs text-slate-400">
                          {product.exchangeMarketType || "—"} ·{" "}
                          {formatDate(product.exchangeDate)}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="grid min-w-110 grid-cols-2 gap-2 xl:grid-cols-3">
                          {(product.categoryData || []).map((item) => (
                            <div
                              key={item.category}
                              className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-slate-500">
                                  {item.category}
                                </span>

                                <span className="text-[11px] font-bold text-amber-700">
                                  {item.profitMargin === null
                                    ? "بدون هامش"
                                    : `${number(item.profitMargin).toFixed(
                                        2,
                                      )}%`}
                                </span>
                              </div>

                              <div className="mt-1 font-extrabold text-slate-800">
                                {money(item.sellingPrice)}{" "}
                                <span className="text-[10px] font-normal text-slate-400">
                                  جنيه
                                </span>
                              </div>

                              {item.marginId && (
                                <div className="mt-1 flex gap-1">
                                  <button
                                    onClick={() =>
                                      openEdit({
                                        id: item.marginId,
                                        productId: product.productId,
                                        productName: product.productName,
                                        eggType: product.eggType,
                                        sellingCategory: item.category,
                                        profitMargin: item.profitMargin,
                                        additionalAmount:
                                          item.additionalAmount,
                                      })
                                    }
                                    className="rounded-md p-1 text-blue-600 hover:bg-blue-50"
                                    title="تعديل الهامش"
                                  >
                                    <Pencil size={13} />
                                  </button>

                                  <button
                                    onClick={() =>
                                      deleteMargin({
                                        id: item.marginId,
                                        sellingCategory: item.category,
                                      })
                                    }
                                    className="rounded-md p-1 text-rose-600 hover:bg-rose-50"
                                    title="تعطيل الهامش"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>

                      <td className="px-4 py-4 text-center">
                        <button
                          onClick={() => openCreate(product.productId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
                        >
                          <Plus size={14} />
                          إصدار جديد
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
            <span>
              عدد النتائج: {visibleProducts.length} من {products.length}
            </span>

            <span>التاريخ المستخدم للتكلفة: {formatDate(selectedDate)}</span>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <button
            onClick={() => setShowHistory((value) => !value)}
            className="flex w-full items-center justify-between gap-3 p-5 text-right hover:bg-slate-50"
          >
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-slate-100 p-3 text-slate-700">
                <History size={20} />
              </div>

              <div>
                <h2 className="font-extrabold text-slate-900">
                  السجل التاريخي لهوامش ربح البيض
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  تاريخ إنشاء الإصدارات وتعديلها وتعطيلها
                </p>
              </div>
            </div>

            <ChevronDown
              size={19}
              className={`text-slate-400 transition ${
                showHistory ? "rotate-180" : ""
              }`}
            />
          </button>

          {showHistory && (
            <div className="border-t border-slate-100">
              <div className="grid gap-2 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2">
                <select
                  className={inputClass}
                  value={historyCategory}
                  onChange={(e) => setHistoryCategory(e.target.value)}
                >
                  <option value="ALL">كل مناطق البيع</option>

                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>

                <input
                  className={inputClass}
                  type="date"
                  value={historyDate}
                  onChange={(e) => setHistoryDate(e.target.value)}
                />
              </div>

              {history.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  لا توجد عمليات تاريخية مطابقة.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-225 text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3 text-right">التاريخ</th>
                        <th className="px-4 py-3 text-right">الصنف</th>
                        <th className="px-4 py-3 text-right">نوع البيض</th>
                        <th className="px-4 py-3 text-right">المنطقة</th>
                        <th className="px-4 py-3 text-right">الهامش</th>
                        <th className="px-4 py-3 text-right">الإضافي</th>
                        <th className="px-4 py-3 text-right">العملية</th>
                        <th className="px-4 py-3 text-right">المستخدم</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {history.map((item) => (
                        <tr key={item.historyId}>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {formatDate(item.changedAt)}
                          </td>

                          <td className="px-4 py-3 font-semibold">
                            {item.productName || item.barcode}
                          </td>

                          <td className="px-4 py-3">
                            {EGG_TYPES[item.eggType] || item.eggType}
                          </td>

                          <td className="px-4 py-3">
                            {item.sellingCategory}
                          </td>

                          <td className="px-4 py-3 font-bold">
                            {number(item.profitMargin).toFixed(2)}%
                          </td>

                          <td className="px-4 py-3">
                            {money(item.additionalAmount)}
                          </td>

                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                                item.actionType === "CREATE"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : item.actionType === "UPDATE"
                                    ? "bg-blue-50 text-blue-700"
                                    : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {item.actionType === "CREATE"
                                ? "إضافة"
                                : item.actionType === "UPDATE"
                                  ? "تعديل / إيقاف إصدار"
                                  : "حذف"}
                            </span>
                          </td>

                          <td className="px-4 py-3 text-slate-500">
                            {item.changedByUserCode ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default EggSellingPrices;