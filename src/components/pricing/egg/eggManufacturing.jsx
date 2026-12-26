import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../header.jsx";
import { sendHttpReq } from "../../../lib/httpHandler.jsx";
import {
  ArrowRight,
  Egg,
  Plus,
  Save,
  Trash2,
  Pencil,
  RefreshCw,
  Search,
  Package,
  Calculator,
  CalendarDays,
  Barcode,
  ChefHat,
  Layers3,
  Wallet,
  CircleCheck,
  X,
  ClipboardList,
  Utensils,
  Sparkles,
  TrendingUp,
  Scale,
  CookingPot,
  Check,
  Hash,
  Box,
} from "lucide-react";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const money = (v) =>
  Number(v || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const blank = () => ({
  eggBarcode: "",
  eggItemean: "",
  eggProductName: "",
  packagePrice: "",
  eggsInPackage: "",
  eggsUsed: "",
  costPerEgg: 0,
  totalCost: 0,
});

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-amber-300 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10";

const labelClass = "mb-2 block text-xs font-bold text-slate-600";

function Field({ label, icon: Icon, children, hint }) {
  return (
    <div className="min-w-0">
      <label className={labelClass}>{label}</label>
      <div className="relative">
        {Icon && (
          <Icon
            size={16}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
        )}
        {children}
      </div>
      {hint && <p className="mt-1.5 text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}

function SectionTitle({ number, title, description, icon: Icon, action }) {
  return (
    <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <Icon size={21} />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-extrabold tracking-widest text-amber-600">
              {number}
            </span>
            <h2 className="text-base font-extrabold text-slate-800 sm:text-lg">
              {title}
            </h2>
          </div>
          <p className="mt-1 text-xs leading-6 text-slate-400">{description}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

function MetricCard({ title, value, suffix, icon: Icon, color, subtitle }) {
  const styles = {
    amber: "bg-amber-50 text-amber-600 ring-amber-100",
    emerald: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    slate: "bg-slate-100 text-slate-600 ring-slate-200",
    orange: "bg-orange-50 text-orange-600 ring-orange-100",
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
      <div className="absolute -left-7 -top-7 h-24 w-24 rounded-full bg-slate-50" />
      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-slate-500">{title}</p>
          <div
            className={`rounded-xl p-2 ring-1 ${styles[color] || styles.amber}`}
          >
            <Icon size={17} />
          </div>
        </div>
        <div className="mt-4 flex items-baseline gap-1.5">
          <span className="text-2xl font-black tracking-tight text-slate-800 sm:text-3xl">
            {value}
          </span>
          {suffix && (
            <span className="text-xs font-bold text-slate-400">{suffix}</span>
          )}
        </div>
        {subtitle && (
          <p className="mt-2 text-[11px] text-slate-400">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

export default function EggManufacturing() {
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState(null);

  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [itemean, setItemean] = useState("");
  const [manufacturedBarcodeLoading, setManufacturedBarcodeLoading] =
    useState(false);
  const [manufacturedProductFound, setManufacturedProductFound] =
    useState(false);

  const [costDate, setCostDate] = useState(today());
  const [outputQuantity, setOutputQuantity] = useState("1");
  const [packagingAmount, setPackagingAmount] = useState("0");

  const [eggBarcode, setEggBarcode] = useState("");
  const [eggLoading, setEggLoading] = useState(false);
  const [eggProduct, setEggProduct] = useState(null);
  const [eggsInPackage, setEggsInPackage] = useState("");
  const [eggsUsed, setEggsUsed] = useState("");
  const [ingredients, setIngredients] = useState([]);

  const [productSearch, setProductSearch] = useState("");

  const totalIngredientsCost = useMemo(
    () =>
      ingredients.reduce((sum, item) => sum + Number(item.totalCost || 0), 0),
    [ingredients],
  );

  const packaging = Math.max(0, Number(packagingAmount) || 0);
  const totalCost = totalIngredientsCost + packaging;

  const quantity = Number(outputQuantity);
  const unitCost = quantity > 0 ? totalCost / quantity : 0;

  const filteredProducts = useMemo(() => {
    const query = productSearch.trim().toLowerCase();

    if (!query) return products;

    return products.filter((product) =>
      [product.name, product.barcode, product.itemean].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query),
      ),
    );
  }, [products, productSearch]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await sendHttpReq("egg-manufacturing/products");

      if (!result?.success) {
        throw new Error(result?.message || "تعذر تحميل منتجات تصنيع البيض");
      }

      setProducts(result.products || []);
    } catch (e) {
      setError(e.message || "حدث خطأ أثناء تحميل البيانات");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const reset = () => {
    setEditingId(null);
    setName("");
    setBarcode("");
    setItemean("");
    setManufacturedBarcodeLoading(false);
    setManufacturedProductFound(false);
    setCostDate(today());
    setOutputQuantity("1");
    setPackagingAmount("0");
    setEggBarcode("");
    setEggProduct(null);
    setEggsInPackage("");
    setEggsUsed("");
    setIngredients([]);
    setError("");
  };

  const findManufacturedProduct = async () => {
    const searchBarcode = barcode.trim();

    if (!searchBarcode) {
      setError("أدخل باركود المنتج المصنع أولاً");
      return;
    }

    setManufacturedBarcodeLoading(true);
    setError("");
    setNotice("");
    setManufacturedProductFound(false);

    try {
      const result = await sendHttpReq(
        `egg-manufacturing/manufactured-product/${encodeURIComponent(searchBarcode)}`,
      );

      if (!result?.success || !result.product) {
        throw new Error(
          result?.message || "لم يتم العثور على المنتج في قاعدة بيانات Retail",
        );
      }

      setBarcode(result.product.barcode || searchBarcode);
      setName(result.product.name || "");
      setItemean(result.product.itemean || "");
      setManufacturedProductFound(true);
      setNotice("تم جلب بيانات المنتج المصنع من Retail بنجاح");
    } catch (e) {
      setName("");
      setItemean("");
      setManufacturedProductFound(false);
      setError(e.message || "تعذر البحث عن المنتج المصنع");
    } finally {
      setManufacturedBarcodeLoading(false);
    }
  };

  const findEgg = async () => {
    if (!eggBarcode.trim()) {
      setError("أدخل باركود منتج البيض أولاً");
      return;
    }

    setEggLoading(true);
    setError("");
    setNotice("");

    try {
      const result = await sendHttpReq(
        `egg-manufacturing/egg-product/${encodeURIComponent(eggBarcode.trim())}`,
      );

      if (!result?.success || !result.product) {
        throw new Error(result?.message || "لم يتم العثور على المنتج");
      }

      setEggProduct(result.product);
    } catch (e) {
      setEggProduct(null);
      setError(e.message || "تعذر البحث عن المنتج");
    } finally {
      setEggLoading(false);
    }
  };

  const addEgg = () => {
    const count = Number(eggsInPackage);
    const used = Number(eggsUsed);
    const price = Number(eggProduct?.purchasePrice);

    if (!eggProduct) {
      setError("ابحث عن باركود البيض أولاً");
      return;
    }

    if (!(count > 0) || !(used > 0) || used > count) {
      setError(
        "يجب أن يكون عدد البيض داخل العبوة أكبر من صفر، والكمية المستخدمة لا تتجاوزه",
      );
      return;
    }

    if (!Number.isFinite(price) || price < 0) {
      setError("سعر العبوة غير صالح في قاعدة بيانات Retail");
      return;
    }

    const costPerEgg = price / count;
    const total = costPerEgg * used;

    setIngredients((old) => [
      ...old,
      {
        eggBarcode: eggProduct.barcode,
        eggItemean: eggProduct.itemean,
        eggProductName: eggProduct.name,
        eggsInPackage: count,
        eggsUsed: used,
        packagePrice: price,
        costPerEgg,
        totalCost: total,
      },
    ]);

    setEggBarcode("");
    setEggProduct(null);
    setEggsInPackage("");
    setEggsUsed("");
    setError("");
  };

  const removeIngredient = (index) => {
    setIngredients((old) => old.filter((_, i) => i !== index));
  };

  const save = async () => {
    setError("");
    setNotice("");

    if (!barcode.trim()) {
      setError("أدخل باركود المنتج المصنع");
      return;
    }

    if (!name.trim() || !itemean.trim()) {
      setError("ابحث عن باركود المنتج المصنع لجلب الاسم وItemean من Retail");
      return;
    }

    if (!manufacturedProductFound && !editingId) {
      setError("يجب البحث عن المنتج المصنع والتأكد من بياناته من Retail أولاً");
      return;
    }

    if (!costDate) {
      setError("حدد تاريخ التكلفة");
      return;
    }

    if (!(Number(outputQuantity) > 0)) {
      setError("أدخل كمية إنتاج صحيحة");
      return;
    }

    if (
      !Number.isFinite(Number(packagingAmount)) ||
      Number(packagingAmount) < 0
    ) {
      setError("أدخل مبلغ تعبئة وتغليف صحيحًا");
      return;
    }

    if (!ingredients.length) {
      setError("أضف مكوّن بيض واحدًا على الأقل");
      return;
    }

    setSaving(true);

    try {
      const body = {
        name: name.trim(),
        barcode: barcode.trim(),
        itemean: itemean.trim(),
        costDate,
        outputQuantity: Number(outputQuantity),
        packagingAmount: Number(packagingAmount) || 0,
        ingredients,
      };

      const result = await sendHttpReq(
        editingId
          ? `egg-manufacturing/products/${editingId}`
          : "egg-manufacturing/products",
        editingId ? "PUT" : "POST",
        body,
      );

      if (!result?.success || !result.product) {
        throw new Error(result?.message || "تعذر حفظ المنتج");
      }

      setNotice("تم حفظ منتج تصنيع البيض بنجاح");
      reset();
      await load();
    } catch (e) {
      setError(e.message || "حدث خطأ أثناء الحفظ");
    } finally {
      setSaving(false);
    }
  };

  const edit = (product) => {
    setEditingId(product.id);
    setName(product.name || "");
    setBarcode(product.barcode || "");
    setItemean(product.itemean || "");
    setManufacturedProductFound(true);
    setCostDate(product.costDate || today());
    setOutputQuantity(String(product.outputQuantity || 1));
    setPackagingAmount(String(product.packagingAmount ?? 0));
    setIngredients((product.ingredients || []).map((item) => ({ ...item })));
    setEggBarcode("");
    setEggProduct(null);
    setEggsInPackage("");
    setEggsUsed("");
    setError("");
    setNotice("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (id) => {
    if (!window.confirm("هل تريد حذف منتج تصنيع البيض؟")) return;

    setError("");
    setNotice("");

    try {
      const result = await sendHttpReq(
        `egg-manufacturing/products/${id}`,
        "DELETE",
      );

      if (!result?.success) {
        throw new Error(result?.message || "تعذر الحذف");
      }

      if (String(editingId) === String(id)) reset();

      setNotice("تم حذف المنتج بنجاح");
      await load();
    } catch (e) {
      setError(e.message || "تعذر حذف المنتج");
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#f5f6f8] text-slate-800">
      <Header />

      <main className="mx-auto max-w-[1600px] space-y-6 px-3 py-5 sm:px-6 lg:px-8 lg:py-8">
        {/* Back navigation */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 shadow-sm transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
          >
            <ArrowRight size={17} />
            رجوع
          </button>

          {editingId && (
            <span className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">
              <Pencil size={14} />
              تعديل وصفة محفوظة
            </span>
          )}
        </div>

        {/* Hero */}
        <section className="relative isolate overflow-hidden rounded-[28px] bg-[#20242d] shadow-xl shadow-slate-900/10">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_15%_20%,rgba(245,158,11,0.28),transparent_35%),radial-gradient(circle_at_85%_100%,rgba(249,115,22,0.18),transparent_35%)]" />
          <div className="absolute -left-20 -top-28 -z-10 h-80 w-80 rounded-full border border-white/5" />
          <div className="absolute -left-8 -top-16 -z-10 h-56 w-56 rounded-full border border-white/5" />

          <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center lg:p-10">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1.5 text-xs font-bold text-amber-300">
                <Sparkles size={14} />
                منظومة إدارة التكاليف والتصنيع
              </div>

              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-amber-300/20 bg-linear-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-900/30 sm:h-20 sm:w-20">
                  <CookingPot size={38} strokeWidth={1.6} />
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-amber-300/80">
                    EGG MANUFACTURING
                  </p>
                  <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl lg:text-4xl">
                    تصنيع منتجات البيض
                  </h1>
                </div>
              </div>

              <p className="mt-5 max-w-2xl text-sm leading-8 text-slate-300">
                أنشئ وصفات التصنيع، وحدد كمية البيض المستخدمة من كل عبوة، واحسب
                تكلفة المكونات والتعبئة والتغليف وتكلفة وحدة الإنتاج بدقة
                اعتمادًا على أسعار المنتجات المسجلة في قاعدة بيانات Retail.
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200">
                  <Barcode size={14} className="text-amber-400" />
                  البحث بالباركود
                </span>
                <span className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200">
                  <Calculator size={14} className="text-amber-400" />
                  حساب تكلفة البيضة
                </span>
                <span className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200">
                  <Layers3 size={14} className="text-amber-400" />
                  إدارة مكونات الوصفة
                </span>
                <span className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200">
                  <Box size={14} className="text-amber-400" />
                  تكلفة التعبئة والتغليف
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/6 p-5 backdrop-blur-sm lg:min-w-56 lg:flex-col lg:items-start">
              <div>
                <p className="text-xs font-semibold text-slate-400">
                  المنتجات المسجلة
                </p>
                <p className="mt-2 text-4xl font-black text-white">
                  {String(products.length).padStart(2, "0")}
                </p>
                <p className="mt-1 text-xs text-slate-400">وصفة تصنيع محفوظة</p>
              </div>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
                <ClipboardList size={29} />
              </div>
            </div>
          </div>
        </section>

        {/* Notifications */}
        {error && (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 shadow-sm">
            <X size={19} className="mt-0.5 shrink-0" />
            <p className="flex-1 leading-6">{error}</p>
            <button
              onClick={() => setError("")}
              className="rounded-lg p-1 hover:bg-red-100"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {notice && (
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700 shadow-sm">
            <CircleCheck size={19} />
            <p className="flex-1">{notice}</p>
            <button
              onClick={() => setNotice("")}
              className="rounded-lg p-1 hover:bg-emerald-100"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Live summary */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            title="إجمالي تكلفة التصنيع"
            value={money(totalCost)}
            suffix="ج.م"
            icon={Wallet}
            color="amber"
            subtitle="تكلفة المكونات + التعبئة والتغليف"
          />
          <MetricCard
            title="تكلفة وحدة الإنتاج"
            value={money(unitCost)}
            suffix="ج.م"
            icon={TrendingUp}
            color="emerald"
            subtitle="إجمالي تكلفة التصنيع ÷ كمية الإنتاج"
          />
          <MetricCard
            title="عدد المكونات"
            value={String(ingredients.length).padStart(2, "0")}
            suffix="مكوّن"
            icon={Layers3}
            color="orange"
            subtitle="عدد مكونات البيض في الوصفة الحالية"
          />
          <MetricCard
            title="كمية الإنتاج"
            value={money(quantity > 0 ? quantity : 0)}
            suffix="وحدة"
            icon={Package}
            color="slate"
            subtitle="الكمية الناتجة من عملية التصنيع"
          />
        </section>

        {/* Product information */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="h-1 bg-linear-to-l from-amber-500 via-orange-400 to-amber-200" />
          <div className="space-y-6 p-5 sm:p-7">
            <SectionTitle
              number="01 / PRODUCT"
              title={
                editingId
                  ? "تعديل بيانات المنتج المصنع"
                  : "بيانات المنتج المصنع"
              }
              description="أدخل باركود المنتج المصنع وابحث عنه لجلب الاسم وItemean تلقائيًا من Retail، ثم حدد تاريخ التكلفة وكمية الإنتاج."
              icon={ChefHat}
              action={
                editingId ? (
                  <span className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">
                    <Pencil size={14} />
                    وضع تعديل المنتج
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">
                    <CircleCheck size={14} className="text-emerald-500" />
                    منتج جديد
                  </span>
                )
              }
            />

            <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
              <Field
                label="باركود المنتج المصنع *"
                icon={Barcode}
                hint="أدخل الباركود ثم اضغط بحث لجلب اسم المنتج وItemean من Retail"
              >
                <input
                  value={barcode}
                  onChange={(e) => {
                    const value = e.target.value;
                    setBarcode(value);
                    setName("");
                    setItemean("");
                    setManufacturedProductFound(false);
                    setNotice("");
                  }}
                  onKeyDown={(e) =>
                    e.key === "Enter" && findManufacturedProduct()
                  }
                  className={`${inputClass} pr-10`}
                  placeholder="امسح الباركود أو أدخله هنا..."
                />
              </Field>

              <button
                type="button"
                disabled={manufacturedBarcodeLoading || !barcode.trim()}
                onClick={findManufacturedProduct}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#252a34] px-7 text-sm font-bold text-white shadow-lg shadow-slate-900/10 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {manufacturedBarcodeLoading ? (
                  <RefreshCw size={17} className="animate-spin" />
                ) : (
                  <Search size={17} />
                )}
                {manufacturedBarcodeLoading ? "جارٍ البحث..." : "بحث عن المنتج"}
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="اسم المنتج المصنع" icon={ChefHat}>
                <input
                  value={name}
                  readOnly
                  className={`${inputClass} cursor-not-allowed bg-slate-50 pr-10`}
                  placeholder="سيظهر اسم المنتج بعد البحث"
                />
              </Field>

              <Field label="Itemean" icon={Hash}>
                <input
                  value={itemean}
                  readOnly
                  className={`${inputClass} cursor-not-allowed bg-slate-50 pr-10`}
                  placeholder="سيظهر ItemEan بعد البحث"
                />
              </Field>

              <Field label="تاريخ التكلفة *" icon={CalendarDays}>
                <input
                  type="date"
                  value={costDate}
                  onChange={(e) => setCostDate(e.target.value)}
                  className={`${inputClass} pr-10`}
                />
              </Field>

              <Field
                label="كمية الإنتاج *"
                icon={Package}
                hint="عدد الوحدات الناتجة من الوصفة"
              >
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={outputQuantity}
                  onChange={(e) => setOutputQuantity(e.target.value)}
                  className={`${inputClass} pr-10`}
                  placeholder="1"
                />
              </Field>
            </div>

            {manufacturedProductFound && (
              <div className="flex items-center gap-3 rounded-xl border border-emerald-100 bg-emerald-50 p-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                  <Check size={18} />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-emerald-800">
                    تم التحقق من المنتج
                  </p>
                  <p className="mt-1 text-xs text-emerald-700">
                    {name} — {itemean}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Egg component */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="h-1 bg-linear-to-l from-orange-500 to-amber-300" />
          <div className="space-y-6 p-5 sm:p-7">
            <SectionTitle
              number="02 / INGREDIENT"
              title="إضافة مكوّن البيض"
              description="ابحث عن المنتج الأساسي بالباركود، ثم حدد عدد البيض داخل العبوة والكمية المستخدمة في الوصفة."
              icon={Egg}
            />

            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5">
              <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-end">
                <Field
                  label="باركود منتج البيض الأساسي"
                  icon={Barcode}
                  hint="سيتم جلب اسم المنتج وسعره من قاعدة بيانات Retail"
                >
                  <input
                    value={eggBarcode}
                    onChange={(e) => setEggBarcode(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && findEgg()}
                    className={`${inputClass} pr-10`}
                    placeholder="امسح الباركود أو أدخله هنا..."
                  />
                </Field>

                <button
                  disabled={eggLoading}
                  onClick={findEgg}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#252a34] px-7 text-sm font-bold text-white shadow-lg shadow-slate-900/10 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {eggLoading ? (
                    <RefreshCw size={17} className="animate-spin" />
                  ) : (
                    <Search size={17} />
                  )}
                  {eggLoading ? "جارٍ البحث..." : "بحث عن المنتج"}
                </button>
              </div>
            </div>

            {eggProduct && (
              <div className="overflow-hidden rounded-2xl border border-amber-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 bg-amber-50/70 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                      <Check size={17} />
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-slate-800">
                        تم العثور على المنتج
                      </p>
                      <p className="text-[11px] text-slate-500">
                        بيانات المنتج الأساسية من Retail
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setEggProduct(null);
                      setEggsInPackage("");
                      setEggsUsed("");
                    }}
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-white hover:text-red-500"
                    title="إلغاء المنتج"
                  >
                    <X size={17} />
                  </button>
                </div>

                <div className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
                  <div className="sm:col-span-2">
                    <p className="text-[11px] font-bold text-slate-400">
                      اسم المنتج الأساسي
                    </p>
                    <p className="mt-1 text-base font-extrabold text-slate-800">
                      {eggProduct.name}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      الباركود: {eggProduct.barcode}
                    </p>
                  </div>

                  <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
                    <p className="text-[11px] font-bold text-amber-700">
                      سعر العبوة من Retail
                    </p>
                    <p className="mt-1 text-2xl font-black text-slate-900">
                      {money(eggProduct.purchasePrice)}
                      <span className="mr-1 text-xs font-bold text-slate-500">
                        ج.م
                      </span>
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <div className="mb-4 flex items-center gap-2">
                    <Calculator size={17} className="text-amber-600" />
                    <h3 className="text-sm font-extrabold text-slate-800">
                      تحديد كمية الاستخدام
                    </h3>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_auto] xl:items-end">
                    <Field label="عدد البيض داخل العبوة">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={eggsInPackage}
                        onChange={(e) => setEggsInPackage(e.target.value)}
                        className={inputClass}
                        placeholder="مثال: 30"
                      />
                    </Field>

                    <Field label="عدد البيض المستخدم في الطبق">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={eggsUsed}
                        onChange={(e) => setEggsUsed(e.target.value)}
                        className={inputClass}
                        placeholder="مثال: 4"
                      />
                    </Field>

                    <button
                      onClick={addEgg}
                      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-linear-to-l from-amber-500 to-orange-500 px-6 text-sm font-extrabold text-white shadow-lg shadow-amber-500/20 transition hover:-translate-y-0.5 hover:shadow-xl"
                    >
                      <Plus size={18} />
                      إضافة المكوّن
                    </button>
                  </div>

                  {Number(eggsInPackage) > 0 &&
                    Number(eggsUsed) > 0 &&
                    Number(eggsUsed) <= Number(eggsInPackage) && (
                      <div className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-semibold text-slate-400">
                            تكلفة البيضة الواحدة
                          </p>
                          <p className="mt-1 text-lg font-black text-slate-800">
                            {money(
                              Number(eggProduct.purchasePrice || 0) /
                                Number(eggsInPackage),
                            )}{" "}
                            <span className="text-xs font-bold text-slate-400">
                              ج.م
                            </span>
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-400">
                            تكلفة البيض المستخدم
                          </p>
                          <p className="mt-1 text-lg font-black text-emerald-600">
                            {money(
                              (Number(eggProduct.purchasePrice || 0) /
                                Number(eggsInPackage)) *
                                Number(eggsUsed),
                            )}{" "}
                            <span className="text-xs font-bold text-slate-400">
                              ج.م
                            </span>
                          </p>
                        </div>
                      </div>
                    )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Ingredients table and costs */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="space-y-5 p-5 sm:p-7">
            <SectionTitle
              number="03 / RECIPE"
              title="مكونات وصفة التصنيع"
              description="راجع الكميات والتكلفة المحسوبة لكل مكوّن، وأدخل مبلغ التعبئة والتغليف الثابت قبل حفظ المنتج المصنع."
              icon={ClipboardList}
              action={
                <span className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-700">
                  {ingredients.length} مكوّن
                </span>
              }
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-212.5 text-sm">
              <thead>
                <tr className="bg-[#252a34] text-white">
                  <th className="px-5 py-4 text-right text-xs font-bold">
                    المنتج الأساسي
                  </th>
                  <th className="px-4 py-4 text-center text-xs font-bold">
                    عدد البيض بالعبوة
                  </th>
                  <th className="px-4 py-4 text-center text-xs font-bold">
                    الكمية المستخدمة
                  </th>
                  <th className="px-4 py-4 text-center text-xs font-bold">
                    سعر العبوة
                  </th>
                  <th className="px-4 py-4 text-center text-xs font-bold">
                    تكلفة البيضة
                  </th>
                  <th className="px-4 py-4 text-center text-xs font-bold">
                    تكلفة المكوّن
                  </th>
                  <th className="px-4 py-4 text-center text-xs font-bold">
                    إجراء
                  </th>
                </tr>
              </thead>

              <tbody>
                {ingredients.map((item, index) => (
                  <tr
                    key={`${item.eggBarcode}-${index}`}
                    className="border-b border-slate-100 transition hover:bg-amber-50/40"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                          <Egg size={19} />
                        </div>
                        <div>
                          <p className="font-extrabold text-slate-800">
                            {item.eggProductName}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {item.eggBarcode}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-center font-semibold text-slate-600">
                      {item.eggsInPackage}
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className="rounded-lg bg-amber-50 px-3 py-1.5 font-extrabold text-amber-700">
                        {item.eggsUsed}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center font-semibold text-slate-600">
                      {money(item.packagePrice)}
                    </td>
                    <td className="px-4 py-4 text-center font-semibold text-slate-600">
                      {money(item.costPerEgg)}
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className="font-black text-emerald-600">
                        {money(item.totalCost)} ج.م
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <button
                        onClick={() => removeIngredient(index)}
                        className="rounded-xl border border-red-100 bg-red-50 p-2.5 text-red-500 transition hover:bg-red-500 hover:text-white"
                        title="حذف المكوّن"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}

                {!ingredients.length && (
                  <tr>
                    <td colSpan="7" className="px-5 py-16 text-center">
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <Utensils size={28} />
                      </div>
                      <p className="mt-4 font-extrabold text-slate-700">
                        لم تتم إضافة مكونات حتى الآن
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        ابحث عن منتج البيض وأضفه إلى وصفة التصنيع
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Cost summary */}
          <div className="border-t border-slate-200 bg-slate-50 p-5 sm:p-7">
            <div className="mb-5 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                  <Layers3 size={15} />
                  إجمالي تكلفة المكونات
                </div>
                <p className="mt-3 text-2xl font-black text-slate-800">
                  {money(totalIngredientsCost)}
                  <span className="mr-1 text-xs font-bold text-slate-400">
                    ج.م
                  </span>
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  مجموع تكلفة البيض المستخدم في جميع مكونات الوصفة
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-white p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                  <Box size={15} className="text-amber-600" />
                  مبلغ التعبئة والتغليف
                </div>
                <div className="mt-3">
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={packagingAmount}
                      onChange={(e) => setPackagingAmount(e.target.value)}
                      className={`${inputClass} pl-14`}
                      placeholder="0.00"
                    />
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      ج.م
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  مبلغ ثابت يضاف مرة واحدة إلى إجمالي تكلفة الوصفة، وليس لكل
                  وحدة.
                </p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-[1fr_1fr_1.2fr]">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                  <Calculator size={15} />
                  إجمالي تكلفة التصنيع
                </div>
                <p className="mt-3 text-2xl font-black text-slate-800">
                  {money(totalCost)}
                  <span className="mr-1 text-xs font-bold text-slate-400">
                    ج.م
                  </span>
                </p>
                <p className="mt-1 text-[10px] text-slate-400">
                  المكونات + التعبئة والتغليف
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                  <Package size={15} />
                  كمية الإنتاج
                </div>
                <p className="mt-3 text-2xl font-black text-slate-800">
                  {money(quantity > 0 ? quantity : 0)}
                  <span className="mr-1 text-xs font-bold text-slate-400">
                    وحدة
                  </span>
                </p>
              </div>

              <div className="relative overflow-hidden rounded-2xl bg-linear-to-l from-emerald-700 to-emerald-500 p-4 text-white shadow-lg shadow-emerald-700/15">
                <div className="absolute -left-6 -top-8 h-28 w-28 rounded-full bg-white/10" />
                <div className="relative">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-50">
                    <Wallet size={15} />
                    تكلفة وحدة الإنتاج
                  </div>
                  <p className="mt-3 text-3xl font-black">
                    {money(unitCost)}
                    <span className="mr-1 text-xs font-bold text-emerald-100">
                      ج.م
                    </span>
                  </p>
                  <p className="mt-1 text-[10px] text-emerald-100">
                    إجمالي تكلفة التصنيع ÷ كمية الإنتاج
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 p-5 sm:flex-row sm:items-center sm:px-7">
            <button
              onClick={reset}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
            >
              <RefreshCw size={16} />
              نموذج جديد
            </button>

            <button
              disabled={saving || manufacturedBarcodeLoading}
              onClick={save}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-linear-to-l from-emerald-600 to-emerald-500 px-8 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <RefreshCw size={18} className="animate-spin" />
              ) : (
                <Save size={18} />
              )}
              {saving
                ? "جارٍ حفظ بيانات التصنيع..."
                : editingId
                  ? "حفظ تعديلات المنتج"
                  : "حفظ منتج التصنيع"}
            </button>
          </div>
        </section>

        {/* Saved products */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="space-y-5 p-5 sm:p-7">
            <SectionTitle
              number="04 / SAVED PRODUCTS"
              title="سجل منتجات تصنيع البيض"
              description="استعرض وصفات التصنيع المحفوظة، وراجع تكلفتها، أو قم بتعديلها وحذفها."
              icon={ClipboardList}
              action={
                <button
                  onClick={load}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-50"
                >
                  <RefreshCw
                    size={14}
                    className={loading ? "animate-spin" : ""}
                  />
                  تحديث البيانات
                </button>
              }
            />

            <div className="relative max-w-md">
              <Search
                size={17}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className={`${inputClass} pr-10`}
                placeholder="ابحث باسم المنتج أو الباركود..."
              />
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                <RefreshCw size={23} className="animate-spin" />
              </div>
              <p className="text-sm font-semibold text-slate-500">
                جارٍ تحميل منتجات التصنيع...
              </p>
            </div>
          ) : filteredProducts.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-212.5 text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-500">
                    <th className="px-5 py-4 text-right text-xs font-bold">
                      المنتج المصنع
                    </th>
                    <th className="px-4 py-4 text-center text-xs font-bold">
                      تاريخ التكلفة
                    </th>
                    <th className="px-4 py-4 text-center text-xs font-bold">
                      المكونات
                    </th>
                    <th className="px-4 py-4 text-center text-xs font-bold">
                      إجمالي التكلفة
                    </th>
                    <th className="px-4 py-4 text-center text-xs font-bold">
                      تكلفة الوحدة
                    </th>
                    <th className="px-4 py-4 text-center text-xs font-bold">
                      الإجراءات
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((product) => (
                    <tr
                      key={product.id}
                      className="border-t border-slate-100 transition hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                            <CookingPot size={19} />
                          </div>
                          <div>
                            <p className="font-extrabold text-slate-800">
                              {product.name}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-400">
                              {product.barcode ||
                                product.itemean ||
                                "بدون باركود"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-center text-xs font-semibold text-slate-500">
                        {product.costDate || "—"}
                      </td>
                      <td className="px-4 py-4 text-center">
                        <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">
                          {product.ingredients?.length || 0} مكوّن
                        </span>
                      </td>
                      <td className="px-4 py-4 text-center font-bold text-slate-700">
                        {money(product.totalCost)} ج.م
                      </td>
                      <td className="px-4 py-4 text-center">
                        <span className="font-black text-emerald-600">
                          {money(product.unitCost)} ج.م
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex justify-center gap-2">
                          <button
                            onClick={() => edit(product)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700 transition hover:bg-amber-500 hover:text-white"
                          >
                            <Pencil size={14} />
                            تعديل
                          </button>
                          <button
                            onClick={() => remove(product.id)}
                            className="rounded-lg border border-red-100 bg-red-50 p-2 text-red-500 transition hover:bg-red-500 hover:text-white"
                            title="حذف"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-5 py-16 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                {productSearch ? (
                  <Search size={27} />
                ) : (
                  <ClipboardList size={27} />
                )}
              </div>
              <h3 className="mt-4 font-extrabold text-slate-700">
                {productSearch
                  ? "لا توجد نتائج مطابقة للبحث"
                  : "لا توجد منتجات تصنيع مسجلة"}
              </h3>
              <p className="mt-2 text-xs text-slate-400">
                {productSearch
                  ? "جرّب البحث باستخدام اسم أو باركود مختلف."
                  : "بعد إنشاء أول وصفة وحفظها ستظهر بياناتها هنا."}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4 text-xs text-slate-400">
            <span>
              عدد المنتجات المعروضة:{" "}
              <strong className="text-slate-700">
                {filteredProducts.length}
              </strong>
            </span>
            <span>
              إجمالي المنتجات المسجلة:{" "}
              <strong className="text-slate-700">{products.length}</strong>
            </span>
          </div>
        </section>

        {/* Footer note */}
        <div className="flex flex-col gap-2 rounded-2xl border border-amber-100 bg-amber-50/70 p-4 sm:flex-row sm:items-center">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Scale size={18} />
          </div>
          <p className="text-xs leading-6 text-amber-900/80">
            <strong>طريقة احتساب التكلفة:</strong> تكلفة البيضة الواحدة = سعر
            العبوة من Retail ÷ عدد البيض داخل العبوة. تكلفة المكوّن = تكلفة
            البيضة الواحدة × عدد البيض المستخدم. إجمالي تكلفة التصنيع = إجمالي
            تكلفة المكونات + مبلغ التعبئة والتغليف الثابت. تكلفة الوحدة = إجمالي
            تكلفة التصنيع ÷ كمية الإنتاج.
          </p>
        </div>
      </main>
    </div>
  );
}
