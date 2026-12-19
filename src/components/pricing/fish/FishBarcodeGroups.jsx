
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../../components/header";
import { sendHttpReq } from "../../../lib/httpHandler";

const API_GROUPS = "fish-barcode-groups";

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-slate-800 outline-none transition focus:border-cyan-500 focus:ring-4 focus:ring-cyan-50";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

const dangerButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-bold text-red-600 transition hover:bg-red-50";

const unwrapResponse = (response) => {
  let data = response;

  for (let index = 0; index < 4; index += 1) {
    if (!data || typeof data !== "object") break;

    if (data.success !== undefined) return data;

    if (data.data !== undefined) {
      data = data.data;
      continue;
    }

    if (data.body !== undefined) {
      data = data.body;
      continue;
    }

    break;
  }

  return data ?? {};
};

const getArray = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.recordset)) return value.recordset;
  if (Array.isArray(value?.data)) return value.data;
  return [];
};

const cleanText = (value) => String(value ?? "").trim();

const getBarcode = (item) =>
  cleanText(item?.Barcode ?? item?.barcode);

const getBarcodeName = (item) =>
  cleanText(
    item?.ProductName ??
      item?.productName ??
      item?.Name ??
      item?.name,
  );

const getFlavour = (item) =>
  cleanText(
    item?.Flavour ??
      item?.flavour ??
      item?.Flavor ??
      item?.flavor,
  );

const formatPrice = (value) => {
  if (value === null || value === undefined || value === "") return "—";

  const number = Number(value);

  if (!Number.isFinite(number)) return "—";

  return number.toLocaleString("en-EG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  });
};

const createEmptyGroup = () => ({
  localId: `${Date.now()}-${Math.random()}`,
  fullBarcode: "",
  filletBarcodes: [],
});

export default function FishBarcodeGroups() {
  const navigate = useNavigate();

  const [itemean, setIteamean] = useState("");
  const [barcodes, setBarcodes] = useState([]);
  const [groups, setGroups] = useState([]);

  const [loading, setLoading] = useState(false);
  const [savingGroups, setSavingGroups] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [groupsDirty, setGroupsDirty] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const usedFullBarcodes = useMemo(
    () =>
      new Set(
        groups
          .map((group) => cleanText(group.fullBarcode))
          .filter(Boolean),
      ),
    [groups],
  );

  const usedFilletBarcodes = useMemo(
    () =>
      new Set(
        groups.flatMap((group) =>
          group.filletBarcodes.map(cleanText),
        ),
      ),
    [groups],
  );

  const totalFilletBarcodes = useMemo(
    () =>
      groups.reduce(
        (total, group) => total + group.filletBarcodes.length,
        0,
      ),
    [groups],
  );

  const totalFullBarcodes = usedFullBarcodes.size;

  const getRequestError = (data, fallback) =>
    data?.message || data?.error || fallback;

  /* ---------------------------------------------------------------------- */
  /* Load card barcodes and saved groups                                    */
  /* ---------------------------------------------------------------------- */

  const loadCardData = async () => {
    const card = cleanText(itemean);

    setError("");
    setSuccess("");

    if (!/^\d{1,13}$/.test(card)) {
      setError("أدخل رقم كارتة صحيحًا لا يزيد عن 13 رقمًا.");
      return;
    }

    setLoading(true);
    setLoaded(false);
    setBarcodes([]);
    setGroups([]);
    setGroupsDirty(false);

    try {
      const [selectionResponse, groupsResponse] = await Promise.all([
        sendHttpReq(
          `${API_GROUPS}/${encodeURIComponent(card)}/selection`,
          "GET",
        ),
        sendHttpReq(
          `${API_GROUPS}/${encodeURIComponent(card)}`,
          "GET",
        ),
      ]);

      const selectionData = unwrapResponse(selectionResponse);
      const savedData = unwrapResponse(groupsResponse);

      if (selectionData?.success === false) {
        throw new Error(
          getRequestError(
            selectionData,
            "تعذر تحميل باركودات الكارتة.",
          ),
        );
      }

      if (savedData?.success === false) {
        throw new Error(
          getRequestError(
            savedData,
            "تعذر تحميل روابط الكامل والجزل.",
          ),
        );
      }

      const barcodeRows = getArray(selectionData?.barcodes);
      const savedGroups = getArray(savedData?.groups);

      if (!barcodeRows.length) {
        throw new Error(
          "لا توجد باركودات مفتوحة للبيع لهذه الكارتة.",
        );
      }

      const availableBarcodeSet = new Set(
        barcodeRows.map(getBarcode).filter(Boolean),
      );

      const formattedGroups = savedGroups
        .map((group) => ({
          localId: `saved-${group.id}`,
          fullBarcode: cleanText(group.fullBarcode),
          filletBarcodes: getArray(group.filletBarcodes)
            .map(cleanText)
            .filter((barcode) => availableBarcodeSet.has(barcode)),
        }))
        .filter(
          (group) =>
            group.fullBarcode &&
            availableBarcodeSet.has(group.fullBarcode),
        );

      setIteamean(card);
      setBarcodes(barcodeRows);
      setGroups(formattedGroups);
      setLoaded(true);
    } catch (err) {
      console.error("Load fish barcode groups error:", err);
      setError(err.message || "حدث خطأ أثناء تحميل البيانات.");
    } finally {
      setLoading(false);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Add / remove groups                                                    */
  /* ---------------------------------------------------------------------- */

  const addGroup = () => {
    setError("");
    setSuccess("");
    setGroupsDirty(true);

    setGroups((current) => [
      ...current,
      createEmptyGroup(),
    ]);
  };

  const removeGroup = (localId) => {
    setError("");
    setSuccess("");
    setGroupsDirty(true);

    setGroups((current) =>
      current.filter((group) => group.localId !== localId),
    );
  };

  const updateFullBarcode = (localId, fullBarcode) => {
    setError("");
    setSuccess("");
    setGroupsDirty(true);

    setGroups((current) =>
      current.map((group) => {
        if (group.localId !== localId) return group;

        return {
          ...group,
          fullBarcode,
          filletBarcodes: group.filletBarcodes.filter(
            (barcode) => barcode !== fullBarcode,
          ),
        };
      }),
    );
  };

  const toggleFilletBarcode = (localId, barcode, checked) => {
    setError("");
    setSuccess("");
    setGroupsDirty(true);

    setGroups((current) =>
      current.map((group) => {
        if (group.localId !== localId) return group;

        const selected = new Set(group.filletBarcodes);

        if (checked) {
          selected.add(barcode);
        } else {
          selected.delete(barcode);
        }

        return {
          ...group,
          filletBarcodes: Array.from(selected),
        };
      }),
    );
  };

  /* ---------------------------------------------------------------------- */
  /* Save mappings                                                          */
  /* ---------------------------------------------------------------------- */

  const loadSavedGroups = async () => {
    const card = cleanText(itemean);

    const response = await sendHttpReq(
      `${API_GROUPS}/${encodeURIComponent(card)}`,
      "GET",
    );

    const data = unwrapResponse(response);

    if (data?.success === false) {
      throw new Error(
        data.message || "تم الحفظ ولكن تعذر تحديث بيانات الربط.",
      );
    }

    const availableBarcodeSet = new Set(
      barcodes.map(getBarcode),
    );

    const savedGroups = getArray(data?.groups);

    setGroups(
      savedGroups
        .map((group) => ({
          localId: `saved-${group.id}`,
          fullBarcode: cleanText(group.fullBarcode),
          filletBarcodes: getArray(group.filletBarcodes)
            .map(cleanText)
            .filter((barcode) => availableBarcodeSet.has(barcode)),
        }))
        .filter(
          (group) =>
            group.fullBarcode &&
            availableBarcodeSet.has(group.fullBarcode),
        ),
    );
  };

  const saveGroups = async () => {
    setError("");
    setSuccess("");

    if (!loaded || !itemean.trim()) {
      setError("اعرض بيانات الكارتة أولاً.");
      return;
    }

    const validGroups = groups.filter(
      (group) =>
        cleanText(group.fullBarcode) &&
        group.filletBarcodes.length > 0,
    );

    const usedFull = new Set();
    const usedFillet = new Set();

    for (const group of validGroups) {
      const fullBarcode = cleanText(group.fullBarcode);

      if (usedFull.has(fullBarcode)) {
        setError("لا يمكن تكرار باركود الكامل في أكثر من مجموعة.");
        return;
      }

      usedFull.add(fullBarcode);

      for (const barcode of group.filletBarcodes) {
        if (usedFillet.has(barcode)) {
          setError(
            `باركود الجزل ${barcode} مرتبط بأكثر من باركود كامل.`,
          );
          return;
        }

        usedFillet.add(barcode);
      }
    }

    for (const fullBarcode of usedFull) {
      if (usedFillet.has(fullBarcode)) {
        setError(
          `الباركود ${fullBarcode} لا يمكن أن يكون كاملاً وجزلاً في نفس الوقت.`,
        );
        return;
      }
    }

    const payload = {
      groups: validGroups.map((group) => ({
        fullBarcode: cleanText(group.fullBarcode),
        filletBarcodes: group.filletBarcodes,
      })),
    };

    try {
      setSavingGroups(true);

      const response = await sendHttpReq(
        `${API_GROUPS}/${encodeURIComponent(itemean.trim())}`,
        "POST",
        payload,
      );

      const data = unwrapResponse(response);

      if (data?.success === false) {
        throw new Error(
          getRequestError(data, "تعذر حفظ روابط الباركودات."),
        );
      }

      await loadSavedGroups();
      setGroupsDirty(false);

      setSuccess(
        data?.message || "تم حفظ روابط السمك الكامل والجزل بنجاح.",
      );
    } catch (err) {
      console.error("Save fish barcode groups error:", err);
      setError(err.message || "حدث خطأ أثناء حفظ البيانات.");
    } finally {
      setSavingGroups(false);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Render                                                                 */
  /* ---------------------------------------------------------------------- */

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
          {/* Page heading */}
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
                  ربط السمك الكامل والجزل
                </h1>

                <p className="mt-1 text-sm text-slate-500">
                  تصنيف الباركودات وربط باركودات الجزل بالسمك الكامل.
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

          {/* Messages */}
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

          {success && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
              {success}
            </div>
          )}

          {/* Card selection */}
          <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5 sm:p-6">
              <p className="mb-1 text-xs font-bold text-cyan-700">
                بيانات البحث
              </p>

              <h2 className="text-lg font-extrabold text-slate-800 sm:text-xl">
                تحديد الكارتة وعرض الباركودات
              </h2>

              <p className="mt-1 text-sm leading-6 text-slate-500">
                أدخل رقم الكارتة لعرض الباركودات المفتوحة للبيع من
                قاعدة Retail.
              </p>
            </div>

            <div className="grid gap-4 p-5 sm:grid-cols-[1fr_auto_auto] sm:p-6">
              <input
                value={itemean}
                onChange={(event) => {
                  setIteamean(event.target.value);
                  setLoaded(false);
                  setBarcodes([]);
                  setGroups([]);
                  setGroupsDirty(false);
                  setError("");
                  setSuccess("");
                }}
                inputMode="numeric"
                maxLength={13}
                placeholder="رقم الكارتة"
                className={inputClass}
              />

              <button
                type="button"
                onClick={loadCardData}
                disabled={loading || !itemean.trim()}
                className={primaryButton}
              >
                {loading ? "جاري التحميل..." : "عرض الباركودات"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIteamean("");
                  setBarcodes([]);
                  setGroups([]);
                  setLoaded(false);
                  setGroupsDirty(false);
                  setError("");
                  setSuccess("");
                }}
                disabled={loading || savingGroups}
                className={secondaryButton}
              >
                مسح
              </button>
            </div>
          </section>

          {loaded && (
            <>
              {/* Summary */}
              <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-sm font-semibold text-slate-500">
                    رقم الكارتة
                  </p>
                  <p className="mt-2 text-xl font-extrabold text-slate-800">
                    {itemean}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-sm font-semibold text-slate-500">
                    الباركودات المفتوحة للبيع
                  </p>
                  <p className="mt-2 text-2xl font-extrabold text-cyan-700">
                    {barcodes.length}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-sm font-semibold text-slate-500">
                    باركودات السمك الكامل
                  </p>
                  <p className="mt-2 text-2xl font-extrabold text-cyan-700">
                    {totalFullBarcodes}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-sm font-semibold text-slate-500">
                    باركودات الجزل المرتبطة
                  </p>
                  <p className="mt-2 text-2xl font-extrabold text-emerald-700">
                    {totalFilletBarcodes}
                  </p>
                </div>
              </section>

              {/* Available barcodes */}
              <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 p-5">
                  <h2 className="text-lg font-bold text-slate-800">
                    باركودات الكارتة المفتوحة للبيع
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    مصدر البيانات: Retail.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-200 text-right text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-4 py-3 font-bold">#</th>
                        <th className="px-4 py-3 font-bold">الباركود</th>
                        <th className="px-4 py-3 font-bold">Flavour</th>
                        <th className="px-4 py-3 font-bold">الوحدة</th>
                        <th className="px-4 py-3 font-bold">سعر التكلفة</th>
                        <th className="px-4 py-3 font-bold">سعر البيع</th>
                        <th className="px-4 py-3 font-bold">نوع الربط</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {barcodes.map((item, index) => {
                        const barcode = getBarcode(item);
                        const isFull = usedFullBarcodes.has(barcode);
                        const isFillet = usedFilletBarcodes.has(barcode);

                        return (
                          <tr key={barcode} className="hover:bg-slate-50">
                            <td className="px-4 py-3 text-slate-500">
                              {index + 1}
                            </td>

                            <td
                              className="px-4 py-3 font-bold text-slate-800"
                              dir="ltr"
                            >
                              {barcode}
                            </td>

                            <td className="px-4 py-3 font-semibold text-cyan-700">
                              {getFlavour(item) || "—"}
                            </td>

                            <td className="px-4 py-3 text-slate-600">
                              {item.Unit ?? item.unit ?? "—"}
                            </td>

                            <td className="px-4 py-3 text-slate-600">
                              {formatPrice(
                                item.CostPrice ?? item.costPrice,
                              )}
                            </td>

                            <td className="px-4 py-3 text-slate-600">
                              {formatPrice(
                                item.RetailPrice ?? item.retailPrice,
                              )}
                            </td>

                            <td className="px-4 py-3">
                              {isFull && (
                                <span className="rounded-lg bg-cyan-50 px-2.5 py-1 font-bold text-cyan-700">
                                  كامل
                                </span>
                              )}

                              {isFillet && (
                                <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
                                  جزل
                                </span>
                              )}

                              {!isFull && !isFillet && (
                                <span className="text-slate-400">
                                  غير مرتبط
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Mapping groups */}
              <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-slate-800">
                      ربط الكامل بالجزل
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      يمكن ربط باركود كامل بأكثر من باركود جزل،
                      لكن باركود الجزل الواحد يتبع كاملاً واحداً فقط.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={addGroup}
                    className={primaryButton}
                  >
                    <span className="text-lg">+</span>
                    إضافة باركود كامل
                  </button>
                </div>

                <div className="space-y-4 p-5">
                  {!groups.length && (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
                      <p className="font-bold text-slate-600">
                        لا توجد مجموعات ربط حتى الآن.
                      </p>

                      <p className="mt-2 text-sm text-slate-400">
                        اضغط على إضافة باركود كامل لبدء الربط.
                      </p>
                    </div>
                  )}

                  {groups.map((group, index) => {
                    const otherFullBarcodes = new Set(
                      groups
                        .filter(
                          (item) => item.localId !== group.localId,
                        )
                        .map((item) => item.fullBarcode)
                        .filter(Boolean),
                    );

                    const otherFilletBarcodes = new Set(
                      groups
                        .filter(
                          (item) => item.localId !== group.localId,
                        )
                        .flatMap((item) => item.filletBarcodes),
                    );

                    const fullBarcode = group.fullBarcode;

                    const availableFilletBarcodes = barcodes.filter(
                      (item) => {
                        const barcode = getBarcode(item);

                        if (!barcode) return false;
                        if (barcode === fullBarcode) return false;
                        if (otherFullBarcodes.has(barcode)) return false;
                        if (otherFilletBarcodes.has(barcode)) return false;

                        return true;
                      },
                    );

                    return (
                      <div
                        key={group.localId}
                        className="overflow-hidden rounded-2xl border border-slate-200"
                      >
                        <div className="flex items-center justify-between gap-3 bg-slate-50 px-4 py-3">
                          <div className="font-bold text-slate-700">
                            مجموعة {index + 1}
                          </div>

                          <button
                            type="button"
                            onClick={() => removeGroup(group.localId)}
                            className={dangerButton}
                          >
                            حذف المجموعة
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-5 p-4 lg:grid-cols-2">
                          <div>
                            <label className="mb-2 block text-sm font-bold text-slate-700">
                              باركود السمك الكامل
                            </label>

                            <select
                              value={group.fullBarcode}
                              onChange={(event) =>
                                updateFullBarcode(
                                  group.localId,
                                  event.target.value,
                                )
                              }
                              className={inputClass}
                            >
                              <option value="">
                                اختر باركود الكامل
                              </option>

                              {barcodes
                                .filter((item) => {
                                  const barcode = getBarcode(item);

                                  return (
                                    barcode &&
                                    !otherFullBarcodes.has(barcode) &&
                                    !otherFilletBarcodes.has(barcode)
                                  );
                                })
                                .map((item) => {
                                  const barcode = getBarcode(item);
                                  const flavour = getFlavour(item);

                                  return (
                                    <option
                                      key={barcode}
                                      value={barcode}
                                    >
                                      {barcode}
                                      {flavour ? ` - ${flavour}` : ""}
                                      {getBarcodeName(item)
                                        ? ` - ${getBarcodeName(item)}`
                                        : ""}
                                    </option>
                                  );
                                })}
                            </select>

                            {fullBarcode && (
                              <div className="mt-3 rounded-xl bg-cyan-50 p-3 text-sm text-cyan-800">
                                <span className="font-bold">
                                  الكامل المختار:
                                </span>{" "}
                                {fullBarcode}

                                {(() => {
                                  const selectedItem = barcodes.find(
                                    (item) =>
                                      getBarcode(item) === fullBarcode,
                                  );

                                  const flavour = getFlavour(selectedItem);

                                  return flavour ? (
                                    <span className="mr-2 font-bold">
                                      — {flavour}
                                    </span>
                                  ) : null;
                                })()}
                              </div>
                            )}
                          </div>

                          <div>
                            <label className="mb-2 block text-sm font-bold text-slate-700">
                              باركودات السمك الجزل
                            </label>

                            {!fullBarcode ? (
                              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
                                اختر باركود الكامل أولاً.
                              </div>
                            ) : (
                              <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
                                {availableFilletBarcodes.length === 0 &&
                                  group.filletBarcodes.length === 0 && (
                                    <p className="py-3 text-center text-sm text-slate-400">
                                      لا توجد باركودات أخرى متاحة للاختيار.
                                    </p>
                                  )}

                                {barcodes
                                  .filter((item) => {
                                    const barcode = getBarcode(item);

                                    return (
                                      barcode &&
                                      (group.filletBarcodes.includes(
                                        barcode,
                                      ) ||
                                        availableFilletBarcodes.some(
                                          (available) =>
                                            getBarcode(available) ===
                                            barcode,
                                        ))
                                    );
                                  })
                                  .map((item) => {
                                    const barcode = getBarcode(item);
                                    const checked =
                                      group.filletBarcodes.includes(
                                        barcode,
                                      );

                                    return (
                                      <label
                                        key={barcode}
                                        className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition hover:bg-slate-50"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={(event) =>
                                            toggleFilletBarcode(
                                              group.localId,
                                              barcode,
                                              event.target.checked,
                                            )
                                          }
                                          className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                                        />

                                        <span
                                          className="font-semibold text-slate-700"
                                          dir="ltr"
                                        >
                                          {barcode}
                                        </span>

                                        {getFlavour(item) && (
                                          <span className="text-xs font-semibold text-cyan-700">
                                            {getFlavour(item)}
                                          </span>
                                        )}

                                        {getBarcodeName(item) && (
                                          <span className="text-xs text-slate-400">
                                            {getBarcodeName(item)}
                                          </span>
                                        )}
                                      </label>
                                    );
                                  })}
                              </div>
                            )}

                            {fullBarcode && (
                              <p className="mt-2 text-xs text-slate-500">
                                عدد باركودات الجزل المختارة:{" "}
                                <span className="font-bold text-emerald-700">
                                  {group.filletBarcodes.length}
                                </span>
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm text-slate-500">
                      سيتم حفظ جميع مجموعات الربط الحالية للكارتة.
                      المجموعات الفارغة لن يتم حفظها.
                    </p>

                    {groupsDirty && (
                      <p className="mt-1 text-xs font-bold text-amber-700">
                        يوجد تعديل غير محفوظ في روابط الباركودات.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={saveGroups}
                    disabled={savingGroups || loading}
                    className={primaryButton}
                  >
                    {savingGroups
                      ? "جاري حفظ الربط..."
                      : "حفظ روابط الكامل والجزل"}
                  </button>
                </div>
              </section>
            </>
          )}

          <div className="mt-8 border-t border-slate-200 py-5 text-center text-xs text-slate-400">
            بيانات الباركودات من قاعدة Retail، وروابط الكامل والجزل
            من جداول الربط.
          </div>
        </div>
      </main>
    </>
  );
}
