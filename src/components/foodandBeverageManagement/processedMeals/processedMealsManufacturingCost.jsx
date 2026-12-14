import { useEffect, useMemo, useState } from "react";
import Header from "../../header.jsx";
import { useNavigate } from "react-router-dom";
import { sendHttpReq } from "../../../lib/httpHandler.jsx";
import { API_BASE_URL } from "../../../lib/apiBase.js";
const requestData = async (url, method = "GET", body) => {
  const response = await sendHttpReq(url, method, body);
  if (response && typeof response.json === "function") {
    const data = await response.json();
    if (!response.ok)
      throw new Error(data?.message || "حدث خطأ أثناء الاتصال بالسيرفر");
    return data;
  }
  if (response?.success === false || response?.ok === false) {
    throw new Error(response.message || "حدث خطأ أثناء الاتصال بالسيرفر");
  }
  return response ?? {};
};

const getExchangeByDate = (exchanges, date) =>
  (Array.isArray(exchanges) ? exchanges : [])
    .filter((item) => item.date && item.date <= date)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;

const getSupplierExchangePrice = ({ exchange, supplierId, type }) => {
  if (!exchange) return null;
  const base = type === "baladi" ? exchange.baladiPrice : exchange.whitePrice;
  const override = exchange.supplierPrices?.[supplierId]?.[type];
  const value = Number(override ?? base);
  return Number.isFinite(value) && value > 0 ? value : null;
};

const getActiveSupplierPeriod = (supplier, date) =>
  (supplier?.periods || [])
    .filter(
      (period) =>
        period.startDate &&
        period.startDate <= date &&
        (!period.endDate || period.endDate >= date),
    )
    .sort((a, b) =>
      String(b.startDate).localeCompare(String(a.startDate)),
    )[0] || null;

const getHighestSupplierFactor = ({ supplier, productId, date }) => {
  const period = getActiveSupplierPeriod(supplier, date);
  if (!period) return null;
  const factors = [
    period.productFactors?.[productId],
    ...Object.values(period.overrides?.[productId] || {}),
  ]
    .map(Number)
    .filter((value) => Number.isFinite(value) && value > 0);
  return factors.length ? Math.max(...factors) : null;
};

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

const WEIGHT_UNITS = ["جرام", "كيلو"];
const VOLUME_UNITS = ["مل", "لتر"];
const COUNT_UNITS = ["قطعة"];

// حالة إدخال مؤقتة داخل الواجهة فقط؛ لا تحتوي على بيانات أصناف أو أسعار.
const createEmptyIngredientDraft = () => ({
  catalogId: "",
  quantity: "",
  unit: "جرام",
  priceType: "cost",
});

const getDatabaseMaterialPrice = (product = {}) => {
  const candidates = [
    product.pricePerKg,
    product.purchasePrice,
    product.purchase_price,
    product.costprice,
    product.costPrice,
    product.cost_price,
    product.price,
  ];

  for (const candidate of candidates) {
    const value = Number(candidate);
    if (
      candidate !== null &&
      candidate !== undefined &&
      candidate !== "" &&
      Number.isFinite(value) &&
      value > 0
    ) {
      return value;
    }
  }

  const prices = product.prices;
  if (prices && !Array.isArray(prices) && typeof prices === "object") {
    for (const key of [
      "purchasePrice",
      "purchase_price",
      "costprice",
      "costPrice",
      "price",
    ]) {
      const value = Number(prices[key]);
      if (
        prices[key] !== null &&
        prices[key] !== undefined &&
        prices[key] !== "" &&
        Number.isFinite(value) &&
        value > 0
      ) {
        return value;
      }
    }
  }

  return null;
};

const CALCULATION_TYPES = [
  { value: "weight", label: "بالوزن" },
  { value: "volume", label: "بالحجم" },
  { value: "piece", label: "بالقطعة" },
];

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:ring-4 focus:ring-orange-100";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const getTodayDate = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const money = (value) =>
  Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getQuantityKg = (quantity, unit) => {
  const value = Number(quantity || 0);

  if (unit === "جرام") return value / 1000;
  if (unit === "كيلو") return value;

  return 0;
};

const isPoultryMaterial = (material) => Boolean(material?.isPoultry === true);

const normalizeSupplierName = (value = "") =>
  String(value)
    .trim()
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[ًٌٍَُِّْـ]/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();

const toPoultryMaterial = (product = {}) => {
  const barcode = String(product.barcode ?? product.id ?? "").trim();
  const itemean = String(product.itemean ?? "").trim();
  const factorProductKey = itemean
    ? `itemean:${itemean}`
    : barcode
      ? `barcode:${barcode}`
      : "";

  const name = String(
    product.name ||
      product.productName ||
      product.product_name ||
      product.a_name ||
      "",
  ).trim();

  const linkedSuppliers = Array.isArray(product.suppliers)
    ? product.suppliers
    : [];

  const supplierIds = [
    ...new Set(
      [
        product.supplierId,
        ...(Array.isArray(product.supplierIds) ? product.supplierIds : []),
        ...linkedSuppliers.map(
          (supplier) =>
            supplier?.supplierId ?? supplier?.supplier_id ?? supplier?.id,
        ),
      ]
        .filter((id) => id !== undefined && id !== null && id !== "")
        .map(String),
    ),
  ];

  const rawType = String(
    product.poultryType || product.poultry_type || product.type || "",
  )
    .trim()
    .toLowerCase();

  return {
    ...product,
    id: barcode || factorProductKey,
    barcode,
    itemean,
    factorProductKey,
    code: String(product.code || itemean || barcode),
    name,
    supplierId: supplierIds[0] || "",
    supplierIds,
    supplierName: String(
      product.supplierName ||
        product.supplier ||
        linkedSuppliers[0]?.supplierName ||
        linkedSuppliers[0]?.name ||
        "",
    ),
    suppliers: linkedSuppliers,
    pricePerKg: null,
    unit: "كيلو",
    isPoultry: true,
    poultryType:
      rawType === "baladi" || rawType.includes("بلدي") || /بلدي/.test(name)
        ? "baladi"
        : "white",
    regionalPrices: product.regionalPrices || {},
  };
};

const getExchangeTypeLabel = (type) => (type === "baladi" ? "بلدي" : "أبيض");

const getUnitBaseValue = (value, unit, type) => {
  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) return 0;

  if (type === "weight") {
    return unit === "كيلو" ? number * 1000 : number;
  }

  if (type === "volume") {
    return unit === "لتر" ? number * 1000 : number;
  }

  return number;
};

const getBaseUnitLabel = (type) => {
  if (type === "weight") return "جرام";
  if (type === "volume") return "مل";
  return "قطعة";
};

const getUsageUnits = (type) => {
  if (type === "weight") return WEIGHT_UNITS;
  if (type === "volume") return VOLUME_UNITS;
  return COUNT_UNITS;
};

const getDefaultCalculation = (material) => {
  const emptyDraft = {
    calculationType: "weight",
    packageSize: "",
    packageUnit: "جرام",
    pieceMode: "weight",
    packagePieces: "1",
    pieceWeight: "",
    pieceWeightUnit: "جرام",
    quantity: "",
    unit: "جرام",
  };

  if (!material) return emptyDraft;

  const materialUnit = String(material.unit || "").trim();
  const usageUnit = String(material.usageUnit || "").trim();

  const packageSize = Number(material.packageSize) || 0;

  if (materialUnit === "لتر") {
    return {
      ...emptyDraft,
      calculationType: "volume",
      packageSize: String(packageSize || 1000),
      packageUnit: "مل",
      unit: "مل",
    };
  }

  if (materialUnit === "كيلو") {
    return {
      ...emptyDraft,
      calculationType: "weight",
      packageSize: String(packageSize || 1000),
      packageUnit: "جرام",
      unit: "جرام",
    };
  }

  if (materialUnit === "حبة" || materialUnit === "قطعة") {
    return {
      ...emptyDraft,
      calculationType: "piece",
      pieceMode: "count",
      packagePieces: String(Number(material.packagePieces) || 1),
      unit: "قطعة",
    };
  }

  if (materialUnit === "عبوة" && packageSize > 0) {
    const isVolume = ["مل", "لتر"].includes(usageUnit);
    const isCount = ["حبة", "قطعة"].includes(usageUnit);

    return {
      ...emptyDraft,
      calculationType: isVolume ? "volume" : isCount ? "piece" : "weight",
      packageSize: String(packageSize),
      packageUnit: usageUnit || "جرام",
      pieceMode: isCount ? "count" : "weight",
      unit: usageUnit || "جرام",
    };
  }

  // الخامات التي وحدتها جرام أو مل:
  // لا نفترض وزن العبوة من وحدة الاستخدام وحدها.
  if (materialUnit === "مل") {
    return {
      ...emptyDraft,
      calculationType: "volume",
      packageUnit: "مل",
      unit: "مل",
    };
  }

  return {
    ...emptyDraft,
    calculationType: "weight",
    packageUnit: "جرام",
    unit: "جرام",
  };
};

const getDefaultUsageUnit = (material) => {
  const defaults = getDefaultCalculation(material);
  return defaults.unit;
};

const getDraftForMaterial = (material, previous = {}) => {
  const defaults = getDefaultCalculation(material);

  return {
    ...defaults,
    catalogId: String(material?.id || ""),
    supplierId: "",
    poultryType: material?.poultryType || "white",
    ...previous,
    catalogId: String(material?.id || previous.catalogId || ""),
  };
};

const normalizeProductBarcode = (value) => String(value ?? "").trim();

/* -------------------------------------------------------------------------- */
/* Ordinary Material Pricing                                                  */
/* -------------------------------------------------------------------------- */

const getMaterialUsageConfig = (material, priceType = "cost") => {
  if (!material) return null;

  const salePrice = Number(
    material.retailprice ??
      material.retailPrice ??
      material.price ??
      material.salePrice ??
      material.sale_price ??
      0,
  );
  const costPrice = Number(
    material.costprice ??
      material.costPrice ??
      material.cost_price ??
      material.purchasePrice ??
      material.purchase_price ??
      material.pricePerKg ??
      0,
  );
  const selectedPrice = priceType === "sale" ? salePrice : costPrice;
  const price =
    Number.isFinite(selectedPrice) && selectedPrice > 0 ? selectedPrice : null;
  if (price === null) return null;

  const priceUnit =
    material.priceUnit || material.baseUnit || material.unit || "عبوة";
  return {
    price,
    salePrice: Number.isFinite(salePrice) && salePrice > 0 ? salePrice : null,
    costPrice: Number.isFinite(costPrice) && costPrice > 0 ? costPrice : null,
    priceUnit,
    priceLabel: priceType === "sale" ? "سعر البيع" : "سعر التكلفة",
  };
};

/* -------------------------------------------------------------------------- */
/* Ingredient Calculation                                                     */
/* -------------------------------------------------------------------------- */

const calculateIngredientCost = (draft, material, pricing) => {
  const quantity = Number(draft.quantity);

  if (
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    !pricing ||
    pricing.price === null ||
    pricing.price === undefined
  ) {
    return 0;
  }

  if (pricing.isPoultry) {
    return getQuantityKg(quantity, draft.unit) * pricing.price;
  }

  const price = Number(pricing.price);

  if (draft.calculationType === "weight") {
    // تحويل وزن العبوة إلى جرام
    const packageAmount = getUnitBaseValue(
      draft.packageSize,
      draft.packageUnit,
      "weight",
    );

    // تحويل الكمية المستخدمة إلى جرام
    const usedAmount = getUnitBaseValue(quantity, draft.unit, "weight");

    if (packageAmount <= 0 || usedAmount <= 0) {
      return 0;
    }

    // تكلفة الجرام الواحد × الكمية المستخدمة
    const pricePerGram = price / packageAmount;

    return pricePerGram * usedAmount;
  }

  if (draft.calculationType === "volume") {
    const packageAmount = getUnitBaseValue(
      draft.packageSize,
      draft.packageUnit,
      "volume",
    );

    const usedAmount = getUnitBaseValue(quantity, draft.unit, "volume");

    if (packageAmount <= 0 || usedAmount <= 0) return 0;

    return (price / packageAmount) * usedAmount;
  }

  if (draft.calculationType === "piece") {
    const packagePieces = Number(draft.packagePieces);

    if (!Number.isFinite(packagePieces) || packagePieces <= 0) {
      return 0;
    }

    if (draft.pieceMode === "count") {
      return (price / packagePieces) * quantity;
    }

    const pieceWeight = getUnitBaseValue(
      draft.pieceWeight,
      draft.pieceWeightUnit,
      "weight",
    );

    const usedWeight = getUnitBaseValue(quantity, draft.unit, "weight");

    const packageWeight = packagePieces * pieceWeight;

    if (packageWeight <= 0 || usedWeight <= 0) return 0;

    return (price / packageWeight) * usedWeight;
  }

  return 0;
};

const calculateIngredientQuantityKg = (draft, pricing) => {
  if (pricing?.isPoultry) {
    return getQuantityKg(draft.quantity, draft.unit);
  }

  if (
    draft.calculationType === "weight" ||
    (draft.calculationType === "piece" && draft.pieceMode === "weight")
  ) {
    if (draft.calculationType === "weight") {
      return getQuantityKg(draft.quantity, draft.unit);
    }

    return 0;
  }

  return 0;
};

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

function processedMealsManufacturingCost() {
    const navigate = useNavigate();
  /* Shared Data */

  const [sharedData, setSharedData] = useState({
    exchanges: [],
    supplierFactors: { suppliers: [], stockPrices: [] },
    poultryProducts: [],
  });

  const [products, setProducts] = useState([]);
  const [poultryCatalog, setPoultryCatalog] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isBulkTaxModalOpen, setIsBulkTaxModalOpen] = useState(false);
  const [bulkTaxPercentage, setBulkTaxPercentage] = useState("0");
  const [isBulkTaxUpdating, setIsBulkTaxUpdating] = useState(false);
  const [searchedMaterials, setSearchedMaterials] = useState([]);
  const [detailSearchedMaterials, setDetailSearchedMaterials] = useState([]);
  const [catalogHasSearched, setCatalogHasSearched] = useState(false);
  const [detailCatalogHasSearched, setDetailCatalogHasSearched] =
    useState(false);
  const [isSearchingCatalog, setIsSearchingCatalog] = useState(false);
  const [isSearchingDetailCatalog, setIsSearchingDetailCatalog] =
    useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [editingFormIngredientId, setEditingFormIngredientId] = useState(null);
  const exchanges = sharedData.exchanges || [];
  const suppliers = sharedData.supplierFactors?.suppliers || [];

  const [search, setSearch] = useState("");
  const [productName, setProductName] = useState("");
  const [manufacturedProductCode, setManufacturedProductCode] = useState("");
  const [manufacturedBarcode, setManufacturedBarcode] = useState("");
  const [manufacturedItemean, setManufacturedItemean] = useState("");
  const [isSearchingManufacturedProduct, setIsSearchingManufacturedProduct] =
    useState(false);
  const [manufacturedProductSearchError, setManufacturedProductSearchError] =
    useState("");
  const [editingId, setEditingId] = useState(null);
  const [costDate, setCostDate] = useState(getTodayDate());
  const [exchangeExportDate, setExchangeExportDate] = useState(getTodayDate());
  const [isExportingExchangeCost, setIsExportingExchangeCost] = useState(false);
  const [packagingCostPerKg, setPackagingCostPerKg] = useState("0");
  const [hasPackagingCost, setHasPackagingCost] = useState(false);
  const [manufacturingType, setManufacturingType] = useState("pizza");
  const [serviceAmount, setServiceAmount] = useState("0");
  const [hasServiceAmount, setHasServiceAmount] = useState(false);
  const [taxPercentage, setTaxPercentage] = useState("0");
  const [hasTaxPercentage, setHasTaxPercentage] = useState(false);

  const [ingredientDraft, setIngredientDraft] = useState({
    ...createEmptyIngredientDraft(),
    ...getDefaultCalculation(null),
    supplierId: "",
    poultryType: "white",
  });

  const [ingredients, setIngredients] = useState([]);

  /* Modal Details */

  const [selectedProductId, setSelectedProductId] = useState(null);
  const [selectedProductDetails, setSelectedProductDetails] = useState(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [editingIngredientId, setEditingIngredientId] = useState(null);
  const [detailPackagingCostPerKg, setDetailPackagingCostPerKg] = useState("0");
  const [detailServiceAmount, setDetailServiceAmount] = useState("0");
  const [detailTaxPercentage, setDetailTaxPercentage] = useState("0");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [detailCatalogSearch, setDetailCatalogSearch] = useState("");
  const [detailDraft, setDetailDraft] = useState({
    ...createEmptyIngredientDraft(),
    ...getDefaultCalculation(null),
    supplierId: "",
    poultryType: "white",
  });

  /* Load all page data from SQL Server API */
  useEffect(() => {
    let active = true;
    const loadPageData = async () => {
      try {
        const [shared, saved] = await Promise.all([
          requestData("processedMeals-manufacturing-cost/shared-data"),
          requestData("processedMeals-manufacturing-cost/products"),
        ]);
        if (!active) return;
        const data = shared?.data || shared || {};
        setSharedData({
          ...data,
          exchanges: Array.isArray(data.exchanges) ? data.exchanges : [],
          supplierFactors: data.supplierFactors || {
            suppliers: [],
            stockPrices: [],
          },
          poultryProducts: Array.isArray(data.poultryProducts)
            ? data.poultryProducts
            : [],
        });
        setPoultryCatalog(
          Array.isArray(data.poultryProducts) ? data.poultryProducts : [],
        );
        const rows =
          saved?.products || saved?.data?.products || saved?.data || [];
        setProducts(Array.isArray(rows) ? rows : []);
      } catch (error) {
        console.error("Manufacturing cost loading failed:", error);
        alert(
          error.message || "تعذر تحميل بيانات تكاليف الالمنتجات المصنعه من قاعدة البيانات",
        );
      } finally {
        if (active) setIsHydrated(true);
      }
    };
    loadPageData();
    return () => {
      active = false;
    };
  }, []);

  /* Database Catalog: SQL Server is the only source for ingredients. */

  const rawMaterials = searchedMaterials;
  const detailRawMaterials = detailSearchedMaterials;

  const normalizeMaterialSearch = (value) =>
    String(value ?? "")
      .trim()
      .toLowerCase()
      .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
      .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
      .replace(/[أإآ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/[ًٌٍَُِّْـ]/g, "")
      .replace(/\s+/g, " ");

  const searchMaterials = async (
    keyword,
    setResults,
    setHasSearched,
    setLoading,
  ) => {
    const value = String(keyword ?? "").trim();
    if (!value) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    setLoading(true);
    setHasSearched(true);
    try {
      const result = await requestData(
        `processedMeals-manufacturing-cost/materials/search/${encodeURIComponent(value)}`,
      );
      if (result?.success === false) {
        setResults([]);
        return;
      }

      const rows =
        result?.products || result?.data?.products || result?.data || [];
      const productsFromDatabase = (Array.isArray(rows) ? rows : [])
        .map((product) => {
          const barcode = String(product.barcode || "").trim();
          const itemean = String(product.itemean || "").trim();
          const name = String(
            product.name || product.product_name || "",
          ).trim();
          const id = barcode || `${itemean}:${product.unit ?? ""}`;
          if (!id || !name) return null;
          return {
            ...product,
            id,
            barcode,
            itemean,
            code: String(product.code || itemean || barcode),
            name,
            // Retail stores the selling price in sys_item_units.retailprice.
            // Keep it under the aliases consumed by the price selector.
            retailprice: product.retailprice ?? product.retailPrice ?? null,
            retailPrice: product.retailprice ?? product.retailPrice ?? null,
            price:
              product.retailprice ??
              product.retailPrice ??
              product.price ??
              null,
            salePrice:
              product.retailprice ??
              product.retailPrice ??
              product.salePrice ??
              null,
            costprice: product.costprice ?? product.costPrice ?? null,
            unit: String(
              product.unit_name || product.unitName || product.unit || "قطعة",
            ).trim(),
            pricePerKg: getDatabaseMaterialPrice(product),
            isPoultry: false,
            suppliers: Array.isArray(product.suppliers)
              ? product.suppliers
              : [],
            supplierIds: Array.isArray(product.supplierIds)
              ? product.supplierIds
              : [],
          };
        })
        .filter(Boolean);
      setResults(productsFromDatabase);
    } catch (error) {
      console.error("Ingredient database search failed:", error);
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredCatalog = rawMaterials;
  const filteredDetailCatalog = detailRawMaterials;

  // ثانيًا: تحديد الخامة المختارة
  const selectedDetailMaterial = useMemo(
    () =>
      detailRawMaterials.find(
        (item) => String(item.id) === String(detailDraft.catalogId),
      ),
    [detailDraft.catalogId, detailRawMaterials],
  );
  /* Supplier Helpers */

  const getSuppliersForMaterial = (material) => {
    if (!material) return [];

    const supplierIds = [
      ...(Array.isArray(material.supplierIds) ? material.supplierIds : []),
      material.supplierId,
      ...(Array.isArray(material.suppliers)
        ? material.suppliers.map(
            (supplier) =>
              supplier?.supplierId ?? supplier?.supplier_id ?? supplier?.id,
          )
        : []),
    ]
      .filter((id) => id !== undefined && id !== null && id !== "")
      .map(String);

    const uniqueSupplierIds = [...new Set(supplierIds)];

    // البحث باستخدام معرفات الموردين القادمة من API.
    if (uniqueSupplierIds.length) {
      return suppliers.filter((supplier) =>
        uniqueSupplierIds.includes(
          String(supplier.id ?? supplier.supplierId ?? supplier.supplier_id),
        ),
      );
    }

    // الرجوع للاسم فقط عند عدم وجود أي معرف.
    const supplierName =
      material.supplierName ||
      material.suppliers?.[0]?.supplierName ||
      material.suppliers?.[0]?.name ||
      "";

    if (!supplierName) return [];

    const targetName = normalizeSupplierName(supplierName);

    return suppliers.filter(
      (supplier) =>
        normalizeSupplierName(supplier.name || supplier.supplierName || "") ===
        targetName,
    );
  };

  /* Ingredient Pricing */

  const getIngredientPricing = (draft, material, selectedDate) => {
    if (!material) {
      return {
        isPoultry: false,
        price: null,
        error: "اختر الخامة أولاً",
      };
    }

    const isPoultry = isPoultryMaterial(material);

    if (!isPoultry) {
      const config = getMaterialUsageConfig(
        material,
        draft.priceType || "cost",
      );

      if (!config) {
        return {
          isPoultry: false,
          price: null,
          error:
            draft.priceType === "sale"
              ? "لا يوجد سعر بيع صالح لهذه الخامة في قاعدة البيانات"
              : "لا يوجد سعر تكلفة صالح لهذه الخامة في قاعدة البيانات",
        };
      }

      return {
        isPoultry: false,
        price: config.price,
        priceUnit: config.priceUnit,
        priceLabel: config.priceLabel,
        salePrice: config.salePrice,
        costPrice: config.costPrice,
        priceType: draft.priceType || "cost",
        error: null,
      };
    }

    const supplierProductId = String(
      material.factorProductKey ||
        (material.itemean
          ? `itemean:${String(material.itemean).trim()}`
          : material.barcode
            ? `barcode:${String(material.barcode).trim()}`
            : material.id || ""),
    ).trim();

    if (!supplierProductId) {
      return {
        isPoultry: true,
        price: null,
        error: "الصنف لا يحتوي على باركود صالح لربطه بمعامل المورد",
      };
    }

    if (!draft.poultryType) {
      return {
        isPoultry: true,
        price: null,
        error: "اختر نوع البورصة",
      };
    }

    if (!selectedDate) {
      return {
        isPoultry: true,
        price: null,
        error: "حدد تاريخ التكلفة أولاً",
      };
    }

    const exchange = getExchangeByDate(exchanges, selectedDate);

    if (!exchange) {
      return {
        isPoultry: true,
        price: null,
        error: "لا توجد بورصة في هذا التاريخ أو قبله",
      };
    }

    // نبدأ بالموردين المرتبطين بالصنف، ثم نضيف بقية الموردين
    // حتى لا يمنع نقص supplierIds ظهور مورد لديه معامل صالح بالفعل.
    const linkedSuppliers = getSuppliersForMaterial(material);
    const allSuppliers = [...linkedSuppliers, ...suppliers];
    const uniqueSuppliers = [
      ...new Map(
        allSuppliers
          .map((supplier) => {
            const id = String(
              supplier?.id ??
                supplier?.supplierId ??
                supplier?.supplier_id ??
                "",
            ).trim();
            return [id, supplier];
          })
          .filter(([id]) => Boolean(id)),
      ).values(),
    ];

    const validCandidates = [];

    // لا يُقبل المورد إلا إذا كان لديه فترة فعالة وسعر بورصة ومعامل صالح.

    uniqueSuppliers.forEach((supplier) => {
      const period = getActiveSupplierPeriod(supplier, selectedDate);

      if (!period) return;

      const supplierId =
        supplier.id ?? supplier.supplierId ?? supplier.supplier_id;

      const stockPrice = (sharedData.supplierFactors?.stockPrices || [])
        .filter(
          (item) =>
            String(item.supplierId) === String(supplierId) &&
            String(item.productId) === supplierProductId &&
            String(item.exchangeId) === String(exchange.id) &&
            item.type === draft.poultryType,
        )
        .sort((a, b) =>
          String(b.effectiveDate).localeCompare(String(a.effectiveDate)),
        )[0];
      const supplierPrice =
        stockPrice?.exchangePrice ??
        getSupplierExchangePrice({
          exchange,
          supplierId,
          type: draft.poultryType,
        });

      if (
        supplierPrice === null ||
        supplierPrice === undefined ||
        !Number.isFinite(Number(supplierPrice)) ||
        Number(supplierPrice) <= 0
      ) {
        return;
      }

      // أعلى معامل = معامل الصنف الأساسي أو أعلى override لأي فرع.
      const highestFactor =
        stockPrice?.highestFactor ??
        getHighestSupplierFactor({
          supplier,
          productId: supplierProductId,
          date: selectedDate,
        });

      if (
        !Number.isFinite(Number(highestFactor)) ||
        Number(highestFactor) <= 0
      ) {
        return;
      }

      // المبلغ الإضافي يُضاف إلى سعر المورد أولاً، ثم يُضرب الناتج في المعامل.
      // مثال: (64 + 0.75) * 1.5 = 97.125
      const additionalAmount = Number(period.additionalAmount ?? 0);
      const normalizedAdditionalAmount = Number.isFinite(additionalAmount)
        ? additionalAmount
        : 0;
      const finalPrice =
        (Number(supplierPrice) + normalizedAdditionalAmount) * highestFactor;

      if (!Number.isFinite(finalPrice) || finalPrice <= 0) {
        return;
      }

      validCandidates.push({
        supplier,
        supplierId,
        supplierPrice: Number(supplierPrice),
        additionalAmount: normalizedAdditionalAmount,
        factor: highestFactor,
        price: finalPrice,
        period,
      });
    });

    if (!validCandidates.length) {
      return {
        isPoultry: true,
        price: null,
        error: "لا يوجد مورد لديه سعر بورصة ومعامل ساري في التاريخ المحدد",
      };
    }

    // اختيار المورد صاحب أعلى معامل.
    // عند تساوي المعامل نختار الأعلى في السعر النهائي.

    validCandidates.sort((a, b) => {
      if (b.factor !== a.factor) {
        return b.factor - a.factor;
      }

      return b.price - a.price;
    });

    const selectedCandidate = validCandidates[0];

    return {
      isPoultry: true,
      price: selectedCandidate.price,
      priceUnit: "كيلو",
      priceLabel: "سعر الكيلو",

      supplierPrice: selectedCandidate.supplierPrice,
      additionalAmount: selectedCandidate.additionalAmount,
      factor: selectedCandidate.factor,

      supplier: selectedCandidate.supplier,
      supplierId: selectedCandidate.supplierId,
      supplierProductId,
      exchange,
      period: selectedCandidate.period,
      exchangeDate: exchange.date,

      error: null,
    };
  };

  /* Ingredient Selector */

  const renderIngredientSelector = (
    draft,
    setDraft,
    catalog,
    materialFromCatalog,
    catalogKeyword,
    setCatalogKeyword,
    selectedDate,
    onSearch,
    hasSearched,
    isSearching,
    onQueryChange,
  ) => {
    const material =
      materialFromCatalog ||
      draft.selectedMaterial ||
      catalog.find((item) => String(item.id) === String(draft.catalogId));

    const updateDraft = (changes) => {
      setDraft((previous) => ({
        ...previous,
        ...changes,
      }));
    };

    const isPoultry = isPoultryMaterial(material);

    const pricing = material
      ? getIngredientPricing(draft, material, selectedDate)
      : null;

    const previewCost =
      pricing && !pricing.error
        ? calculateIngredientCost(draft, material, pricing)
        : 0;

    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Material */}

        <div className="md:col-span-2">
          <label className="mb-2 block text-sm font-bold text-slate-700">
            اختر الخامة
          </label>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              inputMode="numeric"
              value={catalogKeyword}
              onChange={(event) => {
                setCatalogKeyword(event.target.value);
                onQueryChange();
                if (draft.catalogId) {
                  setDraft((previous) => ({
                    ...previous,
                    catalogId: "",
                    selectedMaterial: null,
                  }));
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  onSearch();
                }
              }}
              placeholder="أدخل الباركود كاملًا..."
              className={`${inputClass} flex-1`}
              autoComplete="off"
            />
            <button
              type="button"
              onClick={onSearch}
              disabled={isSearching || !catalogKeyword.trim()}
              className="inline-flex min-w-28 items-center justify-center rounded-xl bg-slate-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSearching ? "جاري البحث..." : "بحث"}
            </button>
          </div>

          {hasSearched && (
            <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
              {catalog.length ? (
                catalog.slice(0, 50).map((item) => {
                  const isSelected =
                    String(draft.catalogId) === String(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setDraft({
                          ...createEmptyIngredientDraft(),
                          ...getDraftForMaterial(item),
                          selectedMaterial: item,
                          catalogId: String(item.id),
                        });
                        setCatalogKeyword("");
                      }}
                      className={`flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-right text-sm last:border-b-0 hover:bg-orange-50 ${
                        isSelected
                          ? "bg-orange-50 text-orange-800"
                          : "text-slate-700"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-bold">
                          {item.name}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          الباركود:{" "}
                          {item.barcode ||
                            item.itemean ||
                            item.code ||
                            "غير متاح"}
                        </span>
                      </span>
                      {isSelected && (
                        <span className="shrink-0 text-orange-600">✓</span>
                      )}
                    </button>
                  );
                })
              ) : (
                <p className="px-4 py-5 text-center text-sm text-slate-500">
                  لا توجد خامة مطابقة للباركود المدخل.
                </p>
              )}
              {catalog.length > 50 && (
                <p className="bg-slate-50 px-4 py-2 text-center text-xs text-slate-500">
                  تم عرض أول 50 نتيجة.
                </p>
              )}
            </div>
          )}

          {material && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <div>
                <p className="text-sm font-bold text-emerald-900">
                  {material.name}
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  الباركود:{" "}
                  {material.barcode ||
                    material.itemean ||
                    material.code ||
                    "غير متاح"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraft((previous) => ({ ...previous, catalogId: "" }));
                  setCatalogKeyword("");
                }}
                className="rounded-lg px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                تغيير الخامة
              </button>
            </div>
          )}
        </div>

        {material && (
          <>
            {/* Poultry Information */}

            {isPoultry && (
              <div className="rounded-xl border border-orange-200 bg-orange-50 p-4 md:col-span-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl">⚡</span>

                  <p className="font-bold text-orange-900">
                    اختيار المورد والمعامل تلقائيًا
                  </p>
                </div>

                <p className="mt-2 text-xs leading-6 text-orange-800">
                  يتم البحث في جميع الموردين المرتبطين بالصنف واختيار المورد
                  صاحب أعلى معامل ساري في جميع الفروع.
                </p>
              </div>
            )}

            {isPoultry && (
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  نوع البورصة
                </label>

                <select
                  value={draft.poultryType || "white"}
                  onChange={(event) =>
                    updateDraft({
                      poultryType: event.target.value,
                    })
                  }
                  className={inputClass}
                >
                  <option value="white">دجاج أبيض</option>
                  <option value="baladi">دجاج بلدي</option>
                </select>
              </div>
            )}

            {/* Price Source */}

            {!isPoultry && (
              <div className="md:col-span-2 rounded-xl border border-orange-200 bg-orange-50 p-4">
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  اختر السعر المستخدم في حساب تكلفة المكون
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
                    <p className="text-xs text-slate-500">سعر البيع</p>
                    <p className="mt-1 font-extrabold text-slate-800">
                      {Number(
                        material.retailprice ??
                          material.retailPrice ??
                          material.price ??
                          material.salePrice ??
                          material.sale_price,
                      ) > 0
                        ? `${money(material.retailprice ?? material.retailPrice ?? material.price ?? material.salePrice ?? material.sale_price)} جنيه`
                        : "غير متاح"}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
                    <p className="text-xs text-slate-500">سعر التكلفة</p>
                    <p className="mt-1 font-extrabold text-slate-800">
                      {(material.costprice ??
                      material.costPrice ??
                      material.cost_price ??
                      material.purchasePrice ??
                      material.purchase_price)
                        ? `${money(material.costprice ?? material.costPrice ?? material.cost_price ?? material.purchasePrice ?? material.purchase_price)} جنيه`
                        : "غير متاح"}
                    </p>
                  </div>
                </div>
                <select
                  value={draft.priceType || "cost"}
                  onChange={(event) =>
                    updateDraft({ priceType: event.target.value })
                  }
                  className={`${inputClass} mt-3`}
                >
                  <option value="cost">استخدم سعر التكلفة</option>
                  <option value="sale">استخدم سعر البيع</option>
                </select>
                <p className="mt-2 text-xs text-slate-500">
                  السعر المختار فقط هو الذي سيُستخدم في حساب تكلفة هذا المكون.
                </p>
              </div>
            )}

            {/* Calculation Type */}

            {!isPoultry && (
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-700">
                  طريقة حساب الاستخدام
                </label>

                <select
                  value={draft.calculationType}
                  onChange={(event) => {
                    const type = event.target.value;

                    updateDraft({
                      calculationType: type,
                      packageSize: "",
                      packageUnit: getBaseUnitLabel(type),
                      pieceMode: type === "piece" ? "count" : "weight",
                      packagePieces: "1",
                      pieceWeight: "",
                      pieceWeightUnit: "جرام",
                      quantity: "",
                      unit: getUsageUnits(type)[0],
                    });
                  }}
                  className={inputClass}
                >
                  {CALCULATION_TYPES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Package Size */}

            {!isPoultry && draft.calculationType !== "piece" && (
              <>
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    حجم أو وزن العبوة
                  </label>

                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={draft.packageSize}
                    onChange={(event) =>
                      updateDraft({
                        packageSize: event.target.value,
                      })
                    }
                    placeholder="أدخل الكمية"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    وحدة العبوة
                  </label>

                  <select
                    value={draft.packageUnit}
                    onChange={(event) =>
                      updateDraft({
                        packageUnit: event.target.value,
                      })
                    }
                    className={inputClass}
                  >
                    {getUsageUnits(draft.calculationType).map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {/* Piece Calculation */}

            {!isPoultry && draft.calculationType === "piece" && (
              <>
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    عدد القطع في العبوة
                  </label>

                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={draft.packagePieces}
                    onChange={(event) =>
                      updateDraft({
                        packagePieces: event.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    طريقة حساب القطعة
                  </label>

                  <select
                    value={draft.pieceMode}
                    onChange={(event) => {
                      const mode = event.target.value;

                      updateDraft({
                        pieceMode: mode,
                        unit: mode === "count" ? "قطعة" : "جرام",
                      });
                    }}
                    className={inputClass}
                  >
                    <option value="count">بالعدد</option>
                    <option value="weight">بالوزن</option>
                  </select>
                </div>

                {draft.pieceMode === "weight" && (
                  <>
                    <div>
                      <label className="mb-2 block text-sm font-bold text-slate-700">
                        وزن القطعة الواحدة
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={draft.pieceWeight}
                        onChange={(event) =>
                          updateDraft({
                            pieceWeight: event.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-bold text-slate-700">
                        وحدة وزن القطعة
                      </label>

                      <select
                        value={draft.pieceWeightUnit}
                        onChange={(event) =>
                          updateDraft({
                            pieceWeightUnit: event.target.value,
                          })
                        }
                        className={inputClass}
                      >
                        {WEIGHT_UNITS.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </>
            )}

            {/* Usage Quantity */}

            <div>
              <label className="mb-2 block text-sm font-bold text-slate-700">
                الكمية المستخدمة
              </label>

              <input
                type="number"
                min="0"
                step="any"
                value={draft.quantity}
                onChange={(event) =>
                  updateDraft({
                    quantity: event.target.value,
                  })
                }
                placeholder="أدخل الكمية المستخدمة"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold text-slate-700">
                وحدة الاستخدام
              </label>

              <select
                value={draft.unit}
                onChange={(event) =>
                  updateDraft({
                    unit: event.target.value,
                  })
                }
                className={inputClass}
              >
                {(isPoultry
                  ? WEIGHT_UNITS
                  : getUsageUnits(draft.calculationType)
                ).map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>

            {/* Price Preview */}

            <div className="rounded-xl border border-slate-200 bg-white p-4 md:col-span-2">
              {pricing?.error ? (
                <p className="text-sm font-semibold text-red-600">
                  {pricing.error}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      {pricing?.isPoultry
                        ? pricing.priceLabel
                        : `سعر الوحدة (${pricing?.priceUnit || "غير محدد"})`}
                    </p>

                    <p className="mt-1 font-extrabold text-slate-800">
                      {pricing ? money(pricing.price) : "—"} جنيه
                    </p>
                  </div>

                  {pricing?.isPoultry && (
                    <>
                      <div>
                        <p className="text-xs text-slate-500">
                          المورد المختار تلقائيًا
                        </p>

                        <p className="mt-1 font-extrabold text-slate-800">
                          {pricing.supplier?.name || "—"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">أعلى معامل</p>

                        <p className="mt-1 font-extrabold text-slate-800">
                          {pricing.factor ?? "—"}
                        </p>
                      </div>
                    </>
                  )}

                  <div>
                    <p className="text-xs text-slate-500">
                      تكلفة الكمية المستخدمة
                    </p>

                    <p className="mt-1 font-extrabold text-orange-700">
                      {money(previewCost)} جنيه
                    </p>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  /* Ingredient Validation */

  const validateIngredientDraft = (draft, material, pricing) => {
    if (!material) return "اختر الخامة أولاً";
    if (pricing.error) return pricing.error;

    const quantity = Number(draft.quantity);

    if (!Number.isFinite(quantity) || quantity <= 0) {
      return "أدخل كمية استخدام صحيحة أكبر من صفر";
    }

    if (pricing.isPoultry) {
      if (!WEIGHT_UNITS.includes(draft.unit)) {
        return "وحدة الدواجن يجب أن تكون جرام أو كيلو";
      }

      return null;
    }

    if (draft.calculationType === "weight") {
      if (!WEIGHT_UNITS.includes(draft.packageUnit)) {
        return "اختر وحدة وزن العبوة";
      }

      if (!Number(draft.packageSize) || Number(draft.packageSize) <= 0) {
        return "أدخل وزن العبوة";
      }

      if (!WEIGHT_UNITS.includes(draft.unit)) {
        return "اختر وحدة استخدام صحيحة: جرام أو كيلو";
      }
    }

    if (draft.calculationType === "volume") {
      if (!VOLUME_UNITS.includes(draft.packageUnit)) {
        return "اختر وحدة حجم العبوة";
      }

      if (!Number(draft.packageSize) || Number(draft.packageSize) <= 0) {
        return "أدخل حجم العبوة";
      }

      if (!VOLUME_UNITS.includes(draft.unit)) {
        return "اختر وحدة استخدام صحيحة: مل أو لتر";
      }
    }

    if (draft.calculationType === "piece") {
      if (!Number(draft.packagePieces) || Number(draft.packagePieces) <= 0) {
        return "أدخل عدد القطع الموجودة في العبوة";
      }

      if (draft.pieceMode === "weight") {
        if (!Number(draft.pieceWeight) || Number(draft.pieceWeight) <= 0) {
          return "أدخل وزن القطعة الواحدة";
        }

        if (!WEIGHT_UNITS.includes(draft.pieceWeightUnit)) {
          return "اختر وحدة وزن القطعة";
        }

        if (!WEIGHT_UNITS.includes(draft.unit)) {
          return "وحدة الاستخدام يجب أن تكون جرام أو كيلو";
        }
      } else if (!COUNT_UNITS.includes(draft.unit)) {
        return "وحدة الاستخدام يجب أن تكون قطعة";
      }
    }

    return null;
  };

  /* Ingredient Creation */

  const createIngredient = (
    draft,
    selectedDate = costDate,
    materialOverride = null,
  ) => {
    const material =
      materialOverride ||
      draft.selectedMaterial ||
      rawMaterials.find((item) => String(item.id) === String(draft.catalogId));

    if (!material) return null;

    const pricing = getIngredientPricing(draft, material, selectedDate);

    const validationError = validateIngredientDraft(draft, material, pricing);

    if (validationError) return { error: validationError };

    const totalCost = calculateIngredientCost(draft, material, pricing);

    if (!Number.isFinite(totalCost) || totalCost <= 0) {
      return {
        error: "تعذر حساب تكلفة المكون، راجع بيانات العبوة والكمية",
      };
    }

    const quantityKg = calculateIngredientQuantityKg(draft, pricing);

    const ingredient = {
      id: Date.now() + Math.random(),

      ingredientProductId: material.id,
      name: material.name,
      barcode: material.barcode,
      itemean: material.itemean || "",
      factorProductKey: material.factorProductKey || "",

      packagePrice: pricing.price,
      priceType: pricing.isPoultry ? "cost" : draft.priceType || "cost",
      salePrice:
        pricing.salePrice ??
        material.retailprice ??
        material.retailPrice ??
        material.price ??
        material.salePrice ??
        material.sale_price ??
        null,
      costPrice:
        pricing.costPrice ??
        material.costprice ??
        material.costPrice ??
        material.cost_price ??
        null,

      unitPrice: pricing.isPoultry
        ? pricing.price
        : totalCost / Number(draft.quantity),

      usagePrice: pricing.isPoultry
        ? pricing.price
        : totalCost / Number(draft.quantity),

      priceUnit: pricing.priceUnit,
      priceLabel: pricing.priceLabel,

      quantity: Number(draft.quantity),
      unit: draft.unit,
      quantityKg,
      totalCost,

      calculationType: pricing.isPoultry ? "weight" : draft.calculationType,

      packageSize: pricing.isPoultry ? null : Number(draft.packageSize) || null,

      packageUnit: pricing.isPoultry ? null : draft.packageUnit || null,

      pieceMode: pricing.isPoultry ? null : draft.pieceMode || null,

      packagePieces: pricing.isPoultry
        ? null
        : Number(draft.packagePieces) || null,

      pieceWeight: pricing.isPoultry ? null : Number(draft.pieceWeight) || null,

      pieceWeightUnit: pricing.isPoultry ? null : draft.pieceWeightUnit || null,

      costDate: selectedDate,
      isPoultry: pricing.isPoultry,
    };

    if (pricing.isPoultry) {
      ingredient.supplierId = String(
        pricing.supplierId ??
          pricing.supplier?.id ??
          pricing.supplier?.supplierId ??
          pricing.supplier?.supplier_id ??
          "",
      );

      ingredient.supplierName =
        pricing.supplier?.name || pricing.supplier?.supplierName || "مورد";

      ingredient.supplierProductId = pricing.supplierProductId;
      ingredient.poultryType = draft.poultryType;
      ingredient.poultryTypeLabel = getExchangeTypeLabel(draft.poultryType);

      ingredient.exchangeDate = pricing.exchangeDate;
      ingredient.exchangePrice = pricing.supplierPrice;
      ingredient.factor = pricing.factor;

      const supplierExchangePrice =
        pricing.exchange?.supplierPrices?.[pricing.supplier?.id]?.[
          draft.poultryType
        ];

      ingredient.priceSource =
        supplierExchangePrice !== undefined &&
        supplierExchangePrice !== null &&
        supplierExchangePrice !== ""
          ? "سعر مورد معدل"
          : "سعر البورصة الأساسي";
    } else {
      ingredient.priceSource = "سعر الكتالوج";
      ingredient.purchaseUnit = material.unit;
      ingredient.usagePrice = totalCost / Number(draft.quantity);
    }

    return ingredient;
  };

  /* Product Calculations */

  const calculateProduct = (product, productIngredients) => {
    const rawTotalCost = productIngredients.reduce(
      (sum, item) => sum + Number(item.totalCost || 0),
      0,
    );

    const totalQuantityKg = productIngredients.reduce((sum, item) => {
      const quantityKg =
        item.quantityKg !== undefined && item.quantityKg !== null
          ? Number(item.quantityKg)
          : getQuantityKg(item.quantity, item.unit);

      return sum + (Number.isFinite(quantityKg) ? quantityKg : 0);
    }, 0);

    const parsedPackagingCost = Number(product.packagingCostPerKg ?? 0);
    const packagingCostPerKg =
      Number.isFinite(parsedPackagingCost) && parsedPackagingCost >= 0
        ? parsedPackagingCost
        : 0;
    // تكلفة التعبئة مبلغ ثابت يضاف مرة واحدة، مثل مبلغ الخدمة.
    const packagingTotalCost = packagingCostPerKg;

    // إجمالي تكلفة المنتج = الخامات + التعبئة + مبلغ الخدمة المضاف مرة واحدة.
    const serviceAmount = product.hasServiceAmount === false ? 0 : Math.max(0, Number(product.serviceAmount || 0));
    const totalCost = rawTotalCost + packagingTotalCost + serviceAmount;

    return {
      ...product,
      ingredients: productIngredients,
      rawTotalCost,
      packagingCostPerKg,
      packagingTotalCost,
      serviceAmount,
      totalCost,
      totalQuantityKg,
    };
  };

  /* Reset Helpers */

  const resetIngredientDraft = () => {
    setIngredientDraft({
      ...createEmptyIngredientDraft(),
      ...getDefaultCalculation(null),
      supplierId: "",
      poultryType: "white",
    });

    setCatalogSearch("");
    setSearchedMaterials([]);
    setCatalogHasSearched(false);
  };

  const resetDetailDraft = () => {
    setDetailDraft({
      ...createEmptyIngredientDraft(),
      ...getDefaultCalculation(null),
      supplierId: "",
      poultryType: "white",
    });

    setEditingIngredientId(null);
    setDetailCatalogSearch("");
    setDetailSearchedMaterials([]);
    setDetailCatalogHasSearched(false);
  };

  const openDetailsModal = async (product) => {
    if (!product?.id) return;

    const hasCachedDetails = Array.isArray(product.ingredients);

    // تجهيز البيانات الموجودة بالفعل
    const cachedDetails = {
      ...product,
      ingredients: hasCachedDetails ? product.ingredients : [],
    };

    setSelectedProductId(product.id);
    setDetailsError("");
    resetDetailDraft();

    // عرض البيانات فورًا لو موجودة
    setSelectedProductDetails(hasCachedDetails ? cachedDetails : null);
    setDetailPackagingCostPerKg(String(cachedDetails.packagingCostPerKg ?? 0));
    setDetailServiceAmount(String(cachedDetails.serviceAmount ?? 0));
    setDetailTaxPercentage(String(cachedDetails.taxPercentage ?? 0));

    // لا تظهر شاشة التحميل إذا كانت المكونات محملة مسبقًا
    setIsLoadingDetails(!hasCachedDetails);

    try {
      const result = await requestData(
        `processedMeals-manufacturing-cost/products/${product.id}`,
      );

      const details =
        result?.product || result?.data?.product || result?.data || null;

      if (!details || String(details.id) !== String(product.id)) {
        throw new Error("لم يتم العثور على تفاصيل المنتج أو مكوناته.");
      }

      const parsedDetailsPackagingCost = Number(
        details.packagingCostPerKg ?? 0,
      );
      const normalizedDetails = {
        ...product,
        ...details,
        packagingCostPerKg:
          Number.isFinite(parsedDetailsPackagingCost) &&
          parsedDetailsPackagingCost > 0
            ? parsedDetailsPackagingCost
            : 0,
        ingredients: Array.isArray(details.ingredients)
          ? details.ingredients
          : [],
      };

      const recalculatedDetails = calculateProduct(
        normalizedDetails,
        normalizedDetails.ingredients,
      );
      setSelectedProductDetails(recalculatedDetails);
      setDetailPackagingCostPerKg(String(recalculatedDetails.packagingCostPerKg));
      setDetailServiceAmount(String(recalculatedDetails.serviceAmount ?? 0));
      setDetailTaxPercentage(String(recalculatedDetails.taxPercentage ?? 0));

      setProducts((previous) =>
        previous.map((item) =>
          String(item.id) === String(product.id)
            ? { ...item, ...normalizedDetails }
            : item,
        ),
      );
    } catch (error) {
      console.error("Failed to load manufactured product details:", error);

      // لا نعرض خطأ إذا كانت لدينا بيانات سابقة صالحة
      if (!hasCachedDetails) {
        setDetailsError(error.message || "تعذر تحميل مكونات المنتج.");
      }
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const closeDetailsModal = () => {
    setSelectedProductId(null);
    setSelectedProductDetails(null);
    setDetailPackagingCostPerKg("0");
    setDetailServiceAmount("0");
    setDetailTaxPercentage("0");
    setIsLoadingDetails(false);
    setDetailsError("");
    resetDetailDraft();
  };

  const resetForm = () => {
    setProductName("");
    setManufacturedProductCode("");
    setManufacturedBarcode("");
    setManufacturedItemean("");
    setManufacturedProductSearchError("");
    setIngredients([]);
    setEditingId(null);
    setCostDate(getTodayDate());
    setPackagingCostPerKg("0");
    setHasPackagingCost(false);
    setManufacturingType("pizza");
    setServiceAmount("0");
    setHasServiceAmount(false);
    setTaxPercentage("0");
    setHasTaxPercentage(false);
    resetIngredientDraft();
  };

  /* Modal Keyboard Handling */

  useEffect(() => {
    if (selectedProductId === null) return;

    const handleEscape = (event) => {
      if (event.key === "Escape") closeDetailsModal();
    };

    const previousOverflow = document.body.style.overflow;

    window.addEventListener("keydown", handleEscape);
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedProductId]);

  /* Main Form Calculations */

  const rawTotalCost = useMemo(
    () =>
      ingredients.reduce(
        (total, item) => total + Number(item.totalCost || 0),
        0,
      ),
    [ingredients],
  );

  const totalQuantityKg = useMemo(
    () =>
      ingredients.reduce((total, item) => {
        const quantityKg =
          item.quantityKg !== undefined && item.quantityKg !== null
            ? Number(item.quantityKg)
            : getQuantityKg(item.quantity, item.unit);

        return total + (Number.isFinite(quantityKg) ? quantityKg : 0);
      }, 0),
    [ingredients],
  );

  const parsedPackagingCostPerKg = Number(packagingCostPerKg);
  const normalizedPackagingCostPerKg =
    Number.isFinite(parsedPackagingCostPerKg) && parsedPackagingCostPerKg >= 0
      ? parsedPackagingCostPerKg
      : 0;
  const activePackagingCostPerKg = hasPackagingCost
    ? normalizedPackagingCostPerKg
    : 0;
  // تكلفة التعبئة مبلغ ثابت يضاف مرة واحدة، ولا يُضرب في إجمالي الكمية.
  const packagingTotalCost = activePackagingCostPerKg;

  // إجمالي تكلفة المنتج = الخامات + التعبئة + مبلغ الخدمة المضاف مرة واحدة.
  const activeServiceAmount = hasServiceAmount ? Math.max(0, Number(serviceAmount || 0)) : 0;
  const activeTaxPercentage = hasTaxPercentage ? Math.max(0, Number(taxPercentage || 0)) : 0;
  const totalCost = rawTotalCost + packagingTotalCost + activeServiceAmount;

  /* Products and Statistics */

  const filteredProducts = useMemo(() => {
    const normalizeSearch = (value) =>
      String(value ?? "")
        .toLowerCase()
        .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
        .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
        .replace(/\s+/g, " ")
        .trim();
    const keyword = normalizeSearch(search);
    if (!keyword) return products;

    return products.filter((item) =>
      [
        item.name,
        item.productCode,
        item.scaleId,
        item.scaleCode,
        item.barcode,
        item.itemean,
      ].some((value) => normalizeSearch(value).includes(keyword)),
    );
  }, [products, search]);

  const stats = useMemo(
    () => ({
      count: products.length,

      totalManufacturingCost: products.reduce(
        (sum, item) => sum + Number(item.totalCost || 0),
        0,
      ),

      totalManufacturingQuantity: products.reduce(
        (sum, item) => sum + Number(item.totalQuantityKg || 0),
        0,
      ),

      ingredientsCount: products.reduce(
        (sum, item) => sum + (item.ingredients?.length || 0),
        0,
      ),
    }),
    [products],
  );

  const selectedProduct =
    selectedProductDetails &&
    String(selectedProductDetails.id) === String(selectedProductId)
      ? selectedProductDetails
      : products.find((item) => String(item.id) === String(selectedProductId));

  /* Main Form: Manufactured Product Lookup by Scale Code */

  const selectManufacturedProduct = async () => {
    const scaleCode = normalizeProductBarcode(manufacturedProductCode);
    if (!scaleCode) {
      setManufacturedProductSearchError("اكتب كود الميزان أولاً.");
      return;
    }

    setIsSearchingManufacturedProduct(true);
    setManufacturedProductSearchError("");
    setProductName("");
    setManufacturedBarcode("");
    setManufacturedItemean("");

    try {
      const result = await requestData(
        `processedMeals-manufacturing-cost/product/${encodeURIComponent(scaleCode)}`,
      );
      const apiProduct =
        result?.product || result?.data?.product || result?.data || null;

      if (!apiProduct || typeof apiProduct !== "object") {
        throw new Error(
          "لم يتم العثور على منتج بهذا الكود في قاعدة بيانات Retail.",
        );
      }

      const name = String(
        apiProduct.name ||
          apiProduct.productName ||
          apiProduct.product_name ||
          apiProduct.a_name ||
          "",
      ).trim();
      const barcode = String(apiProduct.barcode ?? "").trim();
      const itemean = String(apiProduct.itemean ?? apiProduct.id ?? "").trim();
      const returnedScaleCode = String(
        apiProduct.scaleId ??
          apiProduct.scale_id ??
          apiProduct.productCode ??
          scaleCode,
      ).trim();

      if (!name || (!barcode && !itemean)) {
        throw new Error(
          "بيانات المنتج في Retail غير مكتملة (الاسم أو الباركود أو Itemean).",
        );
      }

      setProductName(name);
      setManufacturedProductCode(returnedScaleCode || scaleCode);
      setManufacturedBarcode(barcode);
      setManufacturedItemean(itemean);
    } catch (error) {
      console.error("Manufactured product lookup failed:", error);
      setManufacturedProductSearchError(
        error?.message || "تعذر البحث عن المنتج المصنع.",
      );
    } finally {
      setIsSearchingManufacturedProduct(false);
    }
  };

  /* Main Form: Add Ingredient */

  const addIngredient = () => {
    if (!ingredientDraft.catalogId) {
      alert("اختر الخامة من قائمة الأصناف");
      return;
    }

    const newIngredient = createIngredient(ingredientDraft);

    if (!newIngredient) {
      alert("تعذر إضافة المكون");
      return;
    }

    if (newIngredient.error) {
      alert(newIngredient.error);
      return;
    }

    // التحقق من وجود المكون بالباركود فقط.
    // لا نستخدم Itemean كبديل حتى لو كان الباركود غير متاح.
    const newBarcode = normalizeProductBarcode(newIngredient.barcode);
    if (newBarcode) {
      const duplicateIngredient = ingredients.find(
        (item) =>
          String(item.id) !== String(editingFormIngredientId ?? "") &&
          normalizeProductBarcode(item.barcode) === newBarcode,
      );

      if (duplicateIngredient) {
        alert(
          `المنتج "${duplicateIngredient.name}" مضاف بالفعل بنفس الباركود (${newBarcode}).`,
        );
        return;
      }
    }

    if (editingFormIngredientId !== null) {
      // تحديث المكون الموجود بدل إضافة مكون جديد
      setIngredients((prev) =>
        prev.map((item) =>
          String(item.id) === String(editingFormIngredientId)
            ? {
                ...newIngredient,
                id: item.id,
              }
            : item,
        ),
      );
    } else {
      // إضافة مكون جديد
      setIngredients((prev) => [...prev, newIngredient]);
    }

    setEditingFormIngredientId(null);
    resetIngredientDraft();
  };

  const removeIngredient = (id) => {
    setIngredients((prev) => prev.filter((item) => item.id !== id));
  };

  const editIngredient = (item) => {
    const ingredientId = item.ingredientProductId ?? item.costProductId;

    // البحث في نتائج البحث إن كانت متاحة
    const foundMaterial = rawMaterials.find(
      (entry) =>
        String(entry.id).trim() === String(ingredientId).trim() ||
        String(entry.itemean ?? "").trim() ===
          String(item.itemean ?? "").trim() ||
        String(entry.barcode ?? "").trim() ===
          String(item.barcode ?? "").trim(),
    );

    // استخدام بيانات المكون المحفوظة إذا لم توجد نتيجة بحث
    const material = foundMaterial || {
      id: ingredientId,
      name: item.name,
      productCode: item.productCode,
      itemean: item.itemean,
      barcode: item.barcode,
      productCategory: item.productCategory || "RAW_MATERIAL",
      exchangeType: item.exchangeType || "",
      baseUnit: item.baseUnit || item.unit || "جرام",
      priceUnit: item.priceUnit || item.unit || "جرام",
      price: item.salePrice ?? 0,
      costprice: item.costPrice ?? item.packagePrice ?? item.unitPrice ?? 0,
    };
    console.log(
      "MATERIAL PRICE DETAILS:",
      JSON.stringify(
        {
          name: material?.name,
          barcode: material?.barcode,
          price: material?.price,
          costprice: material?.costprice,
          priceUnit: material?.priceUnit,
          baseUnit: material?.baseUnit,
          pricePerKg: material?.pricePerKg,
        },
        null,
        2,
      ),
    );
    if (!material.name) {
      alert("بيانات الخامة غير مكتملة ولا يمكن تعديلها");
      return;
    }

    setEditingFormIngredientId(item.id);

    setIngredientDraft({
      ...createEmptyIngredientDraft(),
      ...getDefaultCalculation(material),

      selectedMaterial: material,

      catalogId: String(material.id),
      quantity: String(item.quantity ?? ""),
      unit: item.unit || "جرام",
      priceType: item.priceType || "cost",

      supplierId: item.supplierId || "",
      poultryType: item.poultryType || "white",

      calculationType: item.calculationType || "weight",
      packageSize: item.packageSize ?? "",
      packageUnit: item.packageUnit || "جرام",

      pieceMode: item.pieceMode || "weight",
      packagePieces: item.packagePieces || "1",
      pieceWeight: item.pieceWeight ?? "",
      pieceWeightUnit: item.pieceWeightUnit || "جرام",
    });

    window.scrollTo({
      top: 300,
      behavior: "smooth",
    });
  };
  /* Save Product */

  const saveProduct = async (event) => {
    event.preventDefault();
    if (!manufacturedProductCode.trim())
      return alert("أدخل كود الميزان للمنتج المصنع");
    if (
      !productName.trim() ||
      (!manufacturedBarcode.trim() && !manufacturedItemean.trim())
    )
      return alert(
        "ابحث عن المنتج بكود الميزان أولاً حتى يتم جلب بياناته من Retail",
      );
    if (!costDate) return alert("حدد تاريخ التكلفة");
    if (!manufacturingType.trim()) return alert("أدخل نوع التصنيع");
    if (!Number.isFinite(Number(serviceAmount)) || Number(serviceAmount) < 0) return alert("أدخل مبلغ خدمة صحيحًا");
    if (!Number.isFinite(Number(taxPercentage)) || Number(taxPercentage) < 0) return alert("أدخل نسبة ضريبة صحيحة");
    if (!ingredients.length) return alert("أضف مكونًا واحدًا على الأقل");
    if (totalCost <= 0) return alert("تأكد من وجود تكلفة صحيحة للمنتج");

    const product = calculateProduct(
      {
        id: editingId,
        name: productName.trim(),
        productCode: manufacturedProductCode.trim(),
        barcode: manufacturedBarcode.trim(),
        itemean: manufacturedItemean.trim(),
        costDate,
        packagingCostPerKg: activePackagingCostPerKg,
        manufacturingType: manufacturingType.trim(),
        serviceAmount: activeServiceAmount,
        hasServiceAmount,
        taxPercentage: activeTaxPercentage,
      },
      [...ingredients],
    );

    setIsSaving(true);
    try {
      const result = await requestData(
        editingId !== null
          ? `processedMeals-manufacturing-cost/products/${editingId}`
          : "processedMeals-manufacturing-cost/products",
        editingId !== null ? "PUT" : "POST",
        product,
      );
      const saved = result?.product || result?.data?.product;
      if (!saved)
        throw new Error(result?.message || "السيرفر لم يرجع المنتج المحفوظ");
      const normalizedSaved = { ...product, ...saved };
      setProducts((previous) =>
        editingId !== null
          ? previous.map((item) =>
              String(item.id) === String(normalizedSaved.id)
                ? normalizedSaved
                : item,
            )
          : [normalizedSaved, ...previous],
      );
      resetForm();
      alert("تم حفظ المنتج في قاعدة البيانات بنجاح");
    } catch (error) {
      console.error("Save manufacturing product failed:", error);
      alert(error.message || "تعذر حفظ المنتج");
    } finally {
      setIsSaving(false);
    }
  };

  const editProduct = (product) => {
    setEditingId(product.id);
    setProductName(product.name || "");
    setManufacturedProductCode(
      String(product.productCode || product.scaleId || product.scaleCode || ""),
    );
    setManufacturedBarcode(String(product.barcode || ""));
    setManufacturedItemean(String(product.itemean || ""));
    setManufacturedProductSearchError("");

    setIngredients((product.ingredients || []).map((item) => ({ ...item })));
    setPackagingCostPerKg(String(product.packagingCostPerKg ?? 0));
    setHasPackagingCost(Number(product.packagingCostPerKg ?? 0) > 0);
    setManufacturingType(String(product.manufacturingType || "pizza"));
    setServiceAmount(String(product.serviceAmount ?? 0));
    setHasServiceAmount(Number(product.serviceAmount ?? 0) > 0);
    setTaxPercentage(String(product.taxPercentage ?? 0));
    setHasTaxPercentage(Number(product.taxPercentage ?? 0) > 0);

    setCostDate(product.costDate || getTodayDate());

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteProduct = async (id) => {
    if (!window.confirm("هل تريد حذف المنتج؟")) return;
    try {
      await requestData(`processedMeals-manufacturing-cost/products/${id}`, "DELETE");
      setProducts((prev) =>
        prev.filter((item) => String(item.id) !== String(id)),
      );
      if (String(editingId) === String(id)) resetForm();
      if (String(selectedProductId) === String(id)) closeDetailsModal();
      alert("تم حذف المنتج");
    } catch (error) {
      alert(error.message || "تعذر حذف المنتج");
    }
  };

  /* Modal: Components Details */

  const updateSelectedProduct = async (
    updatedIngredients,
    nextPackagingCostPerKg,
    nextServiceAmount,
    nextTaxPercentage,
  ) => {
    if (!selectedProduct) return false;

    // لو لم يتم تمرير قيمة التعبئة صراحةً، استخدم القيمة الحالية من تفاصيل المنتج.
    const currentPackagingCost =
      nextPackagingCostPerKg !== undefined && nextPackagingCostPerKg !== null
        ? nextPackagingCostPerKg
        : (detailPackagingCostPerKg ?? selectedProduct.packagingCostPerKg ?? 0);

    const parsedPackagingCost = Number(currentPackagingCost);

    if (!Number.isFinite(parsedPackagingCost) || parsedPackagingCost < 0) {
      alert("أدخل تكلفة تعبئة صحيحة ولا تقل عن صفر");
      return false;
    }

    const parsedServiceAmount = Number(
      nextServiceAmount ?? detailServiceAmount ?? selectedProduct.serviceAmount ?? 0,
    );
    const parsedTaxPercentage = Number(
      nextTaxPercentage ?? detailTaxPercentage ?? selectedProduct.taxPercentage ?? 0,
    );

    if (!Number.isFinite(parsedServiceAmount) || parsedServiceAmount < 0) {
      alert("أدخل مبلغ خدمة صحيح ولا يقل عن صفر");
      return false;
    }
    if (!Number.isFinite(parsedTaxPercentage) || parsedTaxPercentage < 0) {
      alert("أدخل نسبة ضريبة صحيحة ولا تقل عن صفر");
      return false;
    }

    const updated = calculateProduct(
      {
        ...selectedProduct,
        packagingCostPerKg: parsedPackagingCost,
        manufacturingType: selectedProduct.manufacturingType || manufacturingType || "pizza",
        serviceAmount: parsedServiceAmount,
        hasServiceAmount: parsedServiceAmount > 0,
        taxPercentage: parsedTaxPercentage,
      },
      updatedIngredients,
    );

    setIsSaving(true);

    try {
      const result = await requestData(
        `processedMeals-manufacturing-cost/products/${selectedProductId}`,
        "PUT",
        updated,
      );

      const saved = result?.product || result?.data?.product || {};

      const normalizedSaved = {
        ...updated,
        ...saved,
        packagingCostPerKg: parsedPackagingCost,
        serviceAmount: parsedServiceAmount,
        hasServiceAmount: parsedServiceAmount > 0,
        taxPercentage: parsedTaxPercentage,
        ingredients: Array.isArray(saved.ingredients)
          ? saved.ingredients
          : updatedIngredients,
      };

      setProducts((previous) =>
        previous.map((item) =>
          String(item.id) === String(selectedProductId)
            ? {
                ...item,
                ...normalizedSaved,
                packagingCostPerKg: parsedPackagingCost,
              }
            : item,
        ),
      );

      setSelectedProductDetails(normalizedSaved);
      setDetailPackagingCostPerKg(String(parsedPackagingCost));
      setDetailServiceAmount(String(parsedServiceAmount));
      setDetailTaxPercentage(String(parsedTaxPercentage));
      setDetailsError("");

      return true;
    } catch (error) {
      alert(error.message || "تعذر حفظ تعديلات المكونات");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const saveDetailIngredient = async (event) => {
    event.preventDefault();

    if (!detailDraft.catalogId) {
      alert("اختر الخامة من قائمة الأصناف");
      return;
    }

    if (!selectedProduct) return;

    const newIngredient = createIngredient(
      detailDraft,
      selectedProduct.costDate || getTodayDate(),
    );

    if (!newIngredient) {
      alert("تعذر إضافة المكون");
      return;
    }

    if (newIngredient.error) {
      alert(newIngredient.error);
      return;
    }

    let updatedIngredients;

    if (editingIngredientId !== null) {
      updatedIngredients = (selectedProduct.ingredients || []).map((item) =>
        String(item.id) === String(editingIngredientId)
          ? { ...newIngredient, id: editingIngredientId }
          : item,
      );
    } else {
      updatedIngredients = [
        ...(selectedProduct.ingredients || []),
        newIngredient,
      ];
    }

    const saved = await updateSelectedProduct(updatedIngredients);

    if (saved) resetDetailDraft();
  };

  const editDetailIngredient = (item) => {
    const material = rawMaterials.find(
      (entry) =>
        String(entry.id) === String(item.ingredientProductId) ||
        String(entry.barcode || "").trim() ===
          String(item.barcode || "").trim() ||
        String(entry.itemean || "").trim() ===
          String(item.itemean || "").trim(),
    ) || {
      id: item.ingredientProductId,
      name: item.name,
      barcode: item.barcode,
      itemean: item.itemean,
      unit: item.purchaseUnit || item.unit || "جرام",
      price: item.salePrice ?? 0,
      costprice: item.costPrice ?? item.packagePrice ?? item.unitPrice ?? 0,
      priceUnit: item.priceUnit || item.unit || "جرام",
      isPoultry: Boolean(item.isPoultry),
      suppliers: [],
      supplierIds: [],
    };

    setEditingIngredientId(item.id);

    setDetailDraft({
      ...getDefaultCalculation(material),
      catalogId: String(material.id),
      selectedMaterial: material,
      quantity: String(item.quantity ?? ""),
      unit: item.unit || "جرام",
      priceType: item.priceType || "cost",
      supplierId: item.supplierId || "",
      poultryType: item.poultryType || "white",
      calculationType: item.calculationType || "weight",
      packageSize: item.packageSize ?? "",
      packageUnit: item.packageUnit || "جرام",
      pieceMode: item.pieceMode || "weight",
      packagePieces: item.packagePieces || "1",
      pieceWeight: item.pieceWeight || "",
      pieceWeightUnit: item.pieceWeightUnit || "جرام",
    });

    setDetailCatalogSearch("");
    setDetailSearchedMaterials([]);
    setDetailCatalogHasSearched(false);
  };
  const removeDetailIngredient = async (id) => {
    if (!window.confirm("هل تريد حذف هذا المكون من المنتج؟")) return;

    if (!selectedProduct) return;

    const updatedIngredients = (selectedProduct.ingredients || []).filter(
      (item) => item.id !== id,
    );

    const saved = await updateSelectedProduct(updatedIngredients);

    if (saved && editingIngredientId === id) resetDetailDraft();
  };

  /* Statistics Cards */

  const statCards = [
    {
      title: "المنتجات المصنعة",
      value: stats.count.toLocaleString("en-US"),
      description: "عدد المنتجات المحفوظة",
      icon: "📦",
      color: "text-blue-700",
      bg: "bg-blue-50",
    },
    {
      title: "إجمالي المكونات",
      value: stats.ingredientsCount.toLocaleString("en-US"),
      description: "عدد المكونات داخل المنتجات",
      icon: "🧂",
      color: "text-purple-700",
      bg: "bg-purple-50",
    },
    {
      title: "إجمالي الكميات",
      value: `${stats.totalManufacturingQuantity.toFixed(3)} كجم`,
      description: "مجموع الكميات الوزنية للمنتجات المحفوظة",
      icon: "⚖️",
      color: "text-orange-700",
      bg: "bg-orange-50",
    },
    {
      title: "إجمالي تكلفة التصنيع",
      value: money(stats.totalManufacturingCost),
      description: "مجموع تكاليف المنتجات المحفوظة",
      icon: "💰",
      color: "text-green-700",
      bg: "bg-green-50",
    },
  ];

  const updateBulkTaxPercentage = async () => {
    const value = Number(bulkTaxPercentage);

    if (!Number.isFinite(value) || value < 0) {
      alert("أدخل نسبة ضريبة صحيحة ولا تقل عن صفر");
      return;
    }

    const confirmed = window.confirm(
      `سيتم تحديث نسبة الضريبة إلى ${value}% لجميع المنتجات المصنعة غير الدواجن. لن يتم تغيير أي تكلفة أو مكونات. هل تريد المتابعة؟`,
    );
    if (!confirmed) return;

    setIsBulkTaxUpdating(true);
    try {
      const result = await requestData(
        "processedMeals-manufacturing-cost/products/bulk-tax",
        "POST",
        { taxPercentage: value },
      );

      const updatedCount = Number(
        result?.updatedCount ?? result?.data?.updatedCount ?? 0,
      );

      setProducts((previous) =>
        previous.map((product) => ({
          ...product,
          taxPercentage:
            String(product.manufacturingType || "").trim().toLowerCase() === "poultry"
              ? product.taxPercentage
              : value,
        })),
      );

      if (
        selectedProductDetails &&
        String(selectedProductDetails.manufacturingType || "").trim().toLowerCase() !== "poultry"
      ) {
        setSelectedProductDetails((previous) =>
          previous ? { ...previous, taxPercentage: value } : previous,
        );
        setDetailTaxPercentage(String(value));
      }

      setIsBulkTaxModalOpen(false);
      alert(`تم تحديث نسبة الضريبة بنجاح لـ ${updatedCount} منتجًا مصنعًا (باستثناء الدواجن).`);
    } catch (error) {
      console.error("Bulk tax percentage update failed:", error);
      alert(error.message || "تعذر تحديث نسبة الضريبة للمنتجات المصنعة");
    } finally {
      setIsBulkTaxUpdating(false);
    }
  };

  const exportProcessedMealsExchangeCost = async () => {
    if (!exchangeExportDate) return alert("حدد تاريخ أولاً");

    setIsExportingExchangeCost(true);
    try {
      // طلب ملف Excel مباشرةً دون تغيير sendHttpReq المستخدمة في باقي الصفحات.
      const response = await fetch(
        `${API_BASE_URL}/processedMeals-manufacturing-cost/daily-exchange-cost/export?date=${encodeURIComponent(exchangeExportDate)}`,
        {
          method: "GET",
          credentials: "include",
        },
      );

      if (!response.ok) {
        const contentType = response.headers.get("content-type") || "";
        let message = "حدث خطأ أثناء تنفيذ تكلفة الالمنتجات المصنعه";
        try {
          if (contentType.includes("application/json")) {
            const errorData = await response.json();
            message = errorData?.message || message;
          } else {
            const errorText = await response.text();
            message = errorText || message;
          }
        } catch {}
        throw new Error(message);
      }

      const blob = await response.blob();
      if (!blob.size) throw new Error("السيرفر أرجع ملف Excel فارغًا");

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `processedMeals-daily-exchange-cost-${exchangeExportDate}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("processedMeals exchange cost export failed:", error);
      alert(error.message || "تعذر تنفيذ تكلفة الالمنتجات المصنعه");
    } finally {
      setIsExportingExchangeCost(false);
    }
  };

  /* Header */

  const pageHeader = (
    <div className="sticky top-0 z-50">
      <Header user={true} />
    </div>
  );

  /* ------------------------------------------------------------------------ */
  /* Main Page                                                                */
  /* ------------------------------------------------------------------------ */

  return (
    <>
      {pageHeader}

      {isBulkTaxModalOpen && (
        <div className="fixed inset-0 z-120 flex items-center justify-center bg-slate-950/60 p-4">
          <section
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-tax-modal-title"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 id="bulk-tax-modal-title" className="text-xl font-extrabold text-slate-800">
                  تعديل نسبة الضريبة لجميع المنتجات
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  سيتم تطبيق النسبة على أحدث وصفة نشطة لكل منتج مصنع، مع استبعاد منتجات الدواجن.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkTaxModalOpen(false)}
                disabled={isBulkTaxUpdating}
                className="rounded-lg px-3 py-1 text-xl text-slate-400 hover:bg-slate-100"
                aria-label="إغلاق"
              >
                ×
              </button>
            </div>

            <label className="block text-sm font-bold text-slate-700">
              نسبة الضريبة (%)
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={bulkTaxPercentage}
                onChange={(event) => setBulkTaxPercentage(event.target.value)}
                className={`${inputClass} mt-2`}
                placeholder="مثال: 14"
                disabled={isBulkTaxUpdating}
              />
            </label>

            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-800">
              تنبيه: هذا الإجراء يغيّر حقل TaxPercentage فقط. لن يعيد حساب تكلفة التصنيع، ولن يغيّر الخامات أو التعبئة أو مبلغ الخدمة.
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsBulkTaxModalOpen(false)}
                disabled={isBulkTaxUpdating}
                className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={updateBulkTaxPercentage}
                disabled={isBulkTaxUpdating || bulkTaxPercentage.trim() === ""}
                className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isBulkTaxUpdating ? "جارٍ تحديث الضريبة..." : "تطبيق على كل المنتجات"}
              </button>
            </div>
          </section>
        </div>
      )}

      <main
        dir="rtl"
        className="min-h-screen bg-slate-100 px-3 py-6 md:px-6 md:py-8"
      >
        <div className="mx-auto max-w-[1700px]">
          {/* Page Header */}

          <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-2xl shadow-sm">
                🏭
              </div>

              <div>
                <h1 className="text-2xl font-extrabold text-slate-800 md:text-3xl">
                  تكاليف الالمنتجات المصنعه
                </h1>

                <p className="mt-2 text-sm text-slate-500">
                  حساب تكلفة الالمنتجات المصنعه بناءً على أسعار الخامات والكميات المستخدمة
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBulkTaxPercentage("0");
                  setIsBulkTaxModalOpen(true);
                }}
                className="inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-violet-700"
              >
                تعديل ضريبة كل المنتجات
              </button>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 shadow-sm">
                <span>تاريخ التنفيذ</span>
                <input
                  type="date"
                  value={exchangeExportDate}
                  onChange={(event) =>
                    setExchangeExportDate(event.target.value)
                  }
                  className="rounded-lg border border-slate-300 px-2 py-1 text-slate-800 outline-none focus:border-orange-400"
                />
              </label>
              <button
                type="button"
                onClick={exportProcessedMealsExchangeCost}
                disabled={isExportingExchangeCost}
                className="inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isExportingExchangeCost
                  ? "جاري تنفيذ التكلفة..."
                  : "تنفيذ تكلفة"}
              </button>
              <button
                type="button"
                onClick={() =>  navigate("/foodandBeverageManagement/processedMeals")}
                className="inline-flex w-fit items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 shadow-sm transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700"
              >
                <span aria-hidden="true">←</span>
                 العودة لإدارة المنتجات المصنعة
              </button>
            </div>
          </div>

          {/* Data Notice */}

          <div className="mb-6 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
            <span className="text-xl">ℹ️</span>

            <div>
              <p className="font-bold text-blue-800">
                اختيار سعر كل خامة بشكل مستقل
              </p>

              <p className="mt-1 text-sm text-blue-700">
                عند إضافة كل خامة، ستظهر لك أسعار البيع والتكلفة المسجلة في
                قاعدة البيانات، ويمكنك تحديد السعر الذي تريد استخدامه في حساب
                تكلفة الالمنتجات المصنعه.
              </p>
            </div>
          </div>

          {/* Statistics */}

          <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map((stat) => (
              <div
                key={stat.title}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-500">
                      {stat.title}
                    </p>

                    <p
                      className={`mt-3 wrap-break-word text-xl font-extrabold ${stat.color}`}
                    >
                      {stat.value}
                    </p>
                  </div>

                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl ${stat.bg}`}
                  >
                    {stat.icon}
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-400">
                  {stat.description}
                </p>
              </div>
            ))}
          </div>

          {/* Manufacturing Form */}

          <section className="mb-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 md:px-7">
              <div>
                <h2 className="text-lg font-extrabold text-slate-800">
                  {editingId !== null
                    ? "تعديل تكلفة الالمنتجات المصنعه"
                    : "إنشاء تكلفة الالمنتجات المصنعه"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  حدد تاريخ التكلفة، ثم أضف خامات الالمنتجات المصنعه والكميات المستخدمة
                </p>
              </div>

              {editingId !== null && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200"
                >
                  إلغاء التعديل
                </button>
              )}
            </div>

            <form onSubmit={saveProduct} className="p-5 md:p-7">
              {/* Product Name and Date */}

              <div className="mb-7 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    كود الميزان للمنتج المصنع
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={manufacturedProductCode}
                      onChange={(event) => {
                        setManufacturedProductCode(event.target.value);
                        setProductName("");
                        setManufacturedBarcode("");
                        setManufacturedItemean("");
                        setManufacturedProductSearchError("");
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          selectManufacturedProduct();
                        }
                      }}
                      placeholder="اكتب كود الميزان..."
                      className={`${inputClass} min-w-0 flex-1`}
                      autoComplete="off"
                      required
                    />
                    <button
                      type="button"
                      onClick={selectManufacturedProduct}
                      disabled={
                        isSearchingManufacturedProduct ||
                        !manufacturedProductCode.trim()
                      }
                      className="shrink-0 rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-slate-400"
                    >
                      {isSearchingManufacturedProduct ? "جاري البحث..." : "بحث"}
                    </button>
                  </div>
                  {manufacturedProductSearchError && (
                    <p className="mt-2 text-sm font-semibold text-red-600">
                      {manufacturedProductSearchError}
                    </p>
                  )}
                  <label className="mb-2 mt-3 block text-sm font-bold text-slate-700">
                    اسم الالمنتجات المصنعه (من قاعدة بيانات Retail)
                  </label>
                  <input
                    value={productName}
                    readOnly
                    placeholder="سيظهر اسم الالمنتجات المصنعه تلقائيًا بعد البحث بكود الميزان"
                    className={`${inputClass} bg-slate-50`}
                    required
                  />
                  {(manufacturedBarcode || manufacturedItemean) && (
                    <p className="mt-2 text-xs text-slate-500">
                      {manufacturedBarcode
                        ? `Barcode: ${manufacturedBarcode}`
                        : ""}
                      {manufacturedBarcode && manufacturedItemean ? " • " : ""}
                      {manufacturedItemean
                        ? `Itemean: ${manufacturedItemean}`
                        : ""}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    تاريخ حساب التكلفة
                  </label>

                  <input
                    type="date"
                    value={costDate}
                    onChange={(event) => setCostDate(event.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
              </div>

              <div className="mb-7 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-2 block text-sm font-bold text-slate-700">نوع التصنيع</label>
                  <input type="text" value={manufacturingType} onChange={(event) => setManufacturingType(event.target.value)} placeholder="اكتب نوع التصنيع..." className={inputClass} required />
                </div>
              </div>

              {/* Add Ingredient */}

              <div className="mb-6 rounded-2xl border border-orange-100 bg-orange-50/60 p-4 md:p-6">
                <div className="mb-5 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-xl">
                    🧂
                  </div>

                  <div>
                    <h3 className="font-extrabold text-slate-800">
                      إضافة خامة أو مكون
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      اختر طريقة حساب الخامة، ثم أدخل بيانات العبوة والكمية
                      المستخدمة
                    </p>
                  </div>
                </div>
                {editingFormIngredientId !== null && (
                  <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-semibold text-blue-800">
                    أنت الآن تعدّل مكونًا موجودًا. غيّر الكمية أو بيانات العبوة
                    ثم اضغط حفظ تعديل المكون.
                  </div>
                )}
                {renderIngredientSelector(
                  ingredientDraft,
                  setIngredientDraft,
                  filteredCatalog,
                  null,
                  catalogSearch,
                  setCatalogSearch,
                  costDate,
                  () =>
                    searchMaterials(
                      catalogSearch,
                      setSearchedMaterials,
                      setCatalogHasSearched,
                      setIsSearchingCatalog,
                    ),
                  catalogHasSearched,
                  isSearchingCatalog,
                  () => {
                    setSearchedMaterials([]);
                    setCatalogHasSearched(false);
                  },
                )}

                <button
                  type="button"
                  onClick={addIngredient}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700 active:scale-[0.98]"
                >
                  <span className="text-lg">
                    {editingFormIngredientId !== null ? "✓" : "+"}
                  </span>
                  {editingFormIngredientId !== null
                    ? "حفظ تعديل المكون"
                    : "إضافة المكون"}
                </button>

                {editingFormIngredientId !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFormIngredientId(null);
                      resetIngredientDraft();
                    }}
                    className="mr-2 mt-5 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              {/* Ingredients Table */}

              <div className="mb-7 overflow-hidden rounded-xl border border-slate-200">
                <div className="flex flex-col gap-3 bg-slate-50 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-center gap-3">
                    <h3 className="font-extrabold text-slate-800">
                      مكونات المنتج
                    </h3>
                    <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-slate-600 shadow-sm">
                      {ingredients.length +
                        (hasPackagingCost && normalizedPackagingCostPerKg > 0 ? 1 : 0) +
                        (hasServiceAmount && activeServiceAmount > 0 ? 1 : 0) +
                        (hasTaxPercentage && Number(taxPercentage) > 0 ? 1 : 0)}{" "}
                      مكون
                    </span>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="min-w-48 flex-1 text-xs font-bold text-slate-600">
                      تكلفة التعبئة (مبلغ ثابت بالجنيه)
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        inputMode="decimal"
                        value={packagingCostPerKg}
                        onChange={(event) =>
                          setPackagingCostPerKg(event.target.value)
                        }
                        placeholder="مثال: 2"
                        className={`${inputClass} mt-1`}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        const value = Number(packagingCostPerKg);

                        if (!Number.isFinite(value) || value < 0) {
                          alert("أدخل تكلفة تعبئة صحيحة");
                          return;
                        }

                        setPackagingCostPerKg(String(value));
                        setHasPackagingCost(value > 0);

                        if (selectedProduct) {
                          const saved = await updateSelectedProduct(
                            selectedProduct.ingredients || [],
                            value,
                          );

                          if (!saved) return;

                          alert("تم تحديث تكلفة التعبئة بنجاح");
                        }
                      }}
                      disabled={isSaving}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSaving
                        ? "جارٍ الحفظ..."
                        : hasPackagingCost
                          ? "تحديث التعبئة"
                          : "+ إضافة"}
                    </button>
                    <label className="min-w-40 flex-1 text-xs font-bold text-slate-600">
                      مبلغ الخدمة (جنيه)
                      <input type="number" min="0" step="0.01" inputMode="decimal" value={serviceAmount} onChange={(event) => setServiceAmount(event.target.value)} placeholder="مثال: 5" className={`${inputClass} mt-1`} />
                    </label>
                    <button type="button" onClick={() => {
                      const value = Number(serviceAmount);
                      if (!Number.isFinite(value) || value <= 0) { alert("أدخل مبلغ خدمة أكبر من صفر"); return; }
                      setHasServiceAmount(true);
                    }} className="inline-flex h-11 items-center justify-center rounded-xl bg-orange-600 px-5 text-sm font-bold text-white hover:bg-orange-700">
                      {hasServiceAmount ? "تحديث الخدمة ✓" : "+ إضافة"}
                    </button>
                    <label className="min-w-40 flex-1 text-xs font-bold text-slate-600">
                      نسبة الضريبة (%)
                      <input type="number" min="0" step="0.01" inputMode="decimal" value={taxPercentage} onChange={(event) => setTaxPercentage(event.target.value)} placeholder="مثال: 14" className={`${inputClass} mt-1`} />
                    </label>
                    <button type="button" onClick={() => {
                      const value = Number(taxPercentage);
                      if (!Number.isFinite(value) || value <= 0) { alert("أدخل نسبة ضريبة أكبر من صفر"); return; }
                      setHasTaxPercentage(true);
                    }} className="inline-flex h-11 items-center justify-center rounded-xl bg-blue-600 px-5 text-sm font-bold text-white hover:bg-blue-700">
                      {hasTaxPercentage ? "تحديث الضريبة ✓" : "+ إضافة"}
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-262.5 border-separate border-spacing-0 text-right">
                    <thead>
                      <tr className="bg-slate-800 text-white">
                        <th className="whitespace-nowrap px-4 py-3 text-sm">
                          #
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-sm">
                          اسم الخامة
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-sm">
                          المورد / المصدر
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-sm">
                          نوع البورصة
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-sm">
                          السعر المستخدم
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-sm">
                          الكمية
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-sm">
                          الوحدة
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-sm">
                          التكلفة
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-center text-sm">
                          الإجراءات
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {ingredients.map((item, index) => (
                        <tr
                          key={item.id}
                          className="transition hover:bg-orange-50/50"
                        >
                          <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-400">
                            {index + 1}
                          </td>

                          <td className="border-b border-slate-100 px-4 py-4 font-bold text-slate-800">
                            <div>{item.name}</div>
                          </td>

                          <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-600">
                            {item.supplierName || item.priceSource || "—"}
                          </td>

                          <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-600">
                            {item.poultryTypeLabel || "—"}
                          </td>

                          <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-600">
                            {money(item.unitPrice)} جنيه /{" "}
                            {item.priceUnit || "وحدة"}
                          </td>

                          <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-600">
                            {item.quantity}
                          </td>

                          <td className="border-b border-slate-100 px-4 py-4">
                            <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                              {item.unit}
                            </span>
                          </td>

                          <td className="border-b border-slate-100 px-4 py-4 text-sm font-bold text-slate-700">
                            {money(item.totalCost)} جنيه
                          </td>

                          <td className="border-b border-slate-100 px-4 py-4">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => editIngredient(item)}
                                className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                              >
                                تعديل
                              </button>

                              <button
                                type="button"
                                onClick={() => removeIngredient(item.id)}
                                className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-100"
                              >
                                حذف
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}

                      {hasPackagingCost && normalizedPackagingCostPerKg > 0 && (
                        <tr className="bg-emerald-50/70">
                          <td className="border-b border-emerald-100 px-4 py-4 text-sm text-slate-400">
                            {ingredients.length + 1}
                          </td>
                          <td className="border-b border-emerald-100 px-4 py-4 font-bold text-emerald-800">
                            <div className="flex items-center gap-2">
                              <span>📦</span>
                              <span>تكلفة التعبئة</span>
                            </div>
                            <span className="mt-1 inline-flex rounded-md bg-emerald-100 px-2 py-1 text-[10px] font-bold text-emerald-700">
                              مبلغ ثابت يُضاف مرة واحدة
                            </span>
                          </td>
                          <td className="border-b border-emerald-100 px-4 py-4 text-sm text-slate-600">
                            تعبئة المنتج
                          </td>
                          <td className="border-b border-emerald-100 px-4 py-4 text-sm text-slate-600">
                            —
                          </td>
                          <td className="border-b border-emerald-100 px-4 py-4 text-sm text-slate-600">
                            {money(normalizedPackagingCostPerKg)} جنيه
                          </td>
                          <td className="border-b border-emerald-100 px-4 py-4 text-sm text-slate-400">
                            —
                          </td>
                          <td className="border-b border-emerald-100 px-4 py-4">
                            <span className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700">
                              مرة واحدة
                            </span>
                          </td>
                          <td className="border-b border-emerald-100 px-4 py-4 text-sm font-extrabold text-emerald-700">
                            تُضاف إلى إجمالي تكلفة المنتج
                          </td>
                          <td className="border-b border-emerald-100 px-4 py-4 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setHasPackagingCost(false);
                                setPackagingCostPerKg("0");
                              }}
                              className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-100"
                            >
                              حذف
                            </button>
                          </td>
                        </tr>
                      )}

                      {hasServiceAmount && activeServiceAmount > 0 && (
                        <tr className="bg-orange-50/80">
                          <td className="border-b border-orange-100 px-4 py-4 text-sm text-slate-400">{ingredients.length + (hasPackagingCost && normalizedPackagingCostPerKg > 0 ? 2 : 1)}</td>
                          <td className="border-b border-orange-100 px-4 py-4 font-bold text-orange-800">🛠️ مبلغ الخدمة</td>
                          <td className="border-b border-orange-100 px-4 py-4 text-sm text-slate-600">خدمة تصنيع</td>
                          <td className="border-b border-orange-100 px-4 py-4 text-sm text-slate-600">—</td>
                          <td className="border-b border-orange-100 px-4 py-4 text-sm text-slate-600">—</td>
                          <td className="border-b border-orange-100 px-4 py-4 text-sm text-slate-600">1</td>
                          <td className="border-b border-orange-100 px-4 py-4 text-sm text-slate-600">مرة واحدة</td>
                          <td className="border-b border-orange-100 px-4 py-4 text-sm font-extrabold text-orange-700">{money(activeServiceAmount)} جنيه</td>
                          <td className="border-b border-orange-100 px-4 py-4 text-center"><button type="button" onClick={() => setHasServiceAmount(false)} className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-100">حذف</button></td>
                        </tr>
                      )}

                      {hasTaxPercentage && Number(taxPercentage) > 0 && (
                        <tr className="bg-blue-50/80">
                          <td className="border-b border-blue-100 px-4 py-4 text-sm text-slate-400">{ingredients.length + (hasPackagingCost && normalizedPackagingCostPerKg > 0 ? 2 : 1) + (hasServiceAmount && activeServiceAmount > 0 ? 1 : 0)}</td>
                          <td className="border-b border-blue-100 px-4 py-4 font-bold text-blue-800">🧾 نسبة الضريبة</td>
                          <td className="border-b border-blue-100 px-4 py-4 text-sm text-slate-600">ضريبة المنتج</td>
                          <td className="border-b border-blue-100 px-4 py-4 text-sm text-slate-600">—</td>
                          <td className="border-b border-blue-100 px-4 py-4 text-sm text-slate-600">—</td>
                          <td className="border-b border-blue-100 px-4 py-4 text-sm text-slate-600">{money(Number(taxPercentage))}%</td>
                          <td className="border-b border-blue-100 px-4 py-4 text-sm text-slate-600">نسبة مئوية</td>
                          <td className="border-b border-blue-100 px-4 py-4 text-sm font-bold text-blue-700">لا تدخل في إجمالي التكلفة حاليًا</td>
                          <td className="border-b border-blue-100 px-4 py-4 text-center"><button type="button" onClick={() => setHasTaxPercentage(false)} className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-100">حذف</button></td>
                        </tr>
                      )}

                      {ingredients.length === 0 &&
                        (!hasPackagingCost || normalizedPackagingCostPerKg <= 0) &&
                        (!hasServiceAmount || activeServiceAmount <= 0) &&
                        (!hasTaxPercentage || Number(taxPercentage) <= 0) && (
                          <tr>
                            <td colSpan={9} className="px-4 py-12 text-center">
                              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-2xl">
                                🧂
                              </div>

                              <p className="mt-3 font-bold text-slate-600">
                                لم تتم إضافة مكونات بعد
                              </p>

                              <p className="mt-1 text-sm text-slate-400">
                                أضف الخامات أو تكلفة التعبئة أو مبلغ الخدمة أو نسبة الضريبة من الأعلى
                              </p>
                            </td>
                          </tr>
                        )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Calculation Summary */}

              <div className="mb-7">
                <div className="mb-4 flex items-center gap-2">
                  <span className="text-xl">🧮</span>

                  <h3 className="font-extrabold text-slate-800">
                    ملخص تكلفة التصنيع
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-xl border border-blue-100 bg-blue-50 p-5">
                    <p className="text-sm font-medium text-blue-700">
                      إجمالي الكمية الوزنية
                    </p>

                    <p className="mt-3 text-2xl font-extrabold text-blue-800">
                      {totalQuantityKg.toFixed(3)}
                      <span className="mr-2 text-sm font-bold">كيلو</span>
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                    <p className="text-sm font-medium text-slate-500">
                      إجمالي تكلفة الخامات
                    </p>

                    <p className="mt-3 text-2xl font-extrabold text-slate-800">
                      {money(rawTotalCost)}
                      <span className="mr-2 text-sm font-bold text-slate-500">
                        جنيه
                      </span>
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
                    <p className="text-sm font-medium text-emerald-700">
                      إجمالي تكلفة التعبئة
                    </p>

                    <p className="mt-3 text-2xl font-extrabold text-emerald-800">
                      {money(packagingTotalCost)}
                      <span className="mr-2 text-sm font-bold">جنيه</span>
                    </p>
                  </div>

                  <div className="rounded-xl border border-orange-200 bg-orange-50 p-5">
                    <p className="text-sm font-medium text-orange-700">
                      إجمالي التكلفة النهائية
                    </p>

                    <p className="mt-3 text-2xl font-extrabold text-orange-700">
                      {money(totalCost)}
                      <span className="mr-2 text-sm font-bold">جنيه</span>
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-400">
                  تكلفة خامة الدواجن = سعر المورد من البورصة × معامل المورد
                  والفرع × الكمية بالكيلو. السعر المعدل للمورد يحل محل السعر
                  الأساسي عند وجوده.
                </p>
              </div>

              {/* Form Actions */}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-8 py-3 font-bold text-white shadow-sm transition hover:bg-orange-700 hover:shadow-md active:scale-[0.98]"
                >
                  <span>{editingId !== null ? "✓" : "+"}</span>

                  {isSaving
                    ? "جارٍ الحفظ..."
                    : editingId !== null
                      ? "حفظ تعديلات المنتج"
                      : "حفظ المنتج وتكلفته"}
                </button>

                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-slate-200 bg-white px-6 py-3 font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  تفريغ النموذج
                </button>
              </div>
            </form>
          </section>

          {/* Saved Products */}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-5 md:flex-row md:items-center md:justify-between md:px-7">
              <div>
                <h2 className="text-lg font-extrabold text-slate-800">
                  المنتجات المصنعة
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  عرض وإدارة المنتجات التي تم حساب تكلفتها
                </p>
              </div>

              <div className="relative w-full md:max-w-sm">
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400">
                  🔍
                </span>

                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="ابحث باسم المنتج أو كود الميزان أو الباركود..."
                  className={`${inputClass} pr-11`}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-5 py-3 text-xs text-slate-500 md:px-7">
              <span>
                عدد النتائج:{" "}
                <strong className="text-slate-800">
                  {filteredProducts.length}
                </strong>
              </span>

              <span>جميع التكاليف بالجنيه المصري</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-262.5 border-separate border-spacing-0 text-right">
                <thead>
                  <tr className="bg-slate-800 text-white">
                    <th className="whitespace-nowrap px-4 py-4 text-sm">#</th>
                    <th className="whitespace-nowrap px-4 py-4 text-sm">
                      اسم المنتج
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 text-sm">
                      تاريخ التكلفة
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 text-sm">
                      عدد المكونات
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 text-sm">
                      إجمالي الكمية
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 text-sm">
                      إجمالي التكلفة
                    </th>
                    <th className="whitespace-nowrap px-4 py-4 text-center text-sm">
                      الإجراءات
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredProducts.map((item, index) => {
                    return (
                      <tr
                        key={item.id}
                        className="transition hover:bg-orange-50/50"
                      >
                        <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-400">
                          {index + 1}
                        </td>

                        <td className="border-b border-slate-100 px-4 py-4 font-bold text-slate-800">
                          {item.name}
                        </td>

                        <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-600">
                          {item.costDate || "—"}
                        </td>

                        <td className="border-b border-slate-100 px-4 py-4">
                          <button
                            type="button"
                            onClick={() => openDetailsModal(item)}
                            className="rounded-lg bg-purple-50 px-3 py-2 text-xs font-bold text-purple-700 transition hover:bg-purple-100 hover:underline"
                            title="عرض وإدارة مكونات المنتج"
                          >
                            {item.ingredients?.length || 0} مكون ←
                          </button>
                        </td>

                        <td className="whitespace-nowrap border-b border-slate-100 px-4 py-4 text-sm text-slate-600">
                          {Number(item.totalQuantityKg || 0).toFixed(3)} كيلو
                        </td>

                        <td className="whitespace-nowrap border-b border-slate-100 px-4 py-4 text-sm font-semibold text-slate-700">
                          {money(item.totalCost)} جنيه
                        </td>

                        <td className="border-b border-slate-100 px-4 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => editProduct(item)}
                              className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
                            >
                              تعديل
                            </button>

                            <button
                              type="button"
                              onClick={() => deleteProduct(item.id)}
                              className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-600 transition hover:bg-red-100"
                            >
                              حذف
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredProducts.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-5 py-16 text-center">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-3xl">
                          🏭
                        </div>

                        <p className="mt-4 font-bold text-slate-600">
                          {search
                            ? "لا توجد نتائج مطابقة للبحث"
                            : "لا توجد منتجات مصنعة مسجلة"}
                        </p>

                        <p className="mt-2 text-sm text-slate-400">
                          {search
                            ? "جرّب البحث باسم المنتج أو كود الميزان أو الباركود"
                            : "ابدأ بإنشاء صنف المنتجات المصنعه وإضافة مكوناته"}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-slate-100 bg-slate-50 px-5 py-4 text-xs text-slate-400 md:px-7">
              بيانات المنتجات ووصفات التصنيع وتكاليفها محفوظة في قاعدة بيانات
              SQL Server.
            </div>
          </section>
        </div>
      </main>

      {/* Components Details Modal */}

      {selectedProductId !== null && (
        <div
          dir="rtl"
          className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeDetailsModal();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="components-modal-title"
            className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-slate-100 shadow-2xl"
          >
            {/* Modal Header */}

            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-xl">
                  🧂
                </div>

                <div className="min-w-0">
                  <h2
                    id="components-modal-title"
                    className="text-lg font-extrabold text-slate-800 sm:text-xl"
                  >
                    مكونات المنتج
                  </h2>

                  <p className="mt-1 truncate text-sm text-slate-500">
                    {selectedProduct.name}
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    تاريخ التكلفة: {selectedProduct.costDate || "بدون تاريخ"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeDetailsModal}
                aria-label="إغلاق النافذة"
                title="إغلاق"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-2xl text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              >
                ×
              </button>
            </div>

            {/* Modal Content */}

            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5 md:p-6">
              {isLoadingDetails && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50 p-8 text-center font-bold text-blue-700">
                  جارٍ تحميل بيانات ومكونات المنتج...
                </div>
              )}

              {!isLoadingDetails && detailsError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center">
                  <p className="font-bold text-red-700">{detailsError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      const product = products.find(
                        (item) => String(item.id) === String(selectedProductId),
                      );
                      if (product) openDetailsModal(product);
                    }}
                    className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              )}

              {!isLoadingDetails && !detailsError && selectedProduct && (
                <>
                  {/* Product Summary */}

                  <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
                      <p className="text-sm text-slate-500">عدد المكونات</p>

                      <p className="mt-2 text-2xl font-extrabold text-blue-700">
                        {selectedProduct.ingredients?.length || 0}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-green-100 bg-white p-4 shadow-sm">
                      <p className="text-sm text-slate-500">إجمالي التكلفة</p>

                      <p className="mt-2 text-xl font-extrabold text-green-700">
                        {money(selectedProduct.totalCost)} جنيه
                      </p>
                    </div>

                    <div className="rounded-2xl border border-orange-100 bg-white p-4 shadow-sm">
                      <p className="text-sm text-slate-500">إجمالي تكلفة التعبئة</p>

                      <p className="mt-2 text-xl font-extrabold text-orange-700">
                        {money(selectedProduct.packagingTotalCost ?? Number(selectedProduct.packagingCostPerKg || 0))} جنيه
                      </p>
                    </div>
                  </div>

                  {/* Add/Edit Component */}

                  <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
                      <h3 className="font-extrabold text-slate-800">
                        {editingIngredientId !== null
                          ? "تعديل مكون"
                          : "إضافة مكون جديد"}
                      </h3>

                      <p className="mt-1 text-sm text-slate-500">
                        سعر المكون الجديد يُحسب وفق تاريخ تكلفة المنتج المحفوظ.
                      </p>
                    </div>

                    <form
                      onSubmit={saveDetailIngredient}
                      className="p-4 sm:p-5"
                    >
                      {renderIngredientSelector(
                        detailDraft,
                        setDetailDraft,
                        filteredDetailCatalog,
                        selectedDetailMaterial,
                        detailCatalogSearch,
                        setDetailCatalogSearch,
                        selectedProduct.costDate || getTodayDate(),
                        () =>
                          searchMaterials(
                            detailCatalogSearch,
                            setDetailSearchedMaterials,
                            setDetailCatalogHasSearched,
                            setIsSearchingDetailCatalog,
                          ),
                        detailCatalogHasSearched,
                        isSearchingDetailCatalog,
                        () => {
                          setDetailSearchedMaterials([]);
                          setDetailCatalogHasSearched(false);
                        },
                      )}

                      <div className="mt-5 flex flex-wrap gap-3">
                        <button
                          type="submit"
                          className="rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-700"
                        >
                          {editingIngredientId !== null
                            ? "حفظ التعديل"
                            : "+ إضافة المكون"}
                        </button>

                        {editingIngredientId !== null && (
                          <button
                            type="button"
                            onClick={resetDetailDraft}
                            className="rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
                          >
                            إلغاء التعديل
                          </button>
                        )}
                      </div>
                    </form>
                  </section>

                  {/* Packaging Cost Editor */}

                  <section className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-xl">
                        📦
                      </div>
                      <div>
                        <h3 className="font-extrabold text-emerald-900">
                          تكلفة التعبئة
                        </h3>
                        <p className="mt-1 text-xs text-emerald-700">
                          تعديل مبلغ التعبئة الثابت للمنتج المصنع
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                      <label className="flex-1 text-sm font-bold text-slate-700">
                        تكلفة التعبئة (مبلغ ثابت بالجنيه)
                        <input
                          type="number"
                          min="0"
                          step="0.001"
                          inputMode="decimal"
                          value={detailPackagingCostPerKg}
                          onChange={(event) =>
                            setDetailPackagingCostPerKg(event.target.value)
                          }
                          id="detail-packaging-cost-input"
                          className={`${inputClass} mt-2`}
                          placeholder="مثال: 2.50"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          updateSelectedProduct(
                            selectedProduct.ingredients || [],
                            detailPackagingCostPerKg,
                          )
                        }
                        className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isSaving ? "جارٍ الحفظ..." : "حفظ تكلفة التعبئة"}
                      </button>
                    </div>
                    <p className="mt-3 text-xs text-slate-500">
                      تُضاف هذه القيمة مباشرةً إلى تكلفة كل كيلو، ولا تؤثر على
                      إجمالي كمية الإنتاج.
                    </p>
                  </section>

                  {/* Service Amount and Tax Editors inside details modal */}
                  <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5">
                      <h3 className="font-extrabold text-amber-900">مبلغ الخدمة</h3>
                      <p className="mt-1 text-xs text-amber-700">مبلغ ثابت يُضاف مرة واحدة إلى إجمالي التكلفة.</p>
                      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
                        <label className="flex-1 text-sm font-bold text-slate-700">
                          مبلغ الخدمة (جنيه)
                          <input
                            id="detail-service-amount-input"
                            type="number"
                            min="0"
                            step="0.01"
                            value={detailServiceAmount}
                            onChange={(event) => setDetailServiceAmount(event.target.value)}
                            className={`${inputClass} mt-2`}
                            placeholder="مثال: 5"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => updateSelectedProduct(
                            selectedProduct.ingredients || [],
                            detailPackagingCostPerKg,
                            detailServiceAmount,
                            detailTaxPercentage,
                          )}
                          className="rounded-xl bg-amber-600 px-5 py-3 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                        >
                          {isSaving ? "جارٍ الحفظ..." : "حفظ مبلغ الخدمة"}
                        </button>
                      </div>
                    </section>

                    <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5">
                      <h3 className="font-extrabold text-violet-900">نسبة الضريبة</h3>
                      <p className="mt-1 text-xs text-violet-700">تُحفظ وتظهر في الجدول، ولا تدخل في إجمالي التكلفة حاليًا.</p>
                      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
                        <label className="flex-1 text-sm font-bold text-slate-700">
                          نسبة الضريبة (%)
                          <input
                            id="detail-tax-percentage-input"
                            type="number"
                            min="0"
                            step="0.01"
                            value={detailTaxPercentage}
                            onChange={(event) => setDetailTaxPercentage(event.target.value)}
                            className={`${inputClass} mt-2`}
                            placeholder="مثال: 14"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => updateSelectedProduct(
                            selectedProduct.ingredients || [],
                            detailPackagingCostPerKg,
                            detailServiceAmount,
                            detailTaxPercentage,
                          )}
                          className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white hover:bg-violet-700 disabled:opacity-50"
                        >
                          {isSaving ? "جارٍ الحفظ..." : "حفظ نسبة الضريبة"}
                        </button>
                      </div>
                    </section>
                  </div>

                  {/* Components Table */}

                  <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
                      <h3 className="font-extrabold text-slate-800">
                        قائمة مكونات {selectedProduct.name}
                      </h3>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-250 border-separate border-spacing-0 text-right">
                        <thead>
                          <tr className="bg-slate-800 text-white">
                            <th className="whitespace-nowrap px-4 py-4 text-sm">
                              #
                            </th>
                            <th className="whitespace-nowrap px-4 py-4 text-sm">
                              اسم الخامة
                            </th>
                            <th className="whitespace-nowrap px-4 py-4 text-sm">
                              المورد / المصدر
                            </th>
                            <th className="whitespace-nowrap px-4 py-4 text-sm">
                              نوع البورصة
                            </th>
                            <th className="whitespace-nowrap px-4 py-4 text-sm">
                              سعر الوحدة
                            </th>
                            <th className="whitespace-nowrap px-4 py-4 text-sm">
                              الكمية
                            </th>
                            <th className="whitespace-nowrap px-4 py-4 text-sm">
                              الوحدة
                            </th>
                            <th className="whitespace-nowrap px-4 py-4 text-sm">
                              إجمالي التكلفة
                            </th>
                            <th className="whitespace-nowrap px-4 py-4 text-center text-sm">
                              الإجراءات
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {(selectedProduct.ingredients || []).map(
                            (item, index) => (
                              <tr
                                key={item.id}
                                className="transition hover:bg-orange-50/50"
                              >
                                <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-400">
                                  {index + 1}
                                </td>

                                <td className="border-b border-slate-100 px-4 py-4 font-bold text-slate-800">
                                  {item.name}
                                </td>

                                <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-600">
                                  {item.supplierName || item.priceSource || "—"}
                                </td>

                                <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-600">
                                  {item.poultryTypeLabel || "—"}
                                </td>

                                <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-600">
                                  {money(item.unitPrice)} جنيه /{" "}
                                  {item.priceUnit || "وحدة"}
                                </td>

                                <td className="border-b border-slate-100 px-4 py-4 text-sm text-slate-600">
                                  {item.quantity}
                                </td>

                                <td className="border-b border-slate-100 px-4 py-4">
                                  <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                                    {item.unit}
                                  </span>
                                </td>

                                <td className="border-b border-slate-100 px-4 py-4 text-sm font-extrabold text-green-700">
                                  {money(item.totalCost)} جنيه
                                </td>

                                <td className="border-b border-slate-100 px-4 py-4">
                                  <div className="flex items-center justify-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => editDetailIngredient(item)}
                                      className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                                    >
                                      تعديل
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        removeDetailIngredient(item.id)
                                      }
                                      className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-100"
                                    >
                                      حذف
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ),
                          )}

                          {Number(selectedProduct.packagingCostPerKg || 0) >
                            0 && (
                            <tr className="bg-emerald-50/70">
                              <td className="border-b border-emerald-100 px-4 py-4 text-sm text-slate-400">
                                {(selectedProduct.ingredients || []).length + 1}
                              </td>
                              <td className="border-b border-emerald-100 px-4 py-4 font-bold text-emerald-800">
                                📦 تكلفة التعبئة
                              </td>
                              <td className="border-b border-emerald-100 px-4 py-4 text-sm text-slate-600">
                                تعبئة المنتج
                              </td>
                              <td className="border-b border-emerald-100 px-4 py-4 text-sm text-slate-600">
                                —
                              </td>
                              <td className="border-b border-emerald-100 px-4 py-4 text-sm text-slate-600">
                                {money(selectedProduct.packagingCostPerKg)} جنيه
                                / كيلو
                              </td>
                              <td className="border-b border-emerald-100 px-4 py-4 text-sm text-slate-400">
                                —
                              </td>
                              <td className="border-b border-emerald-100 px-4 py-4">
                                <span className="rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700">
                                  مرة واحدة
                                </span>
                              </td>
                              <td className="border-b border-emerald-100 px-4 py-4 text-sm font-extrabold text-emerald-700">
                                تُضاف إلى إجمالي تكلفة المنتج
                              </td>
                              <td className="border-b border-emerald-100 px-4 py-4">
                                <div className="flex items-center justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDetailPackagingCostPerKg(
                                        String(
                                          selectedProduct.packagingCostPerKg ??
                                            0,
                                        ),
                                      );
                                      document
                                        .getElementById(
                                          "detail-packaging-cost-input",
                                        )
                                        ?.scrollIntoView({
                                          behavior: "smooth",
                                          block: "center",
                                        });
                                      document
                                        .getElementById(
                                          "detail-packaging-cost-input",
                                        )
                                        ?.focus();
                                    }}
                                    className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                                  >
                                    تعديل
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={async () => {
                                      if (
                                        !window.confirm(
                                          "هل تريد حذف تكلفة التعبئة من هذا المنتج؟",
                                        )
                                      )
                                        return;
                                      const saved = await updateSelectedProduct(
                                        selectedProduct.ingredients || [],
                                        0,
                                      );
                                      if (saved) {
                                        setDetailPackagingCostPerKg("0");
                                        setSelectedProductDetails((previous) =>
                                          previous
                                            ? {
                                                ...previous,
                                                packagingCostPerKg: 0,
                                              }
                                            : previous,
                                        );
                                        alert("تم حذف تكلفة التعبئة");
                                      }
                                    }}
                                    className="rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    حذف
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}

                          {Number(selectedProduct.serviceAmount || 0) > 0 && (
                            <tr className="bg-amber-50/70">
                              <td className="border-b border-amber-100 px-4 py-4 text-sm text-slate-400">
                                {(selectedProduct.ingredients || []).length + (Number(selectedProduct.packagingCostPerKg || 0) > 0 ? 2 : 1)}
                              </td>
                              <td className="border-b border-amber-100 px-4 py-4 font-bold text-amber-800">💼 مبلغ الخدمة</td>
                              <td className="border-b border-amber-100 px-4 py-4 text-sm text-slate-600">خدمة المنتج</td>
                              <td className="border-b border-amber-100 px-4 py-4 text-sm text-slate-600">—</td>
                              <td className="border-b border-amber-100 px-4 py-4 text-sm text-slate-600">{money(selectedProduct.serviceAmount)} جنيه</td>
                              <td className="border-b border-amber-100 px-4 py-4 text-sm text-slate-400">—</td>
                              <td className="border-b border-amber-100 px-4 py-4">مرة واحدة</td>
                              <td className="border-b border-amber-100 px-4 py-4 text-sm font-extrabold text-amber-700">{money(selectedProduct.serviceAmount)} جنيه</td>
                              <td className="border-b border-amber-100 px-4 py-4 text-center">
                                <button type="button" onClick={() => document.getElementById("detail-service-amount-input")?.scrollIntoView({ behavior: "smooth", block: "center" })} className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">تعديل</button>
                              </td>
                            </tr>
                          )}

                          {Number(selectedProduct.taxPercentage || 0) > 0 && (
                            <tr className="bg-violet-50/70">
                              <td className="border-b border-violet-100 px-4 py-4 text-sm text-slate-400">
                                {(selectedProduct.ingredients || []).length + (Number(selectedProduct.packagingCostPerKg || 0) > 0 ? 2 : 1) + (Number(selectedProduct.serviceAmount || 0) > 0 ? 1 : 0)}
                              </td>
                              <td className="border-b border-violet-100 px-4 py-4 font-bold text-violet-800">٪ نسبة الضريبة</td>
                              <td className="border-b border-violet-100 px-4 py-4 text-sm text-slate-600">ضريبة المنتج</td>
                              <td className="border-b border-violet-100 px-4 py-4 text-sm text-slate-600">—</td>
                              <td className="border-b border-violet-100 px-4 py-4 text-sm text-slate-600">{money(selectedProduct.taxPercentage)}%</td>
                              <td className="border-b border-violet-100 px-4 py-4 text-sm text-slate-400">—</td>
                              <td className="border-b border-violet-100 px-4 py-4">نسبة مئوية</td>
                              <td className="border-b border-violet-100 px-4 py-4 text-sm font-bold text-violet-700">لا تدخل في إجمالي التكلفة حاليًا</td>
                              <td className="border-b border-violet-100 px-4 py-4 text-center">
                                <button type="button" onClick={() => document.getElementById("detail-tax-percentage-input")?.scrollIntoView({ behavior: "smooth", block: "center" })} className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">تعديل</button>
                              </td>
                            </tr>
                          )}

                          {(selectedProduct.ingredients || []).length === 0 &&
                            Number(selectedProduct.packagingCostPerKg || 0) <= 0 &&
                            Number(selectedProduct.serviceAmount || 0) <= 0 &&
                            Number(selectedProduct.taxPercentage || 0) <= 0 && (
                              <tr>
                                <td
                                  colSpan={9}
                                  className="px-5 py-14 text-center"
                                >
                                  <div className="text-4xl">🧂</div>

                                  <p className="mt-3 font-bold text-slate-600">
                                    لا توجد مكونات لهذا المنتج
                                  </p>

                                  <p className="mt-1 text-sm text-slate-400">
                                    يمكنك إضافة مكونات من النموذج بالأعلى
                                  </p>
                                </td>
                              </tr>
                            )}
                        </tbody>
                      </table>
                    </div>

                    {/* Cost Summary */}

                    <div className="grid grid-cols-1 gap-4 border-t border-slate-100 bg-slate-50 p-4 sm:grid-cols-3 sm:p-5">
                      <div>
                        <p className="text-xs text-slate-500">
                          إجمالي الكمية الوزنية
                        </p>

                        <p className="mt-1 font-extrabold text-slate-800">
                          {Number(selectedProduct.totalQuantityKg || 0).toFixed(
                            3,
                          )}{" "}
                          كيلو
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">إجمالي التكلفة</p>

                        <p className="mt-1 font-extrabold text-green-700">
                          {money(selectedProduct.totalCost)} جنيه
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          إجمالي تكلفة التعبئة
                        </p>

                        <p className="mt-1 font-extrabold text-orange-700">
                          {money(selectedProduct.packagingTotalCost ?? Number(selectedProduct.packagingCostPerKg || 0))} جنيه
                        </p>
                      </div>
                    </div>
                  </section>
                </>
              )}
            </div>

            {/* Modal Footer */}

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
              <p className="text-xs text-slate-400">
                الأسعار المسجلة للمكونات القديمة لا تتغير بتحديث البورصة.
              </p>

              <button
                type="button"
                onClick={closeDetailsModal}
                className="rounded-xl bg-slate-800 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700"
              >
                العودة للمنتجات
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export default processedMealsManufacturingCost;
