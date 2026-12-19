import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../../components/header";
import { sendHttpReq } from "../../../lib/httpHandler";

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-slate-800 outline-none transition focus:border-cyan-500 focus:ring-4 focus:ring-cyan-50";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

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

const formatPrice = (value) =>
  value === null || value === undefined || value === ""
    ? "—"
    : Number(value).toLocaleString("en-EG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 3,
      });

const formatDateTime = (value) => {
  if (!value) return "بدون تاريخ حركة";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString("ar-EG");
};

const FishInitialCost = () => {
  const navigate = useNavigate();

  const [itemean, setIteamean] = useState("");
  const [costCount, setCostCount] = useState("0");
  const [costInputs, setCostInputs] = useState(["", "", ""]);
  const [costNotes, setCostNotes] = useState(["", "", ""]);

  const [result, setResult] = useState(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showAvailable, setShowAvailable] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyRows, setHistoryRows] = useState([]);

  const normalizedCount = useMemo(() => {
    const count = Number(costCount);

    return Number.isInteger(count) && count >= 1 && count <= 100
      ? count
      : 0;
  }, [costCount]);

  // نوع السمك القادم من الباك إند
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
        Array.from(
          { length: count },
          (_, index) => previous[index] ?? "",
        ),
      );
      setCostNotes((previous) =>
        Array.from(
          { length: count },
          (_, index) => previous[index] ?? "",
        ),
      );
    }

    setResult(null);
    setHistoryRows([]);
    setHistoryOpen(false);
    setSuccess("");
  };

  const updateCost = (index, value) => {
    setCostInputs((previous) =>
      previous.map((cost, costIndex) =>
        costIndex === index ? value : cost,
      ),
    );

    setResult(null);
    setHistoryRows([]);
    setHistoryOpen(false);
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
  /* Search and select barcodes                                             */
  /* ---------------------------------------------------------------------- */

  const searchAndSelect = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");
    setResult(null);
    setHistoryRows([]);
    setHistoryOpen(false);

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
      costs.some(
        (value) => !Number.isFinite(value) || value < 0,
      )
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
        throw new Error(
          data?.message || "تعذر البحث عن الصنف.",
        );
      }

      if (!data?.costSelection) {
        throw new Error(
          "استجابة اختيار الباركودات غير مكتملة من الخادم.",
        );
      }

      // الباك إند هو المسؤول عن تحديد النوع:
      // whole عند وجود ربط للسمك الكامل، وإلا normal.
      const resolvedType =
        data.fishTypeCode === "whole" ? "whole" : "normal";

      setIteamean(cleanIteamean);

      setResult({
        ...data,
        fishTypeCode: resolvedType,
      });

      setShowAvailable(false);
    } catch (requestError) {
      console.error("fish initial cost selection:", requestError);

      setError(
        requestError.message ||
          "حدث خطأ أثناء اختيار الباركودات.",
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

      // ربط ملاحظة كل تكلفة بالباركود الذي تم اختياره لها.
      // المطابقة باستخدام RequestedCost تحافظ على ترتيب الملاحظات
      // حتى لو كانت هناك تكاليف لم يتم تخصيص باركود لها.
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
          Note: costNotes[noteIndex] || "",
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
        throw new Error(
          data?.message || "تعذر حفظ التكاليف.",
        );
      }

      setSuccess(
        `${data.message || "تم الحفظ بنجاح."} رقم العملية: ${
          data.batchId
        } — عدد التفاصيل: ${data.savedCount}`,
      );

      // تحديث السجل بعد الحفظ
      setHistoryRows([]);
      setHistoryOpen(false);
    } catch (requestError) {
      console.error("save fish cost batch:", requestError);

      setError(
        requestError.message || "حدث خطأ أثناء حفظ التكاليف.",
      );
    } finally {
      setSaving(false);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Load history                                                           */
  /* ---------------------------------------------------------------------- */

  const toggleHistory = async () => {
    if (historyOpen) {
      setHistoryOpen(false);
      return;
    }

    const cleanIteamean = String(
      result?.item?.itemean || itemean,
    ).trim();

    if (!/^\d{1,13}$/.test(cleanIteamean)) {
      setError(
        "أدخل رقم الكارتة وابحث عن الصنف أولًا لعرض السجل.",
      );
      return;
    }

    // نستخدم نفس النوع الذي حدده الباك إند عند البحث.
    const currentFishTypeCode =
      result?.fishTypeCode || "normal";

    try {
      setError("");
      setHistoryLoading(true);

      const response = await sendHttpReq(
        `fish-pricing/cost-batches/${encodeURIComponent(
          cleanIteamean,
        )}?fishTypeCode=${encodeURIComponent(
          currentFishTypeCode,
        )}`,
        "GET",
      );

      const data = unwrapResponse(response);

      if (!data?.success) {
        throw new Error(
          data?.message || "تعذر تحميل سجل التكاليف.",
        );
      }

      setHistoryRows(data.history || []);
      setHistoryOpen(true);
    } catch (requestError) {
      console.error("load fish cost history:", requestError);

      setError(
        requestError.message ||
          "حدث خطأ أثناء تحميل سجل التكاليف.",
      );
    } finally {
      setHistoryLoading(false);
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
        <div className="mx-auto max-w-7xl">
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

            <button
              type="button"
              onClick={() => navigate("/pricing/fish")}
              className={secondaryButton}
            >
              ← العودة لنظام الأسماك
            </button>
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
                <label className="block">
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    رقم الكارتة
                  </span>

                  <input
                    value={itemean}
                    onChange={(event) => {
                      setIteamean(event.target.value);
                      setResult(null);
                      setHistoryRows([]);
                      setHistoryOpen(false);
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
                    <table className="min-w-212.5 w-full text-right text-sm">
                      <thead className="bg-slate-50 text-xs font-extrabold text-slate-600">
                        <tr>
                          <th className="px-4 py-3">#</th>
                          <th className="px-4 py-3">
                            التكلفة المطلوبة
                          </th>
                          <th className="px-4 py-3">
                            الباركود المختار
                          </th>
                          <th className="px-4 py-3">
                            التكلفة الحالية
                          </th>
                          <th className="px-4 py-3">
                            آخر تاريخ حركة
                          </th>
                          <th className="px-4 py-3">
                            طريقة الاختيار
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {selectedRows.map((row, index) => (
                          <tr
                            key={`${row.Barcode}-${index}`}
                            className="hover:bg-slate-50"
                          >
                            <td className="px-4 py-3 font-bold text-slate-500">
                              {index + 1}
                            </td>

                            <td className="px-4 py-3 font-extrabold text-slate-800">
                              {formatPrice(row.RequestedCost)}
                            </td>

                            <td
                              className="px-4 py-3 font-mono font-bold text-slate-900"
                              dir="ltr"
                            >
                              {row.Barcode}
                            </td>

                            <td className="px-4 py-3 font-bold text-slate-800">
                              {formatPrice(row.CostPrice)}
                            </td>

                            <td className="px-4 py-3 text-slate-600">
                              {formatDateTime(
                                row.LastTransactionDate,
                              )}
                            </td>

                            <td className="px-4 py-3">
                              {row.SelectionType === "EXACT" ? (
                                <span className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700">
                                  مطابقة مباشرة
                                </span>
                              ) : (
                                <span className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800">
                                  بديل لأقدم متبقٍ
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}

                        {missingRows.map((row) => (
                          <tr
                            key={`missing-${row.index}`}
                            className="bg-red-50"
                          >
                            <td className="px-4 py-3 font-bold text-red-700">
                              {row.index}
                            </td>

                            <td className="px-4 py-3 font-extrabold text-red-700">
                              {formatPrice(row.cost)}
                            </td>

                            <td
                              colSpan={4}
                              className="px-4 py-3 font-bold text-red-700"
                            >
                              لا يوجد باركود متبقٍ يمكن تخصيصه
                              لهذه التكلفة.
                            </td>
                          </tr>
                        ))}

                        {!selectedRows.length &&
                          !missingRows.length && (
                            <tr>
                              <td
                                colSpan={6}
                                className="px-4 py-10 text-center text-slate-500"
                              >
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
                      {saving
                        ? "جاري الحفظ..."
                        : "حفظ تكاليف السمك"}
                    </button>
                  </div>
                </div>
              </section>

              {/* Available barcodes */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <button
                  type="button"
                  onClick={() =>
                    setShowAvailable((value) => !value)
                  }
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
                          <th className="px-4 py-3">
                            تاريخ آخر حركة
                          </th>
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

          {/* Cost history */}
          <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={toggleHistory}
              disabled={historyLoading}
              className="flex w-full items-center justify-between gap-3 p-5 text-right disabled:opacity-60 sm:p-6"
            >
              <span>
                <span className="block text-base font-extrabold text-slate-800">
                  سجل تكاليف {fishTypeLabel}
                </span>

                <span className="mt-1 block text-xs text-slate-500">
                  عرض عمليات الحفظ السابقة للبطاقة الحالية:{" "}
                  {result?.item?.itemean ||
                    itemean ||
                    "لم يتم تحديد كارتة"}
                </span>
              </span>

              <span className="rounded-lg bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-700">
                {historyLoading
                  ? "جاري التحميل..."
                  : historyOpen
                    ? "إخفاء السجل"
                    : "عرض السجل"}
              </span>
            </button>

            {historyOpen && (
              <div className="overflow-x-auto border-t border-slate-100 p-4 sm:p-6">
                {historyRows.length ? (
                  <table className="min-w-262.5 w-full text-right text-sm">
                    <thead className="bg-slate-50 text-xs font-extrabold text-slate-600">
                      <tr>
                        <th className="px-3 py-3">رقم العملية</th>
                        <th className="px-3 py-3">تاريخ الحفظ</th>
                        <th className="px-3 py-3">كود المستخدم</th>
                        <th className="px-3 py-3">رقم التكلفة</th>
                        <th className="px-3 py-3">الباركود</th>
                        <th className="px-3 py-3">التكلفة القديمة</th>
                        <th className="px-3 py-3">التكلفة الجديدة</th>
                        <th className="px-3 py-3">طريقة الاختيار</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {historyRows.map((row) => (
                        <tr
                          key={row.ItemId}
                          className="hover:bg-slate-50"
                        >
                          <td className="px-3 py-3 font-bold">
                            {row.BatchId}
                          </td>

                          <td className="px-3 py-3 text-slate-600">
                            {formatDateTime(row.BatchCreatedAt)}
                          </td>

                          <td className="px-3 py-3 font-semibold">
                            {row.EnteredByCode || "—"}
                          </td>

                          <td className="px-3 py-3">
                            {row.CostNumber}
                          </td>

                          <td
                            className="px-3 py-3 font-mono font-bold"
                            dir="ltr"
                          >
                            {row.Barcode}
                          </td>

                          <td className="px-3 py-3">
                            {formatPrice(row.OldCostPrice)}
                          </td>

                          <td className="px-3 py-3 font-bold text-cyan-700">
                            {formatPrice(row.NewCostPrice)}
                          </td>

                          <td className="px-3 py-3">
                            {row.SelectionType === "EXACT"
                              ? "مطابقة مباشرة"
                              : row.SelectionType === "FALLBACK"
                                ? "بديل"
                                : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="py-8 text-center text-sm font-semibold text-slate-500">
                    لا يوجد سجل تكاليف محفوظ لهذه الكارتة حتى الآن.
                  </p>
                )}
              </div>
            )}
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