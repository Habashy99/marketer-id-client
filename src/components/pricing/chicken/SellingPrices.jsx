
import { Fragment, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../header.jsx";
import { sendHttpReq } from "../../../lib/httpHandler";

const TODAY = new Date().toISOString().slice(0, 10);

const CATEGORIES = [
  "الإسكندرية",
  "القاهرة",
  "المنصورة",
  "الساحل الشمالي",
  "الغردقة",
  "الجيزة",
  "أسيوط",
];

/* -------------------------------------------------------------------------- */
/* API                                                                         */
/* -------------------------------------------------------------------------- */

const API_BASE = "/selling-prices";

const apiRequest = async (path, method = "GET", body) => {
  const response = await sendHttpReq(`${API_BASE}${path}`, method, body);
  const data = response?.data ?? response;

  if (data?.success === false) {
    throw new Error(data.message || "حدث خطأ أثناء تنفيذ الطلب.");
  }

  return data;
};

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

const toText = (value) => String(value ?? "").trim();

const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const formatDate = (value) => {
  if (!value) return "-";

  const date = String(value).slice(0, 10);
  const [year, month, day] = date.split("-");

  return year && month && day ? `${day}/${month}/${year}` : date;
};

const money = (value) =>
  Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatPrice = (value) =>
  Number.isFinite(Number(value))
    ? Math.round(Number(value)).toLocaleString("en-US")
    : "-";

const getPreviousDate = (date) => {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() - 1);

  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
  ].join("-");
};

const getNextDate = (date) => {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + 1);

  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
  ].join("-");
};

const getPeriodStatus = (period) => {
  const startDate = toText(period?.startDate).slice(0, 10);
  const endDate = toText(period?.endDate).slice(0, 10);

  if (startDate > TODAY) return "قادمة";
  if (endDate && endDate < TODAY) return "منتهية";

  return "مستمرة";
};

const getPeriodStatusClass = (period) => {
  const status = getPeriodStatus(period);

  if (status === "قادمة") return "bg-blue-100 text-blue-700";
  if (status === "منتهية") return "bg-slate-100 text-slate-600";

  return "bg-green-100 text-green-700";
};

const createEmptyCategoryMargins = () =>
  Object.fromEntries(CATEGORIES.map((category) => [category, ""]));

const getProductName = (product) =>
  toText(product?.productName || product?.name || product?.a_name) ||
  "منتج بدون اسم";

const getProductCode = (product) =>
  toText(
    product?.productCode ||
      product?.code ||
      product?.itemean ||
      product?.barcode ||
      product?.productId,
  );

const getProductId = (product) => toText(product?.productId ?? product?.id);

/* -------------------------------------------------------------------------- */
/* Product Eligibility                                                        */
/* -------------------------------------------------------------------------- */

const isMarginEligibleProduct = (product) => {
  if (!product) return false;

  const category = String(
    product.productCategory ??
      product.ProductCategory ??
      product.category ??
      product.Category ??
      "",
  )
    .trim()
    .toUpperCase();

  if (category === "RAW_MATERIAL") return false;

  if (["MANUFACTURED", "PACKED", "POULTRY"].includes(category)) {
    return true;
  }

  return false;
};

/* -------------------------------------------------------------------------- */
/* Normalizers                                                                 */
/* -------------------------------------------------------------------------- */

const normalizeMargin = (item) => ({
  ...item,
  id: item.id,
  productId: toText(item.productId),
  category: item.sellingCategory || item.category,
  profitMargin: Number(item.profitMargin),
  startDate: toText(item.startDate).slice(0, 10),
  endDate: item.endDate ? toText(item.endDate).slice(0, 10) : null,
});

const normalizeHistoryItem = (item) => ({
  ...normalizeMargin(item),
  product: {
    id: toText(item.productId),
    name: item.productName || "منتج بدون اسم",
    code: item.productCode || item.itemean || item.barcode || "",
  },
});

const normalizeSupplier = (supplier) => ({
  supplierId: supplier.supplierId,
  supplierName: supplier.supplierName || "غير محدد",
  supplierEnglishName: supplier.supplierEnglishName || "",
  supplierCode: supplier.supplierEnglishName || supplier.supplierId || "-",
  exchangePrice: toNumber(supplier.exchangePrice),
  exchangePriceType:
    supplier.exchangePrice !== null && supplier.exchangePrice !== undefined
      ? "سعر المورد"
      : "غير متاح",
  factor: toNumber(
    supplier.appliedFactor ?? supplier.highestFactor ?? supplier.baseFactor,
  ),

  // التكلفة الإضافية الخاصة بالمورد
  // في حالة عدم وجودها يتم عرض صفر
  additionalAmount:
    toNumber(
      supplier.appliedAdditionalAmount ??
        supplier.additionalAmount ??
        supplier.baseAdditionalAmount ??
        supplier.highestAdditionalAmount,
    ) ?? 0,

  cost: toNumber(supplier.cost),
  isManufacturingCost: Boolean(supplier.isManufacturingCost),
});

const normalizeCostInfo = (product) => {
  if (product?.highestCost === null || product?.highestCost === undefined) {
    return null;
  }

  const suppliers = Array.isArray(product.suppliers)
    ? product.suppliers.map(normalizeSupplier)
    : [];

  const highestSupplierSource =
    product.highestSupplier ||
    suppliers.find(
      (supplier) => supplier.cost === Number(product.highestCost),
    );

  // توحيد بيانات المورد الأعلى حتى لو رجع من API بشكل منفصل
  const highestSupplier = highestSupplierSource
    ? normalizeSupplier(highestSupplierSource)
    : null;

  const exchange = product.exchange || {};

  return {
    exchangeDate: exchange.exchangeDate || null,
    exchangePrice: toNumber(exchange.exchangePrice),
    exchangePriceType: exchange.exchangeType || product.exchangeType || "-",
    highestCost: Number(product.highestCost),
    cost: Number(product.highestCost),

    relatedSupplierCount: suppliers.filter(
      (supplier) => !supplier.isManufacturingCost,
    ).length,

    supplierCosts: suppliers,

    supplier: {
      id: highestSupplier?.supplierId || null,
      name: highestSupplier?.supplierName || "غير محدد",
      code:
        highestSupplier?.supplierEnglishName ||
        highestSupplier?.supplierId ||
        "-",
    },

    factor: toNumber(highestSupplier?.factor),

    // التكلفة الإضافية للمورد صاحب أعلى تكلفة
    additionalAmount: toNumber(highestSupplier?.additionalAmount) ?? 0,
  };
};

const mapCostProduct = (product) => {
  const margins = product.margins || {};
  const sellingPrices = product.sellingPrices || {};

  const categoryData = CATEGORIES.map((category) => {
    const margin = margins[category] || null;

    const profitMargin =
      margin?.profitMargin === undefined || margin?.profitMargin === null
        ? null
        : Number(margin.profitMargin);

    const sellingPrice =
      sellingPrices[category] === undefined || sellingPrices[category] === null
        ? null
        : Number(sellingPrices[category]);

    const cost = toNumber(product.highestCost);

    return {
      category,
      period: margin
        ? {
            id: margin.id,
            productId: product.productId,
            category,
            profitMargin,
            startDate: margin.startDate,
            endDate: margin.endDate,
          }
        : null,
      profitMargin,
      sellingPrice,
      profit:
        cost !== null && sellingPrice !== null ? sellingPrice - cost : null,
    };
  });

  return {
    ...product,
    id: toText(product.productId),
    name: getProductName(product),
    code: getProductCode(product),
    barcode: toText(product.barcode),
    itemean: toText(product.itemean),
    cost: toNumber(product.highestCost),
    costInfo: normalizeCostInfo(product),
    categoryData,
  };
};

/* -------------------------------------------------------------------------- */
/* Component                                                                   */
/* -------------------------------------------------------------------------- */

function SellingPrices() {
  const navigate = useNavigate();

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:ring-4 focus:ring-orange-100";

  const buttonClass =
    "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition active:scale-[0.98]";

  /* ---------------------------------------------------------------------- */
  /* Database Data                                                          */
  /* ---------------------------------------------------------------------- */

  const [products, setProducts] = useState([]);
  const [costProducts, setCostProducts] = useState([]);
  const [margins, setMargins] = useState([]);
  const [historyData, setHistoryData] = useState([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [notice, setNotice] = useState({
    type: "",
    message: "",
  });

  const showNotice = (message, type = "error") => {
    setNotice({ type, message });
  };

  const clearNotice = () => {
    setNotice({ type: "", message: "" });
  };

  const [selectedDate, setSelectedDate] = useState(TODAY);

  /* ---------------------------------------------------------------------- */
  /* History Filters                                                        */
  /* ---------------------------------------------------------------------- */

  const [showHistory, setShowHistory] = useState(false);
  const [historyCategory, setHistoryCategory] = useState("");
  const [showAllHistoryCategories, setShowAllHistoryCategories] =
    useState(true);
  const [historyStartDate, setHistoryStartDate] = useState(TODAY);

  /* ---------------------------------------------------------------------- */
  /* Main Filters                                                           */
  /* ---------------------------------------------------------------------- */

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [showAllCategories, setShowAllCategories] = useState(false);

  /* ---------------------------------------------------------------------- */
  /* Form State                                                             */
  /* ---------------------------------------------------------------------- */

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [reviewingHistoryId, setReviewingHistoryId] = useState(null);
  const [reviewCostProducts, setReviewCostProducts] = useState([]);

  const [form, setForm] = useState({
    productId: "",
    category: CATEGORIES[0],
    startDate: TODAY,
    profitMargin: "",
    categoryMargins: createEmptyCategoryMargins(),
  });

  /* ---------------------------------------------------------------------- */
  /* Load Products                                                          */
  /* ---------------------------------------------------------------------- */

  const loadProducts = async (date = selectedDate) => {
    const response = await apiRequest(
      `/costs?date=${encodeURIComponent(date)}`,
    );

    const eligibleProducts = Array.isArray(response.products)
      ? response.products.filter(isMarginEligibleProduct)
      : [];

    setProducts(eligibleProducts);

    return eligibleProducts;
  };

  /* ---------------------------------------------------------------------- */
  /* Load Costs                                                             */
  /* ---------------------------------------------------------------------- */

  const loadCosts = async (date = selectedDate) => {
    const response = await apiRequest(
      `/costs?date=${encodeURIComponent(date)}`,
    );

    const eligibleProducts = Array.isArray(response.products)
      ? response.products.filter(isMarginEligibleProduct)
      : [];

    setCostProducts(eligibleProducts);

    return eligibleProducts;
  };

  /* ---------------------------------------------------------------------- */
  /* Load Margins                                                           */
  /* ---------------------------------------------------------------------- */

  const loadMargins = async (date = selectedDate) => {
    const response = await apiRequest(
      `/margins?date=${encodeURIComponent(date)}`,
    );

    const loadedMargins = Array.isArray(response.margins)
      ? response.margins.map(normalizeMargin)
      : [];

    setMargins(loadedMargins);

    return loadedMargins;
  };

  /* ---------------------------------------------------------------------- */
  /* Load History                                                           */
  /* ---------------------------------------------------------------------- */

  const loadHistory = async () => {
    const params = new URLSearchParams();

    if (historyCategory) {
      params.set("category", historyCategory);
    }

    const response = await apiRequest(`/history?${params.toString()}`);

    const loadedHistory = Array.isArray(response.history)
      ? response.history.map(normalizeHistoryItem)
      : [];

    setHistoryData(loadedHistory);

    return loadedHistory;
  };

  /* ---------------------------------------------------------------------- */
  /* Refresh Page Data                                                      */
  /* ---------------------------------------------------------------------- */

  const refreshPageData = async (date = selectedDate) => {
    setLoading(true);
    setError("");

    try {
      const [costsResponse, marginsResponse] = await Promise.all([
        apiRequest(`/costs?date=${encodeURIComponent(date)}`),
        apiRequest(`/margins?date=${encodeURIComponent(date)}`),
      ]);

      const eligibleProducts = Array.isArray(costsResponse.products)
        ? costsResponse.products.filter(isMarginEligibleProduct)
        : [];

      setProducts(eligibleProducts);
      setCostProducts(eligibleProducts);

      setMargins(
        Array.isArray(marginsResponse.margins)
          ? marginsResponse.margins.map(normalizeMargin)
          : [],
      );
    } catch (requestError) {
      console.error("[SellingPrices] Refresh error:", requestError);

      setError(requestError.message || "حدث خطأ أثناء تحميل بيانات الأسعار.");
    } finally {
      setLoading(false);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Initial Loading / Date Change                                          */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    refreshPageData(selectedDate);
  }, [selectedDate]);

  /* ---------------------------------------------------------------------- */
  /* History Loading                                                        */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    if (!showHistory) return;

    loadHistory().catch((requestError) => {
      console.error("[SellingPrices] History error:", requestError);
      setError(requestError.message || "حدث خطأ أثناء تحميل السجل التاريخي.");
    });
  }, [showHistory, historyCategory]);

  /* ---------------------------------------------------------------------- */
  /* Current Product List                                                   */
  /* ---------------------------------------------------------------------- */

  const currentRows = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return costProducts.map(mapCostProduct).filter((product) => {
      if (!keyword) return true;

      return `${product.barcode} ${product.itemean} ${product.name} ${product.code}`
        .toLowerCase()
        .includes(keyword);
    });
  }, [costProducts, search]);

  const filteredRows = useMemo(() => {
    if (!selectedCategory && !showAllCategories) return [];

    if (showAllCategories) return currentRows;

    return currentRows.map((product) => ({
      ...product,
      categoryData: product.categoryData.filter(
        (item) => item.category === selectedCategory,
      ),
    }));
  }, [currentRows, selectedCategory, showAllCategories]);

  /* ---------------------------------------------------------------------- */
  /* Statistics                                                             */
  /* ---------------------------------------------------------------------- */

  const stats = useMemo(() => {
    const availableProducts = currentRows.filter(
      (item) => item.cost !== null,
    ).length;

    const activeMargins = currentRows.reduce(
      (total, product) =>
        total +
        product.categoryData.filter((item) => item.profitMargin !== null)
          .length,
      0,
    );

    const averageMarginValues = currentRows.flatMap((product) =>
      product.categoryData
        .filter((item) => item.profitMargin !== null)
        .map((item) => item.profitMargin),
    );

    const averageMargin = averageMarginValues.length
      ? averageMarginValues.reduce((sum, value) => sum + value, 0) /
        averageMarginValues.length
      : 0;

    return {
      products: products.length,
      availableProducts,
      activeMargins,
      averageMargin,
    };
  }, [currentRows, products.length]);

  /* ---------------------------------------------------------------------- */
  /* History                                                                */
  /* ---------------------------------------------------------------------- */

  const history = useMemo(() => {
    if (!historyCategory && !showAllHistoryCategories) return [];

    const keyword = search.trim().toLowerCase();

    return historyData
      .filter((item) => {
        const matchesCategory =
          showAllHistoryCategories || item.category === historyCategory;

        const matchesStartDate =
          !historyStartDate || item.startDate >= historyStartDate;

        const matchesSearch =
          !keyword ||
          `${item.product?.name} ${item.product?.code} ${item.barcode} ${item.itemean}`
            .toLowerCase()
            .includes(keyword);

        return matchesCategory && matchesStartDate && matchesSearch;
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [
    historyData,
    search,
    historyCategory,
    showAllHistoryCategories,
    historyStartDate,
  ]);

  /* ---------------------------------------------------------------------- */
  /* Reviewed History Details                                               */
  /* ---------------------------------------------------------------------- */

  const reviewedDetails = useMemo(() => {
    if (!reviewingHistoryId) return null;

    const historyItem = historyData.find(
      (item) => String(item.id) === String(reviewingHistoryId),
    );

    if (!historyItem) return null;

    const costProduct = reviewCostProducts.find(
      (product) => String(product.productId) === String(historyItem.productId),
    );

    const mapped = costProduct ? mapCostProduct(costProduct) : null;

    return {
      product: {
        name: historyItem.product?.name || "منتج بدون اسم",
        code: historyItem.product?.code || "",
      },
      reviewDate: historyItem.startDate,
      costInfo: mapped?.costInfo || null,
      categoryData:
        mapped?.categoryData ||
        CATEGORIES.map((category) => ({
          category,
          profitMargin: null,
          sellingPrice: null,
          profit: null,
        })),
    };
  }, [reviewingHistoryId, historyData, reviewCostProducts]);

  /* ---------------------------------------------------------------------- */
  /* Load Historical Cost Details                                           */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    if (!reviewingHistoryId) {
      setReviewCostProducts([]);
      return;
    }

    const historyItem = historyData.find(
      (item) => String(item.id) === String(reviewingHistoryId),
    );

    if (!historyItem?.startDate) return;

    let cancelled = false;

    apiRequest(`/costs?date=${encodeURIComponent(historyItem.startDate)}`)
      .then((response) => {
        if (cancelled) return;

        const eligibleProducts = Array.isArray(response.products)
          ? response.products.filter(isMarginEligibleProduct)
          : [];

        setReviewCostProducts(eligibleProducts);
      })
      .catch((requestError) => {
        console.error("[SellingPrices] Review costs error:", requestError);

        if (!cancelled) {
          setReviewCostProducts([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reviewingHistoryId, historyData]);

  /* ---------------------------------------------------------------------- */
  /* Form Helpers                                                           */
  /* ---------------------------------------------------------------------- */

  const resetForm = (date = selectedDate) => {
    setForm({
      productId: "",
      category: selectedCategory || CATEGORIES[0],
      startDate: date,
      profitMargin: "",
      categoryMargins: createEmptyCategoryMargins(),
    });

    setEditingId(null);
  };

  const openAddForm = (
    productId = "",
    category = selectedCategory || CATEGORIES[0],
    date = selectedDate,
  ) => {
    clearNotice();

    setForm({
      productId: String(productId || ""),
      category,
      startDate: date,
      profitMargin: "",
      categoryMargins: createEmptyCategoryMargins(),
    });

    setEditingId(null);
    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  /* ---------------------------------------------------------------------- */
  /* Edit Margin                                                            */
  /* ---------------------------------------------------------------------- */

  const handleEdit = (item) => {
    if (!item) return;

    clearNotice();

    if (item.endDate && item.endDate < TODAY) {
      showNotice(
        "هذه فترة تاريخية منتهية ولا يمكن تعديلها. يمكنك إنشاء فترة جديدة.",
        "warning",
      );
      return;
    }

    const productId = toText(item.productId);

    const relatedProduct = products.find(
      (product) => getProductId(product) === productId,
    );

    if (!relatedProduct) {
      showNotice("تعذر العثور على المنتج المرتبط بفترة هامش الربح.");
      return;
    }

    const newStartDate =
      selectedDate > item.startDate
        ? selectedDate
        : getNextDate(item.startDate);

    setEditingId(item.id);

    setForm({
      productId,
      category: item.category,
      startDate: newStartDate,
      profitMargin: String(item.profitMargin),
      categoryMargins: createEmptyCategoryMargins(),
    });

    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  /* ---------------------------------------------------------------------- */
  /* Submit Form                                                            */
  /* ---------------------------------------------------------------------- */

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving) return;

    clearNotice();

    const productId = toText(form.productId);

    const product = products.find((item) => getProductId(item) === productId);

    if (!product) {
      showNotice("يرجى اختيار منتج صحيح من قائمة المنتجات.");
      return;
    }

    if (!form.startDate) {
      showNotice("يرجى تحديد تاريخ بداية الفترة.");
      return;
    }

    setSaving(true);

    try {
      /* ---------------------------------------------------------------- */
      /* Edit Existing Margin                                              */
      /* ---------------------------------------------------------------- */

      if (editingId !== null) {
        const profitMargin = Number(form.profitMargin);

        if (
          form.profitMargin === "" ||
          !Number.isFinite(profitMargin) ||
          profitMargin < 0 ||
          profitMargin > 1000
        ) {
          showNotice("يرجى إدخال هامش ربح صحيح.");
          return;
        }

        const editingPeriod = margins.find(
          (item) => String(item.id) === String(editingId),
        );

        if (!editingPeriod) {
          showNotice("الفترة المطلوب تعديلها غير موجودة.");
          return;
        }

        if (form.startDate <= editingPeriod.startDate) {
          showNotice(
            `يجب اختيار تاريخ بعد ${formatDate(editingPeriod.startDate)}.`,
          );
          return;
        }

        await apiRequest(`/margins/${editingId}`, "PUT", {
          profitMargin,
          startDate: form.startDate,
          endDate: null,
        });

        await refreshPageData(form.startDate);
        await loadHistory();

        setSelectedDate(form.startDate);
        resetForm(form.startDate);
        setShowForm(false);

        showNotice("تم حفظ تعديل هامش الربح بنجاح.", "success");
        return;
      }

      /* ---------------------------------------------------------------- */
      /* Add Margins for All Categories                                    */
      /* ---------------------------------------------------------------- */

      const categoryValues = CATEGORIES.map((category) => ({
        sellingCategory: category,
        profitMargin: form.categoryMargins?.[category] ?? "",
      }));

      const missingCategories = categoryValues.filter(
        (item) => item.profitMargin === "",
      );

      if (missingCategories.length > 0) {
        showNotice(
          `يرجى إدخال هوامش الربح لجميع الفئات. الفئات الناقصة: ${missingCategories
            .map((item) => item.sellingCategory)
            .join("، ")}`,
        );
        return;
      }

      const invalidCategory = categoryValues.find((item) => {
        const value = Number(item.profitMargin);

        return !Number.isFinite(value) || value < 0 || value > 1000;
      });

      if (invalidCategory) {
        showNotice(
          `هامش الربح في فئة "${invalidCategory.sellingCategory}" غير صحيح.`,
        );
        return;
      }

      await apiRequest("/margins", "POST", {
        productId,
        startDate: form.startDate,
        endDate: null,
        margins: categoryValues.map((item) => ({
          sellingCategory: item.sellingCategory,
          profitMargin: Number(item.profitMargin),
        })),
      });

      await refreshPageData(form.startDate);
      await loadHistory();

      setSelectedDate(form.startDate);
      resetForm(form.startDate);
      setShowForm(false);

      showNotice(
        `تم حفظ هوامش الربح لجميع الفئات (${CATEGORIES.length}) للمنتج "${getProductName(product)}" بنجاح.`,
        "success",
      );
    } catch (requestError) {
      console.error("[SellingPrices] Saving margins error:", requestError);

      showNotice(
        requestError.message || "حدث خطأ أثناء حفظ هوامش الربح.",
      );
    } finally {
      setSaving(false);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Delete Period                                                          */
  /* ---------------------------------------------------------------------- */

  const deletePeriod = async (id) => {
    if (!window.confirm("هل تريد حذف فترة هامش الربح هذه؟")) {
      return;
    }

    clearNotice();

    try {
      await apiRequest(`/margins/${id}`, "DELETE");

      setMargins((previous) =>
        previous.filter((item) => String(item.id) !== String(id)),
      );

      await loadHistory();

      if (String(editingId) === String(id)) {
        resetForm();
        setShowForm(false);
      }

      if (String(reviewingHistoryId) === String(id)) {
        setReviewingHistoryId(null);
      }

      showNotice("تم حذف فترة هامش الربح بنجاح.", "success");
    } catch (requestError) {
      console.error("[SellingPrices] Deleting margin error:", requestError);

      showNotice(
        requestError.message || "تعذر حذف فترة هامش الربح.",
      );
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Statistics Cards                                                       */
  /* ---------------------------------------------------------------------- */

  const statCards = [
    {
      title: "إجمالي الأصناف",
      value: stats.products,
      description: "عدد المنتجات المؤهلة لهامش الربح",
      icon: "📦",
      color: "text-blue-700",
      bg: "bg-blue-50",
    },
    {
      title: "الأصناف ذات التكلفة",
      value: stats.availableProducts,
      description: "أصناف لها تكلفة محسوبة",
      icon: "💰",
      color: "text-green-700",
      bg: "bg-green-50",
    },
    {
      title: "هوامش الربح السارية",
      value: stats.activeMargins,
      description: "هوامش مستقلة حسب الصنف والفئة",
      icon: "📊",
      color: "text-orange-700",
      bg: "bg-orange-50",
    },
    {
      title: "متوسط هامش الربح",
      value: `${money(stats.averageMargin)}%`,
      description: "متوسط الهوامش المعروضة",
      icon: "📈",
      color: "text-purple-700",
      bg: "bg-purple-50",
    },
  ];

  const displayedCategories = showAllCategories
    ? CATEGORIES
    : selectedCategory
      ? [selectedCategory]
      : [];

  /* ---------------------------------------------------------------------- */
  /* Render                                                                  */
  /* ---------------------------------------------------------------------- */

  return (
    <>
      <div className="sticky top-0 z-50">
        <Header user={true} />
      </div>

      <main
        dir="rtl"
        className="min-h-screen bg-slate-100 px-3 py-6 md:px-6 md:py-8"
      >
        <div className="mx-auto max-w-[1900px]">
          {/* Page Header */}

          <div className="mb-7 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
                <span>نظام التسعير</span>
                <span>/</span>
                <span className="font-semibold text-orange-600">
                  هامش ربح الأصناف
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-100 text-2xl">
                  📊
                </div>

                <div>
                  <h1 className="text-2xl font-extrabold text-slate-800 md:text-3xl">
                    هامش ربح الأصناف
                  </h1>

                  <p className="mt-2 text-sm text-slate-500">
                    إدارة هوامش الربح وأسعار البيع بشكل مستقل لكل صنف وفئة.
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate("/pricing/poultry")}
              className={`${buttonClass} border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50`}
            >
              ← إدارة قطاع الدواجن
            </button>
          </div>

          {/* Page Notifications */}

          {notice.message && (
            <div
              role="status"
              aria-live="polite"
              className={`mb-5 flex items-start justify-between gap-4 rounded-xl border p-4 text-sm font-semibold ${
                notice.type === "success"
                  ? "border-green-200 bg-green-50 text-green-700"
                  : notice.type === "warning"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="text-lg">
                  {notice.type === "success"
                    ? "✓"
                    : notice.type === "warning"
                      ? "⚠"
                      : "!"}
                </span>

                <p className="whitespace-pre-line leading-6">
                  {notice.message}
                </p>
              </div>

              <button
                type="button"
                onClick={clearNotice}
                aria-label="إغلاق الإشعار"
                className="shrink-0 rounded-lg px-2 py-1 text-lg leading-none opacity-70 transition hover:bg-black/5 hover:opacity-100"
              >
                ×
              </button>
            </div>
          )}

          {/* Error / Loading */}

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}

              <button
                type="button"
                onClick={() => refreshPageData(selectedDate)}
                className="mr-3 font-bold underline"
              >
                إعادة المحاولة
              </button>
            </div>
          )}

          {loading && (
            <div className="mb-5 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm font-semibold text-blue-700">
              جارٍ تحميل بيانات التسعير من قاعدة البيانات...
            </div>
          )}

          {/* Statistics */}

          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map((stat) => (
              <div
                key={stat.title}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-500">
                      {stat.title}
                    </p>

                    <p className={`mt-2 text-2xl font-extrabold ${stat.color}`}>
                      {stat.value}
                    </p>
                  </div>

                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-xl text-xl ${stat.bg}`}
                  >
                    {stat.icon}
                  </div>
                </div>

                <p className="mt-2 text-xs text-slate-400">
                  {stat.description}
                </p>
              </div>
            ))}
          </div>

          {/* Settings */}

          <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 md:px-6">
              <div>
                <h2 className="font-extrabold text-slate-800">
                  إعدادات عرض الأسعار
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  اختر تاريخ التسعير والفئة المطلوب مراجعتها.
                </p>
              </div>

              <span className="rounded-full bg-green-50 px-3 py-2 text-xs font-bold text-green-700">
                ● التكلفة من قاعدة البيانات
              </span>
            </div>

            <div className="flex flex-col gap-4 p-5 md:flex-row md:flex-wrap md:items-end md:px-6">
              <div className="w-full md:max-w-xs">
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  تاريخ التسعير
                </label>

                <input
                  type="date"
                  value={selectedDate}
                  onChange={(event) => setSelectedDate(event.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="w-full md:max-w-xs">
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  فئة التسعير
                </label>

                <select
                  value={selectedCategory}
                  onChange={(event) => {
                    setSelectedCategory(event.target.value);
                    setShowAllCategories(false);
                  }}
                  className={inputClass}
                >
                  <option value="">اختر الفئة لعرض أسعارها</option>

                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowAllCategories((previous) => {
                    if (previous) {
                      setSelectedCategory("");
                      return false;
                    }

                    setSelectedCategory("");
                    return true;
                  });
                }}
                className={`${buttonClass} ${
                  showAllCategories
                    ? "bg-slate-700 text-white hover:bg-slate-800"
                    : "bg-orange-600 text-white hover:bg-orange-700"
                }`}
              >
                {showAllCategories
                  ? "إخفاء أسعار كل الفئات"
                  : "عرض أسعار كل الفئات"}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (showForm) {
                    resetForm();
                    setShowForm(false);
                  } else {
                    openAddForm();
                  }
                }}
                className={`${buttonClass} ${
                  showForm
                    ? "bg-slate-700 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {showForm ? "× إغلاق النموذج" : "+ إضافة هوامش ربح لمنتج"}
              </button>
            </div>

            {/* Add / Edit Form */}

            {showForm && (
              <div className="border-t border-orange-100 bg-orange-50/40 p-5 md:p-6">
                <div className="mb-5">
                  <h3 className="font-extrabold text-slate-800">
                    {editingId !== null
                      ? "تعديل هامش الربح"
                      : "إضافة هوامش الربح للمنتج"}
                  </h3>

                  <p className="mt-1 text-xs leading-6 text-slate-500">
                    اختر المنتج أولًا، ثم أدخل هامش الربح لكل فئة بشكل مستقل.
                  </p>
                </div>

                {products.length === 0 ? (
                  <div className="rounded-xl border border-orange-200 bg-white p-5 text-sm text-orange-700">
                    لا توجد منتجات مؤهلة لهامش الربح في قاعدة البيانات لهذا
                    التاريخ.
                  </div>
                ) : (
                  <form onSubmit={handleSubmit}>
                    <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-sm font-bold text-slate-700">
                          المنتج
                        </label>

                        <select
                          value={form.productId}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              productId: event.target.value,
                            }))
                          }
                          className={inputClass}
                          disabled={editingId !== null}
                          required
                        >
                          <option value="">اختر المنتج</option>

                          {products.map((product) => {
                            const id = getProductId(product);

                            return (
                              <option key={id} value={id}>
                                {getProductName(product)} -{" "}
                                {getProductCode(product)}
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      <div>
                        <label className="mb-2 block text-sm font-bold text-slate-700">
                          بداية الفترة
                        </label>

                        <input
                          type="date"
                          value={form.startDate}
                          min={
                            editingId !== null
                              ? getNextDate(
                                  margins.find(
                                    (item) =>
                                      String(item.id) === String(editingId),
                                  )?.startDate || TODAY,
                                )
                              : undefined
                          }
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              startDate: event.target.value,
                            }))
                          }
                          className={inputClass}
                          required
                        />
                      </div>
                    </div>

                    {editingId === null ? (
                      <>
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h4 className="font-extrabold text-slate-800">
                              هوامش الربح حسب الفئة
                            </h4>

                            <p className="mt-1 text-xs text-slate-500">
                              أدخل نسبة مستقلة لكل فئة.
                            </p>
                          </div>

                          <span className="rounded-full bg-orange-100 px-3 py-2 text-xs font-bold text-orange-700">
                            {CATEGORIES.length} فئات
                          </span>
                        </div>

                        {form.productId ? (
                          <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
                            المنتج المختار:{" "}
                            <strong>
                              {getProductName(
                                products.find(
                                  (item) =>
                                    getProductId(item) === form.productId,
                                ),
                              )}
                            </strong>
                          </div>
                        ) : (
                          <div className="mb-4 rounded-xl border border-dashed border-orange-300 bg-white p-4 text-center text-sm text-orange-700">
                            اختر المنتج من القائمة بالأعلى لبدء إدخال هوامش
                            الفئات.
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                          {CATEGORIES.map((category, index) => (
                            <div
                              key={category}
                              className="rounded-xl border border-slate-200 bg-white p-4"
                            >
                              <div className="mb-3 flex items-center justify-between gap-2">
                                <label
                                  htmlFor={`margin-${index}`}
                                  className="text-sm font-bold text-slate-700"
                                >
                                  {category}
                                </label>

                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-50 text-xs font-extrabold text-orange-700">
                                  {index + 1}
                                </span>
                              </div>

                              <div className="relative">
                                <input
                                  id={`margin-${index}`}
                                  type="number"
                                  min="0"
                                  max="1000"
                                  step="0.01"
                                  value={form.categoryMargins?.[category] ?? ""}
                                  onChange={(event) =>
                                    setForm((previous) => ({
                                      ...previous,
                                      categoryMargins: {
                                        ...previous.categoryMargins,
                                        [category]: event.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="مثال: 20"
                                  className={`${inputClass} pl-12`}
                                  required
                                  disabled={!form.productId}
                                />

                                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-slate-400">
                                  %
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div>
                        <label className="mb-2 block text-sm font-bold text-slate-700">
                          الفئة: {form.category}
                        </label>

                        <div className="relative max-w-md">
                          <input
                            type="number"
                            min="0"
                            max="1000"
                            step="0.01"
                            value={form.profitMargin}
                            onChange={(event) =>
                              setForm((previous) => ({
                                ...previous,
                                profitMargin: event.target.value,
                              }))
                            }
                            placeholder="مثال: 20"
                            className={`${inputClass} pl-12`}
                            required
                          />

                          <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-slate-400">
                            %
                          </span>
                        </div>

                        <p className="mt-2 text-xs text-slate-500">
                          سيتم تحديث فترة هامش الربح من خلال قاعدة البيانات.
                        </p>
                      </div>
                    )}

                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="submit"
                        disabled={!form.productId || saving}
                        className={`${buttonClass} bg-orange-600 text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50`}
                      >
                        {saving
                          ? "جارٍ الحفظ..."
                          : editingId !== null
                            ? "✓ حفظ التعديل"
                            : "✓ حفظ هوامش الفئات"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          resetForm();
                          setShowForm(false);
                        }}
                        className={`${buttonClass} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
                      >
                        إلغاء
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </section>

          {/* Main Selling Prices Table */}

          <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 lg:flex-row lg:items-center md:px-6">
              <div>
                <h2 className="text-lg font-extrabold text-slate-800">
                  أسعار بيع الأصناف حسب الفئة
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  تاريخ التسعير: {formatDate(selectedDate)}
                  {" • "}
                  {showAllCategories
                    ? "جميع الفئات"
                    : selectedCategory || "لم يتم اختيار فئة"}
                  {" • "}
                  عدد الأصناف: {filteredRows.length}
                </p>
              </div>

              <div className="relative w-full lg:max-w-sm">
                <span className="absolute right-4 top-1/2 -translate-y-1/2">
                  🔍
                </span>

                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="ابحث بالباركود أو اسم الصنف..."
                  className={`${inputClass} pr-11`}
                />
              </div>
            </div>

            {!selectedCategory && !showAllCategories ? (
              <div className="p-12 text-center">
                <div className="mb-3 text-4xl">📊</div>

                <h3 className="font-extrabold text-slate-700">
                  اختر فئة لعرض أسعار الأصناف
                </h3>

                <p className="mt-2 text-sm text-slate-400">
                  يمكنك اختيار فئة التسعير من الإعدادات أو الضغط على عرض أسعار
                  كل الفئات.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-5 border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs text-slate-500 md:px-6">
                  <span>
                    <span className="ml-2 inline-block h-2.5 w-2.5 rounded-full bg-green-500" />
                    سعر بيع متاح
                  </span>

                  <span>
                    <span className="ml-2 inline-block h-2.5 w-2.5 rounded-full bg-orange-500" />
                    هامش الربح
                  </span>

                  <span>
                    <span className="ml-2 inline-block h-2.5 w-2.5 rounded-full bg-blue-500" />
                    تفاصيل التكلفة
                  </span>
                </div>

                <div className="w-full overflow-x-auto">
                  <table className="min-w-225 w-full border-separate border-spacing-0 text-center text-sm">
                    <thead>
                      <tr>
                        <th
                          rowSpan={2}
                          className="sticky right-0 z-30 min-w-14 border-b border-l border-slate-200 bg-slate-800 p-3 text-white"
                        >
                          #
                        </th>

                        <th
                          rowSpan={2}
                          className="sticky right-14 z-30 min-w-32 border-b border-l border-slate-200 bg-slate-800 p-3 text-white"
                        >
                          كود المنتج
                        </th>

                        <th
                          rowSpan={2}
                          className="sticky right-46 z-30 min-w-56 border-b border-l border-slate-200 bg-slate-800 p-3 text-white"
                        >
                          اسم المنتج
                        </th>

                        <th
                          rowSpan={2}
                          className="min-w-64 border-b border-l border-slate-200 bg-blue-700 p-3 text-white"
                        >
                          تفاصيل أعلى تكلفة
                        </th>

                        <th
                          colSpan={displayedCategories.length}
                          className="border-b border-slate-200 bg-orange-600 p-3 text-white"
                        >
                          أسعار البيع وهوامش الربح
                        </th>
                      </tr>

                      <tr>
                        {displayedCategories.map((category) => (
                          <th
                            key={category}
                            className="min-w-44 border-b border-l border-orange-200 bg-orange-50 p-3 font-bold text-orange-800"
                          >
                            {category}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {filteredRows.map((product, index) => (
                        <tr
                          key={product.id}
                          className="group hover:bg-slate-50"
                        >
                          <td className="sticky right-0 z-20 border-b border-l border-slate-200 bg-white p-3 font-bold text-slate-500 group-hover:bg-slate-50">
                            {index + 1}
                          </td>

                          <td className="sticky right-14 z-20 border-b border-l border-slate-200 bg-white p-3 font-mono text-xs font-bold text-slate-700 group-hover:bg-slate-50">
                            {product.code || product.barcode || product.itemean}
                          </td>

                          <td className="sticky right-46 z-20 border-b border-l border-slate-200 bg-white p-3 text-right group-hover:bg-slate-50">
                            <div className="font-bold text-slate-800">
                              {product.name}
                            </div>

                            <div className="mt-1 text-[10px] text-slate-400">
                              {product.costInfo?.relatedSupplierCount || 0} مورد
                              مرتبط
                            </div>
                          </td>

                          {/* Cost Details */}

                          <td className="border-b border-l border-slate-200 bg-blue-50 p-3">
                            {product.costInfo ? (
                              <div className="min-w-55 space-y-2 text-right">
                                <div className="rounded-lg border border-blue-100 bg-white p-3">
                                  <p className="text-[10px] text-slate-500">
                                    سعر البورصة
                                  </p>

                                  <p className="mt-1 font-extrabold text-slate-800">
                                    {money(product.costInfo.exchangePrice)} جنيه
                                  </p>

                                  <div className="mt-1 text-[10px] text-slate-400">
                                    {product.costInfo.exchangePriceType}
                                    {" • "}
                                    {formatDate(product.costInfo.exchangeDate)}
                                  </div>
                                </div>

                                <div className="rounded-lg border border-blue-200 bg-white p-3">
                                  <p className="text-[10px] text-slate-500">
                                    أعلى تكلفة محسوبة
                                  </p>

                                  <p className="mt-1 text-xl font-extrabold text-blue-700">
                                    {money(product.costInfo.highestCost)} جنيه
                                  </p>

                                  <div className="mt-2 space-y-1 text-[11px] text-slate-600">
                                    <p>
                                      المورد:{" "}
                                      <strong>
                                        {product.costInfo.supplier.name}
                                      </strong>
                                    </p>

                                    <p>
                                      كود المورد:{" "}
                                      <strong>
                                        {product.costInfo.supplier.code}
                                      </strong>
                                    </p>

                                    <p>
                                      المعامل الأعلى:{" "}
                                      <strong className="text-orange-700">
                                        × {product.costInfo.factor ?? "-"}
                                      </strong>
                                    </p>

                                    <p>
                                      التكلفة الإضافية:{" "}
                                      <strong className="text-green-700">
                                        {money(
                                          product.costInfo.additionalAmount,
                                        )}{" "}
                                        جنيه
                                      </strong>
                                    </p>
                                  </div>

                                  <div className="mt-3 rounded-md bg-blue-50 p-2 text-center">
                                    <p className="text-[10px] text-blue-600">
                                      أعلى تكلفة مسجلة في قاعدة البيانات
                                    </p>

                                    <p className="mt-1 font-extrabold text-blue-800">
                                      {money(product.costInfo.highestCost)} جنيه
                                    </p>
                                  </div>
                                </div>

                                <details className="rounded-lg border border-slate-200 bg-white p-2 text-right">
                                  <summary className="cursor-pointer text-[11px] font-bold text-blue-700">
                                    مقارنة جميع الموردين (
                                    {product.costInfo.supplierCosts.length})
                                  </summary>

                                  <div className="mt-2 space-y-2">
                                    {product.costInfo.supplierCosts.map(
                                      (supplier, supplierIndex) => (
                                        <div
                                          key={
                                            supplier.supplierId ??
                                            `supplier-${supplierIndex}`
                                          }
                                          className={`rounded-md border p-2 text-[10px] ${
                                            Number(supplier.cost) ===
                                            Number(product.costInfo.highestCost)
                                              ? "border-green-200 bg-green-50"
                                              : "border-slate-100 bg-slate-50"
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-2">
                                            <strong className="text-slate-700">
                                              {supplier.supplierName}
                                            </strong>

                                            {Number(supplier.cost) ===
                                              Number(
                                                product.costInfo.highestCost,
                                              ) && (
                                              <span className="font-bold text-green-700">
                                                الأعلى
                                              </span>
                                            )}
                                          </div>

                                          <p className="mt-1 text-slate-500">
                                            سعر البورصة:{" "}
                                            {money(supplier.exchangePrice)}
                                          </p>

                                          <p className="text-slate-500">
                                            المعامل: × {supplier.factor ?? "-"}
                                          </p>

                                          <p className="text-slate-500">
                                            التكلفة الإضافية:{" "}
                                            <strong className="text-green-700">
                                              {money(supplier.additionalAmount)}{" "}
                                              جنيه
                                            </strong>
                                          </p>

                                          <p className="mt-1 font-extrabold text-slate-800">
                                            التكلفة: {money(supplier.cost)} جنيه
                                          </p>
                                        </div>
                                      ),
                                    )}
                                  </div>
                                </details>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">
                                لا توجد تكلفة متاحة لهذا المنتج في التاريخ
                                المحدد
                              </span>
                            )}
                          </td>

                          {/* Category Prices */}

                          {product.categoryData.map((item) => (
                            <td
                              key={item.category}
                              className="border-b border-l border-slate-100 p-3"
                            >
                              {item.profitMargin !== null ? (
                                <div className="flex flex-col items-center gap-2">
                                  <span className="rounded-lg bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
                                    هامش {money(item.profitMargin)}%
                                  </span>

                                  <span className="font-extrabold text-green-700">
                                    {item.sellingPrice !== null
                                      ? `${formatPrice(item.sellingPrice)} جنيه`
                                      : "التكلفة غير متاحة"}
                                  </span>

                                  <span className="text-[10px] text-slate-400">
                                    الربح:{" "}
                                    {item.profit !== null
                                      ? `${money(item.profit)} جنيه`
                                      : "-"}
                                  </span>

                                  <button
                                    type="button"
                                    onClick={() => handleEdit(item.period)}
                                    className="rounded-lg bg-blue-50 px-3 py-1.5 text-[10px] font-bold text-blue-700 hover:bg-blue-100"
                                  >
                                    تعديل الهامش
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openAddForm(
                                      product.id,
                                      item.category,
                                      selectedDate,
                                    )
                                  }
                                  className="rounded-lg border border-dashed border-orange-300 bg-orange-50 px-3 py-2 text-xs font-bold text-orange-700 hover:bg-orange-100"
                                >
                                  + إعداد هوامش المنتج
                                </button>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}

                      {filteredRows.length === 0 && (
                        <tr>
                          <td
                            colSpan={4 + displayedCategories.length}
                            className="p-12 text-center text-slate-400"
                          >
                            لا توجد منتجات فعلية مطابقة للبحث.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Calculation Explanation */}

                <div className="border-t border-slate-100 bg-slate-50 p-5">
                  <h3 className="mb-3 font-bold text-slate-700">
                    آلية حساب التكلفة وسعر البيع
                  </h3>

                  <div className="grid grid-cols-1 gap-3 text-xs leading-6 text-slate-500 md:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <span className="mb-1 block font-bold text-blue-700">
                        01 - تحديد التكلفة
                      </span>
                      يتم جلب التكلفة المحسوبة من قاعدة البيانات حسب تاريخ
                      التسعير.
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <span className="mb-1 block font-bold text-orange-700">
                        02 - تحديد هامش الربح
                      </span>
                      يتم جلب هامش الربح المحفوظ لكل منتج ولكل فئة.
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <span className="mb-1 block font-bold text-green-700">
                        03 - سعر البيع
                      </span>
                      سعر البيع المعروض هو السعر المحسوب من الـ API.
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Historical Register */}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 md:flex-row md:items-center md:px-6">
              <div>
                <h2 className="text-lg font-extrabold text-slate-800">
                  📚 السجل التاريخي لهوامش الربح
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  جميع فترات هوامش الربح محفوظة لكل منتج وفئة بشكل مستقل.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowHistory((value) => {
                    if (value) {
                      setHistoryCategory("");
                      setShowAllHistoryCategories(true);
                      setReviewingHistoryId(null);
                    }

                    return !value;
                  });
                }}
                className={`${buttonClass} border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100`}
              >
                {showHistory ? "إخفاء السجل" : "عرض السجل التاريخي"}
              </button>
            </div>

            {showHistory && (
              <div className="space-y-5 p-5 md:p-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div>
                    <label className="mb-2 block text-sm font-bold text-slate-700">
                      من تاريخ
                    </label>

                    <input
                      type="date"
                      value={historyStartDate}
                      onChange={(event) => {
                        setHistoryStartDate(event.target.value);
                        setReviewingHistoryId(null);
                      }}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-bold text-slate-700">
                      اختر الفئة
                    </label>

                    <select
                      value={historyCategory}
                      onChange={(event) => {
                        setHistoryCategory(event.target.value);
                        setShowAllHistoryCategories(false);
                        setReviewingHistoryId(null);
                      }}
                      className={inputClass}
                    >
                      <option value="">اختر الفئة لعرض السجل</option>

                      {CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryCategory("");
                        setShowAllHistoryCategories(true);
                        setReviewingHistoryId(null);
                      }}
                      className={`${buttonClass} w-full ${
                        showAllHistoryCategories
                          ? "bg-orange-700 text-white"
                          : "bg-orange-600 text-white hover:bg-orange-700"
                      }`}
                    >
                      عرض كل الفئات
                    </button>
                  </div>
                </div>

                {!historyCategory && !showAllHistoryCategories ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
                    <div className="mb-3 text-3xl">📋</div>

                    <p className="font-bold text-slate-700">
                      اختر فئة لعرض سجل هوامش الربح
                    </p>

                    <p className="mt-2 text-sm text-slate-400">
                      أو اضغط على زر عرض كل الفئات.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-slate-800">
                          {showAllHistoryCategories
                            ? "جميع الفئات"
                            : `سجل فئة ${historyCategory}`}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          عرض الفترات التي تبدأ من تاريخ:{" "}
                          {formatDate(historyStartDate)}
                        </p>
                      </div>

                      <span className="rounded-full bg-orange-50 px-4 py-2 text-sm font-bold text-orange-700">
                        عدد الفترات: {history.length}
                      </span>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-237.5 text-right text-sm">
                        <thead className="bg-slate-800 text-white">
                          <tr>
                            <th className="p-4">المنتج</th>
                            <th className="p-4">الفئة</th>
                            <th className="p-4">بداية الفترة</th>
                            <th className="p-4">نهاية الفترة</th>
                            <th className="p-4">هامش الربح</th>
                            <th className="p-4">الحالة</th>
                            <th className="p-4">الإجراءات</th>
                          </tr>
                        </thead>

                        <tbody>
                          {history.map((item) => {
                            const status = getPeriodStatus(item);

                            const isReviewing =
                              String(reviewingHistoryId) === String(item.id);

                            return (
                              <Fragment key={item.id}>
                                <tr
                                  className={`border-b border-slate-100 hover:bg-slate-50 ${
                                    isReviewing ? "bg-blue-50" : ""
                                  }`}
                                >
                                  <td className="p-4">
                                    <div className="font-bold text-slate-800">
                                      {item.product?.name}
                                    </div>

                                    <div className="mt-1 font-mono text-xs text-slate-400">
                                      {item.product?.code}
                                    </div>
                                  </td>

                                  <td className="p-4">
                                    <span className="rounded-lg bg-orange-50 px-3 py-2 text-xs font-bold text-orange-700">
                                      {item.category}
                                    </span>
                                  </td>

                                  <td className="p-4 font-semibold text-slate-700">
                                    {formatDate(item.startDate)}
                                  </td>

                                  <td className="p-4 text-slate-600">
                                    {item.endDate
                                      ? formatDate(item.endDate)
                                      : "مستمرة بدون تاريخ نهاية"}
                                  </td>

                                  <td className="p-4 font-extrabold text-orange-700">
                                    {money(item.profitMargin)}%
                                  </td>

                                  <td className="p-4">
                                    <div className="flex flex-col items-center gap-2">
                                      <span
                                        className={`rounded-full px-3 py-1 text-xs font-bold ${getPeriodStatusClass(item)}`}
                                      >
                                        {status}
                                      </span>

                                      {item.startDate > TODAY && (
                                        <span className="whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                                          يبدأ يوم {formatDate(item.startDate)}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  <td className="p-4">
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="button"
                                        onClick={() => handleEdit(item)}
                                        disabled={status === "منتهية"}
                                        className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
                                      >
                                        تعديل / فترة جديدة
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => deletePeriod(item.id)}
                                        className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-100"
                                      >
                                        حذف
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReviewingHistoryId((current) =>
                                            String(current) === String(item.id)
                                              ? null
                                              : item.id,
                                          )
                                        }
                                        className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                                          isReviewing
                                            ? "bg-orange-600 text-white"
                                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                        }`}
                                      >
                                        {isReviewing
                                          ? "إغلاق المراجعة"
                                          : "مراجعة"}
                                      </button>
                                    </div>
                                  </td>
                                </tr>

                                {/* Review Details */}

                                {isReviewing && reviewedDetails && (
                                  <tr className="bg-blue-50/50">
                                    <td
                                      colSpan={7}
                                      className="border-b border-blue-200 p-4 md:p-6"
                                    >
                                      <div className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
                                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                                          <div>
                                            <h3 className="text-lg font-extrabold text-slate-800">
                                              مراجعة المنتج:{" "}
                                              {reviewedDetails.product.name}
                                            </h3>

                                            <p className="mt-1 text-sm text-slate-500">
                                              تاريخ المراجعة:{" "}
                                              {formatDate(
                                                reviewedDetails.reviewDate,
                                              )}
                                              {" • "}
                                              الفئة: {item.category}
                                            </p>
                                          </div>

                                          <span className="rounded-lg bg-orange-50 px-3 py-2 text-sm font-bold text-orange-700">
                                            هامش الفترة:{" "}
                                            {money(item.profitMargin)}%
                                          </span>
                                        </div>

                                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                                          <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4">
                                            <h4 className="mb-3 font-extrabold text-blue-800">
                                              تفاصيل التكلفة
                                            </h4>

                                            {reviewedDetails.costInfo ? (
                                              <div className="space-y-3 text-sm">
                                                <div className="rounded-lg bg-white p-3">
                                                  <p className="text-xs text-slate-500">
                                                    سعر البورصة
                                                  </p>

                                                  <p className="mt-1 text-lg font-extrabold text-slate-800">
                                                    {money(
                                                      reviewedDetails.costInfo
                                                        .exchangePrice,
                                                    )}{" "}
                                                    جنيه
                                                  </p>

                                                  <p className="mt-1 text-xs text-slate-400">
                                                    {
                                                      reviewedDetails.costInfo
                                                        .exchangePriceType
                                                    }
                                                    {" • "}
                                                    {formatDate(
                                                      reviewedDetails.costInfo
                                                        .exchangeDate,
                                                    )}
                                                  </p>
                                                </div>

                                                <div className="rounded-lg bg-white p-3">
                                                  <p className="text-xs text-slate-500">
                                                    أعلى تكلفة محسوبة
                                                  </p>

                                                  <p className="mt-1 text-xl font-extrabold text-blue-700">
                                                    {money(
                                                      reviewedDetails.costInfo
                                                        .highestCost,
                                                    )}{" "}
                                                    جنيه
                                                  </p>

                                                  <p className="mt-2 text-xs text-slate-600">
                                                    المورد:{" "}
                                                    <strong>
                                                      {
                                                        reviewedDetails.costInfo
                                                          .supplier.name
                                                      }
                                                    </strong>
                                                  </p>

                                                  <p className="text-xs text-slate-600">
                                                    المعامل الأعلى: ×{" "}
                                                    {reviewedDetails.costInfo
                                                      .factor ?? "-"}
                                                  </p>

                                                  <p className="mt-1 text-xs text-slate-600">
                                                    التكلفة الإضافية:{" "}
                                                    <strong className="text-green-700">
                                                      {money(
                                                        reviewedDetails.costInfo
                                                          .additionalAmount,
                                                      )}{" "}
                                                      جنيه
                                                    </strong>
                                                  </p>
                                                </div>
                                              </div>
                                            ) : (
                                              <p className="text-sm text-slate-400">
                                                لا توجد تكلفة متاحة لهذا المنتج
                                                في تاريخ هذه الفترة.
                                              </p>
                                            )}
                                          </div>

                                          <div className="rounded-xl border border-slate-200 p-4">
                                            <h4 className="mb-3 font-extrabold text-slate-800">
                                              مقارنة جميع الموردين (
                                              {reviewedDetails.costInfo
                                                ?.supplierCosts.length || 0}
                                              )
                                            </h4>

                                            <div className="space-y-2">
                                              {reviewedDetails.costInfo?.supplierCosts.map(
                                                (supplier, supplierIndex) => (
                                                  <div
                                                    key={
                                                      supplier.supplierId ??
                                                      `review-supplier-${supplierIndex}`
                                                    }
                                                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                                                  >
                                                    <strong>
                                                      {supplier.supplierName}
                                                    </strong>

                                                    <p className="mt-2 text-slate-600">
                                                      سعر البورصة:{" "}
                                                      {money(
                                                        supplier.exchangePrice,
                                                      )}{" "}
                                                      جنيه
                                                    </p>

                                                    <p className="text-slate-600">
                                                      المعامل: ×{" "}
                                                      {supplier.factor ?? "-"}
                                                    </p>

                                                    <p className="text-slate-600">
                                                      التكلفة الإضافية:{" "}
                                                      <strong className="text-green-700">
                                                        {money(
                                                          supplier.additionalAmount,
                                                        )}{" "}
                                                        جنيه
                                                      </strong>
                                                    </p>

                                                    <p className="mt-1 font-extrabold text-slate-800">
                                                      التكلفة:{" "}
                                                      {money(supplier.cost)}{" "}
                                                      جنيه
                                                    </p>
                                                  </div>
                                                ),
                                              )}

                                              {!reviewedDetails.costInfo && (
                                                <p className="text-sm text-slate-400">
                                                  لا توجد بيانات موردين متاحة
                                                  لهذا التاريخ.
                                                </p>
                                              )}
                                            </div>
                                          </div>
                                        </div>

                                        {/* All Category Prices */}

                                        <div className="mt-5">
                                          <h4 className="mb-3 font-extrabold text-slate-800">
                                            أسعار البيع لجميع الفئات لهذا المنتج
                                          </h4>

                                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                                            {reviewedDetails.categoryData.map(
                                              (category) => (
                                                <div
                                                  key={category.category}
                                                  className={`rounded-xl border p-4 text-center ${
                                                    category.category ===
                                                    item.category
                                                      ? "border-orange-300 bg-orange-50"
                                                      : "border-slate-200 bg-slate-50"
                                                  }`}
                                                >
                                                  <p className="text-xs font-bold text-slate-600">
                                                    {category.category}
                                                  </p>

                                                  {category.profitMargin !==
                                                  null ? (
                                                    <>
                                                      <p className="mt-3 rounded-lg bg-orange-100 px-2 py-1 text-xs font-bold text-orange-700">
                                                        هامش{" "}
                                                        {money(
                                                          category.profitMargin,
                                                        )}
                                                        %
                                                      </p>

                                                      <p className="mt-3 text-lg font-extrabold text-green-700">
                                                        {category.sellingPrice !==
                                                        null
                                                          ? `${formatPrice(category.sellingPrice)} جنيه`
                                                          : "التكلفة غير متاحة"}
                                                      </p>

                                                      <p className="mt-1 text-xs text-slate-500">
                                                        الربح:{" "}
                                                        {category.profit !==
                                                        null
                                                          ? `${money(category.profit)} جنيه`
                                                          : "-"}
                                                      </p>
                                                    </>
                                                  ) : (
                                                    <p className="mt-4 text-xs text-slate-400">
                                                      لا يوجد هامش ربح ساري
                                                    </p>
                                                  )}
                                                </div>
                                              ),
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}

                          {history.length === 0 && (
                            <tr>
                              <td
                                colSpan={7}
                                className="p-10 text-center text-slate-400"
                              >
                                لا توجد فترات محفوظة تبدأ من التاريخ المحدد
                                وتطابق الفئة المختارة.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Footer */}

          <div className="mt-5 text-center text-xs text-slate-400">
            هامش ربح الأصناف • {products.length} منتج مؤهل • {CATEGORIES.length}{" "}
            فئات • {historyData.length} فترة محفوظة
          </div>
        </div>
      </main>
    </>
  );
}

export default SellingPrices;
