
import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../../components/header";
import { sendHttpReq } from "../../../lib/httpHandler";
import { API_BASE_URL } from "../../../lib/apiBase.js";

const API_COST_HISTORY = "fish-pricing/cost-batches";
const API_MARGIN = "fish-profit-margins";

const API_ALL_BARCODES = (itemean) =>
  `${API_MARGIN}/${encodeURIComponent(itemean)}/barcodes`;

const API_EXPORT_TODAY = `${API_BASE_URL}/${API_MARGIN}/export-today`;

const SELLING_CATEGORIES = [
  "الإسكندرية",
  "القاهرة",
  "المنصورة",
  "الساحل الشمالي",
  "الغردقة",
  "الجيزة",
  "أسيوط",
];

const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-800 outline-none transition focus:border-cyan-500 focus:ring-4 focus:ring-cyan-50";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

const getResponseData = (response) => {
  let data = response;

  for (let i = 0; i < 3; i += 1) {
    if (data?.data && typeof data.data === "object") {
      data = data.data;
    } else if (data?.body && typeof data.body === "object") {
      data = data.body;
    } else {
      break;
    }
  }

  return data ?? {};
};

const getArray = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.recordset)) return value.recordset;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.barcodes)) return value.barcodes;
  if (Array.isArray(value?.margins)) return value.margins;
  return [];
};

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const cleanText = (value) => String(value ?? "").trim();

const formatNumber = (value) =>
  toNumber(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getBarcode = (row) => cleanText(row?.Barcode ?? row?.barcode);

const getFlavour = (row) =>
  cleanText(row?.Flavour ?? row?.flavour ?? row?.Flavor ?? row?.flavor);

// حساب سعر البيع مع التقريب لأعلى.
const calculateSellingPrice = (
  cost,
  margin,
  additional,
  roundingType = "5",
) => {
  const numericCost = Number(cost);
  const numericMargin = Number(margin);
  const numericAdditional = Number(additional);

  if (
    !Number.isFinite(numericCost) ||
    !Number.isFinite(numericMargin) ||
    !Number.isFinite(numericAdditional)
  ) {
    return 0;
  }

  const calculatedPrice =
    numericCost +
    (numericCost * numericMargin) / 100 +
    numericAdditional;

  const rounding = cleanText(roundingType || "5").toUpperCase();

  if (rounding === "NONE") {
    return Number(calculatedPrice.toFixed(2));
  }

  const roundingStep = rounding === "10" ? 10 : 5;

  return (
    Math.ceil((calculatedPrice - 1e-10) / roundingStep) *
    roundingStep
  );
};

// إنشاء هوامش افتراضية مستقلة لكل باركود ولكل فئة بيع.
const createEmptyBarcodeMargins = (barcodeItems) => {
  const result = {};

  barcodeItems.forEach((item) => {
    result[item.barcode] = {};

    SELLING_CATEGORIES.forEach((sellingCategory) => {
      result[item.barcode][sellingCategory] = {
        marginPercentage: "0",
        additionalAmount: "0",
        roundingType: "5",
      };
    });
  });

  return result;
};

// استخراج رسالة الخطأ القادمة من API.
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

export default function FishProfitMargins() {
  const navigate = useNavigate();

  const [itemean, setIteamean] = useState("");
  const [selectedCard, setSelectedCard] = useState(null);

  // آخر دفعة تكاليف محفوظة.
  const [costItems, setCostItems] = useState([]);

  // جميع الباركودات المفتوحة للبيع.
  const [barcodeItems, setBarcodeItems] = useState([]);

  // هوامش مستقلة لكل باركود وفئة.
  const [marginsByBarcode, setMarginsByBarcode] = useState({});

  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // تعديل الهوامش والمبالغ الإضافية والتقريب.
  // أول خانة في هامش الربح فقط تعمم النسبة على الجميع.
  const updateMargin = useCallback(
    (barcode, category, field, value) => {
      setMarginsByBarcode((previous) => {
        const updated = { ...previous };

        const isMainMarginInput =
          field === "marginPercentage" &&
          barcode === barcodeItems[0]?.barcode &&
          category === SELLING_CATEGORIES[0];

        // تعميم هامش الربح فقط.
        if (isMainMarginInput) {
          barcodeItems.forEach((item) => {
            updated[item.barcode] = {
              ...previous[item.barcode],
            };

            SELLING_CATEGORIES.forEach((sellingCategory) => {
              updated[item.barcode][sellingCategory] = {
                ...previous[item.barcode]?.[sellingCategory],
                marginPercentage: value,
              };
            });
          });

          return updated;
        }

        // باقي الخانات مستقلة تمامًا.
        updated[barcode] = {
          ...previous[barcode],
          [category]: {
            ...previous[barcode]?.[category],
            [field]: value,
          },
        };

        return updated;
      });
    },
    [barcodeItems],
  );

  // تحميل بيانات الكارتة والباركودات.
  const loadCardData = useCallback(async () => {
    const enteredIteamean = cleanText(itemean);

    if (!enteredIteamean) {
      setError("اكتب رقم الكارتة الأول.");
      return;
    }

    setLoadingData(true);
    setError("");
    setSuccess("");

    setCostItems([]);
    setBarcodeItems([]);
    setSelectedCard(null);
    setMarginsByBarcode({});

    try {
      const encodedIteamean = encodeURIComponent(enteredIteamean);

      const [barcodeResponse, marginResponse, costResult] =
        await Promise.all([
          sendHttpReq(API_ALL_BARCODES(enteredIteamean), "GET"),

          sendHttpReq(
            `${API_MARGIN}/${encodedIteamean}`,
            "GET",
          ),

          sendHttpReq(
            `${API_COST_HISTORY}/${encodedIteamean}?fishTypeCode=whole`,
            "GET",
          ),
        ]);

      const barcodeData = getResponseData(barcodeResponse);
      const marginData = getResponseData(marginResponse);
      const costData = getResponseData(costResult);

      if (barcodeData.success === false) {
        throw new Error(
          barcodeData.message || "تعذر تحميل باركودات البيع.",
        );
      }

      if (marginData.success === false) {
        throw new Error(
          marginData.message || "تعذر تحميل هوامش الربح.",
        );
      }

      // أولاً: قراءة آخر دفعة تكاليف للسمك الكامل.
      const history = getArray(costData?.history);

      let latestBatch = [];
      let latestBatchId = null;

      if (history.length) {
        latestBatchId = Math.max(
          ...history.map((row) => Number(row.BatchId || 0)),
        );

        latestBatch = history
          .filter((row) => Number(row.BatchId) === latestBatchId)
          .sort(
            (a, b) =>
              Number(a.CostNumber || 0) -
              Number(b.CostNumber || 0),
          );

        const uniqueCostItems = [];
        const seenCostBarcodes = new Set();

        latestBatch.forEach((row) => {
          const barcode = getBarcode(row);

          if (!barcode || seenCostBarcodes.has(barcode)) return;

          seenCostBarcodes.add(barcode);

          uniqueCostItems.push({
            barcode,
            costNumber: row.CostNumber,
            oldCostPrice: toNumber(row.OldCostPrice),
            costPrice: toNumber(row.NewCostPrice),
            selectionType: row.SelectionType,
          });
        });

        setCostItems(uniqueCostItems);
      }

      // خريطة آخر تكلفة محفوظة لكل باركود سمكة كاملة.
      const latestCostsMap = new Map(
        latestBatch.map((row) => [
          getBarcode(row),
          {
            costNumber: row.CostNumber,
            oldCostPrice: toNumber(row.OldCostPrice),
            costPrice: toNumber(row.NewCostPrice),
            selectionType: row.SelectionType,
          },
        ]),
      );

      // ثانياً: قراءة الباركودات المفتوحة للبيع.
      const allBarcodes = getArray(barcodeData.barcodes);

      if (!allBarcodes.length) {
        throw new Error(
          "لا توجد باركودات مفتوحة للبيع مرتبطة برقم الكارتة.",
        );
      }

      const seenBarcodes = new Set();

      const allBarcodeItems = allBarcodes
        .map((row) => {
          const barcode = getBarcode(row);

          if (!barcode || seenBarcodes.has(barcode)) {
            return null;
          }

          seenBarcodes.add(barcode);

          const costBarcode = cleanText(
            row.CostBarcode ?? row.costBarcode ?? barcode,
          );

          const savedCost = latestCostsMap.get(costBarcode);

          const retailCost = toNumber(
            row.CostPrice ?? row.costPrice,
          );

          const oldCostPrice =
            row.OldCostPrice != null
              ? toNumber(row.OldCostPrice)
              : savedCost?.oldCostPrice ?? retailCost;

          const costPrice =
            row.ApprovedCostPrice != null
              ? toNumber(row.ApprovedCostPrice)
              : savedCost?.costPrice ?? retailCost;

          return {
            barcode,
            flavour: getFlavour(row),
            costBarcode,

            costNumber:
              row.CostNumber ??
              savedCost?.costNumber ??
              null,

            costBatchId:
              row.CostBatchId ??
              latestBatchId ??
              null,

            oldCostPrice,
            costPrice,

            selectionType:
              row.SelectionType ??
              savedCost?.selectionType ??
              null,

            unit: row.Unit ?? row.unit ?? "",

            retailPrice: toNumber(
              row.RetailPrice ?? row.retailPrice,
            ),
          };
        })
        .filter(Boolean);

      if (!allBarcodeItems.length) {
        throw new Error(
          "لم يتم العثور على باركودات بيع صالحة لهذه الكارتة.",
        );
      }

      setBarcodeItems(allBarcodeItems);

      setSelectedCard({
        itemean: enteredIteamean,

        itemName:
          barcodeData.item?.ItemName ??
          barcodeData.item?.itemName ??
          barcodeData.itemName ??
          "—",

        batchId:
          latestBatchId ??
          allBarcodeItems.find((item) => item.costBatchId)
            ?.costBatchId ??
          null,
      });

      // ثالثاً: تحميل الهوامش المحفوظة.
      const initialMargins =
        createEmptyBarcodeMargins(allBarcodeItems);

      const savedMargins = getArray(
        marginData.margins ?? marginData.data?.margins,
      );

      savedMargins.forEach((item) => {
        const barcode = cleanText(
          item.Barcode ?? item.barcode,
        );

        const category =
          item.SellingCategory ??
          item.sellingCategory ??
          "";

        if (!barcode || !initialMargins[barcode]) return;

        if (!SELLING_CATEGORIES.includes(category)) return;

        const savedRounding = cleanText(
          item.RoundingType ?? item.roundingType ?? "5",
        ).toUpperCase();

        initialMargins[barcode][category] = {
          marginPercentage: String(
            item.MarginPercentage ??
              item.marginPercentage ??
              0,
          ),

          additionalAmount: String(
            item.AdditionalAmount ??
              item.additionalAmount ??
              0,
          ),

          roundingType: ["5", "10", "NONE"].includes(savedRounding)
            ? savedRounding
            : "5",
        };
      });

      setMarginsByBarcode(initialMargins);
    } catch (err) {
      console.error("load fish margin data error:", err);

      setError(
        err.message || "حدث خطأ أثناء تحميل بيانات الكارتة.",
      );

      setCostItems([]);
      setBarcodeItems([]);
      setSelectedCard(null);
      setMarginsByBarcode({});
    } finally {
      setLoadingData(false);
    }
  }, [itemean]);

  // تصدير جميع الكارتات التي تم تسجيل تكلفتها اليوم.
  const exportChangedPrices = async () => {
    if (exporting || saving || loadingData) return;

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

      setError(
        err.message || "حدث خطأ أثناء تصدير أسعار البيع إلى Excel.",
      );
    } finally {
      setExporting(false);
    }
  };

  // حفظ هوامش الربح.
  const saveMargins = async () => {
    const enteredIteamean = cleanText(itemean);

    if (!enteredIteamean || !barcodeItems.length) {
      setError(
        "اكتب رقم الكارتة وحمّل باركودات البيع أولًا.",
      );
      return;
    }

    const margins = [];

    for (const item of barcodeItems) {
      for (const category of SELLING_CATEGORIES) {
        const values =
          marginsByBarcode[item.barcode]?.[category] || {};

        const margin = Number(values.marginPercentage);
        const additional = Number(values.additionalAmount);

        if (
          !Number.isFinite(margin) ||
          margin < 0 ||
          !Number.isFinite(additional) ||
          additional < 0
        ) {
          setError(
            `راجع بيانات فئة ${category} للباركود ${item.barcode}.`,
          );
          return;
        }

        const roundingType = ["5", "10", "NONE"].includes(
          String(values.roundingType ?? "5").toUpperCase(),
        )
          ? String(values.roundingType ?? "5").toUpperCase()
          : "5";

        margins.push({
          barcode: item.barcode,
          sellingCategory: category,
          marginPercentage: margin,
          additionalAmount: additional,
          roundingType,
        });
      }
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await sendHttpReq(
        `${API_MARGIN}/${encodeURIComponent(enteredIteamean)}`,
        "POST",
        {
          fishTypeCode: "normal",
          margins,
        },
      );

      const data = getResponseData(response);

      if (data.success === false) {
        throw new Error(
          data.message || "تعذر حفظ هوامش الربح.",
        );
      }

      setSuccess(
        `تم حفظ هوامش الربح بنجاح لعدد ${barcodeItems.length} باركود.`,
      );
    } catch (err) {
      console.error("save fish margins error:", err);

      setError(
        err.message || "حدث خطأ أثناء حفظ هوامش الربح.",
      );
    } finally {
      setSaving(false);
    }
  };

  // حساب أسعار البيع على أساس التكلفة المعتمدة.
  const barcodeSummaries = useMemo(
    () =>
      barcodeItems.map((item) => ({
        ...item,

        categories: SELLING_CATEGORIES.map((category) => {
          const values =
            marginsByBarcode[item.barcode]?.[category] || {};

          return {
            sellingCategory: category,

            marginPercentage:
              values.marginPercentage ?? "0",

            additionalAmount:
              values.additionalAmount ?? "0",

            roundingType: values.roundingType ?? "5",

            sellingPrice: calculateSellingPrice(
              item.costPrice,
              values.marginPercentage ?? 0,
              values.additionalAmount ?? 0,
              values.roundingType ?? "5",
            ),
          };
        }),
      })),
    [barcodeItems, marginsByBarcode],
  );

  const totalSellingBarcodes = barcodeItems.length;

  return (
    <div dir="rtl" className="min-h-screen bg-slate-100">
      <div className="sticky top-0 z-30">
        <Header user />
      </div>

      <main className="min-h-screen px-3 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-375 space-y-6">
          {/* عنوان الصفحة وزر الرجوع */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-black text-slate-800">
                هوامش ربح الأسماك
              </h1>

              <p className="mt-2 text-sm text-slate-500">
                تحديد هامش الربح والمبلغ الإضافي لكل فئة بيع حسب تكلفة كل باركود.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={exportChangedPrices}
                disabled={exporting || loadingData || saving}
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
                onClick={() => navigate(-1)}
                className={secondaryButton}
              >
                <span className="text-lg">→</span>
                رجوع
              </button>
            </div>
          </div>

          {/* رسائل الحالة */}
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {error}
            </div>
          )}

          {success && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
              {success}
            </div>
          )}

          {/* إدخال رقم الكارتة */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-5">
              <h2 className="text-lg font-bold text-slate-800">
                البحث برقم الكارتة
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                أدخل رقم الكارتة لعرض جميع الباركودات المفتوحة للبيع المرتبطة بها.
              </p>
            </div>

            <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-[1fr_auto]">
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  رقم الكارتة
                </label>

                <input
                  type="text"
                  inputMode="numeric"
                  className={inputClass}
                  placeholder="اكتب رقم الكارتة"
                  value={itemean}
                  onChange={(event) => {
                    setIteamean(event.target.value);

                    setSelectedCard(null);
                    setCostItems([]);
                    setBarcodeItems([]);
                    setMarginsByBarcode({});

                    setError("");
                    setSuccess("");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !loadingData) {
                      loadCardData();
                    }
                  }}
                  disabled={loadingData || saving || exporting}
                />

                {/* اسم الصنف أسفل رقم الكارتة */}
                {selectedCard?.itemName &&
                  selectedCard.itemName !== "—" && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-cyan-100 bg-cyan-50 px-4 py-3">
                      <span className="text-sm font-bold text-cyan-700">
                        اسم الصنف:
                      </span>

                      <span className="text-sm font-black text-slate-800">
                        {selectedCard.itemName}
                      </span>
                    </div>
                  )}
              </div>

              <button
                type="button"
                className={primaryButton}
                onClick={loadCardData}
                disabled={!cleanText(itemean) || loadingData}
              >
                {loadingData
                  ? "جاري تحميل البيانات..."
                  : "عرض البيانات"}
              </button>
            </div>
          </section>

          {/* بيانات الكارتة والباركودات */}
          {selectedCard && (
            <>
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-800">
                      بيانات الكارتة والباركودات
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      جميع الباركودات المفتوحة للبيع التابعة للكارتة من Retail.
                    </p>
                  </div>

                  <div className="rounded-xl bg-cyan-50 px-4 py-2 text-sm font-bold text-cyan-700">
                    {totalSellingBarcodes} باركود مفتوح للبيع
                  </div>
                </div>

                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs font-semibold text-slate-500">
                      رقم الكارتة
                    </p>

                    <p className="mt-1 font-bold text-slate-800">
                      {selectedCard.itemean}
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs font-semibold text-slate-500">
                      عدد الباركودات المفتوحة للبيع
                    </p>

                    <p className="mt-1 font-bold text-slate-800">
                      {barcodeItems.length}
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs font-semibold text-slate-500">
                      رقم آخر دفعة تكاليف
                    </p>

                    <p className="mt-1 font-bold text-slate-800">
                      {selectedCard.batchId ?? "لا توجد دفعة محفوظة"}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-175 border-collapse text-right text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="px-4 py-3">الباركود</th>
                        <th className="px-4 py-3">Flavour</th>
                        <th className="px-4 py-3">باركود السمكة الكاملة</th>
                        <th className="px-4 py-3">سعر التكلفة المعتمد</th>
                        <th className="px-4 py-3">سعر البيع القديم</th>
                        <th className="px-4 py-3">رقم التكلفة</th>
                      </tr>
                    </thead>

                    <tbody>
                      {barcodeItems.map((item) => (
                        <tr
                          key={item.barcode}
                          className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                        >
                          <td className="px-4 py-3 font-mono font-bold text-slate-700">
                            {item.barcode}
                          </td>

                          <td className="px-4 py-3 font-semibold text-slate-700">
                            {item.flavour || "—"}
                          </td>

                          <td className="px-4 py-3 font-mono text-slate-600">
                            {item.costBarcode}
                          </td>

                          <td className="px-4 py-3 font-bold text-cyan-700">
                            {formatNumber(item.costPrice)} جنيه
                          </td>

                          <td className="px-4 py-3 font-bold text-slate-700">
                            {formatNumber(item.retailPrice)} جنيه
                          </td>

                          <td className="px-4 py-3 text-slate-600">
                            {item.costNumber ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* آخر دفعة تكاليف */}
              {costItems.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                  <div className="mb-5">
                    <h2 className="text-lg font-bold text-slate-800">
                      آخر دفعة تكاليف محفوظة
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      بيانات آخر دفعة تم تسجيلها للسمك الكامل.
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-162.5 text-right text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="px-4 py-3">رقم التكلفة</th>
                          <th className="px-4 py-3">الباركود</th>
                          <th className="px-4 py-3">التكلفة القديمة</th>
                          <th className="px-4 py-3">التكلفة المعتمدة</th>
                          <th className="px-4 py-3">نوع الاختيار</th>
                        </tr>
                      </thead>

                      <tbody>
                        {costItems.map((item) => (
                          <tr
                            key={item.barcode}
                            className="border-b border-slate-100 last:border-0"
                          >
                            <td className="px-4 py-3 font-semibold text-slate-700">
                              {item.costNumber}
                            </td>

                            <td className="px-4 py-3 font-mono text-slate-700">
                              {item.barcode}
                            </td>

                            <td className="px-4 py-3 text-slate-600">
                              {formatNumber(item.oldCostPrice)}
                            </td>

                            <td className="px-4 py-3 font-bold text-cyan-700">
                              {formatNumber(item.costPrice)} جنيه
                            </td>

                            <td className="px-4 py-3">
                              {item.selectionType === "EXACT"
                                ? "مطابقة"
                                : "بديل"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* جدول هوامش الربح */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-800">
                      تحديد هوامش الربح
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      أول خانة لهامش الربح تعمم النسبة على جميع الباركودات وفئات البيع، ويمكن تعديل أي خانة بعدها بشكل مستقل.
                    </p>
                  </div>

                  <div className="rounded-xl bg-cyan-50 px-4 py-2 text-sm font-bold text-cyan-700">
                    {barcodeItems.length} باركود
                  </div>
                </div>

                <div className="mb-4 rounded-xl border border-cyan-100 bg-cyan-50/60 px-4 py-3 text-sm text-cyan-800">
                  يتم ربط باركود الجزل بباركود السمكة الكاملة المسجل في مجموعات الربط.
                  التكلفة القديمة تظهر قبل التكلفة المعتمدة، وسعر البيع القديم مأخوذ
                  من Retail، ويتم حساب سعر البيع الجديد على أساس التكلفة المعتمدة.
                  التعميم يطبق على هامش الربح فقط، ولا يؤثر على المبلغ الإضافي أو التقريب.
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-350 border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="px-4 py-3 text-center">الباركود</th>
                        <th className="px-4 py-3 text-center">Flavour</th>
                        <th className="px-4 py-3 text-center">
                          باركود السمكة الكاملة
                        </th>
                        <th className="px-4 py-3 text-center">فئة البيع</th>
                        <th className="px-4 py-3 text-center">التكلفة القديمة</th>
                        <th className="px-4 py-3 text-center">سعر التكلفة المعتمد</th>
                        <th className="px-4 py-3 text-center">سعر البيع القديم</th>
                        <th className="px-4 py-3 text-center">هامش الربح (%)</th>
                        <th className="px-4 py-3 text-center">المبلغ الإضافي (جنيه)</th>
                        <th className="px-4 py-3 text-center">التقريب</th>
                        <th className="px-4 py-3 text-center">سعر البيع الجديد</th>
                      </tr>
                    </thead>

                    <tbody>
                      {barcodeSummaries.map((item) =>
                        item.categories.map((category, index) => (
                          <tr
                            key={`${item.barcode}-${category.sellingCategory}`}
                            className="border-b border-slate-100 transition hover:bg-cyan-50/40"
                          >
                            {index === 0 && (
                              <>
                                <td
                                  rowSpan={SELLING_CATEGORIES.length}
                                  className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 text-center align-middle"
                                >
                                  <div className="font-mono font-bold text-slate-800">
                                    {item.barcode}
                                  </div>

                                  <div className="mt-1 text-xs text-slate-400">
                                    {item.costNumber != null
                                      ? `رقم التكلفة: ${item.costNumber}`
                                      : "لا توجد تكلفة مسجلة"}
                                  </div>
                                </td>

                                <td
                                  rowSpan={SELLING_CATEGORIES.length}
                                  className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 text-center align-middle font-semibold text-slate-700"
                                >
                                  {item.flavour || "—"}
                                </td>

                                <td
                                  rowSpan={SELLING_CATEGORIES.length}
                                  className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 text-center align-middle font-mono text-slate-600"
                                >
                                  {item.costBarcode}
                                </td>
                              </>
                            )}

                            <td className="px-4 py-3 text-center font-bold text-slate-700">
                              {category.sellingCategory}
                            </td>

                            {index === 0 && (
                              <>
                                <td
                                  rowSpan={SELLING_CATEGORIES.length}
                                  className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 text-center align-middle font-semibold text-slate-600"
                                >
                                  {formatNumber(item.oldCostPrice)} جنيه
                                </td>

                                <td
                                  rowSpan={SELLING_CATEGORIES.length}
                                  className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 text-center align-middle font-bold text-cyan-700"
                                >
                                  {formatNumber(item.costPrice)} جنيه
                                </td>

                                <td
                                  rowSpan={SELLING_CATEGORIES.length}
                                  className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 text-center align-middle font-bold text-slate-700"
                                >
                                  {formatNumber(item.retailPrice)} جنيه
                                </td>
                              </>
                            )}

                            <td className="px-3 py-2">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className={`${inputClass} text-center`}
                                value={category.marginPercentage}
                                onChange={(event) =>
                                  updateMargin(
                                    item.barcode,
                                    category.sellingCategory,
                                    "marginPercentage",
                                    event.target.value,
                                  )
                                }
                                disabled={saving}
                              />
                            </td>

                            <td className="px-3 py-2">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className={`${inputClass} text-center`}
                                value={category.additionalAmount}
                                onChange={(event) =>
                                  updateMargin(
                                    item.barcode,
                                    category.sellingCategory,
                                    "additionalAmount",
                                    event.target.value,
                                  )
                                }
                                disabled={saving}
                              />
                            </td>

                            <td className="px-3 py-2">
                              <select
                                className={`${inputClass} min-w-24 text-center font-bold`}
                                value={category.roundingType}
                                onChange={(event) =>
                                  updateMargin(
                                    item.barcode,
                                    category.sellingCategory,
                                    "roundingType",
                                    event.target.value,
                                  )
                                }
                                disabled={saving}
                              >
                                <option value="5">لأعلى 5</option>
                                <option value="10">لأعلى 10</option>
                                <option value="NONE">بدون تقريب</option>
                              </select>
                            </td>

                            <td className="px-4 py-3 text-center">
                              <span className="inline-flex min-w-27.5 items-center justify-center rounded-xl bg-emerald-50 px-3 py-2 font-black text-emerald-700">
                                {formatNumber(category.sellingPrice)} جنيه
                              </span>
                            </td>
                          </tr>
                        )),
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-6 flex flex-wrap justify-end gap-3">
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() =>
                      setMarginsByBarcode(
                        createEmptyBarcodeMargins(barcodeItems),
                      )
                    }
                    disabled={saving}
                  >
                    إعادة تعيين القيم
                  </button>

                  <button
                    type="button"
                    className={primaryButton}
                    onClick={saveMargins}
                    disabled={saving || !barcodeItems.length}
                  >
                    {saving
                      ? "جاري الحفظ..."
                      : "حفظ هوامش الربح"}
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
