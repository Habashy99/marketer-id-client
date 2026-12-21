import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../../components/header";
import { sendHttpReq } from "../../../lib/httpHandler";

const API_COST_HISTORY = "fish-pricing/cost-batches";
const API_MARGIN = "fish-profit-margins";

const API_ALL_BARCODES = (itemean) =>
  `${API_MARGIN}/${encodeURIComponent(itemean)}/barcodes`;

const API_BULK_PREVIEW = `${API_MARGIN}/bulk-update-preview`;
const API_BULK_UPDATE = `${API_MARGIN}/bulk-update`;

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

// منع عجلة الماوس من تغيير قيمة حقول الأرقام.
const preventNumberWheelChange = (event) => {
  event.currentTarget.blur();
};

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

const getField = (row, upper, lower) => row?.[upper] ?? row?.[lower] ?? "";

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
    numericCost + (numericCost * numericMargin) / 100 + numericAdditional;

  const rounding = cleanText(roundingType || "5").toUpperCase();

  if (rounding === "NONE") {
    return Number(calculatedPrice.toFixed(2));
  }

  const roundingStep = rounding === "10" ? 10 : 5;

  return Math.ceil((calculatedPrice - 1e-10) / roundingStep) * roundingStep;
};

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

export default function FishProfitMargins() {
  const navigate = useNavigate();

  const [itemean, setIteamean] = useState("");
  const [selectedCard, setSelectedCard] = useState(null);

  const [costItems, setCostItems] = useState([]);
  const [barcodeItems, setBarcodeItems] = useState([]);
  const [marginsByBarcode, setMarginsByBarcode] = useState({});

  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // إعدادات التعديلات الجماعية.
  const [bulkOperation, setBulkOperation] = useState("margin");

  const [bulkFromMargin, setBulkFromMargin] = useState("");
  const [bulkToMargin, setBulkToMargin] = useState("");

  const [bulkCategory, setBulkCategory] = useState("القاهرة");
  const [bulkNewAmount, setBulkNewAmount] = useState("");

  const [bulkPreview, setBulkPreview] = useState(null);
  const [bulkPreviewLoading, setBulkPreviewLoading] = useState(false);
  const [bulkUpdating, setBulkUpdating] = useState(false);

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

      const [barcodeResponse, marginResponse, costResult] = await Promise.all([
        sendHttpReq(API_ALL_BARCODES(enteredIteamean), "GET"),

        sendHttpReq(`${API_MARGIN}/${encodedIteamean}`, "GET"),

        sendHttpReq(
          `${API_COST_HISTORY}/${encodedIteamean}?fishTypeCode=whole`,
          "GET",
        ),
      ]);

      const barcodeData = getResponseData(barcodeResponse);
      const marginData = getResponseData(marginResponse);
      const costData = getResponseData(costResult);

      if (barcodeData.success === false) {
        throw new Error(barcodeData.message || "تعذر تحميل باركودات البيع.");
      }

      if (marginData.success === false) {
        throw new Error(marginData.message || "تعذر تحميل هوامش الربح.");
      }

      // قراءة آخر دفعة تكاليف للسمك الكامل.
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
            (a, b) => Number(a.CostNumber || 0) - Number(b.CostNumber || 0),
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

      // قراءة الباركودات المفتوحة للبيع.
      const allBarcodes = getArray(barcodeData.barcodes);

      if (!allBarcodes.length) {
        throw new Error("لا توجد باركودات مفتوحة للبيع مرتبطة برقم الكارتة.");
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

          const retailCost = toNumber(row.CostPrice ?? row.costPrice);

          const oldCostPrice =
            savedCost?.oldCostPrice ??
            (row.OldCostPrice != null
              ? toNumber(row.OldCostPrice)
              : retailCost);

          const costPrice =
            savedCost?.costPrice ??
            (row.ApprovedCostPrice != null
              ? toNumber(row.ApprovedCostPrice)
              : retailCost);

          return {
            barcode,
            flavour: getFlavour(row),
            costBarcode,

            costNumber: row.CostNumber ?? savedCost?.costNumber ?? null,

            costBatchId: row.CostBatchId ?? latestBatchId ?? null,

            oldCostPrice,
            costPrice,

            selectionType:
              row.SelectionType ?? savedCost?.selectionType ?? null,

            unit: row.Unit ?? row.unit ?? "",

            retailPrice: toNumber(row.RetailPrice ?? row.retailPrice),
          };
        })
        .filter(Boolean);

      if (!allBarcodeItems.length) {
        throw new Error("لم يتم العثور على باركودات بيع صالحة لهذه الكارتة.");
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
          allBarcodeItems.find((item) => item.costBatchId)?.costBatchId ??
          null,
      });

      // تحميل الهوامش المحفوظة.
      const initialMargins = createEmptyBarcodeMargins(allBarcodeItems);

      const savedMargins = getArray(
        marginData.margins ?? marginData.data?.margins,
      );

      savedMargins.forEach((item) => {
        const barcode = cleanText(item.Barcode ?? item.barcode);

        const category = item.SellingCategory ?? item.sellingCategory ?? "";

        if (!barcode || !initialMargins[barcode]) return;

        if (!SELLING_CATEGORIES.includes(category)) return;

        const savedRounding = cleanText(
          item.RoundingType ?? item.roundingType ?? "5",
        ).toUpperCase();

        initialMargins[barcode][category] = {
          marginPercentage: String(
            item.MarginPercentage ?? item.marginPercentage ?? 0,
          ),

          additionalAmount: String(
            item.AdditionalAmount ?? item.additionalAmount ?? 0,
          ),

          roundingType: ["5", "10", "NONE"].includes(savedRounding)
            ? savedRounding
            : "5",
        };
      });

      setMarginsByBarcode(initialMargins);
    } catch (err) {
      console.error("load fish margin data error:", err);

      setError(err.message || "حدث خطأ أثناء تحميل بيانات الكارتة.");

      setCostItems([]);
      setBarcodeItems([]);
      setSelectedCard(null);
      setMarginsByBarcode({});
    } finally {
      setLoadingData(false);
    }
  }, [itemean]);

  // معاينة التعديل الجماعي قبل التنفيذ.
  const loadBulkPreview = async () => {
    setError("");
    setSuccess("");
    setBulkPreview(null);

    const params = new URLSearchParams({
      operation: bulkOperation,
      fishTypeCode: "normal",
    });

    if (bulkOperation === "margin") {
      const fromMargin = Number(bulkFromMargin);
      const toMargin = Number(bulkToMargin);

      if (
        bulkFromMargin === "" ||
        !Number.isFinite(fromMargin) ||
        fromMargin < 0
      ) {
        setError("أدخل هامش الربح القديم بشكل صحيح.");
        return;
      }

      if (bulkToMargin === "" || !Number.isFinite(toMargin) || toMargin < 0) {
        setError("أدخل هامش الربح الجديد بشكل صحيح.");
        return;
      }

      if (fromMargin === toMargin) {
        setError("الهامش القديم والجديد متساويان.");
        return;
      }

      params.set("fromMargin", String(fromMargin));
    } else {
      if (!SELLING_CATEGORIES.includes(bulkCategory)) {
        setError("اختر فئة بيع صحيحة.");
        return;
      }

      if (
        bulkNewAmount === "" ||
        !Number.isFinite(Number(bulkNewAmount)) ||
        Number(bulkNewAmount) < 0
      ) {
        setError("أدخل المبلغ الإضافي الجديد بشكل صحيح.");
        return;
      }

      params.set("category", bulkCategory);
    }

    setBulkPreviewLoading(true);

    try {
      const response = await sendHttpReq(
        `${API_BULK_PREVIEW}?${params.toString()}`,
        "GET",
      );

      const data = getResponseData(response);

      if (data.success === false) {
        throw new Error(data.message || "تعذر تحميل معاينة السجلات.");
      }

      setBulkPreview({
        ...data,
        operation: bulkOperation,
      });

      if (!Array.isArray(data.cards) || data.cards.length === 0) {
        setSuccess("لم يتم العثور على سجلات مطابقة للبيانات المحددة.");
      }
    } catch (err) {
      console.error("bulk margins preview error:", err);

      setError(err.message || "حدث خطأ أثناء معاينة التعديلات الجماعية.");
    } finally {
      setBulkPreviewLoading(false);
    }
  };

  // تنفيذ التعديل الجماعي بعد تأكيد المستخدم.
  const executeBulkUpdate = async () => {
    if (!bulkPreview || bulkPreview.operation !== bulkOperation) {
      setError("اعرض المعاينة أولًا قبل تنفيذ التعديل.");
      return;
    }

    const rowsCount = Number(bulkPreview.rowsCount || 0);

    if (!rowsCount) {
      setError("لا توجد سجلات مطابقة للتعديل.");
      return;
    }

    let body;
    let confirmationMessage;

    if (bulkOperation === "margin") {
      const fromMargin = Number(bulkFromMargin);
      const toMargin = Number(bulkToMargin);

      body = {
        operation: "margin",
        fishTypeCode: "normal",
        fromMargin,
        toMargin,
      };

      confirmationMessage =
        `هل أنت متأكد من تغيير هامش الربح من ${fromMargin}% إلى ${toMargin}%؟\n\n` +
        `سيتم تعديل ${rowsCount} سجل في ${Number(
          bulkPreview.cardsCount || 0,
        )} كارتة.\n\n` +
        "لن يتم تغيير المبلغ الإضافي أو التقريب.";
    } else {
      const newAmount = Number(bulkNewAmount);

      body = {
        operation: "additional",
        fishTypeCode: "normal",
        category: bulkCategory,
        newAmount,
      };

      confirmationMessage =
        `هل أنت متأكد من تغيير المبلغ الإضافي لفئة ${bulkCategory} إلى ${newAmount} جنيه؟\n\n` +
        `سيتم تعديل ${rowsCount} سجل في ${Number(
          bulkPreview.cardsCount || 0,
        )} كارتة.\n\n` +
        "لن يتم تغيير هامش الربح أو التقريب.";
    }

    if (!window.confirm(confirmationMessage)) return;

    setBulkUpdating(true);
    setError("");
    setSuccess("");

    try {
      const response = await sendHttpReq(API_BULK_UPDATE, "POST", body);

      const data = getResponseData(response);

      if (data.success === false) {
        throw new Error(data.message || "تعذر تنفيذ التعديل الجماعي.");
      }

      // تحديث بيانات الكارتة المفتوحة حاليًا على الشاشة.
      if (bulkOperation === "margin") {
        setMarginsByBarcode((previous) => {
          const updated = { ...previous };

          barcodeItems.forEach((item) => {
            updated[item.barcode] = {
              ...previous[item.barcode],
            };

            SELLING_CATEGORIES.forEach((category) => {
              const current = previous[item.barcode]?.[category];

              if (
                current &&
                Number(current.marginPercentage) === Number(bulkFromMargin)
              ) {
                updated[item.barcode][category] = {
                  ...current,
                  marginPercentage: String(bulkToMargin),
                };
              }
            });
          });

          return updated;
        });
      } else {
        setMarginsByBarcode((previous) => {
          const updated = { ...previous };

          barcodeItems.forEach((item) => {
            updated[item.barcode] = {
              ...previous[item.barcode],
            };

            const current = previous[item.barcode]?.[bulkCategory];

            if (current) {
              updated[item.barcode][bulkCategory] = {
                ...current,
                additionalAmount: String(bulkNewAmount),
              };
            }
          });

          return updated;
        });
      }

      const updatedRowsCount = Number(data.updatedRowsCount ?? rowsCount);

      const updatedCardsCount = Number(
        data.updatedCardsCount ?? bulkPreview.cardsCount ?? 0,
      );

      setSuccess(
        `تم تنفيذ التعديل بنجاح. عدد السجلات المعدلة: ${updatedRowsCount}، وعدد الكارتات: ${updatedCardsCount}.`,
      );

      setBulkPreview(null);
    } catch (err) {
      console.error("bulk margins update error:", err);

      setError(err.message || "حدث خطأ أثناء تنفيذ التعديل الجماعي.");
    } finally {
      setBulkUpdating(false);
    }
  };

  // حفظ هوامش الربح.
  const saveMargins = async () => {
    const enteredIteamean = cleanText(itemean);

    if (!enteredIteamean || !barcodeItems.length) {
      setError("اكتب رقم الكارتة وحمّل باركودات البيع أولًا.");
      return;
    }

    const margins = [];

    for (const item of barcodeItems) {
      for (const category of SELLING_CATEGORIES) {
        const values = marginsByBarcode[item.barcode]?.[category] || {};

        const margin = Number(values.marginPercentage);
        const additional = Number(values.additionalAmount);

        if (
          !Number.isFinite(margin) ||
          margin < 0 ||
          !Number.isFinite(additional) ||
          additional < 0
        ) {
          setError(`راجع بيانات فئة ${category} للباركود ${item.barcode}.`);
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
        throw new Error(data.message || "تعذر حفظ هوامش الربح.");
      }

      setSuccess(
        `تم حفظ هوامش الربح بنجاح لعدد ${barcodeItems.length} باركود.`,
      );
    } catch (err) {
      console.error("save fish margins error:", err);

      setError(err.message || "حدث خطأ أثناء حفظ هوامش الربح.");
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
          const values = marginsByBarcode[item.barcode]?.[category] || {};

          return {
            sellingCategory: category,

            marginPercentage: values.marginPercentage ?? "0",

            additionalAmount: values.additionalAmount ?? "0",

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

  const previewCards = Array.isArray(bulkPreview?.cards)
    ? bulkPreview.cards
    : [];

  const previewRowsCount = Number(bulkPreview?.rowsCount || 0);
  const previewCardsCount = Number(bulkPreview?.cardsCount || 0);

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
                تحديد هامش الربح والمبلغ الإضافي لكل فئة بيع حسب تكلفة كل
                باركود.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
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

          {/* التعديلات الجماعية */}
          <section className="rounded-2xl border border-orange-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-slate-800">
                    التعديلات الجماعية لهوامش الربح
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    تعديل سجلات السمك العادي المحفوظة على مستوى جميع الكارتات.
                  </p>
                </div>

                <span className="rounded-xl bg-orange-50 px-4 py-2 text-xs font-bold text-orange-700">
                  تعديل على جميع الكارتات
                </span>
              </div>
            </div>

            {/* اختيار نوع التعديل */}
            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setBulkOperation("margin");
                  setBulkPreview(null);
                  setError("");
                  setSuccess("");
                }}
                disabled={bulkUpdating || bulkPreviewLoading}
                className={`rounded-xl border p-4 text-right transition ${
                  bulkOperation === "margin"
                    ? "border-cyan-500 bg-cyan-50 ring-2 ring-cyan-100"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="font-black text-slate-800">
                  تعديل هامش الربح
                </div>

                <p className="mt-1 text-sm text-slate-500">
                  تغيير نسبة هامش محددة إلى نسبة جديدة.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBulkOperation("additional");
                  setBulkPreview(null);
                  setError("");
                  setSuccess("");
                }}
                disabled={bulkUpdating || bulkPreviewLoading}
                className={`rounded-xl border p-4 text-right transition ${
                  bulkOperation === "additional"
                    ? "border-cyan-500 bg-cyan-50 ring-2 ring-cyan-100"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="font-black text-slate-800">
                  تعديل المبلغ الإضافي
                </div>

                <p className="mt-1 text-sm text-slate-500">
                  تغيير المبلغ الإضافي لكل سجلات فئة بيع محددة.
                </p>
              </button>
            </div>

            {bulkOperation === "margin" ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-4">
                  <h3 className="font-bold text-slate-800">
                    تغيير نسبة هامش الربح
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    سيتم تعديل السجلات التي يساوي هامش ربحها النسبة القديمة فقط.
                  </p>
                </div>

                <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
                  <div>
                    <label className="mb-2 block text-sm font-bold text-slate-700">
                      هامش الربح القديم (%)
                    </label>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      placeholder="مثال: 30"
                      value={bulkFromMargin}
                      onChange={(event) => {
                        setBulkFromMargin(event.target.value);
                        setBulkPreview(null);
                      }}
                      onWheel={preventNumberWheelChange}
                      disabled={bulkUpdating || bulkPreviewLoading}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-bold text-slate-700">
                      هامش الربح الجديد (%)
                    </label>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      placeholder="مثال: 35"
                      value={bulkToMargin}
                      onChange={(event) => {
                        setBulkToMargin(event.target.value);
                        setBulkPreview(null);
                      }}
                      onWheel={preventNumberWheelChange}
                      disabled={bulkUpdating || bulkPreviewLoading}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={loadBulkPreview}
                    disabled={bulkUpdating || bulkPreviewLoading}
                    className={primaryButton}
                  >
                    {bulkPreviewLoading ? "جاري المعاينة..." : "معاينة السجلات"}
                  </button>
                </div>

                <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  التعديل يغيّر هامش الربح فقط، ولا يغيّر المبلغ الإضافي أو نوع
                  التقريب أو فئة البيع.
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-4">
                  <h3 className="font-bold text-slate-800">
                    تغيير المبلغ الإضافي لفئة بيع
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    سيتم تعديل جميع السجلات التابعة للفئة المختارة مهما كانت
                    قيمة المبلغ الإضافي الحالية.
                  </p>
                </div>

                <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
                  <div>
                    <label className="mb-2 block text-sm font-bold text-slate-700">
                      فئة البيع
                    </label>

                    <select
                      className={inputClass}
                      value={bulkCategory}
                      onChange={(event) => {
                        setBulkCategory(event.target.value);
                        setBulkPreview(null);
                      }}
                      disabled={bulkUpdating || bulkPreviewLoading}
                    >
                      {SELLING_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-bold text-slate-700">
                      المبلغ الإضافي الجديد (جنيه)
                    </label>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      placeholder="مثال: 15"
                      value={bulkNewAmount}
                      onChange={(event) => {
                        setBulkNewAmount(event.target.value);
                        setBulkPreview(null);
                      }}
                      onWheel={preventNumberWheelChange}
                      disabled={bulkUpdating || bulkPreviewLoading}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={loadBulkPreview}
                    disabled={bulkUpdating || bulkPreviewLoading}
                    className={primaryButton}
                  >
                    {bulkPreviewLoading ? "جاري المعاينة..." : "معاينة السجلات"}
                  </button>
                </div>

                <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  سيتم تغيير المبلغ الإضافي لكل سجلات الفئة المختارة، حتى لو
                  كانت قيمتها الحالية صفرًا أو أي مبلغ آخر. هامش الربح والتقريب
                  لن يتغيرا.
                </div>
              </div>
            )}

            {/* نتيجة المعاينة */}
            {bulkPreview && bulkPreview.operation === bulkOperation && (
              <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 p-4">
                  <div>
                    <h3 className="font-black text-slate-800">
                      معاينة السجلات المطابقة
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      راجع البيانات قبل تنفيذ التعديل النهائي.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <div className="rounded-lg bg-cyan-50 px-3 py-2 text-sm font-bold text-cyan-700">
                      {previewCardsCount} كارتة
                    </div>

                    <div className="rounded-lg bg-orange-50 px-3 py-2 text-sm font-bold text-orange-700">
                      {previewRowsCount} سجل
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-3">
                  {bulkOperation === "margin" ? (
                    <>
                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">الهامش القديم</p>

                        <p className="mt-1 font-black text-slate-800">
                          {formatNumber(bulkFromMargin)}%
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">الهامش الجديد</p>

                        <p className="mt-1 font-black text-cyan-700">
                          {formatNumber(bulkToMargin)}%
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">نطاق التعديل</p>

                        <p className="mt-1 font-black text-slate-800">
                          جميع الكارتات - السمك العادي
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">فئة البيع</p>

                        <p className="mt-1 font-black text-slate-800">
                          {bulkCategory}
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">
                          المبلغ الإضافي الجديد
                        </p>

                        <p className="mt-1 font-black text-cyan-700">
                          {formatNumber(bulkNewAmount)} جنيه
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">نطاق التعديل</p>

                        <p className="mt-1 font-black text-slate-800">
                          جميع سجلات الفئة المختارة
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {previewRowsCount > 0 && (
                  <div className="max-h-120 space-y-4 overflow-y-auto p-4">
                    {previewCards.map((card, cardIndex) => {
                      const cardMargins = Array.isArray(card.margins)
                        ? card.margins
                        : [];

                      return (
                        <div
                          key={`${card.iteamean ?? card.Iteamean ?? cardIndex}-${cardIndex}`}
                          className="overflow-hidden rounded-xl border border-slate-200"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-3">
                            <div>
                              <p className="font-bold text-slate-800">
                                {card.itemName ??
                                  card.ItemName ??
                                  "صنف بدون اسم"}
                              </p>

                              <p className="mt-1 text-xs text-slate-500">
                                رقم الكارتة:{" "}
                                <span className="font-mono font-bold">
                                  {card.iteamean ?? card.Iteamean ?? "—"}
                                </span>
                              </p>
                            </div>

                            <span className="rounded-lg bg-white px-3 py-1 text-xs font-bold text-slate-600">
                              {cardMargins.length} سجل
                            </span>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full min-w-150 text-right text-xs">
                              <thead className="bg-white text-slate-500">
                                <tr>
                                  <th className="px-3 py-2">الباركود</th>
                                  <th className="px-3 py-2">فئة البيع</th>
                                  <th className="px-3 py-2">هامش الربح</th>
                                  <th className="px-3 py-2">المبلغ الإضافي</th>
                                  <th className="px-3 py-2">التقريب</th>
                                </tr>
                              </thead>

                              <tbody>
                                {cardMargins.map((row, rowIndex) => (
                                  <tr
                                    key={
                                      row.Id ??
                                      row.id ??
                                      `${row.Barcode ?? row.barcode}-${rowIndex}`
                                    }
                                    className="border-t border-slate-100"
                                  >
                                    <td className="px-3 py-2 font-mono font-bold text-slate-700">
                                      {getField(row, "Barcode", "barcode")}
                                    </td>

                                    <td className="px-3 py-2 font-semibold text-slate-700">
                                      {getField(
                                        row,
                                        "SellingCategory",
                                        "sellingCategory",
                                      )}
                                    </td>

                                    <td className="px-3 py-2 font-bold text-slate-700">
                                      {formatNumber(
                                        getField(
                                          row,
                                          "MarginPercentage",
                                          "marginPercentage",
                                        ),
                                      )}
                                      %
                                    </td>

                                    <td className="px-3 py-2 text-slate-700">
                                      {formatNumber(
                                        getField(
                                          row,
                                          "AdditionalAmount",
                                          "additionalAmount",
                                        ),
                                      )}
                                    </td>

                                    <td className="px-3 py-2 text-slate-700">
                                      {getField(
                                        row,
                                        "RoundingType",
                                        "roundingType",
                                      ) || "5"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm text-slate-600">
                    {previewRowsCount > 0
                      ? "التعديل لن يتم إلا بعد الضغط على تأكيد التنفيذ."
                      : "لا توجد سجلات مطابقة للبيانات المدخلة."}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={secondaryButton}
                      onClick={() => setBulkPreview(null)}
                      disabled={bulkUpdating}
                    >
                      إغلاق المعاينة
                    </button>

                    <button
                      type="button"
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={executeBulkUpdate}
                      disabled={
                        bulkUpdating ||
                        bulkPreviewLoading ||
                        previewRowsCount === 0
                      }
                    >
                      {bulkUpdating
                        ? "جاري تنفيذ التعديل..."
                        : "تأكيد تنفيذ التعديل"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* إدخال رقم الكارتة */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-5">
              <h2 className="text-lg font-bold text-slate-800">
                البحث برقم الكارتة
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                أدخل رقم الكارتة لعرض جميع الباركودات المفتوحة للبيع المرتبطة
                بها.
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
                  disabled={loadingData || saving}
                />

                {selectedCard?.itemName && selectedCard.itemName !== "—" && (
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
                {loadingData ? "جاري تحميل البيانات..." : "عرض البيانات"}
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
                      أول خانة لهامش الربح تعمم النسبة على جميع الباركودات وفئات
                      البيع، ويمكن تعديل أي خانة بعدها بشكل مستقل.
                    </p>
                  </div>

                  <div className="rounded-xl bg-cyan-50 px-4 py-2 text-sm font-bold text-cyan-700">
                    {barcodeItems.length} باركود
                  </div>
                </div>

                <div className="mb-4 rounded-xl border border-cyan-100 bg-cyan-50/60 px-4 py-3 text-sm text-cyan-800">
                  يتم ربط باركود الجزل بباركود السمكة الكاملة المسجل في مجموعات
                  الربط. التكلفة القديمة تظهر قبل التكلفة المعتمدة، وسعر البيع
                  القديم مأخوذ من Retail، ويتم حساب سعر البيع الجديد على أساس
                  التكلفة المعتمدة. التعميم يطبق على هامش الربح فقط، ولا يؤثر
                  على المبلغ الإضافي أو التقريب.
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
                        <th className="px-4 py-3 text-center">
                          التكلفة القديمة
                        </th>
                        <th className="px-4 py-3 text-center">
                          سعر التكلفة المعتمد
                        </th>
                        <th className="px-4 py-3 text-center">
                          سعر البيع القديم
                        </th>
                        <th className="px-4 py-3 text-center">
                          هامش الربح (%)
                        </th>
                        <th className="px-4 py-3 text-center">
                          المبلغ الإضافي (جنيه)
                        </th>
                        <th className="px-4 py-3 text-center">التقريب</th>
                        <th className="px-4 py-3 text-center">
                          سعر البيع الجديد
                        </th>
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
                                onWheel={preventNumberWheelChange}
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
                                onWheel={preventNumberWheelChange}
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
                    {saving ? "جاري الحفظ..." : "حفظ هوامش الربح"}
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
