import { Fragment, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../header.jsx";
import { sendHttpReq } from "../../../lib/httpHandler.jsx";

const ALLOWED_FILE_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "webp",
  "pdf",
  "xls",
  "xlsx",
];

const MAX_ATTACHMENT_SIZE = 20 * 1024 * 1024;
const API_URL = "http://127.0.0.1:3000";

const STICKY_HEADER_CLASSES = {
  number: "sticky right-0 top-0 z-50 min-w-12",
  code: "sticky right-12 top-0 z-50 min-w-32",
  name: "sticky right-44 top-0 z-50 min-w-56",
  base: "sticky right-[22rem] top-0 z-50 min-w-32",
};

const STICKY_COLUMN_CLASSES = {
  number: "sticky right-0 z-30 min-w-12",
  code: "sticky right-12 z-30 min-w-32",
  name: "sticky right-44 z-30 min-w-56",
  base: "sticky right-[22rem] z-30 min-w-32",
};

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const getLocalToday = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const TODAY = getLocalToday();

const normalizeId = (value) => String(value ?? "").trim();

const normalizeText = (value) =>
  String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const toAmount = (value, fallback = 0) => {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getStableProductKey = (product) => {
  if (product?.key) return String(product.key);

  const itemean = normalizeId(product?.itemean);
  if (itemean) return `itemean:${itemean}`;

  const barcode = normalizeId(product?.barcode);
  if (barcode) return `barcode:${barcode}`;

  const id = normalizeId(product?.id ?? product?.productId);
  if (id) return `id:${id}`;

  return `name:${normalizeText(product?.name)}`;
};

const normalizeCalculationMethod = (value) =>
  value === "FACTOR_THEN_AMOUNT"
    ? "FACTOR_THEN_AMOUNT"
    : "AMOUNT_THEN_FACTOR";

const getCalculationMethodLabel = (method) =>
  normalizeCalculationMethod(method) === "FACTOR_THEN_AMOUNT"
    ? "المعامل ثم المبلغ"
    : "المبلغ ثم المعامل";

const getCalculationMethod = (period, product) => {
  const key = getStableProductKey(product);

  return normalizeCalculationMethod(
    period?.productCalculationMethods?.[key],
  );
};

const normalizeProductSupplier = (supplier) => ({
  ...supplier,
  id: normalizeId(supplier.id),

  products: (supplier.products || []).map((product) => ({
    ...product,
    id: Number(product.id ?? product.productId),
    productId: Number(product.productId ?? product.id),
    key: getStableProductKey(product),
    itemean: normalizeId(product.itemean),
    barcode: normalizeId(product.barcode),
    type: String(product.type || "white").toLowerCase(),
  })),

  periods: (supplier.periods || []).map((period) => ({
    ...period,
    supplierId: normalizeId(period.supplierId ?? supplier.id),

    // المبلغ القديم على مستوى المورد/الفترة.
    additionalAmount: toAmount(period.additionalAmount),

    // المعامل الأساسي لكل منتج.
    productFactors: period.productFactors || {},

    // المبلغ الإضافي الأساسي لكل منتج.
    productAdditionalAmounts: period.productAdditionalAmounts || {},

    // نوع البورصة لكل منتج.
    productTypes: period.productTypes || {},

    // طريقة حساب التكلفة لكل منتج.
    productCalculationMethods: period.productCalculationMethods || {},

    // معاملات الفروع.
    overrides: period.overrides || {},

    // المبالغ الإضافية للفروع.
    additionalAmountOverrides: period.additionalAmountOverrides || {},

    productsSnapshot: (period.productsSnapshot || []).map((product) => ({
      ...product,
      id: Number(product.id ?? product.productId),
      productId: Number(product.productId ?? product.id),
      key: getStableProductKey(product),
    })),

    attachment: period.attachment
      ? { ...period.attachment, periodId: period.id }
      : null,
  })),
});

const getPeriodStatus = (period) => {
  if (!period) return "لا توجد فترة";

  const startDate = String(period.startDate || "").slice(0, 10);
  const endDate = period.endDate ? String(period.endDate).slice(0, 10) : null;

  if (startDate && TODAY < startDate) return "قادمة";
  if (endDate && TODAY > endDate) return "منتهية";

  return "نشطة";
};

const getPeriodStatusClass = (status) => {
  if (status === "نشطة") return "bg-green-100 text-green-700";
  if (status === "قادمة") return "bg-blue-100 text-blue-700";
  if (status === "منتهية") return "bg-slate-100 text-slate-600";

  return "bg-red-100 text-red-700";
};

const formatDate = (value) => {
  if (!value) return "-";

  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleDateString("ar-EG");
};

const formatNumber = (value) => {
  if (value === null || value === undefined || value === "") return "-";

  const number = Number(value);

  if (!Number.isFinite(number)) return "-";

  return number.toLocaleString("en-US", {
    maximumFractionDigits: 4,
  });
};

const getFileExtension = (name = "") =>
  String(name).split(".").pop()?.toLowerCase() || "";

const formatFileSize = (size) => {
  const bytes = Number(size || 0);

  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const getFileIcon = (extension) => {
  if (["jpg", "jpeg", "png", "webp"].includes(extension)) return "🖼️";
  if (extension === "pdf") return "📕";
  if (["xls", "xlsx"].includes(extension)) return "📊";

  return "📎";
};

const getActivePeriod = (periods, date) =>
  (periods || []).find((period) => {
    const startDate = String(period.startDate || "").slice(0, 10);
    const endDate = period.endDate ? String(period.endDate).slice(0, 10) : null;

    return startDate && startDate <= date && (!endDate || endDate >= date);
  });

const countOverrides = (overrides = {}, additionalOverrides = {}) => {
  const productKeys = new Set([
    ...Object.keys(overrides || {}),
    ...Object.keys(additionalOverrides || {}),
  ]);

  let total = 0;

  productKeys.forEach((productKey) => {
    const factorBranches = Object.keys(overrides?.[productKey] || {});
    const amountBranches = Object.keys(additionalOverrides?.[productKey] || {});

    total += new Set([...factorBranches, ...amountBranches]).size;
  });

  return total;
};

const countProductFactors = (factors = {}) =>
  Object.values(factors).filter(
    (value) => value !== null && value !== undefined && value !== "",
  ).length;

const getProductType = (product) =>
  String(product?.type || "white").toLowerCase();

const getProductTypeLabel = (type) =>
  String(type).toLowerCase() === "baladi" ? "بلدي" : "أبيض";

const getPeriodProductType = (period, product) => {
  const key = getStableProductKey(product);

  return period?.productTypes?.[key] || getProductType(product);
};

const getProductTypeText = getProductTypeLabel;

/* -------------------------------------------------------------------------- */
/* Small Components                                                           */
/* -------------------------------------------------------------------------- */

function StatCard({ title, value, description, icon, color = "orange" }) {
  const colorClasses = {
    orange: "bg-orange-50 text-orange-600",
    blue: "bg-blue-50 text-blue-600",
    purple: "bg-purple-50 text-purple-600",
    green: "bg-green-50 text-green-600",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold text-slate-800">
            {formatNumber(value)}
          </p>
          <p className="mt-1 text-xs text-slate-400">{description}</p>
        </div>

        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl ${
            colorClasses[color] || colorClasses.orange
          }`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ title, description, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-slate-800">{title}</h2>
        {description && (
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        )}
      </div>

      {children}
    </div>
  );
}

function SupplierSearchBar({
  onSupplierSearch,
  onProductSearch,
  onShowAll,
  inputClass,
  actionButtonClass,
}) {
  // النصوص محلية لهذا المكوّن، لذلك الكتابة لا تعيد رسم صفحة الموردين بالكامل.
  const [supplierInput, setSupplierInput] = useState("");
  const [productInput, setProductInput] = useState("");

  const handleSupplierSubmit = (event) => {
    event.preventDefault();
    onSupplierSearch(supplierInput.trim());
  };

  const handleProductSubmit = (event) => {
    event.preventDefault();
    onProductSearch(productInput.trim());
  };

  const handleShowAll = () => {
    setSupplierInput("");
    setProductInput("");
    onShowAll();
  };

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
      <form
        onSubmit={handleSupplierSubmit}
        className="flex gap-2 xl:col-span-2"
      >
        <input
          type="text"
          value={supplierInput}
          onChange={(event) => setSupplierInput(event.target.value)}
          placeholder="ابحث باسم المورد أو معرّف المورد..."
          className={inputClass}
        />

        <button
          type="submit"
          className={`${actionButtonClass} shrink-0 bg-slate-800 text-white hover:bg-slate-900`}
        >
          بحث المورد
        </button>
      </form>

      <form
        onSubmit={handleProductSubmit}
        className="flex gap-2 xl:col-span-2"
      >
        <input
          type="text"
          value={productInput}
          onChange={(event) => setProductInput(event.target.value)}
          placeholder="ابحث باسم المنتج..."
          className={inputClass}
        />

        <button
          type="submit"
          className={`${actionButtonClass} shrink-0 bg-blue-600 text-white hover:bg-blue-700`}
        >
          بحث المنتج
        </button>
      </form>

      <button
        type="button"
        onClick={handleShowAll}
        className={`${actionButtonClass} border border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100 md:col-span-2 xl:col-span-4`}
      >
        عرض جميع الموردين
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Component                                                             */
/* -------------------------------------------------------------------------- */

function SupplierFactors() {
  const navigate = useNavigate();

  /* ------------------------------------------------------------------------ */
  /* State                                                                    */
  /* ------------------------------------------------------------------------ */

  const [selectedDate, setSelectedDate] = useState(TODAY);
  const [suppliers, setSuppliers] = useState([]);
  const [branches, setBranches] = useState([]);

  const [dataLoading, setDataLoading] = useState(true);
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [branchesError, setBranchesError] = useState("");
  const [pageError, setPageError] = useState("");
  const [branchModalTarget, setBranchModalTarget] = useState(null);
  const [selectedGovernorate, setSelectedGovernorate] = useState("all");

  const [notice, setNotice] = useState(null);

  // قيم البحث المعتمدة لا تتغير إلا عند الضغط على زر البحث.
  const [searchedSupplier, setSearchedSupplier] = useState("");
  const [searchedProduct, setSearchedProduct] = useState("");
  const [searchResetKey, setSearchResetKey] = useState(0);

  const [showAllSuppliers, setShowAllSuppliers] = useState(false);

  const [showPeriodForm, setShowPeriodForm] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showStockRegister, setShowStockRegister] = useState(false);

  const [newPeriod, setNewPeriod] = useState({
    supplierId: "",
    startDate: TODAY,
    additionalAmount: "0",
  });

  const [selectedPeriodFile, setSelectedPeriodFile] = useState(null);
  const [periodSubmitting, setPeriodSubmitting] = useState(false);

  const [configurationTarget, setConfigurationTarget] = useState(null);
  const [productFactorInputs, setProductFactorInputs] = useState({});
  const [productAdditionalAmountInputs, setProductAdditionalAmountInputs] =
    useState({});
  const [productCalculationMethodInputs, setProductCalculationMethodInputs] =
    useState({});
  const [configurationSaving, setConfigurationSaving] = useState(false);

  const [historySupplier, setHistorySupplier] = useState("");
  const [searchedHistorySupplier, setSearchedHistorySupplier] = useState("");

  const [stockSearchDate, setStockSearchDate] = useState(TODAY);
  const [stockSearch, setStockSearch] = useState("");
  const [costRegisterRows, setCostRegisterRows] = useState([]);
  const [costRegisterLoading, setCostRegisterLoading] = useState(false);
  const [costRegisterError, setCostRegisterError] = useState("");

  // أسعار البورصة المستخدمة للمعاينة في الجدول الرئيسي ونافذة الفروع.
  // منفصلة عن سجل التكلفة حتى لا تتأثر ببحث سجل التكلفة أو تاريخ بحثه.
  const [marketPriceRows, setMarketPriceRows] = useState([]);
  const [marketPricesLoading, setMarketPricesLoading] = useState(false);

  const [editingCell, setEditingCell] = useState(null);
  const [editingValue, setEditingValue] = useState("");
  const [editingAdditionalAmount, setEditingAdditionalAmount] = useState("");
  const [editingCalculationMethod, setEditingCalculationMethod] = useState(
    "AMOUNT_THEN_FACTOR",
  );
  const [savingCell, setSavingCell] = useState(false);

  const inputClass =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100";

  const actionButtonClass =
    "rounded-lg px-4 py-2.5 text-sm font-semibold transition";

  const branchModalSupplier = branchModalTarget
    ? suppliers.find(
        (supplier) =>
          normalizeId(supplier.id) === normalizeId(branchModalTarget.supplierId),
      )
    : null;

  const branchModalProduct = branchModalSupplier?.products?.find(
    (product) => product.key === branchModalTarget?.productKey,
  );

  const branchModalPeriod = branchModalSupplier
    ? getActivePeriod(branchModalSupplier.periods, selectedDate)
    : null;

  const governorateGroups = useMemo(() => {
    const groups = new Map();

    for (const branch of branches) {
      const governorateId =
        branch.governorateId === null ||
        branch.governorateId === undefined ||
        branch.governorateId === ""
          ? "unknown"
          : String(branch.governorateId);

      if (!groups.has(governorateId)) {
        groups.set(governorateId, {
          id: governorateId,
          name:
            branch.governorateName ||
            (governorateId === "unknown"
              ? "محافظة غير محددة"
              : `المحافظة رقم ${governorateId}`),
          branches: [],
        });
      }

      groups.get(governorateId).branches.push(branch);
    }

    return Array.from(groups.values()).sort((a, b) =>
      a.name.localeCompare(b.name, "ar"),
    );
  }, [branches]);

  const visibleGovernorateGroups = useMemo(
    () =>
      selectedGovernorate === "all"
        ? governorateGroups
        : governorateGroups.filter(
            (group) => group.id === selectedGovernorate,
          ),
    [governorateGroups, selectedGovernorate],
  );

  const openBranchModal = (supplier, product) => {
    setSelectedGovernorate("all");
    setBranchModalTarget({
      supplierId: supplier.id,
      productKey: product.key,
    });
  };

  const closeBranchModal = () => {
    setBranchModalTarget(null);
    setSelectedGovernorate("all");
    cancelEditing();
  };

  const showNotice = (message, type = "error") => {
    setNotice({ message, type });
  };

  const clearNotice = () => setNotice(null);

  /* ------------------------------------------------------------------------ */
  /* API Loading                                                              */
  /* ------------------------------------------------------------------------ */

  const loadSupplierFactors = async () => {
    setDataLoading(true);
    setPageError("");

    try {
      const response = await sendHttpReq("supplier-factors/");

      if (!response?.success) {
        throw new Error(
          response?.message || "تعذر تحميل بيانات معاملات الموردين",
        );
      }

      setSuppliers((response.suppliers || []).map(normalizeProductSupplier));
    } catch (error) {
      setPageError(error.message || "حدث خطأ أثناء تحميل البيانات");
      setSuppliers([]);
    } finally {
      setDataLoading(false);
    }
  };

  const loadBranches = async () => {
    setBranchesLoading(true);
    setBranchesError("");

    try {
      const response = await sendHttpReq("supplier-factors/branches");

      if (!response?.success) {
        throw new Error(response?.message || "تعذر تحميل الفروع");
      }

      setBranches(response.branches || []);
    } catch (error) {
      setBranchesError(error.message || "حدث خطأ أثناء تحميل الفروع");
      setBranches([]);
    } finally {
      setBranchesLoading(false);
    }
  };

  const loadCostRegister = async () => {
    if (!stockSearchDate) {
      setCostRegisterRows([]);
      return;
    }

    setCostRegisterLoading(true);
    setCostRegisterError("");

    try {
      const params = new URLSearchParams({
        date: stockSearchDate,
        search: stockSearch.trim(),
      });

      const response = await sendHttpReq(
        `supplier-factors/cost-register?${params.toString()}`,
      );

      if (!response?.success) {
        throw new Error(response?.message || "تعذر تحميل سجل التكلفة");
      }

      setCostRegisterRows(
        (response.rows || []).map((row) => ({
          id: `${row.supplierId}:${row.productId}`,

          supplier: {
            id: row.supplierId,
            name: row.supplierName,
          },

          product: {
            id: row.productId,
            name: row.productName,
            itemean: row.itemean,
            barcode: row.barcode,
            unitName: row.unitName,
          },

          productType: row.type,
          exchangeDate: row.exchangeDate,
          marketPrice: row.marketPrice,
          additionalAmount: toAmount(row.additionalAmount),
          priceSource: row.priceSource,
          highestFactor: row.highestFactor,
          cost: row.cost,
          calculationMethod: normalizeCalculationMethod(
            row.calculationMethod,
          ),
        })),
      );
    } catch (error) {
      setCostRegisterRows([]);
      setCostRegisterError(error.message || "حدث خطأ أثناء تحميل سجل التكلفة");
    } finally {
      setCostRegisterLoading(false);
    }
  };

  useEffect(() => {
    loadSupplierFactors();
    loadBranches();
  }, []);

  useEffect(() => {
    if (!showStockRegister) return;

    const timeout = setTimeout(() => {
      loadCostRegister();
    }, 300);

    return () => clearTimeout(timeout);
  }, [showStockRegister, stockSearchDate, stockSearch]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!selectedDate) {
        setMarketPriceRows([]);
        setMarketPricesLoading(false);
        return;
      }

      setMarketPricesLoading(true);

      try {
        const params = new URLSearchParams({ date: selectedDate, search: "" });
        const response = await sendHttpReq(
          `supplier-factors/cost-register?${params.toString()}`,
        );

        if (!response?.success) {
          throw new Error(response?.message || "تعذر تحميل أسعار البورصة");
        }

        if (!cancelled) {
          setMarketPriceRows(
            (response.rows || []).map((row) => ({
              supplierId: normalizeId(row.supplierId),
              productId: normalizeId(row.productId),
              type: String(row.type || "white").toLowerCase(),
              marketPrice:
                row.marketPrice === null ||
                row.marketPrice === undefined ||
                row.marketPrice === ""
                  ? null
                  : Number(row.marketPrice),
            })),
          );
        }
      } catch (error) {
        if (!cancelled) {
          setMarketPriceRows([]);
          console.error("Failed to load market prices:", error);
        }
      } finally {
        if (!cancelled) setMarketPricesLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  /* ------------------------------------------------------------------------ */
  /* Derived Data                                                             */
  /* ------------------------------------------------------------------------ */

  const sourceSuppliers = suppliers;

  const allPeriods = useMemo(
    () =>
      suppliers.flatMap((supplier) =>
        (supplier.periods || []).map((period) => ({
          ...period,
          supplierId: supplier.id,
          supplierName: supplier.name,
          attachment: period.attachment
            ? { ...period.attachment, periodId: period.id }
            : null,
        })),
      ),
    [suppliers],
  );

  // تطبيق بحث المورد وبحث المنتج معًا عند وجودهما.
  const supplierGroups = useMemo(() => {
    let result = suppliers.map((supplier) => ({
      ...supplier,
      period: getActivePeriod(supplier.periods, selectedDate),
    }));

    const supplierQuery = normalizeText(searchedSupplier);
    const productQuery = normalizeText(searchedProduct);

    // لا تعرض نتائج تلقائيًا قبل البحث أو اختيار عرض جميع الموردين.
    if (!supplierQuery && !productQuery && !showAllSuppliers) {
      return [];
    }

    // البحث باسم المورد أو معرّف المورد.
    if (supplierQuery) {
      result = result.filter(
        (supplier) =>
          normalizeText(supplier.name).includes(supplierQuery) ||
          normalizeId(supplier.id).includes(supplierQuery),
      );
    }

    // البحث باسم المنتج، مع الاحتفاظ بالمنتجات المطابقة فقط.
    if (productQuery) {
      result = result
        .map((supplier) => ({
          ...supplier,
          products: (supplier.products || []).filter((product) =>
            normalizeText(product.name).includes(productQuery),
          ),
        }))
        .filter((supplier) => supplier.products.length > 0);
    }

    return result;
  }, [
    suppliers,
    selectedDate,
    searchedSupplier,
    searchedProduct,
    showAllSuppliers,
  ]);

  const filteredHistory = useMemo(() => {
    const query = normalizeText(searchedHistorySupplier);

    if (!query) return [];

    return allPeriods
      .filter(
        (period) =>
          normalizeText(period.supplierName).includes(query) ||
          normalizeId(period.supplierId).includes(query),
      )
      .sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));
  }, [allPeriods, searchedHistorySupplier]);

  const totalProducts = useMemo(
    () =>
      suppliers.reduce(
        (total, supplier) => total + supplier.products.length,
        0,
      ),
    [suppliers],
  );

  const totalPeriods = allPeriods.length;

  const totalConfiguredProducts = allPeriods.reduce(
    (total, period) => total + countProductFactors(period.productFactors),
    0,
  );

  const totalOverrides = allPeriods.reduce(
    (total, period) =>
      total +
      countOverrides(period.overrides, period.additionalAmountOverrides),
    0,
  );

  /* ------------------------------------------------------------------------ */
  /* Product Helpers                                                          */
  /* ------------------------------------------------------------------------ */

  const getSupplierProducts = (supplierId) => {
    const supplier = suppliers.find(
      (item) => normalizeId(item.id) === normalizeId(supplierId),
    );

    return supplier?.products || [];
  };

  const getBaseFactor = (period, product) => {
    if (!period || !product) return "";

    const key = getStableProductKey(product);
    return period.productFactors?.[key] ?? "";
  };

  const getBaseAdditionalAmount = (period, product) => {
    if (!period || !product) return 0;

    const key = getStableProductKey(product);

    return toAmount(period.productAdditionalAmounts?.[key], 0);
  };

  const getFactor = (period, product, branch = null) => {
    if (!period || !product) return "";

    const key = getStableProductKey(product);

    if (branch) {
      const branchFactor = period.overrides?.[key]?.[String(branch.id)];

      if (
        branchFactor !== null &&
        branchFactor !== undefined &&
        branchFactor !== ""
      ) {
        return branchFactor;
      }
    }

    return getBaseFactor(period, product);
  };

  const getAdditionalAmount = (period, product, branch = null) => {
    if (!period || !product) return 0;

    const key = getStableProductKey(product);

    if (branch) {
      const branchAmount =
        period.additionalAmountOverrides?.[key]?.[String(branch.id)];

      if (
        branchAmount !== null &&
        branchAmount !== undefined &&
        branchAmount !== ""
      ) {
        return toAmount(branchAmount);
      }
    }

    return getBaseAdditionalAmount(period, product);
  };

  const hasBranchOverride = (period, product, branch) => {
    if (!period || !product || !branch) return false;

    const key = getStableProductKey(product);
    const branchId = String(branch.id);

    const hasFactor =
      period.overrides?.[key]?.[branchId] !== undefined &&
      period.overrides?.[key]?.[branchId] !== null;

    const hasAmount =
      period.additionalAmountOverrides?.[key]?.[branchId] !== undefined &&
      period.additionalAmountOverrides?.[key]?.[branchId] !== null;

    return hasFactor || hasAmount;
  };

  const marketPriceLookup = useMemo(() => {
    const lookup = new Map();
    const duplicates = new Set();

    marketPriceRows.forEach((row) => {
      const key = `${row.supplierId}:${row.productId}:${row.type}`;

      if (lookup.has(key)) {
        duplicates.add(key);
      } else {
        lookup.set(key, row.marketPrice);
      }
    });

    // لا نعرض تكلفة إذا أعاد المصدر أكثر من سعر لنفس المورد والمنتج والنوع.
    duplicates.forEach((key) => lookup.set(key, null));

    return lookup;
  }, [marketPriceRows]);

  const getProductMarketPrice = (supplier, period, product) => {
    if (!supplier || !period || !product) return null;

    const supplierId = normalizeId(supplier.id);
    const productId = normalizeId(product.id ?? product.productId);
    const productType = String(
      getPeriodProductType(period, product) || "white",
    ).toLowerCase();
    const key = `${supplierId}:${productId}:${productType}`;
    const price = marketPriceLookup.get(key);

    return Number.isFinite(price) ? price : null;
  };

  const calculateCostPreview = (
    marketPrice,
    factor,
    additionalAmount,
    calculationMethod,
  ) => {
    if (marketPrice === null || marketPrice === undefined) return null;

    const price = Number(marketPrice);
    const factorValue = Number(factor);
    const amountValue = additionalAmount === "" ? 0 : Number(additionalAmount);

    if (
      !Number.isFinite(price) ||
      !Number.isFinite(factorValue) ||
      factorValue <= 0 ||
      !Number.isFinite(amountValue)
    ) {
      return null;
    }

    return normalizeCalculationMethod(calculationMethod) ===
      "FACTOR_THEN_AMOUNT"
      ? price * factorValue + amountValue
      : (price + amountValue) * factorValue;
  };

  /* ------------------------------------------------------------------------ */
  /* Search                                                                   */
  /* ------------------------------------------------------------------------ */

  const handleSupplierSearch = (value) => {
    setSearchedSupplier(value);
    setShowAllSuppliers(false);
  };

  const handleProductSearch = (value) => {
    setSearchedProduct(value);
    setShowAllSuppliers(false);
  };

  const handleShowAllSuppliers = () => {
    setSearchedSupplier("");
    setSearchedProduct("");
    setShowAllSuppliers(true);
  };

  /* ------------------------------------------------------------------------ */
  /* Period Attachment                                                        */
  /* ------------------------------------------------------------------------ */

  const handlePeriodFileChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) {
      setSelectedPeriodFile(null);
      return;
    }

    const extension = getFileExtension(file.name);

    if (!ALLOWED_FILE_EXTENSIONS.includes(extension)) {
      showNotice("نوع الملف غير مسموح");
      event.target.value = "";
      setSelectedPeriodFile(null);
      return;
    }

    if (file.size > MAX_ATTACHMENT_SIZE) {
      showNotice("حجم الملف أكبر من الحد المسموح (20 MB)");
      event.target.value = "";
      setSelectedPeriodFile(null);
      return;
    }

    clearNotice();
    setSelectedPeriodFile(file);
  };

  const removePeriodFile = () => {
    setSelectedPeriodFile(null);

    const input = document.getElementById("period-attachment");
    if (input) input.value = "";
  };

  const downloadPeriodAttachment = async (attachment) => {
    const periodId = attachment?.periodId;

    if (!periodId) {
      showNotice("تعذر تحديد الفترة الخاصة بالمرفق");
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/supplier-factors/attachments/${periodId}`,
        {
          method: "GET",
          credentials: "include",
        },
      );

      if (!response.ok) {
        let message = "تعذر تحميل المرفق";

        try {
          const result = await response.json();
          message = result.message || message;
        } catch {
          // قد تكون الاستجابة ملفًا أو نصًا.
        }

        throw new Error(message);
      }

      const blob = await response.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      const disposition = response.headers.get("Content-Disposition") || "";
      const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i);

      let fileName = attachment.originalName || "attachment";

      if (encodedName?.[1]) {
        try {
          fileName = decodeURIComponent(encodedName[1]);
        } catch {
          // الاحتفاظ باسم الملف الأصلي.
        }
      }

      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(objectUrl);
    } catch (error) {
      showNotice(error.message || "حدث خطأ أثناء تحميل المرفق");
    }
  };

  /* ------------------------------------------------------------------------ */
  /* Create Period                                                            */
  /* ------------------------------------------------------------------------ */

  const handleAddPeriod = async (event) => {
    event.preventDefault();
    clearNotice();

    if (!newPeriod.supplierId) {
      showNotice("اختر المورد أولاً");
      return;
    }

    if (!newPeriod.startDate) {
      showNotice("اختر تاريخ بداية الفترة");
      return;
    }

    const additionalAmount =
      newPeriod.additionalAmount === ""
        ? 0
        : Number(newPeriod.additionalAmount);

    if (!Number.isFinite(additionalAmount) || additionalAmount < 0) {
      showNotice("المبلغ الإضافي يجب أن يكون رقمًا صحيحًا ولا يقل عن صفر");
      return;
    }

    if (!selectedPeriodFile) {
      showNotice("يجب إرفاق ملف الفترة");
      return;
    }

    const formData = new FormData();

    formData.append("supplierId", newPeriod.supplierId);
    formData.append("startDate", newPeriod.startDate);

    // المبلغ القديم على مستوى الفترة فقط.
    formData.append("additionalAmount", String(additionalAmount));

    formData.append("file", selectedPeriodFile);

    setPeriodSubmitting(true);

    try {
      const response = await sendHttpReq(
        "supplier-factors/periods",
        "POST",
        formData,
      );

      if (!response?.success || !response.period?.id) {
        throw new Error(response?.message || "تعذر إنشاء الفترة");
      }

      await loadSupplierFactors();

      setConfigurationTarget({
        supplierId: normalizeId(response.period.supplierId),
        periodId: response.period.id,
        startDate: response.period.startDate,
      });

      setProductFactorInputs({});
      setProductAdditionalAmountInputs({});
      setProductCalculationMethodInputs({});

      setSelectedDate(response.period.startDate);
      setSearchedSupplier("");
      setSearchedProduct("");
      setSearchResetKey((current) => current + 1);
      setShowAllSuppliers(true);
      setShowPeriodForm(false);
      setSelectedPeriodFile(null);

      setNewPeriod({
        supplierId: "",
        startDate: TODAY,
        additionalAmount: "0",
      });

      showNotice(response.message || "تم إنشاء الفترة بنجاح", "success");
    } catch (error) {
      showNotice(error.message || "حدث خطأ أثناء إنشاء الفترة");
    } finally {
      setPeriodSubmitting(false);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* Configuration                                                           */
  /* ------------------------------------------------------------------------ */

  const configurationSupplier = suppliers.find(
    (supplier) =>
      normalizeId(supplier.id) === normalizeId(configurationTarget?.supplierId),
  );

  const configurationPeriod = configurationSupplier?.periods?.find(
    (period) => String(period.id) === String(configurationTarget?.periodId),
  );

  const configurationProducts = configurationSupplier?.products || [];

  useEffect(() => {
    if (!configurationTarget || !configurationPeriod) return;

    const initialFactors = {};
    const initialAdditionalAmounts = {};
    const initialCalculationMethods = {};

    configurationProducts.forEach((product) => {
      const key = getStableProductKey(product);

      initialFactors[key] = configurationPeriod.productFactors?.[key] ?? "";

      initialAdditionalAmounts[key] = String(
        toAmount(configurationPeriod.productAdditionalAmounts?.[key], 0),
      );

      initialCalculationMethods[key] = normalizeCalculationMethod(
        configurationPeriod.productCalculationMethods?.[key],
      );
    });

    setProductFactorInputs(initialFactors);
    setProductAdditionalAmountInputs(initialAdditionalAmounts);
    setProductCalculationMethodInputs(initialCalculationMethods);
  }, [
    configurationTarget?.periodId,
    configurationPeriod?.id,
    configurationSupplier?.id,
  ]);

  const updateProductType = (supplierId, periodId, productKey, newType) => {
    setSuppliers((previous) =>
      previous.map((supplier) => {
        if (normalizeId(supplier.id) !== normalizeId(supplierId)) {
          return supplier;
        }

        return {
          ...supplier,
          periods: supplier.periods.map((period) => {
            if (String(period.id) !== String(periodId)) return period;

            return {
              ...period,
              productTypes: {
                ...period.productTypes,
                [productKey]: newType,
              },
            };
          }),
        };
      }),
    );
  };

  const handleSaveProductFactors = async (event) => {
    event.preventDefault();

    if (!configurationTarget || !configurationProducts.length) return;

    const products = [];

    for (const product of configurationProducts) {
      const key = getStableProductKey(product);
      const factor = Number(productFactorInputs[key]);
      const additionalAmount = Number(productAdditionalAmountInputs[key] ?? 0);

      const productId = Number(product.id ?? product.productId);

      if (
        !Number.isInteger(productId) ||
        productId <= 0 ||
        !Number.isFinite(factor) ||
        factor <= 0
      ) {
        showNotice(`أدخل معاملًا صحيحًا للمنتج: ${product.name}`);
        return;
      }

      if (!Number.isFinite(additionalAmount)) {
        showNotice(`أدخل مبلغًا إضافيًا صحيحًا للمنتج: ${product.name}`);
        return;
      }

      const type = getPeriodProductType(
        configurationPeriod,
        product,
      ).toUpperCase();

      products.push({
        productId,
        factor,
        additionalAmount,
        type,
        calculationMethod: normalizeCalculationMethod(
          productCalculationMethodInputs[key],
        ),
      });
    }

    setConfigurationSaving(true);

    try {
      const response = await sendHttpReq(
        `supplier-factors/periods/${configurationTarget.periodId}/products`,
        "PUT",
        { products },
      );

      if (!response?.success) {
        throw new Error(response?.message || "تعذر حفظ معاملات المنتجات");
      }

      await loadSupplierFactors();

      setConfigurationTarget(null);
      setProductFactorInputs({});
      setProductAdditionalAmountInputs({});
      setProductCalculationMethodInputs({});

      showNotice(
        response.message || "تم حفظ معاملات المنتجات بنجاح",
        "success",
      );
    } catch (error) {
      showNotice(error.message || "حدث خطأ أثناء حفظ المعاملات");
    } finally {
      setConfigurationSaving(false);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* Edit Product / Branch Factor And Additional Amount                       */
  /* ------------------------------------------------------------------------ */

  const startEditing = (supplier, period, product, branch = null) => {
    const key = getStableProductKey(product);

    setEditingCell({
      supplierId: supplier.id,
      periodId: period.id,
      productId: Number(product.id ?? product.productId),
      productKey: key,
      branchId: branch ? branch.id : null,
    });

    setEditingValue(String(getFactor(period, product, branch) ?? ""));

    setEditingAdditionalAmount(
      String(getAdditionalAmount(period, product, branch) ?? 0),
    );

    setEditingCalculationMethod(getCalculationMethod(period, product));
  };

  const cancelEditing = () => {
    setEditingCell(null);
    setEditingValue("");
    setEditingAdditionalAmount("");
    setEditingCalculationMethod("AMOUNT_THEN_FACTOR");
  };

  const saveCell = async (supplier, period, product, branch = null) => {
    const factor = Number(editingValue);
    const additionalAmount = Number(editingAdditionalAmount);
    const productId = Number(product.id ?? product.productId);

    if (!Number.isFinite(factor) || factor <= 0) {
      showNotice("أدخل معاملًا صحيحًا أكبر من صفر");
      return;
    }

    if (!Number.isFinite(additionalAmount)) {
      showNotice("أدخل مبلغًا إضافيًا صحيحًا");
      return;
    }

    if (!period?.id || !productId) {
      showNotice("بيانات الفترة أو المنتج غير صحيحة");
      return;
    }

    setSavingCell(true);

    try {
      let response;

      // نرسل القيمتين معًا حتى لا يتم فقد القيمة التي لم يغيّرها المستخدم.
      const payload = {
        factor,
        additionalAmount,
      };

      if (branch) {
        response = await sendHttpReq(
          `supplier-factors/periods/${period.id}/products/${productId}/branches/${branch.id}`,
          "PUT",
          payload,
        );
      } else {
        response = await sendHttpReq(
          `supplier-factors/periods/${period.id}/products/${productId}/factor`,
          "PUT",
          {
            ...payload,
            calculationMethod: normalizeCalculationMethod(
              editingCalculationMethod,
            ),
          },
        );
      }

      if (!response?.success) {
        throw new Error(response?.message || "تعذر حفظ بيانات المنتج");
      }

      await loadSupplierFactors();
      cancelEditing();

      showNotice(
        response.message || "تم حفظ المعامل والمبلغ الإضافي بنجاح",
        "success",
      );
    } catch (error) {
      showNotice(error.message || "حدث خطأ أثناء حفظ البيانات");
    } finally {
      setSavingCell(false);
    }
  };

  const resetBranch = async (supplier, period, product, branch) => {
    const productId = Number(product.id ?? product.productId);

    if (
      !window.confirm(
        `هل تريد إعادة معامل ومبلغ فرع ${branch.name} إلى القيم الأساسية للمنتج؟`,
      )
    ) {
      return;
    }

    try {
      const response = await sendHttpReq(
        `supplier-factors/periods/${period.id}/products/${productId}/branches/${branch.id}`,
        "DELETE",
      );

      if (!response?.success) {
        throw new Error(response?.message || "تعذر إعادة بيانات الفرع");
      }

      await loadSupplierFactors();
      cancelEditing();

      showNotice(
        response.message || "تمت إعادة بيانات الفرع إلى القيم الأساسية",
        "success",
      );
    } catch (error) {
      showNotice(error.message || "حدث خطأ أثناء إعادة بيانات الفرع");
    }
  };

  const renderFactorEditor = (supplier, period, product, branch = null) => {
    if (!period) {
      return <span className="text-slate-300">-</span>;
    }

    const productKey = getStableProductKey(product);

    const isEditing =
      editingCell &&
      String(editingCell.supplierId) === String(supplier.id) &&
      String(editingCell.periodId) === String(period.id) &&
      String(editingCell.productKey) === String(productKey) &&
      String(editingCell.branchId ?? "") === String(branch?.id ?? "");

    const factorValue = getFactor(period, product, branch);
    const additionalAmountValue = getAdditionalAmount(period, product, branch);
    const marketPrice = getProductMarketPrice(supplier, period, product);
    const calculationMethod = getCalculationMethod(period, product);

    const previewFactor = isEditing ? editingValue : factorValue;
    const previewAdditionalAmount = isEditing
      ? editingAdditionalAmount
      : additionalAmountValue;
    const previewCalculationMethod =
      isEditing && !branch ? editingCalculationMethod : calculationMethod;

    const calculatedCost = calculateCostPreview(
      marketPrice,
      previewFactor,
      previewAdditionalAmount,
      previewCalculationMethod,
    );

    const hasOverride = branch
      ? hasBranchOverride(period, product, branch)
      : false;

    if (isEditing) {
      return (
        <div className="flex min-w-40 flex-col items-center gap-2">
          <div className="w-full">
            <label className="mb-1 block text-[10px] font-semibold text-blue-700">
              المعامل
            </label>

            <input
              type="number"
              min="0.0001"
              step="0.0001"
              autoFocus
              value={editingValue}
              onChange={(event) => setEditingValue(event.target.value)}
              onWheel={(event) => event.currentTarget.blur()}
              className="w-full rounded-lg border border-blue-300 px-2 py-1.5 text-center outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="w-full">
            <label className="mb-1 block text-[10px] font-semibold text-orange-700">
              المبلغ الإضافي
            </label>

            <input
              type="number"
              step="0.0001"
              value={editingAdditionalAmount}
              onChange={(event) =>
                setEditingAdditionalAmount(event.target.value)
              }
              onWheel={(event) => event.currentTarget.blur()}
              className="w-full rounded-lg border border-orange-300 px-2 py-1.5 text-center outline-none focus:ring-2 focus:ring-orange-100"
            />
          </div>

          {!branch && (
            <div className="w-full">
              <label className="mb-1 block text-[10px] font-semibold text-purple-700">
                طريقة حساب التكلفة
              </label>

              <select
                value={editingCalculationMethod}
                onChange={(event) =>
                  setEditingCalculationMethod(
                    normalizeCalculationMethod(event.target.value),
                  )
                }
                className="w-full rounded-lg border border-purple-200 bg-white px-2 py-2 text-[11px] outline-none focus:border-purple-400"
              >
                <option value="AMOUNT_THEN_FACTOR">
                  (البورصة + المبلغ) × المعامل
                </option>
                <option value="FACTOR_THEN_AMOUNT">
                  (البورصة × المعامل) + المبلغ
                </option>
              </select>
            </div>
          )}

          <div className="w-full rounded-lg border border-green-200 bg-green-50 px-2 py-2 text-center">
            <div className="text-[10px] text-slate-500">
              سعر البورصة:{" "}
              {marketPrice === null
                ? "غير متاح"
                : `${formatNumber(marketPrice)} جنيه`}
            </div>

            <div className="mt-1 text-[10px] font-semibold text-green-700">
              التكلفة المحسوبة
            </div>

            <div className="text-sm font-extrabold text-green-800">
              {calculatedCost === null
                ? "-"
                : `${formatNumber(calculatedCost)} جنيه`}
            </div>

            {marketPricesLoading && (
              <div className="mt-1 text-[9px] text-slate-400">
                جارٍ تحميل سعر البورصة...
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1">
            <button
              type="button"
              disabled={savingCell}
              onClick={() => saveCell(supplier, period, product, branch)}
              className="rounded-md bg-green-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-green-700 disabled:opacity-50"
            >
              حفظ
            </button>

            <button
              type="button"
              disabled={savingCell}
              onClick={cancelEditing}
              className="rounded-md bg-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-300"
            >
              إلغاء
            </button>

            {branch && hasOverride && (
              <button
                type="button"
                disabled={savingCell}
                onClick={() => resetBranch(supplier, period, product, branch)}
                className="rounded-md bg-red-50 px-2 py-1 text-[10px] font-bold text-red-600 hover:bg-red-100"
              >
                إعادة للأساس
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => startEditing(supplier, period, product, branch)}
        title="اضغط لتعديل المعامل والمبلغ الإضافي"
        className={`flex min-w-28 flex-col items-center gap-1 rounded-lg px-2 py-2 transition hover:ring-2 hover:ring-orange-200 ${
          branch
            ? hasOverride
              ? "bg-orange-50 text-orange-700"
              : "bg-slate-50 text-slate-600"
            : "bg-blue-50 text-blue-700"
        }`}
      >
        <span className="text-[10px] text-slate-500">المعامل</span>
        <span className="font-bold">{formatNumber(factorValue)}</span>

        <span className="mt-1 border-t border-current/10 pt-1 text-[10px] text-slate-500">
          المبلغ الإضافي
        </span>

        <span className="font-bold text-orange-700">
          {formatNumber(additionalAmountValue)}
        </span>

        {!branch && (
          <span className="mt-1 border-t border-current/10 pt-1 text-center text-[9px] text-purple-700">
            {getCalculationMethodLabel(getCalculationMethod(period, product))}
          </span>
        )}

        <span className="mt-1 w-full border-t border-green-200 pt-1 text-center">
          <span className="block text-[9px] text-slate-500">
            سعر البورصة:{" "}
            {marketPrice === null ? "غير متاح" : formatNumber(marketPrice)}
          </span>

          <span className="mt-0.5 block text-[9px] font-semibold text-green-700">
            التكلفة المحسوبة
          </span>

          <span className="block text-xs font-extrabold text-green-800">
            {calculatedCost === null
              ? "-"
              : `${formatNumber(calculatedCost)} جنيه`}
          </span>

          {marketPricesLoading && (
            <span className="block text-[9px] text-slate-400">
              جارٍ تحميل السعر...
            </span>
          )}
        </span>

        {branch && hasOverride && (
          <span className="text-[9px] font-bold">● تعديل فرع</span>
        )}
      </button>
    );
  };

  /* ------------------------------------------------------------------------ */
  /* Render                                                                   */
  /* ------------------------------------------------------------------------ */

  return (
    <Fragment>
      <Header />

      <main dir="rtl" className="min-h-screen bg-slate-50 px-4 py-6 md:px-6">
        <div className="mx-auto max-w-[1900px] space-y-6">
          {/* Page Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  className="transition hover:text-orange-600"
                >
                  الرئيسية
                </button>

                <span>/</span>
                <span>معاملات الموردين</span>
              </div>

              <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">
                معاملات الموردين
              </h1>

              <p className="mt-2 text-sm text-slate-500">
                إدارة معامل ومبلغ إضافي لكل منتج، مع إمكانية تخصيص القيم لكل فرع
                بشكل مستقل.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className={`${actionButtonClass} border border-slate-200 bg-white text-slate-700 hover:bg-slate-100`}
              >
                ← رجوع
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowPeriodForm((value) => !value);
                  setShowHistory(false);
                  setShowStockRegister(false);
                  clearNotice();
                }}
                className={`${actionButtonClass} bg-orange-600 text-white shadow-sm hover:bg-orange-700`}
              >
                + إضافة فترة جديدة
              </button>
            </div>
          </div>

          {/* Inline Notice */}
          {notice && (
            <div
              role="status"
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm ${
                notice.type === "success"
                  ? "border-green-200 bg-green-50 text-green-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              <span>{notice.message}</span>

              <button
                type="button"
                onClick={clearNotice}
                className="rounded-lg px-2 py-1 font-bold hover:bg-black/5"
                aria-label="إغلاق الرسالة"
              >
                ✕
              </button>
            </div>
          )}

          {/* Page Error */}
          {pageError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <span>{pageError}</span>

              <button
                type="button"
                onClick={loadSupplierFactors}
                className="font-bold underline"
              >
                إعادة المحاولة
              </button>
            </div>
          )}

          {/* Statistics */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard
              title="الموردون"
              value={sourceSuppliers.length}
              description="الموردون المرتبطون بمنتجات النظام"
              icon="🏢"
              color="orange"
            />

            <StatCard
              title="المنتجات"
              value={totalProducts}
              description="المنتجات المرتبطة بالموردين"
              icon="📦"
              color="blue"
            />

            <StatCard
              title="الفترات"
              value={totalPeriods}
              description="إجمالي الفترات المسجلة"
              icon="📅"
              color="purple"
            />

            <StatCard
              title="معاملات المنتجات"
              value={totalConfiguredProducts}
              description="المعاملات الأساسية المحفوظة"
              icon="⚙️"
              color="green"
            />

            <StatCard
              title="تعديلات الفروع"
              value={totalOverrides}
              description="تعديلات المعامل أو المبلغ الإضافي"
              icon="🏬"
              color="orange"
            />
          </div>

          {/* Branch Status */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-800">
                  الفروع المرتبطة بالنظام
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  يتم تحميل الفروع مباشرة من جدول sys_branch.
                </p>
              </div>

              <div className="text-sm font-bold">
                {branchesLoading ? (
                  <span className="text-blue-600">جارٍ تحميل الفروع...</span>
                ) : branchesError ? (
                  <span className="text-red-600">تعذر تحميل الفروع</span>
                ) : (
                  <span className="text-green-700">{branches.length} فرع</span>
                )}
              </div>
            </div>

            {branchesError && (
              <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                {branchesError}
              </p>
            )}
          </div>

          {/* New Period Form */}
          {showPeriodForm && (
            <section className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm">
              <SectionTitle
                title="إضافة فترة معاملات جديدة"
                description="اختر المورد وتاريخ بداية الفترة والمبلغ الإضافي القديم على مستوى المورد، وأرفق ملف المعاملات."
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowPeriodForm(false);
                    setSelectedPeriodFile(null);
                    clearNotice();
                  }}
                  className="rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-100"
                >
                  إغلاق ✕
                </button>
              </SectionTitle>

              {sourceSuppliers.length === 0 ? (
                <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                  لا يوجد موردون لديهم منتجات مرتبطة في النظام. اربط المنتجات
                  بالموردين أولًا.
                </div>
              ) : (
                <form
                  onSubmit={handleAddPeriod}
                  className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
                >
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      المورد
                    </label>

                    <select
                      required
                      value={newPeriod.supplierId}
                      onChange={(event) =>
                        setNewPeriod((previous) => ({
                          ...previous,
                          supplierId: event.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="">اختر المورد</option>

                      {sourceSuppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>
                          {supplier.name} — {supplier.id}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      تاريخ بداية الفترة
                    </label>

                    <input
                      type="date"
                      required
                      value={newPeriod.startDate}
                      onChange={(event) =>
                        setNewPeriod((previous) => ({
                          ...previous,
                          startDate: event.target.value,
                        }))
                      }
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      ملف الفترة
                    </label>

                    <input
                      id="period-attachment"
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf,.xls,.xlsx"
                      onChange={handlePeriodFileChange}
                      className={inputClass}
                    />

                    <p className="mt-1 text-xs text-slate-400">
                      JPG, PNG, WEBP, PDF, XLS, XLSX — الحد الأقصى 20 MB
                    </p>

                    {selectedPeriodFile && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                        <span className="text-sm text-slate-700">
                          {getFileIcon(
                            getFileExtension(selectedPeriodFile.name),
                          )}{" "}
                          {selectedPeriodFile.name} (
                          {formatFileSize(selectedPeriodFile.size)})
                        </span>

                        <button
                          type="button"
                          onClick={removePeriodFile}
                          className="text-xs font-bold text-red-600 hover:underline"
                        >
                          إزالة الملف
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 md:col-span-2 xl:col-span-4">
                    <button
                      type="submit"
                      disabled={periodSubmitting}
                      className={`${actionButtonClass} bg-orange-600 text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      {periodSubmitting
                        ? "جارٍ إنشاء الفترة..."
                        : "إنشاء الفترة وإدخال المعاملات"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowPeriodForm(false);
                        setSelectedPeriodFile(null);
                        clearNotice();
                      }}
                      className={`${actionButtonClass} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
                    >
                      إلغاء
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Configure Period */}
          {configurationTarget && (
            <section className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
              <SectionTitle
                title="إدخال معاملات المنتجات"
                description={`المورد: ${
                  configurationSupplier?.name || configurationTarget.supplierId
                } — بداية الفترة: ${formatDate(configurationTarget.startDate)}`}
              />

              <form onSubmit={handleSaveProductFactors}>
                <div className="mb-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">
                  أدخل المعامل الأساسي والمبلغ الإضافي الأساسي لكل منتج، وحدد
                  نوع البورصة وطريقة حساب التكلفة. سيتم تطبيق القيم الأساسية على
                  الفروع، ويمكنك تخصيص كل فرع بعد الحفظ.
                </div>

                {configurationProducts.length === 0 ? (
                  <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                    لا توجد منتجات مرتبطة بهذا المورد حاليًا.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-275 text-sm">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr>
                          <th className="p-3 text-right">#</th>
                          <th className="p-3 text-right">الباركود</th>
                          <th className="p-3 text-right">اسم المنتج</th>
                          <th className="p-3 text-right">النوع</th>
                          <th className="p-3 text-center">المعامل الأساسي</th>
                          <th className="p-3 text-center">
                            المبلغ الإضافي الأساسي
                          </th>
                          <th className="p-3 text-center">
                            طريقة حساب التكلفة
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {configurationProducts.map((product, index) => (
                          <tr
                            key={product.key}
                            className="border-t border-slate-100"
                          >
                            <td className="p-3 text-slate-500">{index + 1}</td>

                            <td className="p-3 font-mono text-slate-600">
                              {product.barcode || product.itemean || "-"}
                            </td>

                            <td className="p-3 font-semibold text-slate-800">
                              {product.name}
                            </td>

                            <td className="p-3">
                              <select
                                value={getPeriodProductType(
                                  configurationPeriod,
                                  product,
                                )}
                                onChange={(event) =>
                                  updateProductType(
                                    configurationTarget.supplierId,
                                    configurationTarget.periodId,
                                    product.key,
                                    event.target.value,
                                  )
                                }
                                className="w-full min-w-27.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-orange-400"
                              >
                                <option value="white">أبيض</option>
                                <option value="baladi">بلدي</option>
                              </select>
                            </td>

                            <td className="p-3">
                              <input
                                type="number"
                                min="0.0001"
                                step="0.0001"
                                required
                                value={productFactorInputs[product.key] ?? ""}
                                onChange={(event) =>
                                  setProductFactorInputs((previous) => ({
                                    ...previous,
                                    [product.key]: event.target.value,
                                  }))
                                }
                                onWheel={(event) => event.currentTarget.blur()}
                                placeholder="المعامل"
                                className="mx-auto block w-40 rounded-lg border border-blue-200 px-3 py-2 text-center outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                              />
                            </td>

                            <td className="p-3">
                              <input
                                type="number"
                                step="0.0001"
                                required
                                value={
                                  productAdditionalAmountInputs[product.key] ??
                                  "0"
                                }
                                onChange={(event) =>
                                  setProductAdditionalAmountInputs(
                                    (previous) => ({
                                      ...previous,
                                      [product.key]: event.target.value,
                                    }),
                                  )
                                }
                                onWheel={(event) => event.currentTarget.blur()}
                                placeholder="0"
                                className="mx-auto block w-40 rounded-lg border border-orange-200 px-3 py-2 text-center outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
                              />
                            </td>

                            <td className="p-3">
                              <select
                                value={
                                  productCalculationMethodInputs[product.key] ||
                                  "AMOUNT_THEN_FACTOR"
                                }
                                onChange={(event) =>
                                  setProductCalculationMethodInputs(
                                    (previous) => ({
                                      ...previous,
                                      [product.key]: normalizeCalculationMethod(
                                        event.target.value,
                                      ),
                                    }),
                                  )
                                }
                                className="w-full min-w-57.5 rounded-lg border border-purple-200 bg-white px-3 py-2 text-xs outline-none focus:border-purple-400"
                              >
                                <option value="AMOUNT_THEN_FACTOR">
                                  (البورصة + المبلغ) × المعامل
                                </option>
                                <option value="FACTOR_THEN_AMOUNT">
                                  (البورصة × المعامل) + المبلغ
                                </option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={configurationSaving}
                    className={`${actionButtonClass} bg-green-600 text-white hover:bg-green-700 disabled:opacity-60`}
                  >
                    {configurationSaving
                      ? "جارٍ الحفظ..."
                      : "حفظ معاملات ومبالغ المنتجات"}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setConfigurationTarget(null);
                      setProductFactorInputs({});
                      setProductAdditionalAmountInputs({});
                      setProductCalculationMethodInputs({});
                    }}
                    className={`${actionButtonClass} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
                  >
                    إغلاق
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Main Supplier Table */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle
              title="معاملات الموردين والمنتجات"
              description="اضغط على قيمة المنتج أو الفرع لتعديل المعامل والمبلغ الإضافي."
            >
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowHistory((value) => !value);
                    setShowStockRegister(false);
                  }}
                  className={`${actionButtonClass} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
                >
                  📚 سجل الفترات
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowStockRegister((value) => !value);
                    setShowHistory(false);
                  }}
                  className={`${actionButtonClass} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
                >
                  📊 سجل التكلفة
                </button>
              </div>
            </SectionTitle>

            {/* Supplier And Product Search */}
            <SupplierSearchBar
              key={searchResetKey}
              onSupplierSearch={handleSupplierSearch}
              onProductSearch={handleProductSearch}
              onShowAll={handleShowAllSuppliers}
              inputClass={inputClass}
              actionButtonClass={actionButtonClass}
            />

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <label className="text-sm font-semibold text-slate-600">
                  عرض المعاملات بتاريخ:
                </label>

                <input
                  type="date"
                  value={selectedDate}
                  onChange={(event) => setSelectedDate(event.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-400"
                />
              </div>

              {showAllSuppliers && (
                <button
                  type="button"
                  onClick={() => setShowAllSuppliers(false)}
                  className="text-sm font-semibold text-slate-500 hover:text-red-600"
                >
                  إخفاء النتائج
                </button>
              )}
            </div>

            {dataLoading ? (
              <div className="rounded-xl bg-blue-50 p-5 text-center text-sm text-blue-700">
                جارٍ تحميل بيانات الموردين والمعاملات...
              </div>
            ) : branchesLoading ? (
              <div className="rounded-xl bg-blue-50 p-5 text-center text-sm text-blue-700">
                جارٍ تحميل الفروع...
              </div>
            ) : branchesError ? (
              <div className="rounded-xl bg-red-50 p-5 text-center text-sm text-red-700">
                {branchesError}
              </div>
            ) : supplierGroups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
                <div className="mb-3 text-4xl">🏢</div>

                <h3 className="font-bold text-slate-700">
                  لا توجد نتائج للعرض
                </h3>

                <p className="mt-2 text-sm text-slate-500">
                  ابحث عن مورد أو منتج، أو اضغط على عرض جميع الموردين. الموردون
                  والمنتجات يتم جلبهم من قاعدة البيانات.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {supplierGroups.map((supplier) => (
                  <div
                    key={supplier.id}
                    className="overflow-hidden rounded-xl border border-slate-200"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100 p-4">
                      <div>
                        <h3 className="font-bold text-slate-800">
                          {supplier.name}
                        </h3>

                        <p className="mt-1 text-xs text-slate-500">
                          معرّف المورد: {supplier.id} —{" "}
                          {supplier.products.length} منتج
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {supplier.period ? (
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold ${getPeriodStatusClass(
                              getPeriodStatus(supplier.period),
                            )}`}
                          >
                            {getPeriodStatus(supplier.period)}
                          </span>
                        ) : (
                          <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                            لا توجد فترة لهذا التاريخ
                          </span>
                        )}

                        {supplier.period && (
                          <span className="text-xs text-slate-500">
                            من {formatDate(supplier.period.startDate)}
                            {supplier.period.endDate
                              ? ` إلى ${formatDate(supplier.period.endDate)}`
                              : ""}
                          </span>
                        )}
                      </div>
                    </div>

                    {supplier.period && (
                      <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                        <span className="font-semibold text-slate-700">
                          المبلغ الإضافي القديم للمورد:
                        </span>

                        <span className="font-bold text-slate-700">
                          {formatNumber(supplier.period.additionalAmount)} جنيه
                        </span>

                        <span className="text-xs text-slate-500">
                          محفوظ على مستوى الفترة، ومنفصل عن مبالغ المنتجات.
                        </span>
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-max border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 text-slate-700">
                            <th
                              className={`${STICKY_HEADER_CLASSES.number} border-b border-l border-slate-200 bg-slate-100 p-3 text-center`}
                            >
                              #
                            </th>

                            <th
                              className={`${STICKY_HEADER_CLASSES.code} border-b border-l border-slate-200 bg-slate-100 p-3 text-right`}
                            >
                              الباركود
                            </th>

                            <th
                              className={`${STICKY_HEADER_CLASSES.name} border-b border-l border-slate-200 bg-slate-100 p-3 text-right`}
                            >
                              اسم المنتج
                            </th>

                            <th
                              className={`${STICKY_HEADER_CLASSES.base} border-b border-l border-slate-200 bg-blue-50 p-3 text-center`}
                            >
                              القيم الأساسية
                            </th>

                            {branches.map((branch) => (
                              <th
                                key={branch.id}
                                className="sticky top-0 z-40 min-w-36 border-b border-l border-slate-200 bg-slate-100 p-3 text-center"
                                title={branch.englishName || ""}
                              >
                                <div className="font-bold">{branch.name}</div>

                                <div className="mt-1 text-[10px] text-slate-400">
                                  {branch.id}
                                </div>

                                <div className="mt-1 text-[9px] text-slate-400">
                                  معامل / مبلغ إضافي
                                </div>
                              </th>
                            ))}
                          </tr>
                        </thead>

                        <tbody>
                          {supplier.products.map((product, index) => {
                            const selectedType = getPeriodProductType(
                              supplier.period,
                              product,
                            );

                            return (
                              <tr
                                key={product.key}
                                className="border-b border-slate-100 transition hover:bg-orange-50/40"
                              >
                                <td
                                  className={`${STICKY_COLUMN_CLASSES.number} border-l border-slate-200 bg-white p-3 text-center text-slate-500`}
                                >
                                  {index + 1}
                                </td>

                                <td
                                  className={`${STICKY_COLUMN_CLASSES.code} border-l border-slate-200 bg-white p-3 font-mono text-slate-600`}
                                >
                                  {product.barcode || product.itemean || "-"}
                                </td>

                                <td
                                  className={`${STICKY_COLUMN_CLASSES.name} border-l border-slate-200 bg-white p-3`}
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openBranchModal(supplier, product)
                                    }
                                    className="text-right font-bold text-slate-800 underline decoration-dotted decoration-slate-300 underline-offset-4 transition hover:text-orange-700 hover:decoration-orange-500"
                                    title="عرض وتعديل جميع فروع المنتج"
                                  >
                                    {product.name}
                                  </button>

                                  <div className="mt-1 text-[10px] text-slate-400">
                                    {getProductTypeText(selectedType)}
                                    {product.unitName
                                      ? ` — ${product.unitName}`
                                      : ""}
                                  </div>
                                </td>

                                <td
                                  className={`${STICKY_COLUMN_CLASSES.base} border-l border-slate-200 bg-blue-50 p-2 text-center`}
                                >
                                  {renderFactorEditor(
                                    supplier,
                                    supplier.period,
                                    product,
                                  )}
                                </td>

                                {branches.map((branch) => (
                                  <td
                                    key={branch.id}
                                    className="border-l border-slate-100 p-2 text-center"
                                  >
                                    {renderFactorEditor(
                                      supplier,
                                      supplier.period,
                                      product,
                                      branch,
                                    )}
                                  </td>
                                ))}
                              </tr>
                            );
                          })}

                          {supplier.products.length === 0 && (
                            <tr>
                              <td
                                colSpan={branches.length + 4}
                                className="p-8 text-center text-slate-500"
                              >
                                لا توجد منتجات مرتبطة بهذا المورد.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 p-3">
                      <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                        <span>المنتجات: {supplier.products.length}</span>

                        <span>
                          معاملات محددة:{" "}
                          {countProductFactors(supplier.period?.productFactors)}
                        </span>

                        <span>
                          تعديلات الفروع:{" "}
                          {countOverrides(
                            supplier.period?.overrides,
                            supplier.period?.additionalAmountOverrides,
                          )}
                        </span>
                      </div>

                      {supplier.period?.attachment && (
                        <button
                          type="button"
                          onClick={() =>
                            downloadPeriodAttachment({
                              ...supplier.period.attachment,
                              periodId: supplier.period.id,
                            })
                          }
                          className="text-xs font-bold text-blue-700 hover:underline"
                        >
                          📎 ملف الفترة:{" "}
                          {supplier.period.attachment.originalName}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* History */}
          {showHistory && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <SectionTitle
                title="سجل الفترات التاريخية"
                description="عرض الفترات السابقة ومعامل ومبلغ كل منتج وتعديلات الفروع المسجلة خلالها."
              />

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  setSearchedHistorySupplier(historySupplier.trim());
                }}
                className="mb-5 flex flex-wrap gap-2"
              >
                <input
                  value={historySupplier}
                  onChange={(event) => setHistorySupplier(event.target.value)}
                  placeholder="ابحث باسم المورد أو معرّفه..."
                  className={`${inputClass} flex-1`}
                />

                <button
                  type="submit"
                  className={`${actionButtonClass} bg-slate-800 text-white hover:bg-slate-900`}
                >
                  بحث
                </button>
              </form>

              {!searchedHistorySupplier.trim() ? (
                <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                  أدخل اسم المورد أو معرّفه لعرض سجل الفترات.
                </p>
              ) : filteredHistory.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                  لا توجد فترات مسجلة لهذا المورد.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-250 text-sm">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="p-3 text-right">المورد</th>
                        <th className="p-3 text-right">بداية الفترة</th>
                        <th className="p-3 text-right">نهاية الفترة</th>
                        <th className="p-3 text-center">مبلغ المورد القديم</th>
                        <th className="p-3 text-center">الحالة</th>
                        <th className="p-3 text-center">المنتجات بمعامل</th>
                        <th className="p-3 text-center">تعديلات الفروع</th>
                        <th className="p-3 text-center">المرفق</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredHistory.map((period) => {
                        const status = getPeriodStatus(period);

                        const historyProducts =
                          period.productsSnapshot ||
                          getSupplierProducts(period.supplierId);

                        return (
                          <Fragment key={period.id}>
                            <tr className="border-t border-slate-100">
                              <td className="p-3 font-semibold text-slate-800">
                                {period.supplierName}

                                <div className="mt-1 text-xs text-slate-400">
                                  {period.supplierId}
                                </div>
                              </td>

                              <td className="p-3">
                                {formatDate(period.startDate)}
                              </td>

                              <td className="p-3">
                                {period.endDate
                                  ? formatDate(period.endDate)
                                  : "مفتوحة"}
                              </td>

                              <td className="p-3 text-center font-semibold text-slate-700">
                                {formatNumber(period.additionalAmount)}
                              </td>

                              <td className="p-3 text-center">
                                <span
                                  className={`rounded-full px-3 py-1 text-xs font-bold ${getPeriodStatusClass(
                                    status,
                                  )}`}
                                >
                                  {status}
                                </span>
                              </td>

                              <td className="p-3 text-center">
                                {countProductFactors(period.productFactors)}
                              </td>

                              <td className="p-3 text-center">
                                {countOverrides(
                                  period.overrides,
                                  period.additionalAmountOverrides,
                                )}
                              </td>

                              <td className="p-3 text-center">
                                {period.attachment ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      downloadPeriodAttachment({
                                        ...period.attachment,
                                        periodId: period.id,
                                      })
                                    }
                                    className="font-semibold text-blue-700 hover:underline"
                                  >
                                    📎 تحميل
                                  </button>
                                ) : (
                                  <span className="text-slate-400">
                                    لا يوجد
                                  </span>
                                )}
                              </td>
                            </tr>

                            <tr className="bg-slate-50">
                              <td colSpan={8} className="p-3">
                                <details>
                                  <summary className="cursor-pointer font-semibold text-slate-600">
                                    عرض معاملات ومبالغ المنتجات في هذه الفترة
                                  </summary>

                                  <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                    <table className="w-full min-w-250 text-xs">
                                      <thead className="bg-slate-100">
                                        <tr>
                                          <th className="p-3 text-right">
                                            المنتج
                                          </th>
                                          <th className="p-3 text-center">
                                            النوع
                                          </th>
                                          <th className="p-3 text-center">
                                            المعامل الأساسي
                                          </th>
                                          <th className="p-3 text-center">
                                            المبلغ الإضافي الأساسي
                                          </th>
                                          <th className="p-3 text-center">
                                            طريقة حساب التكلفة
                                          </th>
                                          <th className="p-3 text-center">
                                            عدد تعديلات الفروع
                                          </th>
                                        </tr>
                                      </thead>

                                      <tbody>
                                        {historyProducts.map((product) => {
                                          const productKey =
                                            product.key ||
                                            getStableProductKey(product);

                                          const productType =
                                            period.productTypes?.[productKey] ||
                                            product.type ||
                                            "white";

                                          const calculationMethod =
                                            normalizeCalculationMethod(
                                              period.productCalculationMethods?.[
                                                productKey
                                              ],
                                            );

                                          return (
                                            <tr
                                              key={productKey}
                                              className="border-t border-slate-100"
                                            >
                                              <td className="p-3">
                                                {product.name}
                                              </td>

                                              <td className="p-3 text-center">
                                                {getProductTypeText(
                                                  productType,
                                                )}
                                              </td>

                                              <td className="p-3 text-center font-bold text-blue-700">
                                                {formatNumber(
                                                  period.productFactors?.[
                                                    productKey
                                                  ],
                                                )}
                                              </td>

                                              <td className="p-3 text-center font-bold text-orange-700">
                                                {formatNumber(
                                                  period
                                                    .productAdditionalAmounts?.[
                                                    productKey
                                                  ] ?? 0,
                                                )}
                                              </td>

                                              <td className="p-3 text-center text-purple-700">
                                                {getCalculationMethodLabel(
                                                  calculationMethod,
                                                )}
                                              </td>

                                              <td className="p-3 text-center">
                                                {
                                                  new Set([
                                                    ...Object.keys(
                                                      period.overrides?.[
                                                        productKey
                                                      ] || {},
                                                    ),
                                                    ...Object.keys(
                                                      period
                                                        .additionalAmountOverrides?.[
                                                        productKey
                                                      ] || {},
                                                    ),
                                                  ]).size
                                                }
                                              </td>
                                            </tr>
                                          );
                                        })}

                                        {!historyProducts.length && (
                                          <tr>
                                            <td
                                              colSpan={6}
                                              className="p-4 text-center text-slate-400"
                                            >
                                              لا توجد تفاصيل منتجات محفوظة لهذه
                                              الفترة.
                                            </td>
                                          </tr>
                                        )}
                                      </tbody>
                                    </table>
                                  </div>
                                </details>
                              </td>
                            </tr>
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Cost Register */}
          {showStockRegister && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <SectionTitle
                title="سجل تكلفة المنتجات"
                description="عرض بيانات تكلفة المنتج طبقًا لطريقة الحساب المحددة له."
              />

              <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    تاريخ البورصة
                  </label>

                  <input
                    type="date"
                    value={stockSearchDate}
                    onChange={(event) => setStockSearchDate(event.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    البحث
                  </label>

                  <input
                    value={stockSearch}
                    onChange={(event) => setStockSearch(event.target.value)}
                    placeholder="اسم المورد أو المنتج أو الباركود..."
                    className={inputClass}
                  />
                </div>
              </div>

              {costRegisterLoading ? (
                <div className="rounded-xl bg-blue-50 p-6 text-center text-sm text-blue-700">
                  جارٍ تحميل سجل التكلفة...
                </div>
              ) : costRegisterError ? (
                <div className="rounded-xl bg-red-50 p-6 text-center text-sm text-red-700">
                  {costRegisterError}
                </div>
              ) : costRegisterRows.length === 0 ? (
                <div className="rounded-xl bg-amber-50 p-6 text-center text-sm text-amber-800">
                  لا توجد بيانات تكلفة متاحة لهذا التاريخ. تأكد من وجود بورصة
                  وفترة معاملات نشطة.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-300 text-sm">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="p-3 text-right">المورد</th>
                        <th className="p-3 text-right">المنتج</th>
                        <th className="p-3 text-center">النوع</th>
                        <th className="p-3 text-center">تاريخ البورصة</th>
                        <th className="p-3 text-center">سعر البورصة</th>
                        <th className="p-3 text-center">المبلغ الإضافي</th>
                        <th className="p-3 text-center">مصدر السعر</th>
                        <th className="p-3 text-center">المعامل</th>
                        <th className="p-3 text-center">طريقة الحساب</th>
                        <th className="p-3 text-center">التكلفة</th>
                      </tr>
                    </thead>

                    <tbody>
                      {costRegisterRows.map((row) => (
                        <tr
                          key={row.id}
                          className="border-t border-slate-100 hover:bg-slate-50"
                        >
                          <td className="p-3 font-semibold text-slate-800">
                            {row.supplier.name}
                          </td>

                          <td className="p-3">{row.product.name}</td>

                          <td className="p-3 text-center">
                            {getProductTypeText(row.productType)}
                          </td>

                          <td className="p-3 text-center">
                            {formatDate(row.exchangeDate)}
                          </td>

                          <td className="p-3 text-center font-semibold">
                            {formatNumber(row.marketPrice)}
                          </td>

                          <td className="p-3 text-center font-semibold text-orange-700">
                            {formatNumber(row.additionalAmount)}
                          </td>

                          <td className="p-3 text-center text-xs text-slate-500">
                            {row.priceSource}
                          </td>

                          <td className="p-3 text-center font-bold text-blue-700">
                            {formatNumber(row.highestFactor)}
                          </td>

                          <td className="p-3 text-center text-xs text-purple-700">
                            {getCalculationMethodLabel(
                              row.calculationMethod,
                            )}
                          </td>

                          <td className="p-3 text-center font-bold text-green-700">
                            {formatNumber(row.cost)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-xs text-slate-500">
            <span>الموردون: {sourceSuppliers.length}</span>
            <span>المنتجات المرتبطة: {totalProducts}</span>
            <span>الفروع: {branches.length}</span>
            <span>إجمالي الفترات: {totalPeriods}</span>
          </div>
        </div>
      </main>

      {branchModalTarget && (
        <div
          className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm md:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeBranchModal();
          }}
        >
          <section
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="supplier-branch-modal-title"
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <h2
                  id="supplier-branch-modal-title"
                  className="text-lg font-bold text-slate-800"
                >
                  فروع المنتج: {branchModalProduct?.name || ""}
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  {branchModalSupplier?.name || ""} · {branches.length} فرع ·
                  يتم حفظ كل فرع بشكل مستقل
                </p>
              </div>

              <button
                type="button"
                onClick={closeBranchModal}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
              >
                إغلاق ✕
              </button>
            </header>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
              <div className="text-sm font-semibold text-slate-700">
                الفروع حسب المحافظة
              </div>

              <select
                value={selectedGovernorate}
                onChange={(event) => setSelectedGovernorate(event.target.value)}
                className="min-w-52 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-orange-400"
              >
                <option value="all">كل المحافظات ({branches.length})</option>

                {governorateGroups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name} ({group.branches.length})
                  </option>
                ))}
              </select>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 md:p-5">
              {branchesLoading ? (
                <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">
                  جارٍ تحميل الفروع...
                </div>
              ) : branchesError ? (
                <div className="rounded-xl bg-red-50 p-5 text-sm text-red-700">
                  {branchesError}
                </div>
              ) : !branchModalPeriod ? (
                <div className="rounded-xl bg-amber-50 p-5 text-sm text-amber-800">
                  لا توجد فترة معاملات نشطة لهذا المورد.
                </div>
              ) : !branchModalProduct ? (
                <div className="rounded-xl bg-amber-50 p-5 text-sm text-amber-800">
                  تعذر العثور على بيانات المنتج المطلوب.
                </div>
              ) : (
                visibleGovernorateGroups.map((group) => (
                  <section
                    key={group.id}
                    className="overflow-hidden rounded-xl border border-slate-200"
                  >
                    <div className="flex items-center justify-between gap-3 bg-slate-100 px-4 py-3">
                      <h3 className="font-bold text-slate-800">
                        {group.name}
                      </h3>

                      <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600">
                        {group.branches.length} فرع
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
                      {group.branches.map((branch) => (
                        <article
                          key={branch.id}
                          className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                        >
                          <div className="mb-3 flex items-start justify-between gap-2">
                            <div>
                              <h4 className="font-bold text-slate-800">
                                {branch.name}
                              </h4>

                              <p className="mt-1 text-[11px] text-slate-400">
                                كود الفرع: {branch.id}
                              </p>
                            </div>

                            {hasBranchOverride(
                              branchModalPeriod,
                              branchModalProduct,
                              branch,
                            ) && (
                              <span className="rounded-full bg-orange-50 px-2 py-1 text-[10px] font-bold text-orange-700">
                                تعديل خاص
                              </span>
                            )}
                          </div>

                          {renderFactorEditor(
                            branchModalSupplier,
                            branchModalPeriod,
                            branchModalProduct,
                            branch,
                          )}
                        </article>
                      ))}
                    </div>
                  </section>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </Fragment>
  );
}

export default SupplierFactors;