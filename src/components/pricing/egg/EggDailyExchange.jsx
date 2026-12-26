
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {  Plus,Trash2,Pencil,Check, X, Egg,Search,CalendarDays, Save, RefreshCw, Store, Settings2, Tags, Info,CheckCircle2,AlertCircle,Layers3,Calculator,History,Clock3,ChevronDown,ChevronUp,Loader2,User,ArrowRight,} from "lucide-react";
import Header from "../../header.jsx";
import { sendHttpReq } from "../../../lib/httpHandler.jsx";

/* ========================================================================== */
/* CONSTANTS                                                                  */
/* ========================================================================== */

const API_URL = "/egg-daily-exchange";

const EGG_TYPES = [
  { value: "white", label: "بيض أبيض", shortLabel: "أبيض" },
  { value: "red", label: "بيض أحمر", shortLabel: "أحمر" },
  { value: "baladi", label: "بيض بلدي", shortLabel: "بلدي" },
];

// توحيد قيمة نوع البيض القادمة من السيرفر (WHITE / RED / BALADI)
// مع القيم المستخدمة داخل الواجهة (white / red / baladi).
const normalizeEggType = (value) => {
  const normalized = String(value || "").trim().toLowerCase();

  return EGG_TYPES.some((type) => type.value === normalized)
    ? normalized
    : "";
};

const EMPTY_ASSIGNMENTS = {
  white: [],
  red: [],
  baladi: [],
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10";

const sectionClass =
  "rounded-2xl border border-slate-200 bg-white shadow-sm";

const sectionTitleClass = "text-base font-bold text-slate-800";

const typeStyles = {
  white: {
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    heading: "text-blue-700",
    icon: "bg-blue-50 text-blue-600",
    border: "border-blue-100",
  },
  red: {
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    heading: "text-rose-700",
    icon: "bg-rose-50 text-rose-600",
    border: "border-rose-100",
  },
  baladi: {
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    heading: "text-amber-700",
    icon: "bg-amber-50 text-amber-600",
    border: "border-amber-100",
  },
};

const normalizeName = (name) =>
  String(name || "").trim().replace(/\s+/g, " ").toLowerCase();

const isAverageExchange = (exchange) =>
  Boolean(exchange?.isAverage) ||
  normalizeName(exchange?.name) === "متوسط";

const formatNumber = (value) =>
  Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = (value) => {
  if (!value) return "-";

  const dateValue =
    typeof value === "string" ? value.slice(0, 10) : value;

  const date = new Date(`${dateValue}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("ar-EG", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

const formatDateTime = (value) => {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("ar-EG", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getToday = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;

  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
};

/* ========================================================================== */
/* API HELPER                                                                 */
/* ========================================================================== */

const apiRequest = (path, method = "GET", data = null) =>
  sendHttpReq(`${API_URL}${path}`, method, data);

function getErrorMessage(error, fallback = "حدث خطأ أثناء تنفيذ العملية.") {
  return (
    error?.message ||
    error?.response?.data?.message ||
    fallback
  );
}

/* ========================================================================== */
/* SHARED COMPONENTS                                                          */
/* ========================================================================== */

function SectionHeader({ number, title, description, icon: Icon }) {
  return (
    <div className="mb-6 flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
        <Icon size={19} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {number && (
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-white">
              {number}
            </span>
          )}

          <h2 className={sectionTitleClass}>{title}</h2>
        </div>

        {description && (
          <p className="mt-1 text-sm leading-6 text-slate-500">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

function Message({ type = "success", children, onClose }) {
  const isSuccess = type === "success";

  return (
    <div
      className={`mb-5 flex items-start gap-3 rounded-xl border p-3.5 ${
        isSuccess
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-rose-200 bg-rose-50 text-rose-800"
      }`}
    >
      {isSuccess ? (
        <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
      ) : (
        <AlertCircle size={19} className="mt-0.5 shrink-0" />
      )}

      <p className="flex-1 text-sm leading-6">{children}</p>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}

function LoadingBlock({ text = "جاري تحميل البيانات..." }) {
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
      <Loader2 size={19} className="animate-spin text-amber-600" />
      {text}
    </div>
  );
}

/* ========================================================================== */
/* MAIN COMPONENT                                                             */
/* ========================================================================== */

export default function EggDailyExchange() {
  const navigate = useNavigate();

  /* ---------------------------------------------------------------------- */
  /* GENERAL DATA                                                            */
  /* ---------------------------------------------------------------------- */

  const [exchanges, setExchanges] = useState([]);
  const [assignments, setAssignments] = useState(EMPTY_ASSIGNMENTS);

  const [loading, setLoading] = useState(true);
  const [generalMessage, setGeneralMessage] = useState(null);

  const [savingAssignments, setSavingAssignments] = useState(false);

  /* ---------------------------------------------------------------------- */
  /* EXCHANGE TYPES                                                          */
  /* ---------------------------------------------------------------------- */

  const [newExchangeName, setNewExchangeName] = useState("");
  const [editingExchangeId, setEditingExchangeId] = useState(null);
  const [editingExchangeName, setEditingExchangeName] = useState("");

  const [exchangeActionLoading, setExchangeActionLoading] = useState(false);

  /* ---------------------------------------------------------------------- */
  /* DAILY PRICES                                                            */
  /* ---------------------------------------------------------------------- */

  const [exchangeDate, setExchangeDate] = useState(getToday());
  const [prices, setPrices] = useState({});

  const [loadingPrices, setLoadingPrices] = useState(false);
  const [savingPrices, setSavingPrices] = useState(false);
  const [priceMessage, setPriceMessage] = useState("");

  /* ---------------------------------------------------------------------- */
  /* PRODUCTS                                                                */
  /* ---------------------------------------------------------------------- */

  const [barcode, setBarcode] = useState("");
  const [searchedProduct, setSearchedProduct] = useState(null);
  const [selectedSupplierIds, setSelectedSupplierIds] = useState([]);

  const [searchingProduct, setSearchingProduct] = useState(false);
  const [addingProductToCosts, setAddingProductToCosts] = useState(false);
  const [savingProductType, setSavingProductType] = useState(false);
  const [productMessage, setProductMessage] = useState("");

  // سجل المنتجات التي تم ربطها بنوع بيض بالفعل.
  const [linkedProducts, setLinkedProducts] = useState([]);
  const [linkedProductsSearch, setLinkedProductsSearch] = useState("");
  const [loadingLinkedProducts, setLoadingLinkedProducts] = useState(false);
  const [linkedProductsError, setLinkedProductsError] = useState("");

  /* ---------------------------------------------------------------------- */
  /* HISTORY                                                                 */
  /* ---------------------------------------------------------------------- */

  const [priceHistory, setPriceHistory] = useState([]);
  const [historyDateFilter, setHistoryDateFilter] = useState("");
  const [historyTypeFilter, setHistoryTypeFilter] = useState("all");
  const [expandedHistory, setExpandedHistory] = useState(null);

  const [loadingHistory, setLoadingHistory] = useState(false);

  /* ====================================================================== */
  /* INITIAL LOAD                                                            */
  /* ====================================================================== */

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setGeneralMessage(null);

    try {
      const [exchangesResponse, assignmentsResponse] = await Promise.all([
        apiRequest("/exchanges"),
        apiRequest("/assignments"),
      ]);

      setExchanges(exchangesResponse?.exchanges || []);

      const receivedAssignments = assignmentsResponse?.assignments || {};

      setAssignments({
        white: receivedAssignments.white || [],
        red: receivedAssignments.red || [],
        baladi: receivedAssignments.baladi || [],
      });
    } catch (error) {
      setGeneralMessage({
        type: "error",
        text: getErrorMessage(error, "تعذر تحميل بيانات بورصة البيض."),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  /* ====================================================================== */
  /* DERIVED DATA                                                            */
  /* ====================================================================== */

  const assignedExchangeCount = useMemo(
    () =>
      Object.values(assignments).reduce(
        (total, ids) => total + ids.length,
        0
      ),
    [assignments]
  );

  const getAssignedExchanges = useCallback(
    (type) =>
      (assignments[type] || [])
        .map((id) => exchanges.find((exchange) => exchange.id === id))
        .filter(Boolean),
    [assignments, exchanges]
  );

  // ترتيب العرض فقط: البورصات العادية أولاً، والمتوسط دائمًا في النهاية.
  // لا يتم تغيير ترتيب التخصيصات المحفوظة في قاعدة البيانات.
  const getOrderedAssignedExchanges = useCallback(
    (type) =>
      [...getAssignedExchanges(type)].sort(
        (a, b) => Number(isAverageExchange(a)) - Number(isAverageExchange(b))
      ),
    [getAssignedExchanges]
  );

  const getCalculatedAverage = useCallback(
    (type) => {
      const regularExchanges = getAssignedExchanges(type).filter(
        (exchange) => !isAverageExchange(exchange)
      );

      const validPrices = regularExchanges
        .map((exchange) => {
          const value = prices[`${type}_${exchange.id}`];

          if (value === undefined || value === "") return null;

          const numericValue = Number(value);

          return Number.isFinite(numericValue) && numericValue >= 0
            ? numericValue
            : null;
        })
        .filter((value) => value !== null);

      if (!validPrices.length) {
        return { average: null, count: 0, total: 0 };
      }

      const total = validPrices.reduce((sum, value) => sum + value, 0);

      return {
        average: total / validPrices.length,
        count: validPrices.length,
        total,
      };
    },
    [getAssignedExchanges, prices]
  );

  /* ====================================================================== */
  /* EXCHANGES CRUD                                                          */
  /* ====================================================================== */

  const handleAddExchange = async () => {
    const name = newExchangeName.trim();

    if (!name) {
      setGeneralMessage({
        type: "error",
        text: "اكتب اسم البورصة أولاً.",
      });
      return;
    }

    if (
      exchanges.some(
        (exchange) => normalizeName(exchange.name) === normalizeName(name)
      )
    ) {
      setGeneralMessage({
        type: "error",
        text: "اسم البورصة موجود بالفعل.",
      });
      return;
    }

    setExchangeActionLoading(true);
    setGeneralMessage(null);

    try {
      const response = await apiRequest("/exchanges", "POST", { name });

      if (response?.exchange) {
        setExchanges((prev) => [...prev, response.exchange]);
      } else {
        await loadInitialData();
      }

      setNewExchangeName("");

      setGeneralMessage({
        type: "success",
        text: response?.message || "تمت إضافة البورصة بنجاح.",
      });
    } catch (error) {
      setGeneralMessage({
        type: "error",
        text: getErrorMessage(error, "تعذر إضافة البورصة."),
      });
    } finally {
      setExchangeActionLoading(false);
    }
  };

  const handleStartEdit = (exchange) => {
    setEditingExchangeId(exchange.id);
    setEditingExchangeName(exchange.name);
  };

  const handleSaveEdit = async () => {
    const name = editingExchangeName.trim();

    if (!name) {
      setGeneralMessage({
        type: "error",
        text: "اسم البورصة لا يمكن أن يكون فارغاً.",
      });
      return;
    }

    if (
      exchanges.some(
        (exchange) =>
          exchange.id !== editingExchangeId &&
          normalizeName(exchange.name) === normalizeName(name)
      )
    ) {
      setGeneralMessage({
        type: "error",
        text: "يوجد بالفعل بورصة بهذا الاسم.",
      });
      return;
    }

    setExchangeActionLoading(true);
    setGeneralMessage(null);

    try {
      const response = await apiRequest(
        `/exchanges/${editingExchangeId}`,
        "PUT",
        { name }
      );

      if (response?.exchange) {
        setExchanges((prev) =>
          prev.map((exchange) =>
            exchange.id === editingExchangeId
              ? response.exchange
              : exchange
          )
        );
      } else {
        await loadInitialData();
      }

      setEditingExchangeId(null);
      setEditingExchangeName("");

      setGeneralMessage({
        type: "success",
        text: response?.message || "تم تعديل اسم البورصة بنجاح.",
      });
    } catch (error) {
      setGeneralMessage({
        type: "error",
        text: getErrorMessage(error, "تعذر تعديل البورصة."),
      });
    } finally {
      setExchangeActionLoading(false);
    }
  };

  const handleDeleteExchange = async (id) => {
    const isAssigned = Object.values(assignments).some((ids) =>
      ids.includes(id)
    );

    if (isAssigned) {
      setGeneralMessage({
        type: "error",
        text: "لا يمكن حذف البورصة لأنها مستخدمة في توزيع أنواع البيض. قم بإلغاء تخصيصها واحفظ التخصيصات أولاً.",
      });
      return;
    }

    const exchange = exchanges.find((item) => item.id === id);
    if (!exchange) return;

    if (!window.confirm(`هل أنت متأكد من حذف بورصة "${exchange.name}"؟`)) {
      return;
    }

    setExchangeActionLoading(true);
    setGeneralMessage(null);

    try {
      const response = await apiRequest(`/exchanges/${id}`, "DELETE");

      setExchanges((prev) => prev.filter((item) => item.id !== id));

      setPrices((prev) => {
        const next = { ...prev };

        Object.keys(next).forEach((key) => {
          if (key.endsWith(`_${id}`)) {
            delete next[key];
          }
        });

        return next;
      });

      setGeneralMessage({
        type: "success",
        text: response?.message || "تم حذف البورصة.",
      });
    } catch (error) {
      setGeneralMessage({
        type: "error",
        text: getErrorMessage(error, "تعذر حذف البورصة."),
      });
    } finally {
      setExchangeActionLoading(false);
    }
  };

  /* ====================================================================== */
  /* ASSIGNMENTS                                                             */
  /* ====================================================================== */

  const handleToggleAssignment = (type, exchangeId) => {
    const isCurrentlySelected = (assignments[type] || []).includes(
      exchangeId
    );

    setAssignments((prev) => {
      const current = prev[type] || [];

      return {
        ...prev,
        [type]: isCurrentlySelected
          ? current.filter((id) => id !== exchangeId)
          : [...current, exchangeId],
      };
    });

    if (isCurrentlySelected) {
      const key = `${type}_${exchangeId}`;

      setPrices((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSaveAssignments = async () => {
    setSavingAssignments(true);
    setGeneralMessage(null);

    try {
      const response = await apiRequest("/assignments", "PUT", {
        assignments: {
          white: assignments.white,
          red: assignments.red,
          baladi: assignments.baladi,
        },
      });

      setGeneralMessage({
        type: "success",
        text: response?.message || "تم حفظ تخصيصات البورصات بنجاح.",
      });
    } catch (error) {
      setGeneralMessage({
        type: "error",
        text: getErrorMessage(error, "تعذر حفظ تخصيصات البورصات."),
      });
    } finally {
      setSavingAssignments(false);
    }
  };

  /* ====================================================================== */
  /* PRICES                                                                  */
  /* ====================================================================== */

  const handlePriceChange = (type, exchangeId, value) => {
    setPrices((prev) => ({
      ...prev,
      [`${type}_${exchangeId}`]: value,
    }));
  };

  const handleLoadSavedPrices = async () => {
    if (!exchangeDate) {
      setPriceMessage("error:اختر تاريخ البورصة أولاً.");
      return;
    }

    setLoadingPrices(true);
    setPriceMessage("");

    try {
      const response = await apiRequest(
        `/prices?date=${encodeURIComponent(exchangeDate)}`
      );

      const receivedPrices = response?.prices || {};
      const regularPrices = {};

      EGG_TYPES.forEach((type) => {
        getAssignedExchanges(type.value).forEach((exchange) => {
          if (isAverageExchange(exchange)) return;

          const key = `${type.value}_${exchange.id}`;

          if (receivedPrices[key] !== undefined) {
            regularPrices[key] = String(receivedPrices[key]);
          }
        });
      });

      setPrices((prev) => ({
        ...prev,
        ...regularPrices,
      }));

      if (Object.keys(receivedPrices).length) {
        setPriceMessage(
          `success:تم استرجاع الأسعار المحفوظة بتاريخ ${exchangeDate}.`
        );
      } else {
        setPriceMessage(
          "error:لا توجد أسعار محفوظة لهذا التاريخ في قاعدة البيانات."
        );
      }
    } catch (error) {
      setPriceMessage(
        `error:${getErrorMessage(error, "تعذر استرجاع الأسعار.")}`
      );
    } finally {
      setLoadingPrices(false);
    }
  };

  const handleSavePrices = async () => {
    if (!exchangeDate) {
      setPriceMessage("error:اختر تاريخ البورصة أولاً.");
      return;
    }

    const records = [];
    let hasInvalidPrice = false;

    EGG_TYPES.forEach((type) => {
      const assigned = getAssignedExchanges(type.value);

      assigned.forEach((exchange) => {
        if (isAverageExchange(exchange)) return;

        const key = `${type.value}_${exchange.id}`;
        const rawValue = prices[key];

        if (rawValue === undefined || rawValue === "") return;

        const numericValue = Number(rawValue);

        if (!Number.isFinite(numericValue) || numericValue < 0) {
          hasInvalidPrice = true;
          return;
        }

        records.push({
          eggType: type.value,
          exchangeId: exchange.id,
          price: numericValue,
        });
      });
    });

    if (hasInvalidPrice) {
      setPriceMessage(
        "error:تأكد أن جميع الأسعار المدخلة أرقام صحيحة وأكبر من أو تساوي صفر."
      );
      return;
    }

    if (!records.length) {
      setPriceMessage("error:أدخل سعر بورصة واحد على الأقل قبل الحفظ.");
      return;
    }

    setSavingPrices(true);
    setPriceMessage("");

    try {
      const response = await apiRequest("/prices", "POST", {
        exchangeDate,
        prices: records,
      });

      setPriceMessage(
        `success:${response?.message || "تم حفظ الأسعار بنجاح وإضافة عملية جديدة للسجل التاريخي."}`
      );

      await handleLoadSavedPrices();
      await loadHistory();
    } catch (error) {
      setPriceMessage(
        `error:${getErrorMessage(error, "تعذر حفظ أسعار البورصة.")}`
      );
    } finally {
      setSavingPrices(false);
    }
  };

  /* ====================================================================== */
  /* LINKED EGG PRODUCTS                                                     */
  /* ====================================================================== */

  const loadLinkedProducts = useCallback(async () => {
    setLoadingLinkedProducts(true);
    setLinkedProductsError("");

    try {
      const response = await apiRequest("/products/linked");
      const products = Array.isArray(response?.products)
        ? response.products
        : [];

      setLinkedProducts(
        products.map((product) => ({
          ...product,
          eggType: normalizeEggType(product.eggType),
        }))
      );
    } catch (error) {
      setLinkedProductsError(
        getErrorMessage(error, "تعذر تحميل سجل المنتجات المرتبطة.")
      );
    } finally {
      setLoadingLinkedProducts(false);
    }
  }, []);

  useEffect(() => {
    loadLinkedProducts();
  }, [loadLinkedProducts]);

  const filteredLinkedProducts = useMemo(() => {
    const query = linkedProductsSearch.trim().toLowerCase();
    if (!query) return linkedProducts;

    return linkedProducts.filter((product) =>
      [product.name, product.barcode, product.unitName]
        .some((value) => String(value || "").toLowerCase().includes(query))
    );
  }, [linkedProducts, linkedProductsSearch]);

  /* ====================================================================== */
  /* PRODUCT SEARCH                                                          */
  /* ====================================================================== */

  const handleSearchProduct = async () => {
    const cleanBarcode = barcode.trim();

    setProductMessage("");
    setSearchedProduct(null);
    setSelectedSupplierIds([]);

    if (!cleanBarcode) {
      setProductMessage("اكتب باركود المنتج أولاً.");
      return;
    }

    setSearchingProduct(true);

    try {
      const response = await apiRequest(
        `/products/search?barcode=${encodeURIComponent(cleanBarcode)}`
      );

      if (!response?.product) {
        setProductMessage("لم يتم العثور على المنتج.");
        return;
      }

      setSearchedProduct({
        ...response.product,
        eggType: normalizeEggType(response.product.eggType),
      });
      setSelectedSupplierIds(
        (response.product.suppliers || [])
          .filter((supplier) => supplier.isLinked)
          .map((supplier) => Number(supplier.id))
      );
    } catch (error) {
      setProductMessage(
        getErrorMessage(error, "تعذر البحث عن المنتج.")
      );
    } finally {
      setSearchingProduct(false);
    }
  };

  const handleToggleSupplierSelection = (supplierId) => {
    const id = Number(supplierId);
    setSelectedSupplierIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    );
  };

  const handleAddProductToCostProducts = async () => {
    if (!searchedProduct?.barcode) return;

    if (!selectedSupplierIds.length) {
      setProductMessage("اختر موردًا واحدًا على الأقل قبل الحفظ.");
      return;
    }

    setAddingProductToCosts(true);
    setProductMessage("");

    try {
      const response = await apiRequest("/products", "POST", {
        barcode: searchedProduct.barcode,
        supplierIds: selectedSupplierIds,
      });

      const savedSupplierIds = response?.product?.supplierIds || selectedSupplierIds;

      setSearchedProduct((prev) =>
        prev
          ? {
              ...prev,
              isAddedToCostProducts: true,
              productCategory: "EGG",
              costProductId:
                response?.product?.costProductId ?? prev.costProductId ?? null,
              suppliers: (prev.suppliers || []).map((supplier) => ({
                ...supplier,
                isLinked: savedSupplierIds.map(Number).includes(Number(supplier.id)),
              })),
            }
          : prev
      );

      setProductMessage(
        response?.message || "تم حفظ المنتج والموردين المحددين في نظام التكلفة."
      );
      await loadLinkedProducts();
    } catch (error) {
      setProductMessage(
        getErrorMessage(error, "تعذرت إضافة المنتج أو حفظ الموردين في نظام التكلفة.")
      );
    } finally {
      setAddingProductToCosts(false);
    }
  };

  const handleSetProductEggType = async (type) => {
    if (!searchedProduct?.isAddedToCostProducts) {
      setProductMessage("أضف المنتج إلى نظام التكلفة أولاً ثم حدد نوع البيض.");
      return;
    }
    if (!searchedProduct?.barcode) return;

    setSavingProductType(true);
    setProductMessage("");

    try {
      const response = await apiRequest(
        "/products/type",
        "PUT",
        {
          barcode: searchedProduct.barcode,
          eggType: type,
        }
      );

      const savedEggType = normalizeEggType(
        response?.productType?.eggType || type
      );

      setSearchedProduct((prev) =>
        prev
          ? {
              ...prev,
              eggType: savedEggType,
            }
          : prev
      );

      setProductMessage(
        response?.message || "تم حفظ نوع البيض لهذا الباركود بنجاح."
      );

      // تحديث السجل الدائم فور نجاح الحفظ، دون الحاجة لإعادة تحميل الصفحة.
      await loadLinkedProducts();
    } catch (error) {
      setProductMessage(
        getErrorMessage(error, "تعذر حفظ نوع البيض لهذا الباركود.")
      );
    } finally {
      setSavingProductType(false);
    }
  };

  const currentProductEggType = normalizeEggType(
    searchedProduct?.eggType
  );

  /* ====================================================================== */
  /* HISTORY                                                                 */
  /* ====================================================================== */

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);

    try {
      const params = new URLSearchParams();

      if (historyDateFilter) {
        params.set("date", historyDateFilter);
      }

      if (historyTypeFilter !== "all") {
        params.set("type", historyTypeFilter);
      }

      const query = params.toString();

      const response = await apiRequest(
        `/history${query ? `?${query}` : ""}`
      );

      setPriceHistory(response?.history || []);
    } catch (error) {
      setGeneralMessage({
        type: "error",
        text: getErrorMessage(error, "تعذر تحميل السجل التاريخي."),
      });
    } finally {
      setLoadingHistory(false);
    }
  }, [historyDateFilter, historyTypeFilter]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const totalHistoryPrices = useMemo(
    () =>
      priceHistory.reduce(
        (total, record) => total + (record.records?.length || 0),
        0
      ),
    [priceHistory]
  );

  const lastHistoryRecord = priceHistory.length
    ? priceHistory.reduce((latest, record) => {
        if (!latest) return record;

        return new Date(record.savedAt) > new Date(latest.savedAt)
          ? record
          : latest;
      }, null)
    : null;

  /* ====================================================================== */
  /* RENDER                                                                  */
  /* ====================================================================== */

  return (
    <div className="min-h-screen bg-slate-50 pb-10" dir="rtl">
      <Header />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-4 flex justify-start">
          <button
            type="button"
            onClick={() => navigate("/pricing/eggs")}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 focus:outline-none focus:ring-4 focus:ring-amber-500/10"
          >
            <ArrowRight size={17} />
            الرجوع إلى صفحة البيض
          </button>
        </div>

        {/* PAGE HEADER */}
        <div className="mb-6 overflow-hidden rounded-2xl border border-amber-200 bg-linear-to-l from-amber-50 via-white to-white">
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
                  بورصة البيض اليومية
                </h1>

                <p className="mt-1 text-sm text-slate-500">
                  إدارة البورصات وأسعارها اليومية وربط المنتجات بأنواع البيض.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:min-w-56">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-xs text-slate-500">عدد البورصات</p>
                <p className="mt-1 text-xl font-bold text-slate-800">
                  {exchanges.length}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-xs text-slate-500">التخصيصات</p>
                <p className="mt-1 text-xl font-bold text-slate-800">
                  {assignedExchangeCount}
                </p>
              </div>
            </div>
          </div>
        </div>

        {generalMessage && (
          <Message
            type={generalMessage.type}
            onClose={() => setGeneralMessage(null)}
          >
            {generalMessage.text}
          </Message>
        )}

        {loading ? (
          <div className={`${sectionClass} p-8`}>
            <LoadingBlock text="جاري تحميل البورصات والتخصيصات من قاعدة البيانات..." />
          </div>
        ) : (
          <>
            {/* SECTION 1: EXCHANGES */}
            <section className={`${sectionClass} mb-5 p-4 sm:p-6`}>
              <SectionHeader
                number="1"
                title="إضافة أسماء البورصات"
                description="سجل أسماء البورصات التي سيتم استخدامها في تسعير أنواع البيض المختلفة."
                icon={Tags}
              />

              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="flex-1">
                  <input
                    type="text"
                    value={newExchangeName}
                    onChange={(e) => setNewExchangeName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleAddExchange();
                    }}
                    placeholder="اكتب اسم البورصة الجديدة..."
                    className={inputClass}
                    disabled={exchangeActionLoading}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAddExchange}
                  disabled={exchangeActionLoading}
                  className="flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {exchangeActionLoading ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <Plus size={18} />
                  )}
                  إضافة بورصة
                </button>
              </div>

              <div className="mt-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-700">
                    البورصات المسجلة
                  </h3>

                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">
                    {exchanges.length} بورصة
                  </span>
                </div>

                {exchanges.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
                    لم تتم إضافة أي بورصات حتى الآن.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {exchanges.map((exchange) => (
                      <div
                        key={exchange.id}
                        className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-amber-600 shadow-sm">
                          <Layers3 size={17} />
                        </div>

                        {editingExchangeId === exchange.id ? (
                          <>
                            <input
                              autoFocus
                              value={editingExchangeName}
                              onChange={(e) =>
                                setEditingExchangeName(e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleSaveEdit();
                                if (e.key === "Escape") {
                                  setEditingExchangeId(null);
                                }
                              }}
                              className="min-w-0 flex-1 rounded-lg border border-amber-300 bg-white px-2 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-100"
                            />

                            <button
                              type="button"
                              onClick={handleSaveEdit}
                              disabled={exchangeActionLoading}
                              title="حفظ"
                              className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50 disabled:opacity-50"
                            >
                              <Check size={17} />
                            </button>

                            <button
                              type="button"
                              onClick={() => setEditingExchangeId(null)}
                              title="إلغاء"
                              className="rounded-lg p-2 text-slate-400 hover:bg-slate-200"
                            >
                              <X size={17} />
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-700">
                              {exchange.name}
                              {isAverageExchange(exchange) && (
                                <span className="mr-2 rounded-md bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-700">
                                  تلقائي
                                </span>
                              )}
                            </span>

                            <button
                              type="button"
                              onClick={() => handleStartEdit(exchange)}
                              title="تعديل الاسم"
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-amber-700"
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteExchange(exchange.id)}
                              disabled={exchangeActionLoading}
                              title="حذف البورصة"
                              className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* SECTION 2: ASSIGNMENTS */}
            <section className={`${sectionClass} mb-5 p-4 sm:p-6`}>
              <SectionHeader
                number="2"
                title="اختيار البورصات لكل نوع بيض"
                description="حدد البورصات التي تريد استخدامها لكل نوع. يمكن أن تكون البورصة مشتركة بين أكثر من نوع."
                icon={Settings2}
              />

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {EGG_TYPES.map((type) => {
                  const style = typeStyles[type.value];
                  const selected = assignments[type.value] || [];

                  return (
                    <div
                      key={type.value}
                      className={`overflow-hidden rounded-xl border ${style.border}`}
                    >
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 p-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-9 w-9 items-center justify-center rounded-lg ${style.icon}`}
                          >
                            <Egg size={19} />
                          </div>

                          <div>
                            <h3 className={`text-sm font-bold ${style.heading}`}>
                              {type.label}
                            </h3>

                            <p className="mt-0.5 text-xs text-slate-500">
                              {selected.length} بورصة محددة
                            </p>
                          </div>
                        </div>

                        <span
                          className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${style.badge}`}
                        >
                          {type.shortLabel}
                        </span>
                      </div>

                      <div className="space-y-2 p-4">
                        {exchanges.length === 0 ? (
                          <p className="py-4 text-center text-xs text-slate-400">
                            أضف أسماء البورصات في المرحلة الأولى.
                          </p>
                        ) : (
                          exchanges.map((exchange) => {
                            const checked = selected.includes(exchange.id);

                            return (
                              <label
                                key={exchange.id}
                                className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition ${
                                  checked
                                    ? "border-amber-300 bg-amber-50/70"
                                    : "border-slate-100 bg-white hover:border-slate-300"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    handleToggleAssignment(
                                      type.value,
                                      exchange.id
                                    )
                                  }
                                  className="h-4 w-4 accent-amber-600"
                                />

                                <span className="flex-1 text-sm font-medium text-slate-700">
                                  {exchange.name}
                                </span>

                                {isAverageExchange(exchange) && (
                                  <span className="rounded-md bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-700">
                                    تلقائي
                                  </span>
                                )}

                                {checked && (
                                  <CheckCircle2
                                    size={16}
                                    className="text-amber-600"
                                  />
                                )}
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-blue-800">
                <Info size={17} className="mt-0.5 shrink-0" />

                <p className="text-xs leading-6">
                  عند اختيار بورصة باسم «متوسط»، سيتم حساب سعرها تلقائيًا من
                  البورصات الأخرى المحددة لنفس نوع البيض. التغييرات لن تُحفظ
                  إلا بعد الضغط على زر حفظ التخصيصات.
                </p>
              </div>

              <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleSaveAssignments}
                  disabled={savingAssignments}
                  className="flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingAssignments ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <Save size={18} />
                  )}
                  حفظ التخصيصات
                </button>
              </div>
            </section>

            {/* SECTION 3: DAILY PRICES */}
            <section className={`${sectionClass} mb-5 p-4 sm:p-6`}>
              <SectionHeader
                number="3"
                title="إدخال أسعار البورصة"
                description="اختر التاريخ ثم أدخل أسعار البورصات. سعر المتوسط يتم حسابه تلقائيًا."
                icon={CalendarDays}
              />

              <div className="mb-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    تاريخ البورصة
                  </label>

                  <input
                    type="date"
                    value={exchangeDate}
                    onChange={(e) => {
                      setExchangeDate(e.target.value);
                      setPriceMessage("");
                    }}
                    className={inputClass}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleLoadSavedPrices}
                  disabled={loadingPrices || !exchangeDate}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  {loadingPrices ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <RefreshCw size={16} />
                  )}
                  استرجاع أسعار التاريخ
                </button>
              </div>

              {priceMessage && (
                <Message
                  type={
                    priceMessage.startsWith("success:")
                      ? "success"
                      : "error"
                  }
                  onClose={() => setPriceMessage("")}
                >
                  {priceMessage.slice(priceMessage.indexOf(":") + 1)}
                </Message>
              )}

              <div className="space-y-5">
                {EGG_TYPES.map((type) => {
                  const style = typeStyles[type.value];
                  const assigned = getOrderedAssignedExchanges(type.value);
                  const averageData = getCalculatedAverage(type.value);

                  return (
                    <div
                      key={type.value}
                      className={`overflow-hidden rounded-xl border ${style.border}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Egg size={18} className={style.heading} />
                          <h3 className={`text-sm font-bold ${style.heading}`}>
                            {type.label}
                          </h3>
                        </div>

                        <span className="text-xs font-medium text-slate-500">
                          {assigned.length} بورصة
                        </span>
                      </div>

                      {assigned.length === 0 ? (
                        <div className="p-5 text-center text-sm text-slate-400">
                          لم يتم تخصيص أي بورصة لهذا النوع في المرحلة الثانية.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                          {assigned.map((exchange) => {
                            const key = `${type.value}_${exchange.id}`;
                            const isAverage = isAverageExchange(exchange);

                            if (isAverage) {
                              return (
                                <div
                                  key={exchange.id}
                                  className="rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/50 p-3.5"
                                >
                                  <div className="mb-2 flex items-center justify-between gap-2">
                                    <label className="text-sm font-bold text-amber-800">
                                      {exchange.name}
                                    </label>

                                    <span className="flex items-center gap-1 rounded-md bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-700">
                                      <Calculator size={12} />
                                      تلقائي
                                    </span>
                                  </div>

                                  <div className="relative">
                                    <input
                                      type="text"
                                      readOnly
                                      value={
                                        averageData.average === null
                                          ? ""
                                          : formatNumber(averageData.average)
                                      }
                                      placeholder="بانتظار أسعار البورصات"
                                      className="w-full cursor-not-allowed rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 pl-14 text-sm font-extrabold text-amber-800 outline-none"
                                    />

                                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-amber-600">
                                      جنيه
                                    </span>
                                  </div>

                                  <p className="mt-2 text-xs leading-5 text-amber-700">
                                    {averageData.count > 0
                                      ? `متوسط ${averageData.count} بورصة`
                                      : "أدخل أسعار البورصات الأخرى لحساب المتوسط"}
                                  </p>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={exchange.id}
                                className="rounded-xl border border-slate-200 bg-white p-3.5"
                              >
                                <label className="mb-2 block text-sm font-bold text-slate-700">
                                  {exchange.name}
                                </label>

                                <div className="relative">
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={prices[key] ?? ""}
                                    onChange={(e) =>
                                      handlePriceChange(
                                        type.value,
                                        exchange.id,
                                        e.target.value
                                      )
                                    }
                                    onWheel={(e) => e.currentTarget.blur()}
                                    placeholder="أدخل السعر"
                                    className={`${inputClass} pl-14`}
                                  />

                                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                                    جنيه
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {assigned.some(isAverageExchange) &&
                        averageData.average !== null && (
                          <div className="border-t border-amber-100 bg-amber-50/50 px-4 py-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-amber-800">
                                مجموع الأسعار المحتسبة:
                                <strong className="mr-1">
                                  {formatNumber(averageData.total)}
                                </strong>
                              </span>

                              <span className="text-amber-800">
                                عدد البورصات:
                                <strong className="mr-1">
                                  {averageData.count}
                                </strong>
                              </span>

                              <span className="font-extrabold text-amber-900">
                                المتوسط: {formatNumber(averageData.average)}
                              </span>
                            </div>
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-col justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
                <p className="text-xs leading-6 text-slate-500">
                  المتوسط يتم حسابه وحفظه من السيرفر تلقائيًا ولا يمكن تعديله
                  يدويًا. كل عملية حفظ تنشئ سجلًا تاريخيًا مستقلًا.
                </p>

                <button
                  type="button"
                  onClick={handleSavePrices}
                  disabled={savingPrices || !exchangeDate}
                  className="flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingPrices ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <Save size={18} />
                  )}
                  حفظ أسعار البورصة
                </button>
              </div>
            </section>

            {/* SECTION 4: PRODUCT BARCODE */}
            <section className={`${sectionClass} mb-5 p-4 sm:p-6`}>
              <SectionHeader
                number="4"
                title="ربط الباركود بنوع البيض"
                description="ابحث عن المنتج بالباركود لعرض الموردين الذين يوردون هذا المنتج، ثم حدد نوع البيض على مستوى الباركود."
                icon={Store}
              />

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  باركود المنتج
                </label>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search
                      size={18}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />

                    <input
                      type="text"
                      inputMode="numeric"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSearchProduct();
                      }}
                      placeholder="اكتب أو امسح باركود المنتج..."
                      className={`${inputClass} pr-10`}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleSearchProduct}
                    disabled={searchingProduct}
                    className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-6 py-3 text-sm font-bold text-white transition hover:bg-slate-900 disabled:opacity-60"
                  >
                    {searchingProduct ? (
                      <Loader2 size={17} className="animate-spin" />
                    ) : (
                      <Search size={17} />
                    )}
                    بحث عن المنتج
                  </button>
                </div>
              </div>

              {productMessage && (
                <div className="mt-4">
                  <Message
                    type={
                      (productMessage.includes("حفظ") ||
                        productMessage.includes("إضافة") ||
                        productMessage.includes("مضاف"))
                        ? "success"
                        : "error"
                    }
                    onClose={() => setProductMessage("")}
                  >
                    {productMessage}
                  </Message>
                </div>
              )}

              {searchedProduct && (
                <div className="mt-5 space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-800">
                        بيانات المنتج
                      </h3>

                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                        تم العثور على المنتج
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="mb-1 text-xs text-slate-500">
                          اسم المنتج
                        </p>
                        <p className="text-sm font-bold text-slate-800">
                          {searchedProduct.name}
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="mb-1 text-xs text-slate-500">
                          الباركود
                        </p>
                        <p
                          className="text-sm font-bold text-slate-800"
                          dir="ltr"
                        >
                          {searchedProduct.barcode}
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="mb-1 text-xs text-slate-500">
                          الوحدة
                        </p>
                        <p className="text-sm font-bold text-slate-800">
                          {searchedProduct.unitName || "-"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800">
                          حالة المنتج في نظام التكلفة
                        </h3>
                        <p className="mt-1 text-xs leading-6 text-slate-500">
                          يجب إضافة المنتج إلى CostProducts بتصنيف EGG قبل تحديد نوع البيض.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {searchedProduct.isAddedToCostProducts && (
                          <span className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                            <CheckCircle2 size={16} />
                            مضاف إلى نظام التكلفة
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={handleAddProductToCostProducts}
                          disabled={addingProductToCosts || !selectedSupplierIds.length}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {addingProductToCosts ? (
                            <Loader2 size={17} className="animate-spin" />
                          ) : (
                            <Plus size={17} />
                          )}
                          {addingProductToCosts
                            ? "جاري حفظ الموردين..."
                            : searchedProduct.isAddedToCostProducts
                              ? "حفظ الموردين المحددين"
                              : "إضافة المنتج والموردين إلى نظام التكلفة"}
                        </button>
                      </div>
                    </div>
                  </div>

                  {searchedProduct.isAddedToCostProducts ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                    <div className="mb-3">
                      <h3 className="text-sm font-bold text-slate-800">
                        تحديد نوع البيض لهذا الباركود
                      </h3>

                      <p className="mt-1 text-xs leading-6 text-slate-500">
                        الاختيار التالي يتم حفظه في قاعدة بيانات جملة ماركت
                        على مستوى الباركود الفعلي.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {EGG_TYPES.map((type) => {
                        const style = typeStyles[type.value];
                        const selected =
                          currentProductEggType === type.value;

                        return (
                          <button
                            key={type.value}
                            type="button"
                            disabled={savingProductType}
                            onClick={() =>
                              handleSetProductEggType(type.value)
                            }
                            className={`flex items-center justify-between rounded-xl border p-4 text-right transition disabled:cursor-not-allowed disabled:opacity-60 ${
                              selected
                                ? "border-amber-500 bg-amber-100 shadow-sm"
                                : "border-slate-200 bg-white hover:border-amber-300"
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`flex h-9 w-9 items-center justify-center rounded-lg ${style.icon}`}
                              >
                                <Egg size={18} />
                              </div>

                              <span className="text-sm font-bold text-slate-700">
                                {type.label}
                              </span>
                            </div>

                            {savingProductType ? (
                              <Loader2
                                size={18}
                                className="animate-spin text-amber-700"
                              />
                            ) : selected ? (
                              <CheckCircle2
                                size={19}
                                className="text-amber-700"
                              />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>

                    {currentProductEggType && (
                      <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                        <CheckCircle2 size={17} />

                        <span>
                          نوع البيض المحفوظ:{" "}
                          <strong>
                            {
                              EGG_TYPES.find(
                                (item) =>
                                  item.value === currentProductEggType
                              )?.label
                            }
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>
                  ) : (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm leading-7 text-amber-800">
                      أضف المنتج إلى نظام التكلفة أولاً، وبعد نجاح الإضافة ستتمكن من تحديد نوع البيض لهذا الباركود.
                    </div>
                  )}

                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Store size={17} className="text-slate-600" />

                        <h3 className="text-sm font-bold text-slate-800">
                          الموردون الذين يوردون المنتج
                        </h3>
                      </div>

                      <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-600">
                        {searchedProduct.suppliers?.length || 0} مورد نشط · تم اختيار {selectedSupplierIds.length}
                      </span>
                    </div>

                    <div className="border-b border-slate-100 bg-white px-4 py-2 text-xs leading-6 text-slate-500">
                      اختر المورد أو الموردين المطلوب ربطهم بنظام التكلفة. يتم عرض الموردين النشطين فقط، ويمكنك إضافة موردين جدد لاحقًا دون حذف الروابط الحالية.
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-125 text-right">
                        <thead>
                          <tr className="border-b border-slate-100 bg-white text-xs text-slate-500">
                            <th className="px-4 py-3 font-semibold">اختيار</th>
                            <th className="px-4 py-3 font-semibold">#</th>
                            <th className="px-4 py-3 font-semibold">
                              اسم المورد
                            </th>
                            <th className="px-4 py-3 font-semibold">
                              نوع البيض المطبق
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {(searchedProduct.suppliers || []).length ? (
                            searchedProduct.suppliers.map(
                              (supplier, index) => (
                                <tr
                                  key={supplier.id}
                                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                                >
                                  <td className="px-4 py-3">
                                    <input
                                      type="checkbox"
                                      checked={selectedSupplierIds.includes(Number(supplier.id))}
                                      onChange={() => handleToggleSupplierSelection(supplier.id)}
                                      disabled={addingProductToCosts}
                                      className="h-4 w-4 cursor-pointer rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                      aria-label={`اختيار المورد ${supplier.name}`}
                                    />
                                  </td>

                                  <td className="px-4 py-3 text-sm text-slate-400">
                                    {index + 1}
                                  </td>

                                  <td className="px-4 py-3 text-sm font-semibold text-slate-700">
                                    {supplier.name}
                                    {supplier.isLinked && (
                                      <span className="mr-2 inline-flex rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                        مرتبط بالفعل
                                      </span>
                                    )}
                                  </td>

                                  <td className="px-4 py-3">
                                    {currentProductEggType ? (
                                      <span
                                        className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-bold ${
                                          typeStyles[currentProductEggType]
                                            ?.badge || ""
                                        }`}
                                      >
                                        {
                                          EGG_TYPES.find(
                                            (item) =>
                                              item.value ===
                                              currentProductEggType
                                          )?.label
                                        }
                                      </span>
                                    ) : (
                                      <span className="text-xs text-slate-400">
                                        لم يتم التحديد بعد
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              )
                            )
                          ) : (
                            <tr>
                              <td
                                colSpan={4}
                                className="px-4 py-7 text-center text-sm text-slate-400"
                              >
                                لا يوجد موردون مرتبطون بهذا المنتج.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex items-start gap-2 border-t border-slate-100 bg-blue-50/60 p-3 text-blue-800">
                      <Info size={16} className="mt-0.5 shrink-0" />

                      <p className="text-xs leading-6">
                        نوع البيض يتم حفظه على مستوى الباركود. جميع الموردين
                        المرتبطين بهذا الباركود يستخدمون نفس النوع. تحديد
                        البورصة والمعامل والمبلغ الإضافي وطريقة الحساب لكل
                        مورد سيكون في صفحة معاملات الموردين.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {!searchedProduct && !productMessage && (
                <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-9 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm">
                    <Search size={22} />
                  </div>

                  <p className="text-sm font-semibold text-slate-600">
                    ابحث عن المنتج باستخدام الباركود
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    ستظهر بيانات المنتج والموردون المرتبطون به هنا.
                  </p>
                </div>
              )}

              {/* LINKED PRODUCTS REGISTRY */}
              <div className="mt-7 border-t border-slate-200 pt-6">
                <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-slate-800">
                        سجل المنتجات المرتبطة بأنواع البيض
                      </h3>
                      <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                        {linkedProducts.length} منتج
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-6 text-slate-500">
                      يعرض كل المنتجات المحفوظ لها نوع بيض في نظام التكلفة، ويتم تحديث السجل تلقائيًا بعد كل عملية حفظ.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={loadLinkedProducts}
                    disabled={loadingLinkedProducts}
                    className="flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loadingLinkedProducts ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <RefreshCw size={16} />
                    )}
                    تحديث السجل
                  </button>
                </div>

                <div className="mb-4 flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={linkedProductsSearch}
                      onChange={(e) => setLinkedProductsSearch(e.target.value)}
                      placeholder="ابحث باسم المنتج أو الباركود أو الوحدة..."
                      className={`${inputClass} pr-10`}
                    />
                  </div>
                </div>

                {linkedProductsError && (
                  <Message type="error" onClose={() => setLinkedProductsError("") }>
                    {linkedProductsError}
                  </Message>
                )}

                {loadingLinkedProducts ? (
                  <LoadingBlock text="جاري تحميل المنتجات المرتبطة..." />
                ) : filteredLinkedProducts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
                    <Egg size={25} className="mx-auto mb-2 text-slate-300" />
                    <p className="text-sm font-bold text-slate-600">
                      {linkedProducts.length === 0
                        ? "لا توجد منتجات مرتبطة بأنواع البيض حتى الآن"
                        : "لا توجد نتائج مطابقة للبحث"}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      بعد تحديد نوع البيض وحفظه، سيظهر المنتج هنا تلقائيًا.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-190 text-right">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                          <th className="px-4 py-3 font-semibold">#</th>
                          <th className="px-4 py-3 font-semibold">اسم المنتج</th>
                          <th className="px-4 py-3 font-semibold">الباركود</th>
                          <th className="px-4 py-3 font-semibold">الوحدة</th>
                          <th className="px-4 py-3 font-semibold">نوع البيض</th>
                          <th className="px-4 py-3 font-semibold">الموردون</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLinkedProducts.map((product, index) => {
                          const eggType = normalizeEggType(product.eggType);
                          const type = EGG_TYPES.find((item) => item.value === eggType);

                          return (
                            <tr
                              key={product.costProductId || product.barcode}
                              className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                            >
                              <td className="px-4 py-3 text-sm text-slate-400">{index + 1}</td>
                              <td className="px-4 py-3 text-sm font-bold text-slate-700">{product.name || "-"}</td>
                              <td className="px-4 py-3 text-sm font-semibold text-slate-600" dir="ltr">{product.barcode || "-"}</td>
                              <td className="px-4 py-3 text-sm text-slate-600">{product.unitName || "-"}</td>
                              <td className="px-4 py-3">
                                {type ? (
                                  <span className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-bold ${typeStyles[eggType].badge}`}>
                                    {type.label}
                                  </span>
                                ) : (
                                  <span className="text-xs text-slate-400">غير محدد</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                {Array.isArray(product.suppliers) && product.suppliers.length > 0 ? (
                                  <div className="flex min-w-40 flex-col items-start gap-1.5">
                                    {product.suppliers.map((supplier, supplierIndex) => {
                                      const supplierName =
                                        typeof supplier === "string"
                                          ? supplier
                                          : supplier?.name;

                                      return (
                                        <span
                                          key={
                                            supplier?.id ??
                                            `${supplierName || "supplier"}-${supplierIndex}`
                                          }
                                          className="w-fit max-w-full rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                                        >
                                          {supplierName || "اسم المورد غير متاح"}
                                        </span>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <span className="text-xs text-slate-400">
                                    لا يوجد موردون مرتبطون
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            {/* SECTION 5: HISTORY */}
            <section className={`${sectionClass} p-4 sm:p-6`}>
              <SectionHeader
                number="5"
                title="السجل التاريخي لأسعار البورصة"
                description="سجل مراجعة لجميع عمليات حفظ الأسعار السابقة. السجلات للعرض فقط ولا يمكن تعديل الأسعار المسجلة."
                icon={History}
              />

              <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-slate-500">
                    <History size={17} />
                    <span className="text-xs font-semibold">
                      عمليات التسجيل
                    </span>
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-slate-800">
                    {priceHistory.length}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-slate-500">
                    <Layers3 size={17} />
                    <span className="text-xs font-semibold">
                      إجمالي الأسعار المسجلة
                    </span>
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-slate-800">
                    {totalHistoryPrices}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-slate-500">
                    <CalendarDays size={17} />
                    <span className="text-xs font-semibold">
                      آخر تسجيل
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-bold text-slate-800">
                    {lastHistoryRecord
                      ? formatDateTime(lastHistoryRecord.savedAt)
                      : "لا توجد تسجيلات بعد"}
                  </p>
                </div>
              </div>

              <div className="mb-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    البحث بتاريخ البورصة
                  </label>

                  <input
                    type="date"
                    value={historyDateFilter}
                    onChange={(e) => setHistoryDateFilter(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    نوع البيض
                  </label>

                  <select
                    value={historyTypeFilter}
                    onChange={(e) => setHistoryTypeFilter(e.target.value)}
                    className={inputClass}
                  >
                    <option value="all">جميع أنواع البيض</option>
                    {EGG_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mb-4 flex justify-end">
                <button
                  type="button"
                  onClick={loadHistory}
                  disabled={loadingHistory}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  {loadingHistory ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <RefreshCw size={16} />
                  )}
                  تحديث السجل
                </button>
              </div>

              {loadingHistory ? (
                <LoadingBlock text="جاري تحميل السجل التاريخي..." />
              ) : priceHistory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-12 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm">
                    <History size={23} />
                  </div>

                  <h3 className="text-sm font-bold text-slate-700">
                    لا توجد سجلات تاريخية
                  </h3>

                  <p className="mt-1 text-xs leading-6 text-slate-400">
                    عند حفظ أسعار البورصة ستظهر كل عملية تسجيل هنا تلقائيًا.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {priceHistory.map((historyRecord) => {
                    const isExpanded = expandedHistory === historyRecord.id;
                    const visibleRecords = historyRecord.records || [];

                    return (
                      <div
                        key={historyRecord.id}
                        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistory(
                              isExpanded ? null : historyRecord.id
                            )
                          }
                          className="flex w-full flex-col gap-3 p-4 text-right transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                              <History size={19} />
                            </div>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-bold text-slate-800">
                                  تسجيل أسعار بورصة
                                </h3>

                                <span className="rounded-md bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                                  محفوظ
                                </span>
                              </div>

                              <p className="mt-1 text-xs text-slate-500">
                                تاريخ البورصة:{" "}
                                <strong className="text-slate-700">
                                  {formatDate(historyRecord.exchangeDate)}
                                </strong>
                              </p>

                              <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                                <Clock3 size={12} />
                                وقت التسجيل:{" "}
                                {formatDateTime(historyRecord.savedAt)}
                              </p>

                              {/* USER CODE */}
                              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                                <User
                                  size={13}
                                  className="shrink-0 text-slate-400"
                                />

                                <span>كود المستخدم:</span>

                                <strong
                                  className="font-bold text-slate-800"
                                  dir="ltr"
                                >
                                  {historyRecord.createdByUserCode !== null &&
                                  historyRecord.createdByUserCode !== undefined &&
                                  historyRecord.createdByUserCode !== ""
                                    ? historyRecord.createdByUserCode
                                    : "غير مسجل"}
                                </strong>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-3 sm:justify-end">
                            <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600">
                              {visibleRecords.length} سعر مسجل
                            </span>

                            <span className="text-slate-400">
                              {isExpanded ? (
                                <ChevronUp size={19} />
                              ) : (
                                <ChevronDown size={19} />
                              )}
                            </span>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="border-t border-slate-100 bg-slate-50/70 p-4">
                            <div className="mb-3 flex items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-slate-700">
                                تفاصيل الأسعار المسجلة
                              </h4>

                              <span className="flex items-center gap-1 text-xs text-slate-400">
                                <Info size={13} />
                                عرض فقط
                              </span>
                            </div>

                            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                              <table className="w-full min-w-140 text-right">
                                <thead>
                                  <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                                    <th className="px-4 py-3 font-semibold">
                                      نوع البيض
                                    </th>
                                    <th className="px-4 py-3 font-semibold">
                                      اسم البورصة
                                    </th>
                                    <th className="px-4 py-3 font-semibold">
                                      السعر
                                    </th>
                                    <th className="px-4 py-3 font-semibold">
                                      طريقة الحساب
                                    </th>
                                  </tr>
                                </thead>

                                <tbody>
                                  {visibleRecords.map((item, itemIndex) => (
                                    <tr
                                      key={`${item.type}-${item.exchangeId}-${itemIndex}`}
                                      className="border-b border-slate-100 last:border-0"
                                    >
                                      <td className="px-4 py-3">
                                        <span
                                          className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-bold ${
                                            typeStyles[item.type]?.badge || ""
                                          }`}
                                        >
                                          {item.typeLabel ||
                                            EGG_TYPES.find(
                                              (type) =>
                                                type.value === item.type
                                            )?.label ||
                                            item.type}
                                        </span>
                                      </td>

                                      <td className="px-4 py-3 text-sm font-semibold text-slate-700">
                                        {item.exchangeName}
                                      </td>

                                      <td className="px-4 py-3 text-sm font-extrabold text-slate-800">
                                        {formatNumber(item.price)} جنيه
                                      </td>

                                      <td className="px-4 py-3">
                                        {item.isAverage ? (
                                          <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700">
                                            متوسط تلقائي
                                          </span>
                                        ) : (
                                          <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                                            إدخال مباشر
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            <div className="mt-3 flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50 p-3 text-blue-800">
                              <Info size={15} className="mt-0.5 shrink-0" />
                              <p className="text-xs leading-5">
                                هذه البيانات مسترجعة من قاعدة البيانات. كل
                                عملية حفظ لها رقم تسجيل مستقل، وتفاصيل الأسعار
                                هنا للعرض فقط ولا يمكن تعديلها أو حذفها.
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        <div className="mt-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900">
          <Info size={18} className="mt-0.5 shrink-0" />

          <p className="text-xs leading-6">
            <strong>ملاحظة:</strong> جميع بيانات الصفحة يتم تحميلها وحفظها من
            السيرفر. أسعار البورصة والسجل التاريخي وتصنيف الباركود محفوظة في
            قاعدة جملة ماركت، وبيانات المنتجات والموردين يتم قراءتها من قاعدة
            Retail.
          </p>
        </div>
      </main>
    </div>
  );
}
