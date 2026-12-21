import { useEffect, useMemo, useState } from "react";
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
  if (Array.isArray(value?.groups)) return value.groups;
  return [];
};

const cleanText = (value) => String(value ?? "").trim();

const getBarcode = (item) => {
  if (typeof item === "string" || typeof item === "number") {
    return cleanText(item);
  }

  return cleanText(item?.Barcode ?? item?.barcode);
};

const getBarcodeName = (item) =>
  cleanText(
    item?.ProductName ??
      item?.productName ??
      item?.ItemName ??
      item?.itemName ??
      item?.Name ??
      item?.name ??
      item?.fullProductName ??
      item?.filletProductName,
  );

const getFlavour = (item) =>
  cleanText(item?.Flavour ?? item?.flavour ?? item?.Flavor ?? item?.flavor);

const getCostPrice = (item) =>
  item?.CostPrice ??
  item?.costPrice ??
  item?.fullCostPrice ??
  item?.filletCostPrice;

const getRetailPrice = (item) =>
  item?.RetailPrice ??
  item?.retailPrice ??
  item?.fullRetailPrice ??
  item?.filletRetailPrice;

const formatPrice = (value) => {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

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

const formatGroups = (rows) =>
  rows
    .map((group, index) => {
      const fullItem =
        group.fullItem ??
        group.fullProduct ??
        group.FullItem ??
        group.FullProduct ??
        group.fullBarcodeItem ??
        null;

      const rawFullBarcode =
        group.fullBarcode ??
        group.FullBarcode ??
        group.full_barcode ??
        fullItem;

      const rawFillets =
        group.filletBarcodes ??
        group.FilletBarcodes ??
        group.fillets ??
        group.Fillets ??
        [];

      const filletItems = getArray(rawFillets).map((item) => {
        if (typeof item === "string" || typeof item === "number") {
          return {
            barcode: cleanText(item),
            item: null,
          };
        }

        return {
          barcode: getBarcode(item),
          item,
        };
      });

      return {
        localId: `all-${group.id ?? group.ID ?? index}`,
        fullBarcode: getBarcode(rawFullBarcode),
        fullItem: typeof fullItem === "object" ? fullItem : null,
        filletBarcodes: filletItems.map((item) => item.barcode).filter(Boolean),
        filletItems,
      };
    })
    .filter((group) => group.fullBarcode);

export default function FishBarcodeGroups() {
  const navigate = useNavigate();

  const [itemean, setIteamean] = useState("");
  const [barcodes, setBarcodes] = useState([]);
  const [groups, setGroups] = useState([]);

  // جميع روابط الكامل والجزل، مستقلة عن الكارتة المختارة
  const [allGroups, setAllGroups] = useState([]);
  const [loadingAllGroups, setLoadingAllGroups] = useState(true);

  const [loading, setLoading] = useState(false);
  const [savingGroups, setSavingGroups] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [groupsDirty, setGroupsDirty] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [allGroupsError, setAllGroupsError] = useState("");

  const barcodeMap = useMemo(
    () => new Map(barcodes.map((item) => [getBarcode(item), item])),
    [barcodes],
  );

  const usedFullBarcodes = useMemo(
    () =>
      new Set(
        groups.map((group) => cleanText(group.fullBarcode)).filter(Boolean),
      ),
    [groups],
  );

  const usedFilletBarcodes = useMemo(
    () =>
      new Set(groups.flatMap((group) => group.filletBarcodes.map(cleanText))),
    [groups],
  );

  const totalFilletBarcodes = useMemo(
    () =>
      groups.reduce((total, group) => total + group.filletBarcodes.length, 0),
    [groups],
  );

  const totalFullBarcodes = usedFullBarcodes.size;

  const allTotalFillets = useMemo(
    () =>
      allGroups.reduce(
        (total, group) => total + group.filletBarcodes.length,
        0,
      ),
    [allGroups],
  );

  const getRequestError = (data, fallback) =>
    data?.message || data?.error || fallback;

  /* ---------------------------------------------------------------------- */
  /* تحميل جميع روابط الكامل والجزل عند فتح الصفحة                          */
  /* ---------------------------------------------------------------------- */

  const loadAllGroups = async () => {
    setLoadingAllGroups(true);
    setAllGroupsError("");

    try {
      const response = await sendHttpReq(API_GROUPS, "GET");
      const data = unwrapResponse(response);

      if (data?.success === false) {
        throw new Error(
          getRequestError(data, "تعذر تحميل روابط السمك الكامل والجزل."),
        );
      }

      const rows = getArray(data?.groups ?? data);
      setAllGroups(formatGroups(rows));
    } catch (err) {
      console.error("Load all fish barcode groups error:", err);
      setAllGroups([]);
      setAllGroupsError(err.message || "حدث خطأ أثناء تحميل روابط الأصناف.");
    } finally {
      setLoadingAllGroups(false);
    }
  };

  useEffect(() => {
    loadAllGroups();
  }, []);

  /* ---------------------------------------------------------------------- */
  /* تحميل باركودات كارتة محددة للتعديل                                     */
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
        sendHttpReq(`${API_GROUPS}/${encodeURIComponent(card)}`, "GET"),
      ]);

      const selectionData = unwrapResponse(selectionResponse);
      const savedData = unwrapResponse(groupsResponse);

      if (selectionData?.success === false) {
        throw new Error(
          getRequestError(selectionData, "تعذر تحميل باركودات الكارتة."),
        );
      }

      if (savedData?.success === false) {
        throw new Error(
          getRequestError(savedData, "تعذر تحميل روابط الكامل والجزل."),
        );
      }

      const barcodeRows = getArray(selectionData?.barcodes);
      const savedGroups = getArray(savedData?.groups);

      if (!barcodeRows.length) {
        throw new Error("لا توجد باركودات مفتوحة للبيع لهذه الكارتة.");
      }

      const availableBarcodeSet = new Set(
        barcodeRows.map(getBarcode).filter(Boolean),
      );

      const formattedGroups = savedGroups
        .map((group) => ({
          localId: `saved-${group.id}`,
          fullBarcode: getBarcode(group.fullBarcode ?? group.FullBarcode),
          filletBarcodes: getArray(group.filletBarcodes ?? group.FilletBarcodes)
            .map((item) => getBarcode(item))
            .filter((barcode) => availableBarcodeSet.has(barcode)),
        }))
        .filter(
          (group) =>
            group.fullBarcode && availableBarcodeSet.has(group.fullBarcode),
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
  /* إضافة وحذف وتعديل مجموعات الربط                                        */
  /* ---------------------------------------------------------------------- */

  const addGroup = () => {
    setError("");
    setSuccess("");
    setGroupsDirty(true);

    setGroups((current) => [...current, createEmptyGroup()]);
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
  /* تحديث جميع الروابط بعد الحفظ                                           */
  /* ---------------------------------------------------------------------- */

  const loadSavedGroups = async () => {
    const card = cleanText(itemean);

    const response = await sendHttpReq(
      `${API_GROUPS}/${encodeURIComponent(card)}`,
      "GET",
    );

    const data = unwrapResponse(response);

    if (data?.success === false) {
      throw new Error(data.message || "تم الحفظ ولكن تعذر تحديث بيانات الربط.");
    }

    const availableBarcodeSet = new Set(barcodes.map(getBarcode));

    const savedGroups = getArray(data?.groups);

    setGroups(
      savedGroups
        .map((group) => ({
          localId: `saved-${group.id}`,
          fullBarcode: getBarcode(group.fullBarcode ?? group.FullBarcode),
          filletBarcodes: getArray(group.filletBarcodes ?? group.FilletBarcodes)
            .map((item) => getBarcode(item))
            .filter((barcode) => availableBarcodeSet.has(barcode)),
        }))
        .filter(
          (group) =>
            group.fullBarcode && availableBarcodeSet.has(group.fullBarcode),
        ),
    );

    await loadAllGroups();
  };

  /* ---------------------------------------------------------------------- */
  /* حفظ مجموعات الربط                                                      */
  /* ---------------------------------------------------------------------- */

  const saveGroups = async () => {
    setError("");
    setSuccess("");

    if (!loaded || !itemean.trim()) {
      setError("اعرض بيانات الكارتة أولاً.");
      return;
    }

    const validGroups = groups.filter(
      (group) =>
        cleanText(group.fullBarcode) && group.filletBarcodes.length > 0,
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
          setError(`باركود الجزل ${barcode} مرتبط بأكثر من باركود كامل.`);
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
        throw new Error(getRequestError(data, "تعذر حفظ روابط الباركودات."));
      }

      await loadSavedGroups();
      setGroupsDirty(false);

      setSuccess(data?.message || "تم حفظ روابط السمك الكامل والجزل بنجاح.");
    } catch (err) {
      console.error("Save fish barcode groups error:", err);
      setError(err.message || "حدث خطأ أثناء حفظ البيانات.");
    } finally {
      setSavingGroups(false);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* عرض جميع الأصناف المرتبطة - لا يعتمد على إدخال كارتة                   */
  /* ---------------------------------------------------------------------- */

  const renderLinkedProducts = () => (
    <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-cyan-500" />
            <p className="text-xs font-bold text-cyan-700">سجل الارتباطات</p>
          </div>

          <h2 className="text-xl font-extrabold text-slate-900">
            سجل السمك الكامل والجزل
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            عرض جميع الأصناف وعلاقات الربط المسجلة بالنظام.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl border border-cyan-100 bg-cyan-50 px-4 py-2 text-center">
            <p className="text-[11px] font-semibold text-cyan-700">
              أصناف كاملة
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-cyan-800">
              {allGroups.length}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-2 text-center">
            <p className="text-[11px] font-semibold text-emerald-700">
              أصناف جزل
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-emerald-800">
              {allTotalFillets}
            </p>
          </div>

          <button
            type="button"
            onClick={loadAllGroups}
            disabled={loadingAllGroups}
            className={secondaryButton}
          >
            <span className={loadingAllGroups ? "animate-spin" : ""}>↻</span>
            {loadingAllGroups ? "جاري التحديث..." : "تحديث"}
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {loadingAllGroups && (
          <div className="flex items-center justify-center gap-3 rounded-xl bg-slate-50 py-12">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-cyan-600 border-t-transparent" />
            <p className="text-sm font-bold text-slate-500">
              جاري تحميل سجل الارتباطات...
            </p>
          </div>
        )}

        {!loadingAllGroups && allGroupsError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-center">
            <p className="font-bold text-red-700">{allGroupsError}</p>
            <button
              type="button"
              onClick={loadAllGroups}
              className="mt-3 text-sm font-bold text-red-700 underline"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {!loadingAllGroups && !allGroupsError && !allGroups.length && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-14 text-center">
            <div className="mb-3 text-4xl">🐟</div>
            <p className="font-extrabold text-slate-700">
              لا توجد روابط مسجلة حتى الآن
            </p>
            <p className="mt-2 text-sm text-slate-400">
              ستظهر هنا مجموعات السمك الكامل والجزل بمجرد حفظها.
            </p>
          </div>
        )}

        {!loadingAllGroups && !allGroupsError && allGroups.length > 0 && (
          <div className="space-y-3">
            {/* Table header */}
            <div className="hidden grid-cols-[minmax(220px,0.9fr)_minmax(0,2fr)] gap-4 rounded-xl bg-slate-50 px-4 py-3 lg:grid">
              <div className="text-xs font-extrabold text-cyan-800">
                السمك الكامل
              </div>
              <div className="text-xs font-extrabold text-emerald-800">
                أصناف الجزل المرتبطة
              </div>
            </div>

            {allGroups.map((group, index) => {
              const fullItem =
                group.fullItem ?? barcodeMap.get(group.fullBarcode);

              const filletItems = group.filletItems.map(
                ({ barcode, item }) => ({
                  barcode,
                  item: item ?? barcodeMap.get(barcode),
                }),
              );

              return (
                <div
                  key={group.localId}
                  className="overflow-hidden rounded-xl border border-slate-200 transition hover:border-slate-300 hover:shadow-sm"
                >
                  <div className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-[minmax(220px,0.9fr)_minmax(0,2fr)] lg:gap-4 lg:p-4">
                    {/* Full fish */}
                    <div className="flex min-w-0 flex-col justify-center rounded-xl border border-cyan-100 bg-cyan-50/70 p-4">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span className="rounded-md bg-cyan-100 px-2.5 py-1 text-[11px] font-extrabold text-cyan-800">
                          السمك الكامل
                        </span>

                        <span className="text-xs font-bold text-cyan-700">
                          #{index + 1}
                        </span>
                      </div>

                      <h3 className="wrap-break-word text-sm font-extrabold leading-6 text-slate-900">
                        {getBarcodeName(fullItem) || "اسم الصنف غير متاح"}
                      </h3>

                      <p
                        dir="ltr"
                        className="mt-1 text-left font-mono text-sm font-bold text-cyan-800"
                      >
                        {group.fullBarcode}
                      </p>

                      {getFlavour(fullItem) && (
                        <p className="mt-1 text-xs text-slate-500">
                          Flavour: {getFlavour(fullItem)}
                        </p>
                      )}

                      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-cyan-100 pt-3">
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">
                            التكلفة
                          </p>
                          <p className="mt-1 text-sm font-extrabold text-slate-800">
                            {formatPrice(getCostPrice(fullItem))}
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">
                            سعر البيع
                          </p>
                          <p className="mt-1 text-sm font-extrabold text-slate-800">
                            {formatPrice(getRetailPrice(fullItem))}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Fillet products */}
                    <div className="min-w-0 rounded-xl border border-slate-100 bg-white p-3 sm:p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          <h4 className="text-sm font-extrabold text-slate-800">
                            أصناف الجزل
                          </h4>
                        </div>

                        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-emerald-700">
                          {filletItems.length} صنف
                        </span>
                      </div>

                      {!filletItems.length ? (
                        <div className="flex min-h-28 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-400">
                          لا توجد أصناف جزل مرتبطة
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                          {filletItems.map(({ barcode, item }) => (
                            <div
                              key={barcode}
                              className="min-w-0 rounded-lg border border-emerald-100 bg-emerald-50/40 p-3 transition hover:bg-emerald-50"
                            >
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <span className="rounded-md bg-emerald-100 px-2 py-1 text-[10px] font-extrabold text-emerald-700">
                                  جزل
                                </span>

                                {getFlavour(item) && (
                                  <span className="truncate text-[10px] font-semibold text-emerald-700">
                                    {getFlavour(item)}
                                  </span>
                                )}
                              </div>

                              <h5 className="wrap-break-word text-sm font-bold leading-5 text-slate-800">
                                {getBarcodeName(item) || "اسم الصنف غير متاح"}
                              </h5>

                              <p
                                dir="ltr"
                                className="mt-1 text-left font-mono text-xs font-bold text-emerald-700"
                              >
                                {barcode}
                              </p>

                              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-emerald-100 pt-2">
                                <div>
                                  <p className="text-[10px] text-slate-500">
                                    التكلفة
                                  </p>
                                  <p className="mt-1 text-xs font-extrabold text-slate-700">
                                    {formatPrice(getCostPrice(item))}
                                  </p>
                                </div>

                                <div>
                                  <p className="text-[10px] text-slate-500">
                                    سعر البيع
                                  </p>
                                  <p className="mt-1 text-xs font-extrabold text-slate-700">
                                    {formatPrice(getRetailPrice(item))}
                                  </p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );

  /* ---------------------------------------------------------------------- */
  /* الصفحة                                                                 */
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

          {/* البحث بالكارتة وظيفة مستقلة للتعديل والإضافة */}
          <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5 sm:p-6">
              <p className="mb-1 text-xs font-bold text-cyan-700">
                بيانات البحث
              </p>

              <h2 className="text-lg font-extrabold text-slate-800 sm:text-xl">
                تحديد الكارتة وعرض الباركودات
              </h2>

              <p className="mt-1 text-sm leading-6 text-slate-500">
                أدخل رقم الكارتة لعرض الباركودات المفتوحة للبيع من قاعدة Retail
                لإضافة أو تعديل روابط الكامل والجزل.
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
                        <th className="px-4 py-3 font-bold">اسم الصنف</th>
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

                            <td className="px-4 py-3 font-semibold text-slate-700">
                              {getBarcodeName(item) || "—"}
                            </td>

                            <td className="px-4 py-3 font-semibold text-cyan-700">
                              {getFlavour(item) || "—"}
                            </td>

                            <td className="px-4 py-3 text-slate-600">
                              {item.Unit ?? item.unit ?? "—"}
                            </td>

                            <td className="px-4 py-3 text-slate-600">
                              {formatPrice(getCostPrice(item))}
                            </td>

                            <td className="px-4 py-3 text-slate-600">
                              {formatPrice(getRetailPrice(item))}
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

              <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-slate-800">
                      تعديل روابط الكامل والجزل
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      يمكن ربط باركود كامل بأكثر من باركود جزل، لكن باركود الجزل
                      الواحد يتبع كاملاً واحداً فقط.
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
                        .filter((item) => item.localId !== group.localId)
                        .map((item) => item.fullBarcode)
                        .filter(Boolean),
                    );

                    const otherFilletBarcodes = new Set(
                      groups
                        .filter((item) => item.localId !== group.localId)
                        .flatMap((item) => item.filletBarcodes),
                    );

                    const fullBarcode = group.fullBarcode;

                    const availableFilletBarcodes = barcodes.filter((item) => {
                      const barcode = getBarcode(item);

                      if (!barcode) return false;
                      if (barcode === fullBarcode) return false;
                      if (otherFullBarcodes.has(barcode)) return false;
                      if (otherFilletBarcodes.has(barcode)) return false;

                      return true;
                    });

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
                              <option value="">اختر باركود الكامل</option>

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
                                    <option key={barcode} value={barcode}>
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
                                {getBarcodeName(barcodeMap.get(fullBarcode)) ||
                                  fullBarcode}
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
                                      (group.filletBarcodes.includes(barcode) ||
                                        availableFilletBarcodes.some(
                                          (available) =>
                                            getBarcode(available) === barcode,
                                        ))
                                    );
                                  })
                                  .map((item) => {
                                    const barcode = getBarcode(item);
                                    const checked =
                                      group.filletBarcodes.includes(barcode);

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
                      سيتم حفظ جميع مجموعات الربط الحالية للكارتة. المجموعات
                      الفارغة لن يتم حفظها.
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
          {/* جميع روابط الربط تظهر تلقائيًا دون إدخال كارتة */}
          {renderLinkedProducts()}

          <div className="mt-8 border-t border-slate-200 py-5 text-center text-xs text-slate-400">
            بيانات الباركودات من قاعدة Retail، وروابط الكامل والجزل من جداول
            الربط.
          </div>
        </div>
      </main>
    </>
  );
}
