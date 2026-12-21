
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../../components/header";
import { sendHttpReq } from "../../../lib/httpHandler";
import { API_BASE_URL } from "../../../lib/apiBase.js";

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-slate-800 outline-none transition focus:border-cyan-500 focus:ring-4 focus:ring-cyan-50";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

const API_EXPORT_TODAY = `${API_BASE_URL}/fish-profit-margins/export-today`;

const SELLING_CATEGORIES = [
  "الإسكندرية",
  "القاهرة",
  "المنصورة",
  "الساحل الشمالي",
  "الغردقة",
  "الجيزة",
  "أسيوط",
];

const calculateSellingPrice = (cost, margin, additional, roundingType = "5") => {
  const numericCost = Number(cost);
  const numericMargin = Number(margin ?? 0);
  const numericAdditional = Number(additional ?? 0);

  if (
    !Number.isFinite(numericCost) ||
    !Number.isFinite(numericMargin) ||
    !Number.isFinite(numericAdditional)
  ) {
    return null;
  }

  const calculatedPrice =
    numericCost + (numericCost * numericMargin) / 100 + numericAdditional;
  const normalizedRounding = String(roundingType ?? "5").toUpperCase();

  if (normalizedRounding === "NONE") return calculatedPrice;

  const step = normalizedRounding === "10" ? 10 : 5;
  return Math.ceil((calculatedPrice - 1e-10) / step) * step;
};

const unwrapResponse = (response) => {
  if (
    response?.data &&
    typeof response.data === "object" &&
    ("success" in response.data || "data" in response.data)
  ) {
    return response.data;
  }

  return response;
};

const getErrorMessage = async (response) => {
  try {
    const contentType = response.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const data = await response.json();
      return data.message || "تعذر تنفيذ العملية.";
    }

    const text = await response.text();

    return text || "تعذر تنفيذ العملية.";
  } catch {
    return "تعذر تنفيذ العملية.";
  }
};

const formatPrice = (value) =>
  value === null || value === undefined || value === ""
    ? "—"
    : Number(value).toLocaleString("en-EG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 3,
      });

// يقبل الباركودات المرتبطة سواء رجعت من SQL كمصفوفة أو كنص مفصول بفواصل.
const normalizeBarcodeList = (value) => {
  const values = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[,;\n]+/)
      : value == null
        ? []
        : [value];

  return [...new Set(
    values
      .map((barcode) => String(barcode ?? "").trim())
      .filter(Boolean),
  )];
};

const getFilletBarcodes = (row) =>
  normalizeBarcodeList(
    row?.FilletBarcodes ??
      row?.filletBarcodes ??
      row?.FilletBarcode ??
      row?.filletBarcode,
  );

const formatDateTime = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString("ar-EG");
};

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const FishInitialCost = () => {
  const navigate = useNavigate();

  const [itemean, setIteamean] = useState("");
  const [costCount, setCostCount] = useState("0");
  const [costInputs, setCostInputs] = useState(["", "", ""]);
  const [costNotes, setCostNotes] = useState(["", "", ""]);

  const [result, setResult] = useState(null);
  const [marginRows, setMarginRows] = useState([]);
  const [marginLoading, setMarginLoading] = useState(false);

  // البحث عن الكارتات التي لها هوامش ربح محفوظة.
  const [cardSearch, setCardSearch] = useState("");
  const [marginCards, setMarginCards] = useState([]);
  const [cardSearchLoading, setCardSearchLoading] = useState(false);
  const [showCardResults, setShowCardResults] = useState(false);

  // حذف دفعة كاملة من سجل التكاليف.
  const [deletingBatchId, setDeletingBatchId] = useState(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showAvailable, setShowAvailable] = useState(false);

  // سجل جميع تكاليف السمك
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const [historyFromDate, setHistoryFromDate] = useState("");
  const [historyToDate, setHistoryToDate] = useState(today());
  const [historySearch, setHistorySearch] = useState("");
  const [historyFishType, setHistoryFishType] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPagination, setHistoryPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const normalizedCount = useMemo(() => {
    const count = Number(costCount);

    return Number.isInteger(count) && count >= 1 && count <= 100
      ? count
      : 0;
  }, [costCount]);

  const fishTypeCode = result?.fishTypeCode || "normal";
  const isWholeFish = fishTypeCode === "whole";
  const fishTypeLabel = isWholeFish
    ? "السمك الكامل"
    : "السمك العادي";

  const updateCount = (value) => {
    setCostCount(value);

    const count = Number(value);

    if (Number.isInteger(count) && count >= 0 && count <= 100) {
      setCostInputs((previous) =>
        Array.from({ length: count }, (_, index) => previous[index] ?? ""),
      );

      setCostNotes((previous) =>
        Array.from({ length: count }, (_, index) => previous[index] ?? ""),
      );
    }

    setResult(null);
    setSuccess("");
  };

  const updateCost = (index, value) => {
    setCostInputs((previous) =>
      previous.map((cost, costIndex) =>
        costIndex === index ? value : cost,
      ),
    );

    setResult(null);
    setSuccess("");
  };

  const updateCostNote = (index, value) => {
    setCostNotes((previous) =>
      previous.map((note, noteIndex) =>
        noteIndex === index ? value : note,
      ),
    );
  };

  /* ---------------------------------------------------------------------- */
  /* سجل جميع تكاليف السمك                                                  */
  /* ---------------------------------------------------------------------- */

  const loadAllHistory = useCallback(
    async (page = historyPage) => {
      try {
        setHistoryLoading(true);
        setHistoryError("");

        const params = new URLSearchParams();

        if (historyFromDate) {
          params.set("fromDate", historyFromDate);
        }

        if (historyToDate) {
          params.set("toDate", historyToDate);
        }

        if (historySearch.trim()) {
          params.set("search", historySearch.trim());
        }

        if (historyFishType) {
          params.set("fishTypeCode", historyFishType);
        }

        params.set("page", String(page));
        params.set("limit", "20");

        const response = await sendHttpReq(
          `fish-pricing/cost-batches/history?${params.toString()}`,
          "GET",
        );

        const data = unwrapResponse(response);

        if (!data?.success) {
          throw new Error(
            data?.message || "تعذر تحميل سجل تكاليف السمك.",
          );
        }

        setHistoryRows(
          Array.isArray(data.history) ? data.history : [],
        );

        setHistoryPagination(
          data.pagination || {
            page,
            limit: 20,
            total: 0,
            totalPages: 1,
          },
        );

        setHistoryPage(page);
      } catch (requestError) {
        console.error("load all fish cost history:", requestError);

        setHistoryError(
          requestError.message || "حدث خطأ أثناء تحميل السجل.",
        );
      } finally {
        setHistoryLoading(false);
      }
    },
    [historyPage, historyFromDate, historyToDate, historySearch, historyFishType],
  );

  useEffect(() => {
    loadAllHistory(1);
  }, []);

  const applyHistoryFilters = () => {
    setHistoryPage(1);
    loadAllHistory(1);
  };

  const resetHistoryFilters = () => {
    setHistoryFromDate("");
    setHistoryToDate(today());
    setHistorySearch("");
    setHistoryFishType("");
    setHistoryPage(1);
  };

  useEffect(() => {
    if (
      historyFromDate &&
      historyToDate &&
      historyFromDate > historyToDate
    ) {
      setHistoryError("تاريخ البداية لا يمكن أن يكون بعد تاريخ النهاية.");
    }
  }, [historyFromDate, historyToDate]);

  /* ---------------------------------------------------------------------- */
  /* البحث عن الكارتات التي لها هوامش ربح محفوظة                            */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    const search = cardSearch.trim();

    if (search.length < 2) {
      setMarginCards([]);
      setCardSearchLoading(false);
      return undefined;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setCardSearchLoading(true);

        const response = await sendHttpReq(
          `fish-pricing/cost-cards/search?search=${encodeURIComponent(search)}`,
          "GET",
        );
        const data = unwrapResponse(response);

        if (!data?.success) {
          throw new Error(data?.message || "تعذر البحث عن الكارتات.");
        }

        if (!cancelled) {
          setMarginCards(Array.isArray(data.cards) ? data.cards : []);
        }
      } catch (requestError) {
        if (!cancelled) {
          console.error("search fish margin cards:", requestError);
          setMarginCards([]);
        }
      } finally {
        if (!cancelled) setCardSearchLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cardSearch]);

  const chooseMarginCard = (card) => {
    const selectedIteamean = String(card?.Iteamean ?? card?.itemean ?? "").trim();
    if (!/^\d{1,13}$/.test(selectedIteamean)) return;

    setIteamean(selectedIteamean);
    setCardSearch(
      `${card?.ItemName ?? card?.itemName ?? ""} — ${selectedIteamean}`,
    );
    setShowCardResults(false);
    setResult(null);
    setMarginRows([]);
    setError("");
    setSuccess("");
  };

  /* ---------------------------------------------------------------------- */
  /* حذف دفعة تكاليف بالكامل                                                */
  /* ---------------------------------------------------------------------- */

  const deleteCostBatch = async (batchId) => {
    const id = Number(batchId);

    if (!Number.isInteger(id) || id <= 0 || deletingBatchId !== null) return;

    const confirmed = window.confirm(
      `هل أنت متأكد من حذف دفعة التكلفة رقم ${id} بالكامل؟\nسيتم حذف جميع تفاصيل الدفعة ولا يمكن التراجع عن العملية.`,
    );

    if (!confirmed) return;

    try {
      setDeletingBatchId(id);
      setHistoryError("");
      setError("");

      const response = await sendHttpReq(
        `fish-pricing/cost-batches/${id}`,
        "DELETE",
      );
      const data = unwrapResponse(response);

      if (!data?.success) {
        throw new Error(data?.message || "تعذر حذف دفعة التكلفة.");
      }

      setSuccess(data.message || `تم حذف الدفعة رقم ${id} بالكامل.`);

      const currentPage = historyPage;
      const currentTotal = Number(historyPagination.total || 0);
      const deletedRowsCount = historyRows.filter(
        (item) => Number(item.BatchId) === id,
      ).length;
      const nextPage =
        currentPage > 1 &&
        currentTotal - deletedRowsCount <=
          (currentPage - 1) * Number(historyPagination.limit || 20)
          ? currentPage - 1
          : currentPage;

      await loadAllHistory(nextPage);
    } catch (requestError) {
      console.error("delete fish cost batch:", requestError);
      setHistoryError(requestError.message || "حدث خطأ أثناء حذف الدفعة.");
    } finally {
      setDeletingBatchId(null);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Search and select barcodes                                             */
  /* ---------------------------------------------------------------------- */

  const searchAndSelect = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");
    setResult(null);

    const cleanIteamean = String(itemean).trim();

    if (!/^\d{1,13}$/.test(cleanIteamean)) {
      setError("أدخل رقم كارتة صحيحًا لا يزيد عن 13 رقمًا.");
      return;
    }

    if (!normalizedCount || costInputs.length !== normalizedCount) {
      setError("أدخل عدد تكاليف صحيحًا من 1 إلى 100.");
      return;
    }

    const costs = costInputs.map((value) =>
      Number(String(value).trim()),
    );

    if (
      costInputs.some((value) => String(value).trim() === "") ||
      costs.some((value) => !Number.isFinite(value) || value < 0)
    ) {
      setError("أدخل قيمة صحيحة وغير سالبة لكل تكلفة.");
      return;
    }

    try {
      setLoading(true);

      const query = encodeURIComponent(costs.join(","));

      const response = await sendHttpReq(
        `fish-pricing/cost-selection/${encodeURIComponent(
          cleanIteamean,
        )}?costs=${query}`,
        "GET",
      );

      const data = unwrapResponse(response);

      if (!data?.success) {
        throw new Error(data?.message || "تعذر البحث عن الصنف.");
      }

      if (!data?.costSelection) {
        throw new Error(
          "استجابة اختيار الباركودات غير مكتملة من الخادم.",
        );
      }

      const resolvedType =
        data.fishTypeCode === "whole" ? "whole" : "normal";

      setIteamean(cleanIteamean);

      setResult({
        ...data,
        fishTypeCode: resolvedType,
      });

      setMarginRows([]);
      setMarginLoading(true);
      try {
        const marginResponse = await sendHttpReq(
          // صفحة هوامش السمك تحفظ سجلات FishProfitMargins على النوع normal
          // حتى عند استخدام باركودات الجزل التابعة للسمكة الكاملة.
          `fish-profit-margins/${encodeURIComponent(cleanIteamean)}?fishTypeCode=normal`, 
          "GET",
        );
        const marginData = unwrapResponse(marginResponse);
        if (marginData?.success) {
          setMarginRows(Array.isArray(marginData.margins) ? marginData.margins : []);
        }
      } catch (marginError) {
        console.error("load fish margins for initial cost:", marginError);
      } finally {
        setMarginLoading(false);
      }

      setShowAvailable(false);
    } catch (requestError) {
      console.error("fish initial cost selection:", requestError);

      setError(
        requestError.message || "حدث خطأ أثناء اختيار الباركودات.",
      );
    } finally {
      setLoading(false);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Save cost batch                                                        */
  /* ---------------------------------------------------------------------- */

  const saveCosts = async () => {
    setError("");
    setSuccess("");

    const selected = result?.costSelection?.selected ?? [];

    if (!selected.length) {
      setError("لا توجد باركودات مختارة للحفظ.");
      return;
    }

    if ((result?.costSelection?.missing ?? []).length) {
      setError(
        "لا يمكن الحفظ قبل تخصيص باركود لكل تكلفة مطلوبة.",
      );
      return;
    }

    try {
      setSaving(true);

      const usedNoteIndexes = new Set();

      const selectedWithNotes = selected.map((row, selectedIndex) => {
        let noteIndex = costInputs.findIndex(
          (cost, index) =>
            !usedNoteIndexes.has(index) &&
            Number(cost) === Number(row.RequestedCost),
        );

        if (noteIndex < 0) {
          noteIndex = selectedIndex;
        }

        usedNoteIndexes.add(noteIndex);

        return {
          ...row,
          Notes: costNotes[noteIndex] || "",
        };
      });

      const response = await sendHttpReq(
        "fish-pricing/cost-batches",
        "POST",
        {
          itemean: result.item?.itemean || itemean,
          selected: selectedWithNotes,
        },
      );

      const data = unwrapResponse(response);

      if (!data?.success) {
        throw new Error(data?.message || "تعذر حفظ التكاليف.");
      }

      setSuccess(
        `${data.message || "تم الحفظ بنجاح."} رقم العملية: ${
          data.batchId
        } — عدد التفاصيل: ${data.savedCount}`,
      );

      // تحديث السجل بعد نجاح الحفظ، ثم تجهيز النموذج لكارتة جديدة.
      await loadAllHistory(1);

      setIteamean("");
      setCostCount("0");
      setCostInputs(["", "", ""]);
      setCostNotes(["", "", ""]);
      setResult(null);
      setMarginRows([]);
      setMarginLoading(false);
      setCardSearch("");
      setMarginCards([]);
      setShowCardResults(false);
      setShowAvailable(false);
    } catch (requestError) {
      console.error("save fish cost batch:", requestError);

      setError(
        requestError.message || "حدث خطأ أثناء حفظ التكاليف.",
      );
    } finally {
      setSaving(false);
    }
  };

  // تصدير جميع الكارتات التي تم تسجيل تكلفتها اليوم.
  const exportChangedPrices = async () => {
    if (exporting || saving || loading || historyLoading) return;

    setExporting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(API_EXPORT_TODAY, {
        method: "GET",
        credentials: "include",
        headers: {
          Accept:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json",
        },
      });

      if (!response.ok) {
        const message = await getErrorMessage(response);
        throw new Error(message);
      }

      const contentType = response.headers.get("content-type") || "";

      if (
        !contentType.includes(
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
      ) {
        const message = await getErrorMessage(response);
        throw new Error(message);
      }

      const blob = await response.blob();

      if (!blob.size) {
        throw new Error("ملف Excel الناتج فارغ.");
      }

      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = objectUrl;
      link.download = "Fish_Selling_Prices_Today.xlsx";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => {
        window.URL.revokeObjectURL(objectUrl);
      }, 1000);

      setSuccess(
        "تم إنشاء وتحميل ملف تغييرات أسعار البيع لجميع الكارتات المسجلة اليوم بنجاح.",
      );
    } catch (err) {
      console.error("export fish selling prices error:", err);

      setError(err.message || "حدث خطأ أثناء تصدير أسعار البيع إلى Excel.");
    } finally {
      setExporting(false);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Derived data                                                           */
  /* ---------------------------------------------------------------------- */

  const selection = result?.costSelection;

  const selectedRows = selection?.selected || [];
  const missingRows = selection?.missing || [];
  const availableRows = selection?.availableBarcodes || [];

  return (
    <>
      <div className="sticky top-0 z-50">
        <Header user />
      </div>

      <main
        dir="rtl"
        className="min-h-screen bg-slate-100 px-3 py-5 sm:px-6 lg:px-8"
      >
        <div className="mx-auto max-w-[1600px]">
          {/* Header */}
          <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-cyan-50 text-3xl">
                🐟
              </div>

              <div>
                <p className="mb-1 text-xs font-bold text-slate-400">
                  الرئيسية / نظام التسعير / الأسماك
                </p>

                <h1 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">
                  تسجيل تكاليف السمك
                </h1>

                <p className="mt-1 text-sm text-slate-500">
                  يتم تحديد نوع السمك تلقائيًا من ربط الباركودات،
                  ثم مطابقة التكاليف مع الباركودات المفتوحة.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={exportChangedPrices}
                disabled={exporting || loading || saving || historyLoading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                title="تصدير الباركودات التي تغير سعر بيعها في جميع الكارتات المسجلة اليوم"
              >
                {exporting ? (
                  <>
                    <svg
                      className="h-5 w-5 animate-spin"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="9"
                        stroke="currentColor"
                        strokeWidth="3"
                      />
                      <path
                        className="opacity-90"
                        fill="currentColor"
                        d="M12 3a9 9 0 0 1 9 9h-3a6 6 0 0 0-6-6V3Z"
                      />
                    </svg>
                    جاري تجهيز Excel...
                  </>
                ) : (
                  <>
                    <svg
                      className="h-5 w-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <path d="M14 2v6h6" />
                      <path d="M8 13h8M8 17h8M8 9h2" />
                      <path d="M12 12v5m-2-2 2 2 2-2" />
                    </svg>
                    تنفيذ البيع - Excel
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => navigate("/pricing/fish")}
                className={secondaryButton}
              >
                ← العودة لنظام الأسماك
              </button>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              <span>{error}</span>

              <button
                type="button"
                onClick={() => setError("")}
                className="text-xl"
              >
                ×
              </button>
            </div>
          )}

          {/* Success */}
          {success && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
              {success}
            </div>
          )}

          {/* Search form */}
          <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5 sm:p-6">
              <p className="mb-1 text-xs font-bold text-cyan-700">
                بيانات البحث
              </p>

              <h2 className="text-lg font-extrabold text-slate-800 sm:text-xl">
                تحديد الصنف والتكاليف المطلوبة
              </h2>

              <p className="mt-1 text-sm leading-6 text-slate-500">
                يتم استبعاد الباركودات المغلقة فقط، وترتيب
                الباركودات المتبقية حسب أقدم تاريخ حركة.
              </p>
            </div>

            <form
              onSubmit={searchAndSelect}
              className="space-y-5 p-5 sm:p-6"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="relative md:col-span-2">
                  <label className="block">
                    <span className="mb-2 block text-sm font-bold text-slate-700">
                      البحث باسم الصنف (الكارتات التي لها هوامش ربح محفوظة)
                    </span>
                    <input
                      value={cardSearch}
                      onFocus={() => setShowCardResults(true)}
                      onChange={(event) => {
                        setCardSearch(event.target.value);
                        setShowCardResults(true);
                      }}
                      placeholder="اكتب اسم الصنف للبحث، أو أدخل رقم الكارتة يدويًا بالأسفل"
                      className={inputClass}
                    />
                  </label>

                  {showCardResults && cardSearch.trim().length >= 2 && (
                    <div className="absolute inset-x-0 top-full z-30 mt-2 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                      {cardSearchLoading ? (
                        <p className="px-4 py-4 text-sm text-slate-500">جاري البحث عن الكارتات...</p>
                      ) : marginCards.length ? (
                        marginCards.map((card) => (
                          <button
                            key={card.Iteamean ?? card.itemean}
                            type="button"
                            onClick={() => chooseMarginCard(card)}
                            className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-right transition last:border-0 hover:bg-cyan-50"
                          >
                            <span className="font-bold text-slate-800">
                              {card.ItemName ?? card.itemName ?? "صنف بدون اسم"}
                            </span>
                            <span dir="ltr" className="shrink-0 font-mono text-sm font-bold text-cyan-700">
                              {card.Iteamean ?? card.itemean}
                            </span>
                          </button>
                        ))
                      ) : (
                        <p className="px-4 py-4 text-sm text-slate-500">
                          لا توجد كارتات لها هوامش ربح محفوظة بهذا الاسم. يمكنك إدخال رقم الكارتة يدويًا.
                        </p>
                      )}
                    </div>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    اختيار نتيجة البحث يملأ رقم الكارتة تلقائيًا. ويمكنك استخدام الإدخال اليدوي عند عدم ظهور الصنف.
                  </p>
                </div>

                <label className="block">
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    رقم الكارتة (إدخال يدوي)
                  </span>

                  <input
                    value={itemean}
                    onChange={(event) => {
                      setIteamean(event.target.value);
                      setResult(null);
                      setMarginRows([]);
                      setSuccess("");
                    }}
                    inputMode="numeric"
                    maxLength={13}
                    placeholder="مثال: 00113561"
                    className={inputClass}
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    عدد التكاليف
                  </span>

                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={costCount}
                    onChange={(event) =>
                      updateCount(event.target.value)
                    }
                    className={inputClass}
                  />
                </label>
              </div>

              {normalizedCount > 0 && (
                <div>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-extrabold text-slate-800">
                      قيم التكاليف المطلوبة
                    </h3>

                    <span className="rounded-lg bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-700">
                      {normalizedCount} تكلفة
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {costInputs.map((value, index) => (
                      <div
                        key={index}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                      >
                        <label className="mb-3 block">
                          <span className="mb-2 block text-xs font-bold text-slate-600">
                            التكلفة رقم {index + 1}
                          </span>

                          <input
                            type="number"
                            min="0"
                            step="0.001"
                            value={value}
                            onChange={(event) =>
                              updateCost(index, event.target.value)
                            }
                            placeholder="مثال: 90"
                            className={inputClass}
                          />
                        </label>

                        <label className="block">
                          <span className="mb-2 block text-xs font-bold text-slate-600">
                            ملاحظة التكلفة رقم {index + 1}
                          </span>

                          <textarea
                            rows={2}
                            value={costNotes[index] ?? ""}
                            onChange={(event) =>
                              updateCostNote(index, event.target.value)
                            }
                            placeholder="اكتب ملاحظة لهذه التكلفة (اختياري)"
                            className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:ring-4 focus:ring-cyan-50"
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
                <p className="text-xs leading-5 text-slate-500">
                  البحث لا يغيّر البيانات. يتم الحفظ في جداول
                  نظام الأسماك عند الضغط على زر الحفظ.
                </p>

                <button
                  type="submit"
                  disabled={loading || !normalizedCount}
                  className={primaryButton}
                >
                  {loading
                    ? "جاري البحث والاختيار..."
                    : "بحث واختيار الباركودات"}
                </button>
              </div>
            </form>
          </section>

          {/* Search result */}
          {result && (
            <>
              <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:p-6">
                  <div>
                    <p className="mb-1 text-xs font-bold text-cyan-700">
                      الصنف الذي تم العثور عليه
                    </p>

                    <h2 className="text-xl font-extrabold text-slate-900">
                      {result.item?.itemName || "—"}
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      رقم الكارتة:{" "}
                      <span dir="ltr" className="font-semibold">
                        {result.item?.itemean || itemean}
                      </span>
                    </p>

                    <p className="mt-2 inline-flex rounded-lg bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-700">
                      نوع السمك: {fishTypeLabel}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:min-w-64">
                    <div className="rounded-xl border border-cyan-100 bg-cyan-50 p-3">
                      <p className="text-xs font-bold text-cyan-700">
                        الباركودات المفتوحة
                      </p>

                      <p className="mt-1 text-xl font-extrabold text-cyan-900">
                        {selection?.availableCount ?? 0}
                      </p>
                    </div>

                    <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3">
                      <p className="text-xs font-bold text-emerald-700">
                        تم اختيار
                      </p>

                      <p className="mt-1 text-xl font-extrabold text-emerald-900">
                        {selection?.selectedCount ?? 0} /{" "}
                        {selection?.requestedCosts?.length ?? 0}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-5 sm:p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-800">
                        النتيجة النهائية للاختيار
                      </h3>

                      <p className="mt-1 text-xs text-slate-500">
                        تم تخصيص التطابقات المباشرة أولًا، ثم أقدم
                        الباركودات المتبقية للتكاليف غير المطابقة.
                      </p>
                    </div>

                    <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600">
                      الترتيب حسب transdate
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="min-w-300 w-full text-right text-sm">
                      <thead className="bg-slate-50 text-xs font-extrabold text-slate-600">
                        <tr>
                          <th className="px-4 py-3">الباركود المختار (كامل)</th>
                          <th className="px-4 py-3">باركود الجزل المرتبط</th>
                          <th className="px-4 py-3">تكلفة قديمة</th>
                          <th className="px-4 py-3">سعر بيع قديم</th>
                          <th className="px-4 py-3">تكلفة جديدة</th>
                          <th className="px-4 py-3">سعر بيع جديد حسب الفئة</th>
                          <th className="px-4 py-3">آخر تاريخ حركة</th>
                          <th className="px-4 py-3">حالة الصنف</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {selectedRows.map((row, index) => {
                          const filletBarcodes = getFilletBarcodes(row);
                          const priceBarcodes = filletBarcodes.length
                            ? filletBarcodes
                            : [String(row.Barcode ?? row.barcode ?? "").trim()].filter(Boolean);

                          const barcodeMargins = marginRows.filter((margin) =>
                            priceBarcodes.includes(
                              String(margin.Barcode ?? margin.barcode ?? "").trim(),
                            ),
                          );

                          const newSellingPrices = SELLING_CATEGORIES.map((category) => {
                            let categoryMargins = priceBarcodes.map((barcode) => {
                              const savedMargin = barcodeMargins.find(
                                (margin) =>
                                  String(margin.Barcode ?? margin.barcode ?? "").trim() === barcode &&
                                  (margin.SellingCategory ?? margin.sellingCategory) === category,
                              );

                              return {
                                barcode,
                                price: savedMargin
                                  ? calculateSellingPrice(
                                      row.RequestedCost,
                                      savedMargin.MarginPercentage ?? savedMargin.marginPercentage,
                                      savedMargin.AdditionalAmount ?? savedMargin.additionalAmount,
                                      savedMargin.RoundingType ?? savedMargin.roundingType ?? "5",
                                    )
                                  : null,
                              };
                            });

                            // في حالة عدم وجود هوامش للجزل، نستخدم هامش الباركود الكامل
                            // إن كان محفوظًا بدل عرض عدم وجود هامش رغم وجود إعداد صالح.
                            if (
                              categoryMargins.every((item) => item.price === null) &&
                              filletBarcodes.length
                            ) {
                              const fullBarcode = String(row.Barcode ?? row.barcode ?? "").trim();
                              const fullMargin = marginRows.find(
                                (margin) =>
                                  String(margin.Barcode ?? margin.barcode ?? "").trim() === fullBarcode &&
                                  (margin.SellingCategory ?? margin.sellingCategory) === category,
                              );

                              if (fullMargin) {
                                categoryMargins = [{
                                  barcode: fullBarcode,
                                  price: calculateSellingPrice(
                                    row.RequestedCost,
                                    fullMargin.MarginPercentage ?? fullMargin.marginPercentage,
                                    fullMargin.AdditionalAmount ?? fullMargin.additionalAmount,
                                    fullMargin.RoundingType ?? fullMargin.roundingType ?? "5",
                                  ),
                                }];
                              }
                            }

                            return { category, prices: categoryMargins };
                          });

                          return (
                            <tr
                              key={`${row.Barcode}-${index}`}
                              className="align-top hover:bg-slate-50"
                            >
                              <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-slate-900" dir="ltr">
                                {row.Barcode}
                              </td>

                              <td className="min-w-40 px-4 py-3">
                                {getFilletBarcodes(row).length ? (
                                  <div className="flex flex-col gap-1">
                                    {getFilletBarcodes(row).map((barcode) => (
                                      <span key={barcode} dir="ltr" className="font-mono text-xs font-bold text-indigo-700">
                                        {barcode}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>

                              <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-800">
                                {formatPrice(row.CostPrice ?? row.costPrice)}
                              </td>

                              <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-800">
                                {formatPrice(row.RetailPrice ?? row.retailPrice ?? row.Retailprice)}
                              </td>

                              <td className="whitespace-nowrap px-4 py-3 font-extrabold text-cyan-700">
                                {formatPrice(row.RequestedCost)}
                              </td>

                              <td className="min-w-64 px-4 py-3">
                                {marginLoading ? (
                                  <span className="text-xs text-slate-400">جاري تحميل الهوامش...</span>
                                ) : (
                                  <div className="flex flex-col gap-1.5">
                                    {newSellingPrices.map(({ category, prices }) => (
                                      <div key={category} className="border-b border-slate-100 pb-1.5 last:border-0">
                                        <div className="mb-1 text-xs font-bold text-slate-500">{category}</div>
                                        <div className="flex flex-col gap-1">
                                          {prices.map(({ barcode, price }) => (
                                            <div key={`${category}-${barcode}`} className="flex items-center justify-between gap-3 text-xs">
                                              <span dir="ltr" className="font-mono text-slate-500">{barcode}</span>
                                              <span className="font-extrabold text-emerald-700">
                                                {price === null ? "لا يوجد هامش" : formatPrice(price)}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>

                              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                                {formatDateTime(row.LastTransactionDate)}
                              </td>

                              <td className="px-4 py-3">
                                {row.SelectionType === "EXACT" ? (
                                  <span className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700">
                                    مطابق للتكلفة المطلوبة
                                  </span>
                                ) : (
                                  <span className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800">
                                    اختيار احتياطي
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}

                        {missingRows.map((row) => (
                          <tr key={`missing-${row.index}`} className="bg-red-50">
                            <td className="px-4 py-3 font-bold text-red-700">—</td>
                            <td colSpan={6} className="px-4 py-3 font-bold text-red-700">
                              لا يوجد باركود متبقٍ يمكن تخصيصه للتكلفة {formatPrice(row.cost)}.
                            </td>
                          </tr>
                        ))}

                        {!selectedRows.length && !missingRows.length && (
                          <tr>
                            <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                              لا توجد باركودات مفتوحة لهذا الصنف.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {missingRows.length > 0 && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold leading-6 text-amber-800">
                      عدد الباركودات المفتوحة أقل من عدد التكاليف
                      المطلوبة؛ لا يمكن حفظ العملية قبل استكمال الاختيار.
                    </div>
                  )}

                  <div className="mt-5 flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
                    <p className="text-xs text-slate-500">
                      التكلفة الحالية تُحفظ كـ OldCostPrice،
                      والتكلفة المدخلة كـ NewCostPrice.
                    </p>

                    <button
                      type="button"
                      onClick={saveCosts}
                      disabled={
                        saving ||
                        !selectedRows.length ||
                        missingRows.length > 0
                      }
                      className={primaryButton}
                    >
                      {saving ? "جاري الحفظ..." : "حفظ تكاليف السمك"}
                    </button>
                  </div>
                </div>
              </section>

              {/* Available barcodes */}
              <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <button
                  type="button"
                  onClick={() => setShowAvailable((value) => !value)}
                  className="flex w-full items-center justify-between gap-3 p-5 text-right sm:p-6"
                >
                  <span>
                    <span className="block text-base font-extrabold text-slate-800">
                      كل الباركودات المفتوحة المتاحة
                    </span>

                    <span className="mt-1 block text-xs text-slate-500">
                      للمراجعة — الباركودات المغلقة مستبعدة.
                    </span>
                  </span>

                  <span className="rounded-lg bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-700">
                    {showAvailable ? "إخفاء" : "عرض"}
                  </span>
                </button>

                {showAvailable && (
                  <div className="overflow-x-auto border-t border-slate-100">
                    <table className="min-w-190 w-full text-right text-sm">
                      <thead className="bg-slate-50 text-xs font-extrabold text-slate-600">
                        <tr>
                          <th className="px-4 py-3">الباركود</th>
                          <th className="px-4 py-3">التكلفة</th>
                          <th className="px-4 py-3">سعر البيع</th>
                          <th className="px-4 py-3">تاريخ آخر حركة</th>
                          <th className="px-4 py-3">تاريخ الإدخال</th>
                          <th className="px-4 py-3">Trans ID</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {availableRows.map((row) => (
                          <tr key={row.barcode}>
                            <td
                              className="px-4 py-3 font-mono font-bold"
                              dir="ltr"
                            >
                              {row.barcode}
                            </td>

                            <td className="px-4 py-3">
                              {formatPrice(row.costPrice)}
                            </td>

                            <td className="px-4 py-3">
                              {formatPrice(row.retailPrice)}
                            </td>

                            <td className="px-4 py-3 text-slate-600">
                              {formatDateTime(row.transdate)}
                            </td>

                            <td className="px-4 py-3 text-slate-600">
                              {formatDateTime(row.entryDate)}
                            </td>

                            <td className="px-4 py-3 font-bold text-emerald-700">
                              {row.transid ?? "—"}
                            </td>
                          </tr>
                        ))}

                        {!availableRows.length && (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-4 py-8 text-center text-slate-500"
                            >
                              لا توجد باركودات مفتوحة.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* سجل جميع تكاليف السمك */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:p-6">
              <div>
                <p className="mb-1 text-xs font-bold text-cyan-700">
                  سجل العمليات
                </p>

                <h2 className="text-xl font-extrabold text-slate-900">
                  سجل جميع تكاليف السمك
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  متابعة كل التكاليف المسجلة على جميع الأصناف والباركودات.
                </p>
              </div>

              <div className="rounded-xl bg-cyan-50 px-4 py-3 text-center">
                <p className="text-xs font-bold text-cyan-700">
                  عدد النتائج
                </p>
                <p className="text-xl font-extrabold text-cyan-900">
                  {Number(historyPagination.total || 0).toLocaleString("en-EG")}
                </p>
              </div>
            </div>

            {/* Filters */}
            <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-5 md:grid-cols-2 xl:grid-cols-4">
              <label>
                <span className="mb-2 block text-xs font-bold text-slate-600">
                  من تاريخ
                </span>
                <input
                  type="date"
                  value={historyFromDate}
                  onChange={(event) => setHistoryFromDate(event.target.value)}
                  className={inputClass}
                />
              </label>

              <label>
                <span className="mb-2 block text-xs font-bold text-slate-600">
                  إلى تاريخ
                </span>
                <input
                  type="date"
                  value={historyToDate}
                  onChange={(event) => setHistoryToDate(event.target.value)}
                  className={inputClass}
                />
              </label>

              <label>
                <span className="mb-2 block text-xs font-bold text-slate-600">
                  نوع السمك
                </span>
                <select
                  value={historyFishType}
                  onChange={(event) => setHistoryFishType(event.target.value)}
                  className={inputClass}
                >
                  <option value="">كل الأنواع</option>
                  <option value="normal">السمك العادي</option>
                  <option value="whole">السمك الكامل</option>
                </select>
              </label>

              <label>
                <span className="mb-2 block text-xs font-bold text-slate-600">
                  بحث
                </span>
                <input
                  value={historySearch}
                  onChange={(event) => setHistorySearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      applyHistoryFilters();
                    }
                  }}
                  placeholder="الكارتة أو الاسم أو الباركود أو المستخدم"
                  className={inputClass}
                />
              </label>

              <div className="flex flex-wrap items-end gap-2 md:col-span-2 xl:col-span-4">
                <button
                  type="button"
                  onClick={applyHistoryFilters}
                  disabled={historyLoading}
                  className={primaryButton}
                >
                  {historyLoading ? "جاري التحميل..." : "تطبيق الفلاتر"}
                </button>

                <button
                  type="button"
                  onClick={resetHistoryFilters}
                  disabled={historyLoading}
                  className={secondaryButton}
                >
                  إعادة ضبط الفلاتر
                </button>

                <button
                  type="button"
                  onClick={() => loadAllHistory(1)}
                  disabled={historyLoading}
                  className={secondaryButton}
                >
                  ↻ تحديث السجل
                </button>
              </div>
            </div>

            {historyError && (
              <div className="m-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                {historyError}
              </div>
            )}

            {/* History table */}
            <div className="overflow-x-auto">
              <table className="min-w-312.5 w-full text-right text-sm">
                <thead className="bg-slate-50 text-xs font-extrabold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">رقم العملية</th>
                    <th className="px-4 py-3">تاريخ التسجيل</th>
                    <th className="px-4 py-3">رقم الكارتة</th>
                    <th className="px-4 py-3">اسم الصنف</th>
                    <th className="px-4 py-3">نوع السمك</th>
                    <th className="px-4 py-3">رقم التكلفة</th>
                    <th className="px-4 py-3">باركود السمكة الكاملة</th>
                    <th className="px-4 py-3">باركود الجزل المرتبط</th>
                    <th className="px-4 py-3">التكلفة القديمة</th>
                    <th className="px-4 py-3">التكلفة الجديدة</th>
                    <th className="px-4 py-3">نوع الاختيار</th>
                    <th className="px-4 py-3">المستخدم</th>
                    <th className="px-4 py-3">الملاحظات</th>
                    <th className="px-4 py-3">إجراء</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {historyLoading && !historyRows.length && (
                    <tr>
                      <td
                        colSpan={14}
                        className="px-4 py-12 text-center font-semibold text-slate-500"
                      >
                        جاري تحميل سجل التكاليف...
                      </td>
                    </tr>
                  )}

                  {!historyLoading && !historyRows.length && !historyError && (
                    <tr>
                      <td
                        colSpan={14}
                        className="px-4 py-12 text-center text-slate-500"
                      >
                        لا توجد تكاليف مسجلة في الفترة المحددة.
                      </td>
                    </tr>
                  )}

                  {historyRows.map((row, index) => (
                    <tr
                      key={`${row.ItemId}-${row.BatchId}-${index}`}
                      className="transition hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-extrabold text-cyan-700">
                        {row.BatchId ?? "—"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {formatDateTime(row.BatchCreatedAt)}
                      </td>

                      <td className="px-4 py-3 font-bold text-slate-800">
                        {row.Iteamean ?? "—"}
                      </td>

                      <td className="px-4 py-3 font-bold text-slate-800">
                        {row.ItemName ?? row.Itemname ?? "—"}
                      </td>

                      <td className="px-4 py-3">
                        {row.FishTypeCode === "whole" ? (
                          <span className="rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700">
                            سمك كامل
                          </span>
                        ) : (
                          <span className="rounded-lg bg-cyan-50 px-2.5 py-1.5 text-xs font-bold text-cyan-700">
                            سمك عادي
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 font-bold text-slate-700">
                        {row.CostNumber ?? "—"}
                      </td>

                      <td
                        dir="ltr"
                        className="px-4 py-3 font-mono font-bold text-slate-800"
                      >
                        {row.Barcode ?? "—"}
                      </td>

                      <td className="min-w-40 px-4 py-3">
                        {getFilletBarcodes(row).length ? (
                          <div className="flex flex-col gap-1">
                            {getFilletBarcodes(row).map((barcode) => (
                              <span key={barcode} dir="ltr" className="font-mono text-xs font-bold text-indigo-700">
                                {barcode}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-600">
                        {formatPrice(row.OldCostPrice)}
                      </td>

                      <td className="px-4 py-3 font-extrabold text-emerald-700">
                        {formatPrice(row.NewCostPrice)}
                      </td>

                      <td className="px-4 py-3">
                        {row.SelectionType === "EXACT" ? (
                          <span className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">
                            مطابق
                          </span>
                        ) : (
                          <span className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700">
                            جديد
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 font-semibold text-slate-700">
                        {row.EnteredByCode ?? "—"}
                      </td>

                      <td className="max-w-56 whitespace-normal px-4 py-3 text-slate-600">
                        {row.Notes || "—"}
                      </td>

                      <td className="px-4 py-3">
                        {historyRows.findIndex(
                          (item) => Number(item.BatchId) === Number(row.BatchId),
                        ) === index ? (
                          <button
                            type="button"
                            onClick={() => deleteCostBatch(row.BatchId)}
                            disabled={deletingBatchId !== null || historyLoading}
                            className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                            title="حذف دفعة التكلفة بالكامل بكل تفاصيلها"
                          >
                            {deletingBatchId === Number(row.BatchId)
                              ? "جاري الحذف..."
                              : "حذف الدفعة بالكامل"}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col justify-between gap-3 border-t border-slate-100 p-5 sm:flex-row sm:items-center">
              <p className="text-sm text-slate-500">
                الصفحة {historyPagination.page || historyPage} من{" "}
                {Math.max(1, historyPagination.totalPages || 1)}
                {" — "}
                إجمالي النتائج{" "}
                {Number(historyPagination.total || 0).toLocaleString("en-EG")}
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={
                    historyLoading ||
                    historyPage <= 1
                  }
                  onClick={() => loadAllHistory(historyPage - 1)}
                  className={secondaryButton}
                >
                  السابق
                </button>

                <span className="rounded-lg bg-slate-100 px-4 py-3 text-sm font-extrabold text-slate-700">
                  {historyPage}
                </span>

                <button
                  type="button"
                  disabled={
                    historyLoading ||
                    historyPage >= (historyPagination.totalPages || 1)
                  }
                  onClick={() => loadAllHistory(historyPage + 1)}
                  className={secondaryButton}
                >
                  التالي
                </button>
              </div>
            </div>
          </section>

          <div className="mt-8 border-t border-slate-200 py-5 text-center text-xs text-slate-400">
            بيانات الصنف والباركودات من قاعدة Retail — الحفظ يتم
            في جداول نظام الأسماك.
          </div>
        </div>
      </main>
    </>
  );
};

export default FishInitialCost;
