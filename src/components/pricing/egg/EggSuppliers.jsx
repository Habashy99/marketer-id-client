
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  FileText,
  X,
  CalendarDays,
  Building2,
  Package,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Upload,
  CheckCircle2,
  AlertCircle,
  Store,
  Calculator,
  RotateCcw,
  Download,
  Hash,
  Layers3,
} from "lucide-react";
import Header from "../../header.jsx";
import { sendHttpReq } from "../../../lib/httpHandler.jsx";
import { API_BASE_URL } from "../../../lib/apiBase.js";

const MARKET_OPTIONS = [
  { value: "DESERT", label: "صحراوي" },
  { value: "AVERAGE", label: "متوسط" },
  { value: "CITRO", label: "سيترو" },
];

const EGG_OPTIONS = [
  { value: "WHITE", label: "أبيض" },
  { value: "RED", label: "أحمر" },
  { value: "BALADI", label: "بلدي" },
];

const METHOD_OPTIONS = [
  {
    value: "AMOUNT_THEN_FACTOR",
    label: "(سعر البورصة + الإضافي) × المعامل",
  },
  {
    value: "FACTOR_THEN_AMOUNT",
    label: "سعر البورصة × المعامل + الإضافي",
  },
];

const keyOf = (p) =>
  p.key ||
  (p.itemean
    ? `itemean:${p.itemean}`
    : p.barcode
      ? `barcode:${p.barcode}`
      : `id:${p.id || p.productId}`);

const money = (v) =>
  Number(v || 0).toLocaleString("en-US", {
    maximumFractionDigits: 4,
  });

const cn = (...classes) => classes.filter(Boolean).join(" ");

const hasDifferentValue = (branchValue, baseValue) => {
  const branchNumber = Number(branchValue ?? 0);
  const baseNumber = Number(baseValue ?? 0);

  return (
    Number.isFinite(branchNumber) &&
    Number.isFinite(baseNumber) &&
    Math.abs(branchNumber - baseNumber) > 0.000001
  );
};

/* =========================================================
   Supplier Branch Changes
========================================================= */

function getSupplierBranchStatus(supplier, period, branches) {
  const factorBranches = new Map();
  const amountBranches = new Map();

  if (!supplier || !period?.id || !branches?.length) {
    return {
      hasFactorChanges: false,
      hasAmountChanges: false,
      factorBranchCount: 0,
      amountBranchCount: 0,
      factorBranchNames: [],
      amountBranchNames: [],
      hasChanges: false,
    };
  }

  const products = supplier.products || [];

  products.forEach((product) => {
    const productKey = keyOf(product);

    const baseFactor =
      period.productFactors?.[productKey] ?? 1;

    const baseAmount =
      period.productAdditionalAmounts?.[productKey] ?? 0;

    const branchFactors =
      period.overrides?.[productKey] || {};

    const branchAmounts =
      period.additionalAmountOverrides?.[productKey] || {};

    branches.forEach((branch) => {
      const branchId = String(branch.id);

      const branchFactor =
        branchFactors[branchId] ?? baseFactor;

      const branchAmount =
        branchAmounts[branchId] ?? baseAmount;

      if (hasDifferentValue(branchFactor, baseFactor)) {
        factorBranches.set(branchId, branch.name || branchId);
      }

      if (hasDifferentValue(branchAmount, baseAmount)) {
        amountBranches.set(branchId, branch.name || branchId);
      }
    });
  });

  const factorBranchNames = Array.from(factorBranches.values());
  const amountBranchNames = Array.from(amountBranches.values());

  const hasFactorChanges = factorBranches.size > 0;
  const hasAmountChanges = amountBranches.size > 0;

  return {
    hasFactorChanges,
    hasAmountChanges,
    factorBranchCount: factorBranches.size,
    amountBranchCount: amountBranches.size,
    factorBranchNames,
    amountBranchNames,
    hasChanges: hasFactorChanges || hasAmountChanges,
  };
}

function SupplierBranchStatus({ status }) {
  if (!status) return null;

  if (!status.hasChanges) {
    return (
      <span
        title="لا توجد فروع لديها معاملات أو مبالغ إضافية مختلفة عن الإعداد الأساسي"
        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-100"
      >
        <CheckCircle2 size={12} />
        الفروع مطابقة
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {status.hasFactorChanges && (
        <span
          title={`الفروع ذات المعامل المختلف: ${status.factorBranchNames.join("، ")}`}
          className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200"
        >
          <AlertCircle size={11} />
          معامل متغير ({status.factorBranchCount})
        </span>
      )}

      {status.hasAmountChanges && (
        <span
          title={`الفروع ذات المبلغ الإضافي المختلف: ${status.amountBranchNames.join("، ")}`}
          className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-1 text-[10px] font-bold text-orange-700 ring-1 ring-orange-200"
        >
          <AlertCircle size={11} />
          مبلغ متغير ({status.amountBranchCount})
        </span>
      )}
    </div>
  );
}

function StatCard({ title, value, subtitle, icon: Icon, tone = "amber" }) {
  const tones = {
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
    blue: "bg-blue-50 text-blue-700 ring-blue-100",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    violet: "bg-violet-50 text-violet-700 ring-violet-100",
  };

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
          )}
        </div>
        <div className={cn("rounded-xl p-3 ring-1", tones[tone])}>
          <Icon size={21} />
        </div>
      </div>
      <div className="absolute -bottom-8 -left-5 h-20 w-20 rounded-full bg-slate-100/70 transition group-hover:scale-125" />
    </div>
  );
}

function SectionTitle({ icon: Icon, title, subtitle, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-amber-50 p-2.5 text-amber-700">
          <Icon size={19} />
        </div>
        <div>
          <h2 className="font-bold text-slate-900">{title}</h2>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
      </div>
      {action}
    </div>
  );
}

function Field({ label, children, hint }) {
  return (
    <label className="block min-w-0">
      <span className="mb-2 block text-xs font-bold text-slate-600">
        {label}
      </span>
      {children}
      {hint && (
        <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>
      )}
    </label>
  );
}

function SelectField({
  value,
  onChange,
  disabled,
  children,
  className = "",
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={onChange}
      className={cn(
        "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-amber-400 focus:ring-4 focus:ring-amber-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400",
        className,
      )}
    >
      {children}
    </select>
  );
}

function NumberField({
  value,
  onChange,
  disabled,
  min,
  step,
  className = "",
}) {
  return (
    <input
      type="number"
      min={min}
      step={step}
      value={value}
      disabled={disabled}
      onChange={onChange}
      className={cn(
        "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-center text-sm font-semibold tabular-nums text-slate-800 outline-none transition focus:border-amber-400 focus:ring-4 focus:ring-amber-100 disabled:bg-slate-100 disabled:text-slate-400",
        className,
      )}
    />
  );
}

function EmptyState({ title, description }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-16 text-center">
      <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
        <Package size={30} />
      </div>
      <h3 className="mt-4 font-bold text-slate-800">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
        {description}
      </p>
    </div>
  );
}

function StatusPill({ active, children }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold",
        active
          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"
          : "bg-amber-50 text-amber-700 ring-1 ring-amber-100",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          active ? "bg-emerald-500" : "bg-amber-500",
        )}
      />
      {children}
    </span>
  );
}

export default function EggSuppliers() {
  const navigate = useNavigate();

  const [suppliers, setSuppliers] = useState([]);
  const [branches, setBranches] = useState([]);

  const [supplierId, setSupplierId] = useState("");
  const [periodId, setPeriodId] = useState("");

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  const [newPeriod, setNewPeriod] = useState({
    supplierId: "",
    startDate: new Date().toISOString().slice(0, 10),
  });

  const [periodFile, setPeriodFile] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [branchDrafts, setBranchDrafts] = useState({});
  const [expandedProduct, setExpandedProduct] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  /* =========================================================
     Load
  ========================================================= */

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [data, branchData] = await Promise.all([
        sendHttpReq("egg-supplier-factors/"),
        sendHttpReq("egg-supplier-factors/branches"),
      ]);

      if (!data?.success) {
        throw new Error(data?.message || "تعذر تحميل بيانات الموردين");
      }

      if (!branchData?.success) {
        throw new Error(branchData?.message || "تعذر تحميل الفروع");
      }

      setSuppliers(data.suppliers || []);
      setBranches(branchData.branches || []);
    } catch (e) {
      setError(e.message || "حدث خطأ أثناء التحميل");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /* =========================================================
     Selected Supplier / Period
  ========================================================= */

  const supplier = suppliers.find(
    (x) => String(x.id) === String(supplierId),
  );

  const periods = supplier?.periods || [];

  const selectedPeriod =
    periods.find((x) => String(x.id) === String(periodId)) || periods[0];

  const selectedSupplierBranchStatus = useMemo(
    () => getSupplierBranchStatus(supplier, selectedPeriod, branches),
    [supplier, selectedPeriod, branches],
  );

  useEffect(() => {
    if (!supplierId) {
      setPeriodId("");
      return;
    }

    if (
      periods.length &&
      !periods.some((p) => String(p.id) === String(periodId))
    ) {
      setPeriodId(String(periods[0].id));
    }

    if (!periods.length) {
      setPeriodId("");
    }
  }, [supplierId, periods, periodId]);

  /* =========================================================
     Products
  ========================================================= */

  const allProducts = useMemo(() => {
    const rows = [];

    const selectedSuppliers = supplierId
      ? suppliers.filter((s) => String(s.id) === String(supplierId))
      : suppliers;

    selectedSuppliers.forEach((s) => {
      const supplierPeriods = s.periods || [];

      const activePeriod = supplierId
        ? supplierPeriods.find(
            (p) => String(p.id) === String(periodId),
          ) || supplierPeriods[0]
        : supplierPeriods[0];

      const supplierBranchStatus = getSupplierBranchStatus(
        s,
        activePeriod,
        branches,
      );

      (s.products || []).forEach((product) => {
        const productKey = keyOf(product);

        rows.push({
          ...product,
          _supplier: s,
          _period: activePeriod || null,
          _productKey: productKey,
          _rowKey: `${s.id}:${productKey}`,
          _supplierBranchStatus: supplierBranchStatus,
        });
      });
    });

    return rows;
  }, [suppliers, supplierId, periodId, branches]);

  const visibleProducts = useMemo(() => {
    const q = search.trim().toLowerCase();

    return allProducts.filter((p) => {
      if (!q) return true;

      return [p.name, p.itemean, p.barcode, p._supplier?.name].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      );
    });
  }, [allProducts, search]);

  /* =========================================================
     Draft Helpers
  ========================================================= */

  const getInitialDraft = useCallback((product) => {
    const productKey = product._productKey || keyOf(product);
    const currentPeriod = product._period || selectedPeriod;

    return {
      factor: currentPeriod?.productFactors?.[productKey] ?? 1,

      additionalAmount:
        currentPeriod?.productAdditionalAmounts?.[productKey] ?? 0,

      type: String(
        currentPeriod?.productTypes?.[productKey] ||
          product.type ||
          "white",
      ).toUpperCase(),

      exchangeMarketType: String(
        currentPeriod?.productExchangeMarkets?.[productKey] || "DESERT",
      ).toUpperCase(),

      calculationMethod:
        currentPeriod?.productCalculationMethods?.[productKey] ||
        "AMOUNT_THEN_FACTOR",
    };
  }, [selectedPeriod]);

  const getDraft = useCallback(
    (product) => {
      const key = product._rowKey || keyOf(product);

      return drafts[key] || getInitialDraft(product);
    },
    [drafts, getInitialDraft],
  );

  const updateDraft = useCallback(
    (product, field, value) => {
      const key = product._rowKey || keyOf(product);

      setDrafts((old) => {
        const currentDraft = old[key] || getInitialDraft(product);

        return {
          ...old,
          [key]: {
            ...currentDraft,
            [field]: value,
          },
        };
      });
    },
    [getInitialDraft],
  );

  /* =========================================================
     Create Period
  ========================================================= */

  const createPeriod = async (e) => {
    e.preventDefault();

    setSaving(true);
    setError("");
    setNotice("");

    try {
      if (!newPeriod.supplierId || !newPeriod.startDate || !periodFile) {
        throw new Error("حدد المورد والتاريخ وارفق ملف الفترة.");
      }

      const fd = new FormData();

      fd.append("supplierId", newPeriod.supplierId);
      fd.append("startDate", newPeriod.startDate);
      fd.append("file", periodFile);

      const result = await sendHttpReq(
        "egg-supplier-factors/periods",
        "POST",
        fd,
      );

      if (!result?.success) {
        throw new Error(result?.message || "تعذر إنشاء الفترة");
      }

      setSupplierId(String(newPeriod.supplierId));
      setFormOpen(false);
      setPeriodFile(null);
      setDrafts({});
      setBranchDrafts({});

      await load();

      setPeriodId(String(result.period?.id || ""));
      setNotice("تم إنشاء الفترة بنجاح.");
    } catch (e2) {
      setError(e2.message || "تعذر إنشاء الفترة");
    } finally {
      setSaving(false);
    }
  };

  /* =========================================================
     Save Products
  ========================================================= */

  const saveProducts = async () => {
    const groupedProducts = new Map();

    visibleProducts.forEach((p) => {
      const currentPeriod = p._period;

      if (!currentPeriod?.id) return;

      const periodKey = String(currentPeriod.id);

      if (!groupedProducts.has(periodKey)) {
        groupedProducts.set(periodKey, {
          period: currentPeriod,
          products: [],
        });
      }

      const d = getDraft(p);

      const exchangeMarketType = String(
        d.exchangeMarketType || "DESERT",
      ).toUpperCase();

      if (
        !MARKET_OPTIONS.some(
          (option) => option.value === exchangeMarketType,
        )
      ) {
        throw new Error(
          `نوع البورصة غير صحيح للمنتج: ${p.name || p.productId || p.id}`,
        );
      }

      groupedProducts.get(periodKey).products.push({
        productId: Number(p.productId || p.id),
        factor: Number(d.factor),
        additionalAmount: Number(d.additionalAmount),
        type: d.type,
        exchangeMarketType,
        calculationMethod: d.calculationMethod,
      });
    });

    if (!groupedProducts.size) {
      setError("لا توجد منتجات مرتبطة بفترة يمكن حفظ معاملاتها.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      for (const group of groupedProducts.values()) {
        const result = await sendHttpReq(
          `egg-supplier-factors/periods/${group.period.id}/products`,
          "PUT",
          {
            products: group.products,
          },
        );

        if (!result?.success) {
          throw new Error(
            result?.message ||
              `تعذر حفظ معاملات الفترة ${group.period.id}`,
          );
        }
      }

      setDrafts({});
      setBranchDrafts({});

      await load();

      setNotice(
        supplierId
          ? "تم حفظ معاملات منتجات المورد بنجاح."
          : "تم حفظ معاملات جميع الموردين بنجاح.",
      );
    } catch (e) {
      setError(e.message || "حدث خطأ أثناء حفظ المعاملات");
    } finally {
      setSaving(false);
    }
  };

  /* =========================================================
     Save Branch
  ========================================================= */

  const saveBranch = async (product, branch) => {
    const currentPeriod = product._period;

    if (!currentPeriod?.id) {
      setError("هذا المنتج غير مرتبط بفترة للمورد.");
      return;
    }

    const rowKey = product._rowKey || keyOf(product);
    const branchKey = `${rowKey}:${branch.id}`;

    const d = branchDrafts[branchKey] || {};
    const base = getDraft(product);

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const result = await sendHttpReq(
        `egg-supplier-factors/periods/${currentPeriod.id}/products/${product.productId || product.id}/branches/${branch.id}`,
        "PUT",
        {
          factor: Number(d.factor ?? base.factor),
          additionalAmount: Number(
            d.additionalAmount ?? base.additionalAmount,
          ),
        },
      );

      if (!result?.success) {
        throw new Error(result?.message || "تعذر حفظ إعداد الفرع");
      }

      setNotice(
        `تم حفظ إعداد ${branch.name} للمنتج ${product.name}.`,
      );

      setBranchDrafts((old) => {
        const next = { ...old };
        delete next[branchKey];
        return next;
      });

      await load();
    } catch (e) {
      setError(e.message || "تعذر حفظ إعداد الفرع");
    } finally {
      setSaving(false);
    }
  };

  /* =========================================================
     Attachments
  ========================================================= */

  const periodsWithAttachments = useMemo(() => {
    const seen = new Set();
    const result = [];

    visibleProducts.forEach((p) => {
      const currentPeriod = p._period;

      if (
        !currentPeriod?.attachment ||
        seen.has(String(currentPeriod.id))
      ) {
        return;
      }

      seen.add(String(currentPeriod.id));

      result.push({
        period: currentPeriod,
        supplier: p._supplier,
      });
    });

    return result;
  }, [visibleProducts]);

  /* =========================================================
     Statistics
  ========================================================= */

  const hasProducts = visibleProducts.length > 0;

  const stats = useMemo(() => {
    const supplierCount = supplierId
      ? supplier
        ? 1
        : 0
      : suppliers.length;

    const productCount = visibleProducts.length;

    const periodCount = supplierId
      ? periods.length
      : suppliers.reduce(
          (total, s) => total + (s.periods?.length || 0),
          0,
        );

    const withoutPeriod = visibleProducts.filter(
      (p) => !p._period?.id,
    ).length;

    return {
      supplierCount,
      productCount,
      periodCount,
      withoutPeriod,
    };
  }, [
    supplierId,
    supplier,
    suppliers,
    visibleProducts,
    periods.length,
  ]);

  const activeFilterLabel = supplierId
    ? supplier?.name || "المورد المحدد"
    : "جميع الموردين";

  /* =========================================================
     Render
  ========================================================= */

  return (
    <div dir="rtl" className="min-h-screen bg-[#f5f7fb] text-slate-800">
      <Header />

      <main className="mx-auto max-w-[1800px] space-y-6 p-4 md:p-6 xl:p-8">
        {/* Hero Header */}
        <div className="mb-6 overflow-hidden rounded-2xl border border-amber-200 bg-linear-to-l from-amber-50 via-white to-white">
          <div className="flex flex-col justify-between gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 transition hover:bg-amber-200"
                title="العودة إلى الصفحة السابقة"
                aria-label="العودة إلى الصفحة السابقة"
              >
                <ArrowRight size={30} />
              </button>

              <div>
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-700">
                  <span>نظام التسعير</span>
                  <span className="text-amber-300">/</span>
                  <span>منظومة البيض</span>
                </div>

                <h1 className="text-2xl font-extrabold text-slate-900">
                  إدارة موردي البيض
                </h1>

                <p className="mt-1 text-sm text-slate-500">
                  إدارة فترات الموردين ومعاملات التسعير وأنواع البورصة وإعدادات
                  الفروع.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:min-w-64">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-xs text-slate-500">عدد الموردين</p>
                <p className="mt-1 text-xl font-bold text-slate-800">
                  {stats.supplierCount}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-xs text-slate-500">عدد المنتجات</p>
                <p className="mt-1 text-xl font-bold text-slate-800">
                  {stats.productCount}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-100 px-5 py-3 sm:px-7">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Building2 size={14} className="text-amber-600" />
                {activeFilterLabel}
              </span>

              <span className="text-amber-300">/</span>

              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={14} className="text-amber-600" />
                {stats.periodCount} فترة مسجلة
              </span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={load}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={14}
                  className={loading ? "animate-spin" : ""}
                />
                تحديث
              </button>

              <button
                onClick={() => {
                  setNewPeriod({
                    supplierId:
                      supplierId || String(suppliers[0]?.id || ""),
                    startDate: new Date().toISOString().slice(0, 10),
                  });

                  setPeriodFile(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-white transition hover:bg-amber-600"
              >
                <Plus size={15} />
                إضافة فترة جديدة
              </button>
            </div>
          </div>
        </div>

        {/* Notifications */}
        {error && (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-sm">
            <AlertCircle size={19} className="mt-0.5 shrink-0" />

            <div className="flex-1 font-medium leading-6">{error}</div>

            <button
              onClick={() => setError("")}
              className="rounded-lg p-1 hover:bg-red-100"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 shadow-sm">
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />

            <div className="flex-1 font-medium leading-6">{notice}</div>

            <button
              onClick={() => setNotice("")}
              className="rounded-lg p-1 hover:bg-emerald-100"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {/* Statistics */}
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="الموردون"
            value={stats.supplierCount}
            subtitle="عدد الموردين ضمن نطاق العرض"
            icon={Building2}
            tone="blue"
          />

          <StatCard
            title="المنتجات"
            value={stats.productCount}
            subtitle="المنتجات المطابقة للفلاتر والبحث"
            icon={Package}
            tone="amber"
          />

          <StatCard
            title="فترات الموردين"
            value={stats.periodCount}
            subtitle="إجمالي الفترات المسجلة"
            icon={CalendarDays}
            tone="violet"
          />

          <StatCard
            title="منتجات بدون فترة"
            value={stats.withoutPeriod}
            subtitle="تحتاج إلى ربطها بفترة قبل تعديل معاملاتها"
            icon={AlertCircle}
            tone="emerald"
          />
        </section>

        {/* Create Period */}
        {formOpen && (
          <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-lg shadow-amber-900/5">
            <div className="flex items-center justify-between border-b border-amber-100 bg-amber-50/70 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700">
                  <CalendarDays size={20} />
                </div>

                <div>
                  <h2 className="font-extrabold text-slate-900">
                    إنشاء فترة مورد جديدة
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    حدد المورد وتاريخ بداية الفترة وارفق ملف الأسعار الخاص بها.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-white hover:text-slate-700"
              >
                <X size={19} />
              </button>
            </div>

            <form
              onSubmit={createPeriod}
              className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-4"
            >
              <Field label="المورد">
                <SelectField
                  value={newPeriod.supplierId}
                  onChange={(e) =>
                    setNewPeriod({
                      ...newPeriod,
                      supplierId: e.target.value,
                    })
                  }
                >
                  <option value="">اختر المورد</option>

                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </SelectField>
              </Field>

              <Field label="تاريخ بداية الفترة">
                <input
                  type="date"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-100"
                  value={newPeriod.startDate}
                  onChange={(e) =>
                    setNewPeriod({
                      ...newPeriod,
                      startDate: e.target.value,
                    })
                  }
                />
              </Field>

              <Field
                label="ملف الفترة"
                hint="ارفق ملف الأسعار أو المستند المعتمد للفترة"
              >
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-sm transition hover:border-amber-400 hover:bg-amber-50">
                  <Upload size={17} className="shrink-0 text-amber-600" />

                  <span className="min-w-0 flex-1 truncate text-slate-600">
                    {periodFile?.name || "اختيار ملف من الجهاز"}
                  </span>

                  <input
                    type="file"
                    required
                    className="hidden"
                    onChange={(e) =>
                      setPeriodFile(e.target.files?.[0] || null)
                    }
                  />
                </label>
              </Field>

              <div className="flex items-end gap-2">
                <button
                  disabled={saving}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Save size={16} />
                  {saving ? "جارٍ الحفظ..." : "حفظ الفترة"}
                </button>

                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Filters */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
          <SectionTitle
            icon={SlidersHorizontal}
            title="تصفية وعرض البيانات"
            subtitle="حدد المورد والفترة أو ابحث مباشرة عن منتج للوصول إلى إعداداته."
            action={
              <button
                onClick={() => {
                  setSupplierId("");
                  setPeriodId("");
                  setSearch("");
                  setDrafts({});
                  setBranchDrafts({});
                  setExpandedProduct("");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              >
                <RotateCcw size={14} />
                إعادة ضبط الفلاتر
              </button>
            }
          />

          <div className="mt-5 grid gap-4 lg:grid-cols-3">
            <Field label="المورد">
              <div className="relative">
                <Building2
                  size={17}
                  className="absolute right-3 top-3 text-slate-400"
                />

                <SelectField
                  value={supplierId}
                  onChange={(e) => {
                    setSupplierId(e.target.value);
                    setPeriodId("");
                    setDrafts({});
                    setBranchDrafts({});
                    setExpandedProduct("");
                  }}
                  className="pr-10"
                >
                  <option value="">كل الموردين</option>

                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </SelectField>
              </div>
            </Field>

            <Field
              label="الفترة"
              hint={
                !supplierId
                  ? "عند عرض كل الموردين يتم اختيار أول فترة متاحة لكل مورد."
                  : ""
              }
            >
              {supplierId ? (
                <div className="relative">
                  <CalendarDays
                    size={17}
                    className="absolute right-3 top-3 text-slate-400"
                  />

                  <SelectField
                    value={selectedPeriod?.id || ""}
                    onChange={(e) => {
                      setPeriodId(e.target.value);
                      setDrafts({});
                      setBranchDrafts({});
                      setExpandedProduct("");
                    }}
                    className="pr-10"
                  >
                    <option value="">لا توجد فترات</option>

                    {periods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.startDate}{" "}
                        {p.endDate ? `— ${p.endDate}` : "— مستمرة"}
                      </option>
                    ))}
                  </SelectField>
                </div>
              ) : (
                <div className="flex min-h-10.5 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">
                  <Layers3 size={16} />
                  فترة كل مورد مع منتجاته
                </div>
              )}
            </Field>

            <Field label="البحث عن منتج أو مورد">
              <div className="relative">
                <Search
                  size={17}
                  className="absolute right-3 top-3 text-slate-400"
                />

                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="اسم المنتج، المورد، الباركود أو Itemean..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-amber-400 focus:ring-4 focus:ring-amber-100"
                />

                {search && (
                  <button
                    onClick={() => setSearch("")}
                    className="absolute left-3 top-3 text-slate-400 hover:text-slate-700"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </Field>
          </div>
        </section>

        {/* Products */}
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-16 text-center shadow-sm">
            <RefreshCw
              size={28}
              className="mx-auto animate-spin text-amber-500"
            />

            <p className="mt-4 font-bold text-slate-700">
              جارٍ تحميل بيانات الموردين...
            </p>

            <p className="mt-1 text-sm text-slate-400">
              يرجى الانتظار حتى اكتمال تحميل المنتجات والفترات.
            </p>
          </div>
        ) : !hasProducts ? (
          <EmptyState
            title="لا توجد منتجات للعرض"
            description="لا توجد منتجات مطابقة للبحث الحالي، أو لم يتم تسجيل منتجات للموردين المحددين. يمكنك تغيير الفلاتر أو إضافة فترة جديدة."
          />
        ) : (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* Products Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-4 md:p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-slate-100 p-2.5 text-slate-700">
                  <Package size={20} />
                </div>

                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {supplierId
                      ? `منتجات المورد: ${supplier?.name || ""}`
                      : "منتجات جميع الموردين"}
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    يتم عرض {visibleProducts.length} منتج
                    {!supplierId
                      ? ` من ${suppliers.length} مورد`
                      : selectedPeriod?.startDate
                        ? ` · الفترة تبدأ في ${selectedPeriod.startDate}`
                        : ""}
                  </p>

                  {supplierId && (
                    <div className="mt-2">
                      <SupplierBranchStatus
                        status={selectedSupplierBranchStatus}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setDrafts({});
                    setBranchDrafts({});
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                >
                  <RotateCcw size={15} />
                  إلغاء التعديلات
                </button>

                <button
                  disabled={saving}
                  onClick={saveProducts}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save size={16} />

                  {saving
                    ? "جارٍ الحفظ..."
                    : supplierId
                      ? "حفظ معاملات المورد"
                      : "حفظ معاملات جميع الموردين"}
                </button>
              </div>
            </div>

            {/* Helper */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-100 bg-slate-50/80 px-5 py-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                المنتج مرتبط بفترة ويمكن تعديل معاملاته
              </span>

              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                المنتج بدون فترة ولا يمكن حفظ معاملاته
              </span>

              <span className="inline-flex items-center gap-1.5">
                <Settings2 size={13} />
                إعدادات الفروع مستقلة عن المعامل الأساسي
              </span>

              <span className="inline-flex items-center gap-1.5">
                <AlertCircle size={13} className="text-amber-600" />
                مؤشرات المورد توضح وجود اختلافات محفوظة في الفروع
              </span>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-362.5 text-sm">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-extrabold text-slate-500">
                    {!supplierId && (
                      <th className="border-b border-slate-200 px-4 py-4 text-right">
                        المورد
                      </th>
                    )}

                    <th className="border-b border-slate-200 px-4 py-4 text-right">
                      بيانات المنتج
                    </th>

                    <th className="border-b border-slate-200 px-4 py-4 text-center">
                      نوع البيض
                    </th>

                    <th className="border-b border-slate-200 px-4 py-4 text-center">
                      البورصة
                    </th>

                    <th className="border-b border-slate-200 px-4 py-4 text-center">
                      المعامل الأساسي
                    </th>

                    <th className="border-b border-slate-200 px-4 py-4 text-center">
                      المبلغ الإضافي
                    </th>

                    <th className="border-b border-slate-200 px-4 py-4 text-right">
                      طريقة الحساب
                    </th>

                    <th className="border-b border-slate-200 px-4 py-4 text-center">
                      الفترة
                    </th>

                    <th className="border-b border-slate-200 px-4 py-4 text-center">
                      إعدادات الفروع
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {visibleProducts.map((p) => {
                    const d = getDraft(p);
                    const k = p._rowKey;
                    const currentPeriod = p._period;

                    return (
                      <tr
                        key={k}
                        className={cn(
                          "transition hover:bg-amber-50/40",
                          expandedProduct === k && "bg-amber-50/40",
                        )}
                      >
                        {!supplierId && (
                          <td className="px-4 py-4 align-middle">
                            <div className="flex min-w-52 flex-col items-start gap-2">
                              <div className="flex items-center gap-2">
                                <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
                                  <Store size={15} />
                                </div>

                                <span className="max-w-44 font-bold text-slate-700">
                                  {p._supplier?.name || "—"}
                                </span>
                              </div>

                              <div className="pr-1">
                                <SupplierBranchStatus
                                  status={p._supplierBranchStatus}
                                />
                              </div>
                            </div>
                          </td>
                        )}

                        <td className="px-4 py-4 align-middle">
                          <div className="min-w-52">
                            <div className="font-extrabold text-slate-900">
                              {p.name || "بدون اسم"}
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <Hash size={11} />
                                Itemean: {p.itemean || "—"}
                              </span>

                              <span className="text-slate-300">|</span>

                              <span className="font-mono">
                                Barcode: {p.barcode || "—"}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4 text-center align-middle">
                          <SelectField
                            value={d.type}
                            disabled={!currentPeriod}
                            onChange={(e) =>
                              updateDraft(p, "type", e.target.value)
                            }
                            className="min-w-24 text-xs"
                          >
                            {EGG_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </SelectField>
                        </td>

                        <td className="px-4 py-4 text-center align-middle">
                          <SelectField
                            value={d.exchangeMarketType}
                            disabled={!currentPeriod}
                            onChange={(e) =>
                              updateDraft(
                                p,
                                "exchangeMarketType",
                                e.target.value,
                              )
                            }
                            className="min-w-24 text-xs"
                          >
                            {MARKET_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </SelectField>

                          {d.exchangeMarketType === "AVERAGE" && (
                            <span className="mt-1 block text-[10px] font-bold text-emerald-600">
                              بورصة المتوسط
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4 align-middle">
                          <div className="mx-auto max-w-32">
                            <NumberField
                              min="0.000001"
                              step="0.000001"
                              value={d.factor}
                              disabled={!currentPeriod}
                              onChange={(e) =>
                                updateDraft(p, "factor", e.target.value)
                              }
                            />
                          </div>
                        </td>

                        <td className="px-4 py-4 align-middle">
                          <div className="mx-auto max-w-32">
                            <NumberField
                              min="0"
                              step="0.01"
                              value={d.additionalAmount}
                              disabled={!currentPeriod}
                              onChange={(e) =>
                                updateDraft(
                                  p,
                                  "additionalAmount",
                                  e.target.value,
                                )
                              }
                            />
                          </div>
                        </td>

                        <td className="px-4 py-4 align-middle">
                          <SelectField
                            value={d.calculationMethod}
                            disabled={!currentPeriod}
                            onChange={(e) =>
                              updateDraft(
                                p,
                                "calculationMethod",
                                e.target.value,
                              )
                            }
                            className="min-w-64 text-xs"
                          >
                            {METHOD_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </SelectField>
                        </td>

                        <td className="px-4 py-4 text-center align-middle">
                          {currentPeriod ? (
                            <div className="inline-flex flex-col items-center gap-1">
                              <StatusPill active>
                                فترة مرتبطة
                              </StatusPill>

                              <span className="text-xs font-semibold text-slate-600">
                                {currentPeriod.startDate || "—"}
                              </span>

                              <span className="text-[10px] text-slate-400">
                                {currentPeriod.endDate
                                  ? `حتى ${currentPeriod.endDate}`
                                  : "فترة مستمرة"}
                              </span>
                            </div>
                          ) : (
                            <div className="inline-flex flex-col items-center gap-1">
                              <StatusPill active={false}>
                                بدون فترة
                              </StatusPill>

                              <span className="text-[10px] text-slate-400">
                                لا يمكن تعديل المعاملات
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-4 text-center align-middle">
                          <button
                            disabled={!currentPeriod}
                            onClick={() =>
                              setExpandedProduct(
                                expandedProduct === k ? "" : k,
                              )
                            }
                            className={cn(
                              "inline-flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40",
                              expandedProduct === k
                                ? "border-amber-300 bg-amber-100 text-amber-800"
                                : "border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800",
                            )}
                          >
                            <Settings2 size={15} />

                            {expandedProduct === k
                              ? "إخفاء الإعدادات"
                              : "إعدادات الفروع"}

                            {expandedProduct === k ? (
                              <ChevronUp size={14} />
                            ) : (
                              <ChevronDown size={14} />
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Branch Settings */}
            {visibleProducts
              .filter((p) => p._rowKey === expandedProduct)
              .map((p) => {
                const currentPeriod = p._period;
                const productKey = p._productKey || keyOf(p);
                const base = getDraft(p);

                return (
                  <div
                    key={`branch-${p._rowKey}`}
                    className="border-t-2 border-amber-200 bg-linear-to-b from-amber-50/70 to-slate-50 p-4 md:p-6"
                  >
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="rounded-xl bg-white p-3 text-amber-700 shadow-sm ring-1 ring-amber-100">
                          <Settings2 size={21} />
                        </div>

                        <div>
                          <h3 className="font-extrabold text-slate-900">
                            إعدادات الفروع — {p.name}
                          </h3>

                          <p className="mt-1 text-xs leading-5 text-slate-500">
                            المورد:{" "}
                            <strong className="text-slate-700">
                              {p._supplier?.name || "—"}
                            </strong>
                            {" · "}
                            الفترة:{" "}
                            <strong className="text-slate-700">
                              {currentPeriod?.startDate || "—"}
                            </strong>
                          </p>

                          <p className="mt-1 text-[11px] text-slate-400">
                            يمكنك تخصيص المعامل والمبلغ الإضافي لهذا المنتج في
                            كل فرع بشكل مستقل.
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => setExpandedProduct("")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-100"
                      >
                        <X size={14} />
                        إغلاق إعدادات الفروع
                      </button>
                    </div>

                    {branches.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                        لا توجد فروع متاحة لعرض إعداداتها.
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                        {branches.map((b) => {
                          const branchKey = `${p._rowKey}:${b.id}`;
                          const d = branchDrafts[branchKey] || {};

                          const existingFactor =
                            currentPeriod?.overrides?.[productKey]?.[
                              String(b.id)
                            ] ?? base.factor;

                          const existingAmount =
                            currentPeriod?.additionalAmountOverrides?.[
                              productKey
                            ]?.[String(b.id)] ?? base.additionalAmount;

                          const currentFactor =
                            d.factor ?? existingFactor;

                          const currentAmount =
                            d.additionalAmount ?? existingAmount;

                          const factorChanged = hasDifferentValue(
                            currentFactor,
                            base.factor,
                          );

                          const amountChanged = hasDifferentValue(
                            currentAmount,
                            base.additionalAmount,
                          );

                          const hasOverride =
                            factorChanged || amountChanged;

                          return (
                            <div
                              key={b.id}
                              className={cn(
                                "rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md",
                                hasOverride
                                  ? "border-amber-300 ring-2 ring-amber-100"
                                  : "border-slate-200 hover:border-amber-200",
                              )}
                            >
                              <div className="mb-3 flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
                                    <Store size={16} />
                                  </div>

                                  <div className="truncate font-extrabold text-slate-800">
                                    {b.name}
                                  </div>
                                </div>

                                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500">
                                  فرع
                                </span>
                              </div>

                              {/* Branch Difference Indicators */}
                              <div className="mb-3 flex flex-wrap items-center gap-2">
                                {factorChanged && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200">
                                    <AlertCircle size={12} />
                                    معامل مختلف
                                  </span>
                                )}

                                {amountChanged && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-bold text-orange-700 ring-1 ring-orange-200">
                                    <AlertCircle size={12} />
                                    إضافي مختلف
                                  </span>
                                )}

                                {!hasOverride && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                                    <CheckCircle2 size={12} />
                                    مطابق للأساسي
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-3">
                                <Field label="المعامل">
                                  <NumberField
                                    min="0.000001"
                                    step="0.000001"
                                    value={currentFactor}
                                    onChange={(e) =>
                                      setBranchDrafts((old) => ({
                                        ...old,
                                        [branchKey]: {
                                          ...old[branchKey],
                                          factor: e.target.value,
                                        },
                                      }))
                                    }
                                  />
                                </Field>

                                <Field label="المبلغ الإضافي">
                                  <NumberField
                                    min="0"
                                    step="0.01"
                                    value={currentAmount}
                                    onChange={(e) =>
                                      setBranchDrafts((old) => ({
                                        ...old,
                                        [branchKey]: {
                                          ...old[branchKey],
                                          additionalAmount: e.target.value,
                                        },
                                      }))
                                    }
                                  />
                                </Field>
                              </div>

                              <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                                <div className="flex items-center justify-between gap-2">
                                  <span>المعامل الأساسي</span>

                                  <strong className="text-slate-700">
                                    {money(base.factor)}
                                  </strong>
                                </div>

                                <div className="mt-1 flex items-center justify-between gap-2">
                                  <span>معامل الفرع</span>

                                  <strong
                                    className={
                                      factorChanged
                                        ? "font-extrabold text-amber-700"
                                        : "text-slate-700"
                                    }
                                  >
                                    {money(currentFactor)}
                                  </strong>
                                </div>

                                <div className="mt-2 border-t border-slate-200 pt-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span>الإضافي الأساسي</span>

                                    <strong className="text-slate-700">
                                      {money(base.additionalAmount)}
                                    </strong>
                                  </div>

                                  <div className="mt-1 flex items-center justify-between gap-2">
                                    <span>إضافي الفرع</span>

                                    <strong
                                      className={
                                        amountChanged
                                          ? "font-extrabold text-orange-700"
                                          : "text-slate-700"
                                      }
                                    >
                                      {money(currentAmount)}
                                    </strong>
                                  </div>
                                </div>
                              </div>

                              <button
                                onClick={() => saveBranch(p, b)}
                                disabled={saving}
                                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-white transition hover:bg-amber-600 disabled:opacity-50"
                              >
                                <Save size={14} />

                                {saving
                                  ? "جارٍ الحفظ..."
                                  : "حفظ إعداد هذا الفرع"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

            {/* Attachments */}
            {periodsWithAttachments.length > 0 && (
              <div className="border-t border-slate-100 bg-white p-4 md:p-5">
                <SectionTitle
                  icon={FileText}
                  title="مرفقات فترات الموردين"
                  subtitle="المستندات المرتبطة بالفترات الظاهرة ضمن نتائج العرض الحالية."
                />

                <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {periodsWithAttachments.map(
                    ({ period, supplier: attachmentSupplier }) => (
                      <div
                        key={period.id}
                        className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                      >
                        <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
                          <FileText size={19} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-extrabold text-slate-800">
                            {period.attachment.originalName}
                          </p>

                          <p className="mt-1 truncate text-[11px] text-slate-500">
                            {attachmentSupplier?.name || "مورد غير محدد"}
                            {" · "}
                            {period.startDate || "تاريخ غير محدد"}
                          </p>
                        </div>

                        <a
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-50"
                          href={`${API_BASE_URL}/egg-supplier-factors/attachments/${period.id}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Download size={14} />
                          تحميل
                        </a>
                      </div>
                    ),
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Calculation Guide */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
          <SectionTitle
            icon={Calculator}
            title="دليل طرق حساب سعر المورد"
            subtitle="توضيح طريقة تطبيق المعامل والمبلغ الإضافي على سعر البورصة."
          />

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4">
              <div className="mb-2 inline-flex items-center gap-2 text-xs font-extrabold text-blue-800">
                <span className="rounded-lg bg-blue-100 p-1.5">
                  <Calculator size={15} />
                </span>
                الإضافي أولًا ثم المعامل
              </div>

              <p className="text-sm font-bold text-slate-800">
                (سعر البورصة + المبلغ الإضافي) × المعامل
              </p>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                يتم إضافة المبلغ المحدد إلى سعر البورصة أولًا، ثم ضرب الناتج في
                المعامل.
              </p>
            </div>

            <div className="rounded-xl border border-violet-100 bg-violet-50/50 p-4">
              <div className="mb-2 inline-flex items-center gap-2 text-xs font-extrabold text-violet-800">
                <span className="rounded-lg bg-violet-100 p-1.5">
                  <Calculator size={15} />
                </span>
                المعامل أولًا ثم الإضافي
              </div>

              <p className="text-sm font-bold text-slate-800">
                (سعر البورصة × المعامل) + المبلغ الإضافي
              </p>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                يتم ضرب سعر البورصة في المعامل أولًا، ثم إضافة المبلغ المحدد إلى
                الناتج.
              </p>
            </div>
          </div>
        </section>

        <footer className="pb-3 text-center text-[11px] text-slate-400">
          إدارة موردي البيض · إدارة الفترات ومعاملات الموردين وإعدادات الفروع
        </footer>
      </main>
    </div>
  );
}